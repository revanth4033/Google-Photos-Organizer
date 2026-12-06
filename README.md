# Google Photos Organizer

A privacy-first Progressive Web App that turns extracted Google Takeout exports into a tidy, year-by-year photo library on your Mac:

```
Google Photos Backup/
├── 2023/
│   ├── Images/
│   └── Videos/
├── 2024/
│   ├── Images/
│   └── Videos/
└── Unknown Date/
    ├── Images/
    └── Videos/
```

Everything runs **locally in your browser**. Photos, videos and their metadata are never uploaded. There is no backend, no account and no analytics. A Content-Security-Policy (`connect-src 'self'`) makes the browser itself refuse requests to any other host.

> **Status: Phase 03 (organisation).** You select your *extracted* Takeout folder and a destination folder. The app scans every sub-folder, matches Google Photos JSON metadata, and resolves capture dates (Phase 02). It then **copies** every photo and video into `Google Photos Backup/<year>/<Images|Videos>/`, verifying each copy (Phase 03). The Takeout folder is never modified, and nothing in the destination is ever overwritten or deleted.

---

## Requirements

| | |
|---|---|
| Browser | **Google Chrome on macOS** (recent version). Other Chromium browsers such as Edge, Brave and Arc should work but are not tested. Safari and Firefox can open the app, but they can't choose a destination folder (no File System Access API). |
| Node.js | 20.19+ or 22.12+ (developed with 22.23) |
| npm | 10+ |

## Run locally

```bash
npm install
npm run dev          # http://localhost:5173 (service worker disabled in dev)
```

Production build with the service worker, which is needed to test install and offline behaviour:

```bash
npm run build
npm run preview      # http://localhost:4173
```

`localhost` counts as a secure context, so file system access and the service worker work without HTTPS. Any real deployment must be served over **HTTPS**.

### Scripts

| Script | Purpose |
|---|---|
| `npm run dev` | Vite dev server with hot reload. Set `VITE_PWA_DEV=true` to also run the service worker in dev. |
| `npm run build` | Type-check, then production build into `dist/` (includes `sw.js` and `manifest.webmanifest`) |
| `npm run preview` | Serve `dist/` on port 4173 |
| `npm run typecheck` | `tsc -b` across the app and tooling projects |
| `npm run lint` | ESLint (typescript-eslint `strictTypeChecked`, React Hooks, React Refresh) |
| `npm run test` | Vitest unit tests |
| `npm run validate` | typecheck → lint → test → build |
| `npm run generate-pwa-assets` | Regenerate all icons from `public/icon-source.svg` |

## Install as an app (Chrome on macOS)

1. Open the app in Chrome (`npm run preview`, then http://localhost:4173, or your HTTPS deployment).
2. Click **Install app** at the bottom of the sidebar. Alternatively, click the install icon at the right of Chrome's address bar, or use **⋮ → Cast, save and share → Install page as app…**.
3. Confirm. The app opens in its own window and appears in Launchpad, Spotlight and the Dock (right-click → Options → Keep in Dock).

**Install app** only appears when Chrome reports that the app is installable and not already installed. Inside the installed app, Settings → About shows "Running as: Installed app". After an install the app opens offline.

To uninstall, open the app, then choose **⋮ → Uninstall Photos Organizer**.

## Using Phase 02

Before you start: download every ZIP part from Takeout and **extract them all into one parent folder**, for example:

```
My Takeout Export/
├── Takeout/Google Photos/Photos from 2021/…
├── Takeout 2/Google Photos/Photos from 2021/…
└── Takeout 3/Google Photos/Photos from 2022/…
```

1. **New Backup → Select Google Takeout Folder.** Pick the *parent* folder. You don't need to select each part. Chrome asks for **read** access only.
2. **Choose folder…** Pick a separate destination folder (read/write). It must not be the Takeout folder itself or a folder inside it. Nothing is written there during a scan.
3. **Start Scan.** Progress (folders, files, photos and videos, metadata files, size, problems) updates live, and you can **Cancel scan** at any time. Closing the tab mid-scan asks for confirmation.
4. **Review the results:** totals, a year-by-year table (with an Unknown Date row), and expandable lists for unknown dates, media without metadata, unmatched JSON, possible duplicate filenames, unreadable files, scanning errors, unsupported files, and more. Lists show up to 200 entries each.

Both folders are remembered between visits. Chrome may ask for permission again when the app is reopened; use **Allow access**, or choose *Allow on every visit* in Chrome's prompt. The last scan's results can be reopened from New Backup (**View results**) or from Activity. The Dashboard shows totals from the most recent completed scan.

If the tab is closed or reloaded during a scan, the next visit shows *Your last scan didn't finish*, and Activity marks it **Interrupted**. Press **Start Scan** to scan again. A scan only reads files, so restarting is always safe. If folder access is lost mid-scan, the scan stops with a **Reconnect folder** action.

## Using Phase 03: organising

1. After a scan, press **Continue to Organise**.
2. The **Organise** screen shows:
   - the source (file count and size);
   - the folder tree that will be created (only years that contain files; **Unknown Date** only if a file has no date);
   - a year-by-year table;
   - whether the destination already holds a `Google Photos Backup` folder, and how many names are already taken.
3. Choose your options:
   - **Verification:** *Standard* checks that each copy exists and has the original's size. *Thorough* also compares SHA-256 checksums, which reads everything twice and is slower.
   - **Files with the same name:** *Keep both* saves the copy as `name (1).ext`. *Skip only if identical* skips a file whose content is byte-for-byte identical to a file already there (by SHA-256); different content is still kept.
4. Press **Start Organising** and confirm. Progress shows:
   - percent, bytes, files copied, skipped, failed and still to do;
   - the current file and its year/category;
   - elapsed time, and remaining time once a reliable estimate exists.
   - **Cancel** stops safely after the files in flight.
5. The **Complete** screen shows:
   - copied files (images, videos, data), skipped and failed, the destination, and the verification level;
   - a per-year table and per-file details.

   From there you can **Resume** or **Retry failed** files, **Open destination folder** (shown in the folder picker, the closest a browser can get to Finder), or return to the Dashboard.

If the tab closes, the browser crashes, access is lost, or the disk fills up, the run is recorded as interrupted or stopped. **Resume** continues from where it stopped and never copies a verified file twice.

## How organising works

- **Plan** (`services/organiser/plan.ts`):
  - Every scanned media file gets a target folder taken from the **year the scan resolved** (`ScannedMedia.date.year`, Mac local time) and its kind. No date is converted again, and Google's folder names are ignored.
  - Names are preserved. A ` (n)` suffix is added only when the name is already taken in that folder, either by an existing file or by an earlier file in the plan. Comparisons are case- and normalisation-insensitive, like APFS.
  - The order is deterministic (year, kind, source path).
  - The plan is stored in IndexedDB **before** anything is written.
- **Copy** (`services/organiser/engine.ts`, in a Web Worker):
  - Each file is read in 8 MB chunks and written through `createWritable()`. Data goes to a temporary file and only appears under the final name when `close()` succeeds.
  - At most 3 files are in flight, so memory is about 24 MB whatever the file sizes.
  - The target name is re-checked right before writing; a file that appeared since planning gets the next free number.
  - Every file's state (`pending → copying → verified | skipped | failed`) is written to IndexedDB before moving on.
- **Verification:**
  - *Standard:* after `close()`, the copy's size must equal the original's.
  - *Thorough:* SHA-256 digests of each 8 MB chunk (native WebCrypto, one chunk in memory at a time) are combined into a file digest. The source is hashed while copying, and the destination is re-read and hashed.
  - Either way, a **final check** confirms that every file recorded as copied is still in the destination at the right size.
  - A file counts as copied only when it is `verified`.
- **Safety:**
  - Source lookups never pass `{create: true}`, and nothing on the source side can write.
  - Writes happen only under `<destination>/Google Photos Backup/`, and an existing file is never overwritten.
  - The only file the engine ever deletes is an **empty placeholder it created itself in the same attempt** (Chrome creates the file before data is committed). Files with content are never deleted; a copy that fails verification is left in place and reported.
  - Start is refused when the destination is the source, is inside the source, or contains the source inside its `Google Photos Backup` folder.
- **Recovery:**
  - A running organisation holds a Web Lock. If it isn't held at startup, the run is `interrupted`.
  - On resume, a file left in `copying` is reconciled with what's on disk: a committed copy of the right size is verified (not copied again), an empty placeholder is reused, and anything else makes the copy go to a new free name.
  - Losing source or destination access, or filling the disk, stops the run (`stopped`, resumable) instead of failing every remaining file. A missing or unreadable source file fails only that file.
- **History:**
  - Organisation runs are `OrganiseSession`s (kind `organise`) in the same `sessions` store as scans, with per-file records in a new `organise-items` store (IndexedDB v3, purely additive).
  - Activity lists **Backups** and **Scans** separately.
  - The Dashboard shows totals from the latest backup that copied files.

## How scanning works

- **One pass, read-only.** A Web Worker walks the folder tree once with the File System Access API (`lib/filesystem/source-walker.ts`). Media files are only stat'ed (`getFile()` gives size and modification time without reading data). Only the small JSON files are opened. Work proceeds in batches of 64 files. A folder or file that can't be read is recorded and the scan continues. After 20 permission errors in a row, it stops and reports that access was lost.
- **Media identification.** `services/media/registry.ts` is the single extension registry: JPEG, PNG, GIF, WebP, HEIC/HEIF, AVIF, TIFF, BMP, common RAW formats, MP4, MOV, M4V, AVI, MKV, 3GP, WebM, MTS, MPEG, WMV, FLV and Pixel motion-photo `.MP` files. JSON is never media. `.DS_Store`, `._*`, `Thumbs.db`, `__MACOSX` and similar are ignored but counted. Everything else is listed as unsupported. Filenames are preserved exactly, Unicode and emoji included.
- **Library paths.** Google splits one library across archives, and a sidecar is often in a *different* extracted folder from its photo (in real multi-part exports this is very common). Matching therefore uses the path after each `Google Photos/` folder (`Photos from 2021/IMG_1.jpg`), not the physical path.
- **Metadata matching** (`services/metadata/sidecar-names.ts`, `sidecar-matcher.ts`). Sidecar names are parsed into ranked candidates, never by just removing `.json`. Supported forms include `a.jpg.json`, `a.jpg.supplemental-metadata.json`, truncated suffixes (`.supplemental-metad.json`), extra dots (`PXL_….PORTRAIT.jpg…`) and duplicate counters (`a.jpg.supplemental-metadata(1).json` → `a(1).jpg`; older `a.jpg(1).json`). Matching runs in passes: exact, then case-insensitive, then the base name without the counter, then the JSON `title` field, then a unique truncated-name prefix. Every exact match happens before any fuzzy one, and each media file takes only one sidecar. Names are compared in Unicode NFC.
- **Related files.** Edited copies (`-edited`, and localised forms), motion-photo video parts (`X.MP` ↔ `X.MP.jpg`) and live-photo videos (same name as a HEIC/JPG) have no sidecar of their own. They borrow their original's capture time, at lower confidence.
- **JSON kinds.** Per-item sidecars, album metadata (`metadata.json`) and other Takeout JSON (`shared_album_comments.json`) are told apart by content. Invalid JSON is reported as a scanning error, but is still linked to its media file by name. Unmatched sidecars are listed, never discarded.
- **Capture dates** (`services/metadata/date-resolution.ts`): sidecar `photoTakenTime` (high) → a related file's `photoTakenTime` (medium) → a date in the filename (medium) → sidecar `creationTime`, i.e. the upload time (low) → Unknown Date. The folder name (`Photos from 2021`) and file modification times are **never** used. Each file stores the original value, the resolved timestamp and year, the source, the confidence, and every candidate, so Phase 03 can re-resolve without rescanning. Years use the Mac's local time zone. Google's `Photos from` folders use UTC, so photos taken just after midnight on 1 January can differ; the results list these.
- **Duplicates.** Files with the same name (ignoring case) in different folders are listed with their paths and sizes. Nothing is skipped or merged.
- **Persistence.** Each scan is a session in IndexedDB. While it runs, the tab holds a Web Lock, so a scan cut off by a closed tab is detected as soon as the app is reopened; a heartbeat is the fallback. The full inventory (paths, sizes, dates, never file contents) is stored in 2,000-item chunks for the 5 most recent scans.

---

## Architecture

```
src/
├── main.tsx                     # Entry: mounts <App/>, imports global CSS
├── app/
│   ├── App.tsx                  # Providers + RouterProvider
│   ├── routes.tsx               # Route table (react-router data mode)
│   ├── paths.ts                 # Route path constants
│   └── providers/               # Theme, PWA (SW + install), bootstrap, toasts, tooltips
├── components/
│   ├── layout/                  # AppShell, Sidebar, MobileHeader, PageHeader, Section, nav items
│   ├── shared/                  # Panel, install/update UI, browser notice, error & 404 pages
│   └── ui/                      # shadcn/ui primitives (extended with design-system variants)
├── features/
│   ├── dashboard/               # Page, stats derivation, output-structure explainer
│   ├── backup/                  # New Backup: selection, scan progress/results, organise setup/progress/complete
│   ├── activity/                # Session history (empty state + list)
│   └── settings/                # General, Organisation, Privacy, Browser support, About
├── hooks/                       # useMediaQuery, useResolvedTheme, useBrowserCapabilities
├── lib/
│   ├── browser-support/         # Capability detection (feature-based, testable)
│   ├── filesystem/              # The ONLY place File System Access APIs are called (pickers, permissions, walker, copy I/O)
│   ├── storage/                 # IndexedDB (idb): folder handles, sessions, chunked scan results, organise items
│   ├── locks.ts                 # Web Locks: detect jobs cut off by a closed tab
│   └── utils/                   # cn(), formatters
├── services/                    # Engines, free of React
│   ├── media/                   # Extension registry: image / video / JSON / ignored / unsupported
│   ├── metadata/                # Sidecar names + contents, matcher, related files, filename dates, date resolution
│   ├── scan/                    # Scanner, inventory, duplicates, Web Worker + client, test fixtures
│   ├── organiser/               # Layout, naming, plan, copy engine, worker + client, summaries, test fakes
│   ├── zip/                     # DORMANT: ZIP contracts and tested archive-selection rules
│   └── processing/              # Progress / cancellation primitives
├── stores/                      # Zustand: backup draft (folders, step), running scan, sessions, preferences, PWA
├── types/                       # Shared domain types
├── pwa/manifest.ts              # Web app manifest
└── styles/                      # tokens.css (design tokens) + globals.css (Tailwind theme)
config/csp-plugin.ts             # Build-time Content-Security-Policy
public/                          # Icons (generated from icon-source.svg), favicon
```

### Key decisions

- **File access is isolated.** Components never call `showDirectoryPicker` or the permission APIs directly. They go through `lib/filesystem`, which normalises every `DOMException` into a typed `FileAccessError` (`aborted`, `permission-denied`, `not-found`, `not-readable`, …). A cancelled picker is not treated as an error. The scan engine is written against a minimal directory interface that `FileSystemDirectoryHandle` satisfies, so tests use in-memory fakes.
- **The source is read-only.** The Takeout folder picker requests `read` mode only, and nothing in the scan path can write. The test fakes throw on any member other than `kind`, `name`, `values` and `getFile`, and on any attempt to read media bytes.
- **Source and destination are separate.** Start Scan refuses a destination that is the Takeout folder itself or inside it (`isSameEntry` / `resolve`).
- **Folder access requires the File System Access API.** Other browsers get a clear recommendation to use Chrome on macOS.
- **Permissions are explicit.** On startup the remembered handles are only *queried*, never prompted for, because Chrome requires a user gesture. If they need re-approval, the UI shows **Allow access**. *Start Scan* re-requests permission inside the click handler.
- **What is persisted, and where:**
  - **localStorage:** preferences (theme only). They're tiny and read synchronously before first paint, so there is no theme flash.
  - **IndexedDB (v3):** the source and destination `FileSystemDirectoryHandle`s, scan and organisation sessions, chunked scan inventories, and per-file organisation records.
  - **Never persisted:** media or JSON file contents.
- **No overwrites.** The only conflict policies are `keep-both` and `skip-if-identical`; there is no overwrite option. Writes go through `createWritable()`, which commits only on `close()`.
- **No fake data.** Dashboard statistics are `null` until a backup has copied files, and display as "—". Every figure is counted from scanned files or per-file copy records. There are unit tests for this.
- **ZIP input is dormant, not deleted.** The ZIP contracts (`services/zip`) and the tested archive-selection rules were kept. The ZIP picker UI was removed, because the workflow now starts from extracted folders.
- **Service worker update = prompt.** `registerType: 'prompt'` means a new version never silently reloads the page. That matters once long-running processing exists. The precache holds the app shell only; media is never cached.
- **Fonts are self-hosted** (`@fontsource-variable/inter`), so the app makes no Google Fonts requests and works offline. Only the Latin subsets are precached; other scripts fall back to SF Pro.
- **Vendor chunking.** React and react-router, and the UI libraries, are split into their own chunks, so app updates don't invalidate them in the SW cache.

### Design system

Tokens live in `src/styles/tokens.css` and are mapped into Tailwind in `globals.css`.

- **Colour:** neutral zinc surfaces (`background`, `surface`, `surface-sunken`), lines (`border`, `border-strong`), a single accent (`brand`) used for focus, selection and active state, and status tones (`success`, `warning`, `destructive`, each with a `-subtle` fill). Light is the default; dark is fully defined.
- **Typography:** Inter Variable with a semantic scale: `text-display`, `text-title`, `text-heading`, `text-body`, `text-caption`, `text-overline`.
- **Spacing:** Tailwind's 4px scale plus page rhythm tokens: `p-page`, `p-page-sm`, `space-y-section`, `space-y-stack`, `w-sidebar`, `max-w-content`.
- **Radius:** one base `--radius` (10px), with `sm`/`md`/`lg`/`xl` derived from it.
- **Elevation:** `shadow-panel` (hairline) and `shadow-overlay` (popovers, the floating action bar).
- **Variants:** `Badge` adds `muted | brand | success | warning | danger`, and `Alert` adds `info | warning`, on top of shadcn's defaults.

### Browser compatibility

| Capability | Chrome (macOS) | Safari | Firefox | Used for |
|---|---|---|---|---|
| `showDirectoryPicker` + handle permissions | ✅ | ❌ | ❌ | Takeout and destination folders (required) |
| Web Workers | ✅ | ✅ | ✅ | Scanning off the UI thread (required) |
| IndexedDB | ✅ | ✅ | ✅ | Remembered folders, scan results, history |
| Web Locks | ✅ | ✅ | ✅ | Detecting scans cut off by a closed tab (heartbeat fallback) |
| Service worker / install | ✅ | ✅ (Add to Dock) | partial | Offline shell, install |

Settings → *Browser support* shows the live result for the current browser.

## Testing

- **`npm run test`: 201 unit tests in 19 files.** Phase 02 coverage is unchanged (see HANDOFF.md). Phase 03 adds:
  - **Organiser engine** (`services/organiser/engine.test.ts`):
    - folder structure (multiple years, images and videos, Unknown Date, no empty categories);
    - byte-exact copies of small, multi-chunk and 200 MB files with Unicode and emoji names, plus bounded chunk reads and concurrency;
    - never overwriting, including files that appear after planning and case-only differences;
    - skip-if-identical, including numbered copies from an earlier run and planned-around names;
    - a missing or changed source file, truncated and corrupted copies (size versus checksum verification), and failed writes leaving no placeholder;
    - disk full, destination access revoked and source access revoked, with resume afterwards;
    - cancel and resume, closed-tab recovery (both a committed-but-unrecorded copy and an empty placeholder), retrying failed files, and the final check;
    - progress, and a 5,000-file inventory.
  - **Planner and naming** (including the New Year local-time case), the folder-relationship check, and dashboard stats ("no fake data").
  - **Fakes:** the source fake throws on any write, create or unsupported access. The destination fake mimics Chrome's commit-on-close behaviour and can inject faults.
  - **Mutation-checked:** disabling the pre-write existence check, the placeholder cleanup, resume reconciliation or the skip-if-identical lookup each makes specific tests fail.
- **Browser (Chrome on macOS via Playwright, OPFS fixtures, stubbed pickers):**
  - **Organise suite, 31 checks:**
    - the setup table and tree, the confirmation dialog, and the completion counts;
    - every copy SHA-256-identical to its original at the expected path, no JSON or `.DS_Store` copied, and the source unchanged;
    - Dashboard and Activity; re-running with skip-if-identical (all skipped, nothing duplicated);
    - cancelling mid-run, then resuming;
    - closing the tab mid-copy, then resuming (no duplicates);
    - a missing source file, then retry;
    - a destination inside the source being blocked; the 390 px layout.
  - **Phase 02 scan suite:** 33 checks still pass. One run hit a timing race in the *test* (Cancel clicked as the scan finished); two reruns passed.
- **Real-data sample (engine level):**
  - The real scan and organise engines ran in Node on a **sample of a real multi-archive export** (emoji names, `.MP` motion photos, HEIC, `(1)` copies, New Year photos, several years), writing to a scratch folder with commit-on-close semantics, using Thorough verification.
  - `shasum -a 256` independently confirmed every copy was identical. A second run with skip-if-identical skipped every file.
  - Sizes and mtimes of every source file were unchanged.
  - This did **not** go through Chrome's File System Access API, and a full-library copy has **not** been run by the developer.

## Known limitations (Phase 03)

- **Free space isn't checked in advance.** Browsers can't read the free space of a user-chosen folder. Make sure the destination drive has at least the total size shown on the Organise screen. A full disk stops the run, which can be resumed.
- **Possible `.crswap` leftovers.** If the browser crashes mid-file, Chrome may leave a `name.crswap` temporary file in the destination. The app doesn't delete files it can't prove it created; they are safe to delete by hand.
- **Narrow race on names.** The target name is checked immediately before writing, but another program creating the same name in that instant could still collide. `createWritable` would then replace that brand-new file. This is very unlikely during a backup.
- **Skip-if-identical scope.** It compares against the original name and its `(n)` copies only, not against every file in the folder.
- **Locating the source.** Organisation uses the scan's inventory. If files were changed after scanning, those files fail with "changed since it was scanned" (rescan to fix). The selected source must have the same name as the scanned one.
- **No Finder.** "Open destination folder" opens Chrome's folder picker at the backup, because browsers can't open Finder.
- **Dates:** EXIF and video-container dates are still not read (unchanged from Phase 02).

## Roadmap

- **Later (not started):** content-based duplicate detection across the whole library, EXIF/video date refinement, exporting the inventory and copy report.
