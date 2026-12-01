import fs from 'node:fs';
import type { ApiCategory } from './types.js';
import { findPurposeUsesInBinary } from './purpose.js';

/**
 * Required reason APIs in prebuilt binaries (.framework, .xcframework, .a).
 *
 * Compiled code keeps the names of the system functions, Objective-C classes and selectors
 * it uses as zero-terminated strings (symbol and selector tables). Searching for those exact
 * names finds the same imports `nm -u` lists, without needing Apple's tools, so it also works
 * on Linux CI.
 */
const SYMBOLS: Record<ApiCategory, string[]> = {
  NSPrivacyAccessedAPICategoryUserDefaults: ['_OBJC_CLASS_$_NSUserDefaults'],
  NSPrivacyAccessedAPICategoryFileTimestamp: [
    '_stat', '_fstat', '_lstat', '_fstatat', '_stat$INODE64', '_fstat$INODE64', '_lstat$INODE64',
    '_getattrlist', '_getattrlistbulk', '_fgetattrlist', '_getattrlistat',
    '_NSFileCreationDate', '_NSFileModificationDate', '_NSURLCreationDateKey', '_NSURLContentModificationDateKey',
  ],
  NSPrivacyAccessedAPICategorySystemBootTime: ['_mach_absolute_time', 'systemUptime'],
  NSPrivacyAccessedAPICategoryDiskSpace: [
    '_statfs', '_statvfs', '_fstatfs', '_fstatvfs', '_statfs$INODE64', '_fstatfs$INODE64',
    '_NSFileSystemFreeSize', '_NSFileSystemSize',
    '_NSURLVolumeAvailableCapacityKey', '_NSURLVolumeAvailableCapacityForImportantUsageKey',
    '_NSURLVolumeAvailableCapacityForOpportunisticUsageKey', '_NSURLVolumeTotalCapacityKey',
  ],
  NSPrivacyAccessedAPICategoryActiveKeyboards: ['activeInputModes'],
};

/** Swift types are mangled; the type name still appears as is. Matched without the zero bytes. */
const SWIFT: Partial<Record<ApiCategory, string[]>> = {
  NSPrivacyAccessedAPICategoryUserDefaults: ['10Foundation12UserDefaultsC'],
};

const PATTERNS = (Object.keys(SYMBOLS) as ApiCategory[]).flatMap((category) => [
  ...SYMBOLS[category].map((name) => ({ category, name: name.replace(/^_/, ''), bytes: Buffer.from(`\0${name}\0`, 'latin1') })),
  ...(SWIFT[category] ?? []).map((name) => ({ category, name: 'UserDefaults (Swift)', bytes: Buffer.from(name, 'latin1') })),
]);

/** Files larger than this are not read (a few SDK binaries are hundreds of MB). */
export const MAX_BINARY_BYTES = 300 * 1024 * 1024;

const MAGICS = [
  [0xfe, 0xed, 0xfa, 0xce], [0xfe, 0xed, 0xfa, 0xcf], [0xce, 0xfa, 0xed, 0xfe], [0xcf, 0xfa, 0xed, 0xfe], // Mach-O
  [0xca, 0xfe, 0xba, 0xbe], [0xbe, 0xba, 0xfe, 0xca], // universal (fat) binary
];
const AR_MAGIC = Buffer.from('!<arch>\n', 'latin1'); // static library

/** True for Mach-O executables, dynamic libraries, universal binaries and static libraries. */
export function isAppleBinary(file: string): boolean {
  let fd: number | undefined;
  try {
    fd = fs.openSync(file, 'r');
    const head = Buffer.alloc(8);
    const n = fs.readSync(fd, head, 0, 8, 0);
    if (n < 4) return false;
    if (n >= 8 && head.equals(AR_MAGIC)) return true;
    return MAGICS.some((m) => m.every((b, i) => head[i] === b));
  } catch {
    return false;
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}

export interface BinaryHit {
  category: ApiCategory;
  symbol: string;
  /** Only SQLite compiled into the binary uses it (see sqliteOnlyDiskSpace). */
  via?: 'sqlite';
}

/** Required reason API symbols in one binary. Returns null when the file is too large to read. */
export function scanBinary(file: string): BinaryHit[] | null {
  return scanBinaryFull(file)?.apis ?? null;
}

/** Required reason APIs and the permission requests (purpose strings) in one binary, reading it once. */
export function scanBinaryFull(file: string): { apis: BinaryHit[]; purposes: { key: string; symbol: string }[] } | null {
  const size = fs.statSync(file).size;
  if (size > MAX_BINARY_BYTES) return null;
  const data = fs.readFileSync(file);
  const hits: BinaryHit[] = [];
  for (const p of PATTERNS) {
    if (hits.some((h) => h.category === p.category)) continue;
    if (data.indexOf(p.bytes) !== -1) hits.push({ category: p.category, symbol: p.name });
  }
  const disk = hits.find((h) => h.category === 'NSPrivacyAccessedAPICategoryDiskSpace');
  if (disk && sqliteOnlyDiskSpace(data)) disk.via = 'sqlite';
  return { apis: hits, purposes: findPurposeUsesInBinary(data) };
}

const DISK_PATTERNS = PATTERNS.filter((p) => p.category === 'NSPrivacyAccessedAPICategoryDiskSpace');

/**
 * True when every Disk space symbol in a static library (or a universal binary of static
 * libraries) comes from an object file of SQLite, such as sqlite3.o.
 *
 * SQLite's Unix layer calls statfs/fstatfs on Apple platforms to read the filesystem type and
 * the read-only flag (to pick a locking style), never the free space. Apple still lists those
 * functions under Disk space, so the declaration stays; rn-privacy only explains it. A dynamic
 * binary is one image, so who calls the function cannot be told apart: no note then.
 */
export function sqliteOnlyDiskSpace(data: Buffer): boolean {
  const members = objectFiles(data);
  if (!members) return false;
  const using = members.filter((m) => DISK_PATTERNS.some((p) => m.data.indexOf(p.bytes) !== -1));
  return using.length > 0 && using.every((m) => /sqlite/i.test(m.name));
}

type Member = { name: string; data: Buffer };

/** Object files of a static library: an ar archive, or a universal binary whose slices are ar archives. */
function objectFiles(data: Buffer): Member[] | null {
  if (data.length >= 8 && data.subarray(0, 8).equals(AR_MAGIC)) return arMembers(data);
  // Universal (fat) header, big-endian: magic, number of slices, then 20 bytes per slice.
  if (data.length >= 8 && data.readUInt32BE(0) === 0xcafebabe) {
    const count = data.readUInt32BE(4);
    if (count === 0 || count > 32 || data.length < 8 + count * 20) return null;
    const all: Member[] = [];
    for (let i = 0; i < count; i++) {
      const offset = data.readUInt32BE(8 + i * 20 + 8);
      const size = data.readUInt32BE(8 + i * 20 + 12);
      const slice = data.subarray(offset, offset + size);
      if (slice.length < 8 || !slice.subarray(0, 8).equals(AR_MAGIC)) return null;
      const members = arMembers(slice);
      if (!members) return null;
      all.push(...members);
    }
    return all;
  }
  return null;
}

/** Members of an ar archive (BSD long names "#1/<length>" as written by Apple's libtool, or GNU short names). */
function arMembers(data: Buffer): Member[] | null {
  const members: Member[] = [];
  let pos = 8;
  while (pos + 60 <= data.length) {
    const header = data.subarray(pos, pos + 60);
    if (header[58] !== 0x60 || header[59] !== 0x0a) return null; // "`\n" ends every header
    let name = header.subarray(0, 16).toString('latin1').trim();
    const size = parseInt(header.subarray(48, 58).toString('latin1').trim(), 10);
    if (!Number.isFinite(size) || size < 0) return null;
    let start = pos + 60;
    const end = start + size;
    if (end > data.length) return null;
    const bsd = /^#1\/(\d+)$/.exec(name);
    if (bsd) {
      const len = Number(bsd[1]);
      name = data.subarray(start, start + len).toString('latin1').replace(/\0+$/, '');
      start += len;
    } else {
      name = name.replace(/\/$/, '');
    }
    if (!name.startsWith('__.SYMDEF') && name !== '' && name !== '/' && name !== '//') members.push({ name, data: data.subarray(start, end) });
    pos = end + (size % 2);
  }
  return members;
}

/** Slices that never ship in an iOS app build (when an iOS device slice exists, that is enough). */
export const SKIP_SLICE = /(macos|maccatalyst|tvos|watchos|xros|visionos|simulator)/i;
