// Stands in for node:path in the browser playground (forward slashes only).
const join = (...parts) => parts.filter(Boolean).join('/').replace(/\/+/g, '/');
const basename = (p) => String(p).split('/').filter(Boolean).pop() ?? '';
const dirname = (p) => String(p).split('/').slice(0, -1).join('/') || '.';
const relative = (from, to) => String(to);
export default { join, basename, dirname, relative, sep: '/' };
