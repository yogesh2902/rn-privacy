# Changelog

## Unreleased
- **PostHog:** approximate location (from the IP address, unless `disableGeoip` is set), crash data (only with error
  tracking) and other usage data (only with `@posthog/react-native-plugin`) are now listed as conditional. The rule
  also follows the privacy manifest in posthog-ios.
- Reviewed the CleverTap 5, Braze 25 and Stripe 0.87 rules against the vendors' pages and manifests: no changes needed.

## 0.5.1
- **Libraries that compile their own SQLite** (op-sqlite, expo-sqlite, react-native-quick-sqlite,
  react-native-nitro-sqlite) were missed: `sqlite3.c` is too large to scan, and they ship no privacy manifest. Their
  File timestamps and Disk space use is now declared.
- **Bundled SQLite is explained.** SQLite calls `statfs`/`fstatfs` only to check the filesystem type, not free
  space. When that is the only Disk space use (from `sqlite3.c`, or `sqlite3.o` inside a static framework such as
  async-storage's), `scan`, `check`, `why` and `audit --suggest` say so instead of presenting `E174.1` as a plain
  fit. The entry is still declared, since Apple lists those functions.
- **Playground:** paste a `package.json` at https://yogesh2902.github.io/rn-privacy/ and get the store privacy answers
  (Store answers, App Store Connect step by step, privacy policy inventory) without installing anything. It runs
  rn-privacy's own rules and report code in the browser; required reason APIs and permission texts still need the CLI.
- **Intercom:** intercom-ios 19.13.0 now declares Device ID, and Other diagnostic data is linked to the user. The
  rule follows its privacy manifest.
- **RevenueCat:** User ID is now conditional (only with a custom app user ID), as RevenueCat's App Privacy page
  says, and Device ID and contact details are listed as conditional on both stores. SDK 12 changed packaging only.
- **Rule freshness check:** a new major version of an SDK with a rule now opens the review issue too, with the
  vendor pages to re-read. Rules based on vendor pages (Android data, Firebase...) have no manifest to compare.
- **README:** a short demo GIF of `check`, `why` and `ios --write` on a real app.
- The store report says "an expo-managed project", not "a expo-managed project".

## 0.5.0
- **Permission texts (`ITMS-90683`):** rn-privacy finds the calls that ask for the camera, microphone, photo
  library, location, contacts, calendars, reminders, Bluetooth, motion, speech recognition, media library, Health,
  Siri, NFC, Face ID and tracking, in source code and prebuilt binaries. `check` fails when `Info.plist` (or
  `expo.ios.infoPlist`) lacks the purpose string or it is empty. In Expo, the config plugins that add default
  texts count (verified against Expo's prebuild code). react-native-permissions only counts the handlers enabled
  in `setup_permissions`. `scan`, `report`, JSON and the snapshot list them, and `diff` shows new ones.
- **Your own native code, Expo local modules and app extensions** are scanned. Extensions (notification service,
  widgets...) are checked against their own manifest and `Info.plist`, including pods only they use, and
  `ios --write` creates their manifests.
- **`rn-privacy why <thing>`:** which library, file and symbol (or which rule and its sources) is behind a
  required reason API, a purpose string, a data type, an Android permission, a tracking domain or a package.
- **10 more SDK rules**, each from the vendor's own pages: Cloud Firestore, Remote Config, App Check, In-App
  Messaging, Cloud Storage, Realtime Database and Cloud Functions (Google's Firebase disclosures for both stores),
  Stripe (its privacy manifests and privacy page), Google Maps via react-native-maps (Google's manifest and Play
  disclosure; iOS data only with the Google provider) and Google Sign-In (its privacy manifest).
- Fix: in a project with app extensions, the app's own manifest could be mistaken for an extension's.

## 0.4.0
- **10 more SDK rules**, each from the vendor's own source: CleverTap, Braze, Klaviyo, Adjust, Singular and
  Intercom (from the privacy manifests they publish), MoEngage (manifests and docs), Microsoft Clarity,
  LogRocket and Luciq/Instabug (vendor docs; what the docs leave out is stated in the rule's notes).
- **Prebuilt binaries are scanned.** Closed-source SDKs (`.xcframework`, `.framework`, `.a`) in node_modules and
  `ios/Pods` are searched for the exact symbol names of the required reason APIs. Works on Linux CI too.
- **Android permissions.** `scan`, `report`, `play` and JSON list sensitive permissions from library manifests,
  your app's manifest, `expo.android.permissions` and the merged manifest of your last build, minus those you
  remove. `play` reminds you of the Advertising ID declaration.
- **`snapshot` and `diff`:** commit `privacy-snapshot.json`, and `diff` shows new APIs, data, tracking domains,
  permissions and library versions. `--base <git ref>`, `--strict`, `--format json`. The GitHub Action shows the
  diff in the job summary.
- **`audit --suggest`:** for each library with a problem, a corrected `PrivacyInfo.xcprivacy` (it passes
  validation) and a ready-to-post `ISSUE.md` with the findings, evidence and Apple's lists. Nothing is guessed:
  open questions are listed for the maintainer.
- **Pull request comments:** the GitHub Action posts the result and the privacy diff as one comment per app,
  updated on every push, only when the check fails or something changed. New outputs `privacy-changes` and
  `comment-id`.
- **pnpm and monorepos:** verified with real pnpm installs (including transitive Expo modules) and npm workspaces
  with hoisted dependencies. Yarn Plug'n'Play gets one clear message (React Native needs `nodeLinker: node-modules`).
- **Android data collection for SDKs:** rules can describe the Android SDK from the vendor's Google Play Data
  safety disclosure, with Play's purposes (including Fraud prevention and Developer communications) and whether
  the data is shared. Added for Firebase (Analytics, Crashlytics, Messaging, Performance, Auth), AdMob, AppsFlyer,
  Adjust, Branch, OneSignal, RevenueCat, Braze, CleverTap and MoEngage. `report` gets a Shared column and marks
  answers derived from iOS with †; `play` ticks "shared" and the sharing purposes, and leaves purposes the vendor
  does not state for you to choose.
- **`rn-privacy init`:** one command sets a project up: the Expo plugin in `app.json` (or the privacy manifest in a
  bare app), `rn-privacy.config.json`, `privacy-snapshot.json` and a GitHub workflow for your package manager
  (npm, Yarn, pnpm, Bun) and monorepo layout. Dry run unless `--write`; it never overwrites a file.
- **`report --format appstore`:** the App Privacy answers in the order App Store Connect asks for them, with the
  library behind each "linked" and "tracking" Yes.
- **`report --format inventory`:** the data the app collects, why, and which services receive it, in plain words,
  for whoever writes the privacy policy.
- **Rule freshness:** a weekly workflow compares the newest privacy manifests SDK vendors publish with a baseline
  and checks the vendor links, and opens an issue when a rule needs a review.
- **Your own rules in `rn-privacy.config.json`:** describe in-house or private SDKs (npm packages, CocoaPods pods
  or Swift packages), replace a built-in rule, or declare data your app itself collects (a rule without
  `packages`). The file is checked strictly, with a fix for each problem, and `config.schema.json` gives editors
  autocomplete. Rules that match no installed package are reported.
- **Swift Package Manager:** packages added in Xcode are read from `Package.resolved` (formats 1 to 3) and scanned
  from `ios/SourcePackages`, `ios/build/SourcePackages` or Xcode's DerivedData: privacy manifests, source code and
  binary targets. `audit` covers them and links their issue trackers, and the snapshot records their versions.
  Packages that are not downloaded yet are named in a warning.
- **Play disclosures for BugSnag, Microsoft Clarity, Singular and Luciq.** The other SDKs without one were checked:
  their vendors publish no Play Data safety guidance, so their answers stay derived from iOS (marked †).
- CocoaPods pods and Swift packages no longer add iOS-only data to the Google Play answers.
- **Releases publish from GitHub** with npm trusted publishing, so packages carry a provenance statement
  (see RELEASING.md).
- SDK tracking domains are normalized to domain names (Adjust lists URLs). The CLI reads its version from
  package.json.

## 0.3.0
- **`rn-privacy audit`:** checks the privacy manifests your libraries ship. It finds invalid manifests (made-up
  data types, empty purposes, unreadable files), libraries that use required reason APIs without a manifest,
  and manifests that miss categories the code uses, with a link to each library's issue tracker. `--strict`
  exits with code 1 on a problem. `scan` and `report` summarize it, and the GitHub Action adds it to the job summary.
- **Tracking domains:** rn-privacy reads `NSPrivacyTracking` and `NSPrivacyTrackingDomains` from your libraries'
  manifests (CocoaPods SDKs included) and lists them in `scan` and `report`. `ios --write --tracking` (or the
  Expo plugin's `{ "tracking": true }`) sets `NSPrivacyTracking` and declares those domains. Tracking is still
  never turned on without asking. `check` warns when tracking is on but a library's domain is missing.
- **`check --format json`:** the full result (status of each manifest, missing APIs, validation errors, undeclared
  data, missing tracking domains, a hint) for CI tools and bots. The exit code is unchanged.
- **EAS Build:** README section on running `check` in the `eas-build-post-install` hook, which on iOS runs after
  prebuild and pod install, so every EAS build is checked against the files that ship.
- Library manifests are validated as SDK manifests, so the SDK-only reasons (`C56D.1`, `0A2A.1`) are allowed there.

## 0.2.0
- **Expo config plugin:** add `"plugins": ["rn-privacy"]` and every prebuild merges what your libraries need
  into `expo.ios.privacyManifests`, so the generated manifest is always current. `check` recognizes the plugin.
  Tested with Expo SDK 52, 54 and 58.
- **GitHub Action:** `uses: yogesh2902/rn-privacy@v0.2.0` runs `check`, annotates the pull request, and writes
  the result and store privacy answers to the job summary.
- Rules: Branch and Segment now follow the privacy manifests those SDKs ship and their current docs. Branch no
  longer claims approximate location, and its device ID is linked and used for tracking. Segment's device ID is
  linked, and advertising data is listed when you use its IDFA plugin. Dead vendor links were replaced.
- `--help` mentions the Expo plugin and the GitHub Action.
- The package is now compiled to CommonJS so the Expo plugin loads on every Node version. `import` and
  `require` both keep working.
- New `play` command: fills in the Google Play Data safety CSV exported from Play Console. It selects the data
  types your libraries collect, marks them as collected, adds purposes, never turns an answer off, keeps the
  file's format, and lists what you still need to answer.
- `check` now validates the manifest against Apple's lists and fails on what App Store Connect rejects with
  ITMS-91056: unknown reason codes, SDK-only reasons (`C56D.1`, `0A2A.1`) in an app, invalid data types or
  purposes, wrong value types, and files that are not valid property lists. Likely mistakes (unknown keys,
  duplicates, tracking domains without `NSPrivacyTracking`) are warnings.
- `ios` refuses to edit an invalid manifest and explains what to fix.

## 0.1.2
- `check` now verifies every manifest your app ships. In an Expo project with an `ios` folder it checks both
  `app.json` and the generated `ios/<App>/PrivacyInfo.xcprivacy`, and tells you when the ios folder is out of
  date and needs `expo prebuild`.
- Rules can target package versions with a semver range (`versions`). The rule that matches the installed
  version is used. Reports show the installed version next to each vendor link.

## 0.1.1
- Add GitHub repository links and more search keywords.

## 0.1.0
- First release: `scan`, `ios`, `report` and `check` commands.
