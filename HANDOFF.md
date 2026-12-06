# HANDOFF: Google Photos Organizer

> **For the next Claude session:** read this file first, then `README.md`. Together they describe everything built so far. Last updated **2026-12-06**, at the end of the Phase 03 session.

---

## 1. TL;DR

| | |
|---|---|
| **What it is** | A browser-based **PWA** that scans an *extracted* Google Takeout folder and copies it into a year-by-year folder tree (`Google Photos Backup/<year>/Images\|Videos`, plus `Unknown Date/`) on the user's Mac |
| **Current status** | **Phase 03 (organisation: copy + verify + resume) is COMPLETE** and validated: unit tests, Chrome with OPFS fixtures, and the real engine on a real-data sample. **A full-library in-browser copy has NOT been run by the developer**; the user does that by hand (README → Using Phase 03). |
| **Next phase** | **Phase 04**: not defined. Wait for the user's spec, and don't start anything unasked. |
| **Project root** | The folder containing this file (`<project root>`). |
| **Git** | **https://github.com/revanth4033/Google-Photos-Organizer** (remote `origin`, branch `main`). The history starts at a single clean root commit (`0b88f90`, Phases 01–03); the repo was recreated on 2026-12-06 (see §10). Commit and push only when the user asks; for new work, branch off `main`. **Never force-push or rewrite history unless the user asks.** |
| **User's real data** | Kept **outside the repository**, in a local folder. A top-level `*Takeout*` folder is git-ignored as a safety net. Never copy real files into fixtures: sidecars contain private Google Photos URLs, and filenames are personal. Expected real-library totals live in the local assistant memory, never in the repo. |
| **Target platform** | Google Chrome on macOS (Chrome 158 was used for testing). Node 22.23.1. |

## 2. Hard rules from the user (do not break these)

1. **It is a PWA, NOT a desktop app.** Never use Electron, Tauri, or any desktop framework. The user's original request was for Electron, but they interrupted it and replaced it with the PWA spec. Do not go back to it.
2. **No backend server of any kind.**
3. **Everything stays local.** Never upload photos, videos or metadata. The build adds a CSP with `connect-src 'self'`, so the browser itself blocks requests to other hosts. Keep it that way.
4. **Strict phase scope.** Never implement work from a later phase early. Phase 01 explicitly said "Do not start Phase 02", so the next phase begins only when the user asks for it.
5. **Honest validation.** "Do not claim functionality has been tested if it has not actually been tested." Always state clearly what was and wasn't verified.
6. **No fake data.** Dashboard stats show "—" (null) until a scan completes, and a unit test enforces this. Every figure comes from scanned files.
7. Each phase ends with a **final report** in the sections the user's spec asks for.
8. **The source folder is read-only.** Never modify, move, rename or delete anything in it. The input is an **extracted folder**, not ZIPs: the user deleted the ZIPs.
9. **The destination is never overwritten or cleaned up.** Copy, never move. Use the ` (n)` suffix on collisions. Never delete destination content (the engine only removes an empty placeholder it created in the same attempt).
10. **The year is the scan's resolved local year** (`ScannedMedia.date.year`, Mac time zone). The user confirmed this as **final**. Never re-derive it from timestamps, Google's folders or mtimes.
11. **Prioritise safety over speed.** Don't run a full copy of the user's real library automatically during development; validate with fixtures and small samples.
12. **No personal details in the repo.** Never put the user's real file names, folder names, local paths, location or time-zone hints, or real library figures (counts, sizes) into docs, code comments, tests or commit messages. Use invented examples of the same shape. The GitHub username in the repo URL is fine; the user approved it. Real totals for checking the user's runs live only in local assistant memory.

---

## 3. Phase history

### Phase 01: PWA Foundation ✅ done

The spec asked for the following, and all of it was delivered:

- **Stack:** React + TypeScript + Vite + Tailwind + shadcn/ui + Lucide + Zustand + IndexedDB + vite-plugin-pwa, with the File System Access API and a compatibility layer.
- **Pages:**
  - **Dashboard:** placeholder stats with no fake data, a "Start New Backup" button, a getting-started panel and an output-structure preview.
  - **New Backup:**
    - Select multiple ZIPs, each shown with its size, with remove and clear-all options.
    - Pick a destination folder.
    - **Continue to Scan** runs a pre-flight check, then shows a "Ready to scan" screen. That screen is a deliberate stopping point: Phase 02 does the scanning.
  - **Activity:** empty state, plus a session list component for later.
  - **Settings:** General (theme), Organisation (placeholders), Privacy, Browser support (live capability check) and About.
- **Platform pieces:** a design system, a PWA manifest, a service worker, an offline shell, an install button and an update banner.
- **Validation:** typecheck, lint, unit tests, build and Chrome testing.

### Phase 02: Extracted-folder scanning and inventory ✅ done

The user changed the input from ZIPs to **extracted folders** (ZIPs were deleted).

- **Input:**
  - **Select Google Takeout Folder** opens a read-only directory picker (id `takeout-source`, `startIn: downloads`) on the parent folder. The scan recurses through every sub-folder.
  - The destination is a separate selection. Start Scan blocks a destination that is the same folder as the source or inside it.
- **Engine** (`services/scan/scanner.ts`):
  - Runs in a Web Worker (`scan.worker.ts` + `scan-client.ts`).
  - Makes one incremental walk (`lib/filesystem/source-walker.ts`) and handles files in batches of 64.
  - Media files are only stat'ed; their bytes are never read. JSON files are read and parsed during the walk.
  - Per-file errors are recorded and the scan continues. 20 consecutive permission errors are treated as lost access.
  - Supports cancellation via AbortSignal and sends throttled progress.
- **Matching** is by *library path* (the part after each `Google Photos/` folder), because sidecars are often in a different archive from their media (in real multi-part exports, often the majority).
  - It runs ranked passes: exact → case-insensitive → base without the `(n)` counter → JSON `title` → unique truncated prefix.
  - Names are normalised to NFC.
  - Related files (edited copies, `.MP` motion photos, `MVIMG`/live-photo videos) borrow their original's `photoTakenTime`.
- **Dates:** sidecar `photoTakenTime` (high) → companion (medium) → filename (medium) → `creationTime`, the upload time (low) → unknown.
  - Folder names and file mtimes are never used.
  - Years use the **local time zone**. This is deliberate: photos taken just after midnight on 1 January in a time zone ahead of UTC sit in Google's UTC-based previous-year folder, while local time matches their filenames and when they were really taken.
  - Every candidate is stored, so Phase 03 can re-resolve.
- **Persistence:**
  - IndexedDB v2: `handles` now has `source` too; `sessions` stores `ScanSession` (kind `'scan'`); there is a new `scan-results` store holding chunks of 2,000.
  - Results are kept for the 5 most recent scans.
  - Interrupted scans are detected via **Web Locks** (`gpo-scan:<id>`), with a heartbeat as the fallback.
- **UI:**
  - New Backup steps are `select-sources` → `scanning` → `scan-results`.
  - Results include library stats, a year table, metadata stats, and expandable findings lists capped at 200 rows.
  - Dashboard stats came from the latest completed scan (superseded in Phase 03: they now come from backups).
  - Activity lists scans with a **View results** button.
- **ZIP:**
  - The ZIP picker UI was removed.
  - `services/zip` (contracts plus the tested `archive-selection.ts`, moved there) and `lib/filesystem/archive-check.ts` and `archive-pickers.ts` were kept as **dormant** code.

### Phase 03: Organisation ✅ done

- **Flow:** Select → Scan → Review → **Organise** (`organise-setup`) → copying (`organising`) → **Complete** (`organise-complete`). **Continue to Organise** is on the scan results.
- **Plan** (`services/organiser/plan.ts`):
  - Folder = `Google Photos Backup/<getYearFolder(date.year)>/<Images|Videos>`. `getYearFolder` now takes the YEAR; the old UTC-timestamp version was removed.
  - The name is preserved, with ` (n)` added on collision (case- and NFC-insensitive, like APFS).
  - Order is deterministic: year, kind, path. Note `Takeout 2/…` sorts before `Takeout/…`.
  - The plan is stored (`organise-items`) before copying.
- **Engine** (`services/organiser/engine.ts`, run in `organise.worker.ts`):
  - 8 MB chunks via `copyChunked` (`lib/filesystem/organise-io.ts`), `createWritable` commit-on-close, concurrency 3.
  - Per-item persistence: `pending → copying → verified | skipped | failed`.
  - The name is re-checked before writing. Skip-if-identical compares SHA-256 against the original name and its `(n)` copies.
  - Verification: `size` (default) or `checksum` (chunked SHA-256 list digest using WebCrypto). A final check stats every verified file.
  - Losing source or destination permission, or `no-space`, means **stop** (resumable; the item stays `copying`). Per-file errors mean `failed`. 10 consecutive destination failures also stop the run.
  - Only the engine's own **empty** placeholder is ever removed.
- **Resume reconciliation** for items in `copying`: a committed file of the right size is verified, not recopied; a 0-byte placeholder is reused; anything else gets a new free name.
- **Sessions:** `OrganiseSession` (kind `organise`) stores both handles, `verification`, `conflictPolicy`, `counts`, copied `years`, and `stopReason`. Statuses: running, completed, completed-with-errors, cancelled, stopped, interrupted. Web Lock `gpo-organise:<id>`; at startup `recoverInterruptedOrganise()` marks orphaned runs `interrupted`.
- **UI:**
  - **Organise screen:** source and destination panels with a tree, a destination check (existing `Google Photos Backup`, existing files, names taken), the year table, verification and conflict options, and an AlertDialog confirmation.
  - **Progress:** a determinate bar by bytes; copied / skipped / failed / to do; the current file and folder; ETA only after 3 s and 1% done; Cancel; a beforeunload guard.
  - **Complete:** an honest heading per status, Resume / Retry failed, Open destination folder (`showDirectoryPicker({startIn})`, since browsers can't open Finder), View details, Return to Dashboard.
  - **New Backup:** shows an "Your last backup didn't finish" notice.
  - **Activity:** separate Backups and Scans sections.
  - **Dashboard:** six stats from the latest run that copied files; before any backup they show "—" plus a "Latest scan: …" note.

### Later

Not started: content-based duplicate detection across the library, EXIF/video date refinement, exporting the inventory and copy report.

---

## 4. How to run

```bash
cd "<project root>"
npm install            # node_modules already present
npm run dev            # http://localhost:5173: hot reload, service worker OFF (VITE_PWA_DEV=true turns it on)
npm run build && npm run preview   # http://localhost:4173: production build with SW, install and offline
npm run validate       # typecheck → lint → test → build (all must pass)
```

- When the session ended, a background `vite preview` server was running on **port 4173**. It may still be running. Both ports use `strictPort`, so if a port is busy, stop the old process (`lsof -i :4173`) instead of letting Vite choose another port.
- `localhost` counts as a secure context, so the File System Access API and the service worker work without HTTPS.

### Last validation results (all passing)

- `tsc -b`: clean.
- ESLint (`strictTypeChecked`): clean.
- Vitest: **201/201 passing** across 19 test files.
- Build: OK. The precache has **24 entries, about 846 KiB** (it includes `scan.worker-*.js` at about 18 KB and `organise.worker-*.js` at about 17 KB), with no chunk over 500 KB.

---

## 5. Tech stack and version gotchas (important!)

| Package | Version | Gotcha |
|---|---|---|
| TypeScript | **~6.0.3 (pinned)** | TS 7 breaks typescript-eslint, so **do not upgrade**. In TS 6, `types` defaults to `[]`, so the needed types are listed explicitly in `tsconfig.app.json`. `baseUrl` is deprecated: use `paths` only. |
| Vite | 8.4 (Rolldown) | Chunking uses `build.rolldownOptions.output.codeSplitting` groups (`react`, `ui`), not `manualChunks`. Import `src/pwa/manifest.ts` **with the `.ts` extension** in `vite.config.ts`. |
| React / react-dom | 19.3 | |
| react-router | 8.5, data mode | Uses `createBrowserRouter`, with `RouterProvider` imported from `react-router/dom`. |
| Tailwind | 4.3, CSS-first | There is no `tailwind.config.js`. Theme tokens live in `@theme inline` in `src/styles/globals.css`. |
| shadcn/ui | new-york style, `radix-ui` package | **Warning:** the shadcn CLI once installed an unrelated npm package called `cn` and `next-themes`, and rewrote imports to `from "cn"`. After any `npx shadcn add`, check the imports: they must use `@/lib/utils`. Don't install `next-themes`; the app has its own `ThemeProvider`. |
| Zustand | 5, with persist | Preferences are stored in localStorage under the key `gpo:preferences`. |
| idb | 8 | |
| vite-plugin-pwa | 2.0, generateSW | `registerType: 'prompt'`, `injectRegister: false`. Registration goes through `useRegisterSW` in `PwaProvider`. |
| ESLint | 10 + typescript-eslint `strictTypeChecked` | `no-confusing-void-expression` uses `ignoreArrowShorthand`. react-refresh is off for `components/ui`. |
| Vitest | 5.1 | |
| Web Worker | Vite `new Worker(new URL('./scan.worker.ts', import.meta.url), {type:'module'})` | The app tsconfig uses the DOM lib, so the worker declares a minimal `ScanWorkerScope` instead of `/// <reference lib="webworker" />` (that conflicts with DOM). Worker code must not import `window`-dependent modules: import `lib/filesystem/errors` and `source-walker` directly, not the `lib/filesystem` index. |
| sonner | toasts | The Toaster sits at the bottom-right with offset `{bottom: 96, right: 24}` so it clears the floating Continue bar. |

---

## 6. Architecture map

(Phase 01 layout unchanged except as noted; see README → Architecture.)

```
src/
├── services/
│   ├── media/registry.ts(.test)          extension registry; classifyFileName → image|video|json|ignored|unsupported
│   ├── metadata/
│   │   ├── sidecar-names.ts(.test)       parseSidecarName → base, (n) counter, marker, ranked candidates
│   │   ├── sidecar-content.ts(.test)     parseTakeoutJson → kind + title/photoTakenTime/creationTime
│   │   ├── sidecar-matcher.ts(.test)     matchSidecars (ranked passes, one sidecar per media)
│   │   ├── companions.ts                 edited / motion-photo / live-photo companions
│   │   ├── filename-date.ts              parseFilenameDate (local wall-clock time)
│   │   ├── date-resolution.ts            DATE_SOURCE_PRIORITY, collectDateCandidates, resolveCaptureDate
│   │   └── dates.test.ts                 tests for the three modules above
│   ├── scan/
│   │   ├── scanner.ts(.test)             scanTakeoutFolder(root, {signal, onProgress}) → ScanResult
│   │   ├── library-path.ts(.test)        locateInLibrary, folderYearHint (+ duplicates tests)
│   │   ├── duplicates.ts, inventory.ts   findDuplicateNames, summariseYears, summariseInventory
│   │   ├── protocol.ts, scan.worker.ts, scan-client.ts   worker messages, worker, startScanInWorker
│   │   └── testing/fake-fs.ts            STRICT in-memory handles (throw on write APIs and on media reads)
│   └── zip/                              DORMANT (contracts + archive-selection(.test))
├── services/organiser/
│   ├── layout.ts(.test)                  getYearFolder(YEAR), getTargetFolderSegments, BACKUP_ROOT_FOLDER
│   ├── naming.ts                         nameKey (NFC+lower), withCounter → "name (n).ext", firstFreeName
│   ├── plan.ts(.test)                    planOrganisation, plannedFolders, folderKey, ExistingNames
│   ├── summary.ts                        countItems (only `verified` counts as copied), summariseItemYears
│   ├── engine.ts(.test)                  runOrganisation (see Phase 03 above)
│   ├── protocol.ts, organise.worker.ts, organise-client.ts
│   └── testing/fake-copy-fs.ts           strict read-only source fake + commit-on-close destination fake with faults
├── lib/filesystem/organise-io.ts         SourceResolver, DestinationFolders, copyChunked, checksumChunked, ChunkedHasher, listFolderNames
├── lib/filesystem/directory.ts(.test)    + getFolderRelationship (same / dest-inside-source / source-inside-output), showFolderInPicker
├── lib/locks.ts                          holdLock / heldLockNames (Web Locks), shared by scans and organisation
├── lib/storage/organise-item-repository  saveAll (1000-item batches), save, list
├── stores/organise-store.ts              running run (progress), preview, viewed run
├── features/backup/components/           OrganiseSetupView, OrganiseProgressView, OrganiseCompleteView,
│                                         shared YearTable, Findings (Finding/FindingsList/Muted), Stat
├── features/backup/lib/organise-actions  preview, startOrganising, resumeOrganising, cancel, recoverInterruptedOrganise,
│                                         openOrganiseDetails, browseBackupFolder
├── components/ui/alert-dialog.tsx        hand-written shadcn-style AlertDialog on `radix-ui` (NOT via the shadcn CLI)
├── lib/filesystem/source-walker.ts(.test)   walkDirectory (explicit stack, skips __MACOSX etc.)
├── lib/filesystem/directory.ts           + pickSourceDirectory (read), getFolderRelationship
├── lib/storage/                          database v2, handle repos (source/destination), session repo (put/get),
│                                         scan-result-repository(.test) (split/join chunks)
├── stores/                               backup-draft-store (source, destination, step), scan-store (running scan,
│                                         shown result, failure), session-store (+upsert, selectLatestCompletedScan)
├── features/backup/
│   ├── NewBackupPage.tsx                 step switch: selection | ScanProgressView | ScanResultsView
│   ├── components/                       SourceSelection, DestinationSelection, ContinueBar (Start Scan),
│   │                                     ScanProgressView, ScanResultsView, ScanFindings, ScanStatusNotices, …
│   ├── hooks/use-start-scan.ts
│   └── lib/                              source-actions, destination-actions, scan-actions(.test), scan-labels
├── features/dashboard/lib/library-stats  stats from latest completed ScanSession
├── features/activity/components/SessionList   scan sessions + View results
└── types/                                scan.ts (ScannedMedia, ScannedJson, ScanSummary, ScanSession, …),
                                          source.ts, media.ts (DateSource, DateResolution), backup.ts (WorkflowStep, Session)
```

### Key design decisions (keep them consistent)

- **File access is isolated** in `lib/filesystem`. Every `DOMException` is normalised into a typed `FileAccessError` (`aborted`, `permission-denied`, `not-found`, …). A cancelled picker is not treated as an error.
- **The source is a read-only directory picker; the destination is readwrite.** (The Phase 01 ZIP `showOpenFilePicker`/`<input>` path is dormant.)
- **Both folders require the File System Access API.** There is no fallback, and unsupported browsers see a "use Chrome on macOS" notice.
- **Permissions:**
  - The source picker requests `read`; the destination picker requests `readwrite`.
  - On startup the stored handles are only *queried* (`queryPermission`), because asking requires a user gesture. If it needs re-approval, the UI shows **Allow access**.
  - *Start Scan* re-requests permission inside the click handler.
- **Persistence:**
  - **localStorage:** theme preference only.
  - **IndexedDB:** the source and destination handles, scan sessions, and chunked scan inventories.
  - **Never persisted:** media or JSON contents.
- **Pre-flight on Start Scan** (`scan-actions.ts`): it requests source read and destination readwrite permission inside the click, if needed. It then checks the folder relationship (same, or destination inside source → blocked), creates the session, takes the Web Lock, and starts the worker.
- **Forget destination** waits for the IndexedDB delete (`tx.done`) to finish *before* updating the UI. This fixes a bug where the handle came back after a fast reload.
- **Service worker:**
  - `registerType: 'prompt'`, so a new version is never reloaded silently (important once long-running processing exists).
  - The precache holds the app shell only, never media.
  - `navigateFallback: 'index.html'` and `cleanupOutdatedCaches` are on; `skipWaiting` is false.
  - An hourly update check runs, guarded by `updateTimer`.
  - `globIgnores` excludes the non-Latin Inter subsets and `icon-source.svg`.
- **Fonts** are self-hosted (`@fontsource-variable/inter`). There are no Google Fonts requests, and they work offline.
- **CSP** is applied at build time only (dev has none):

  ```
  default-src 'self'; script-src 'self' <sha256 hashes>; style-src 'self' 'unsafe-inline';
  img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; worker-src 'self';
  manifest-src 'self'; object-src 'none'; base-uri 'self'; form-action 'none'
  ```

  If you change the inline script in `index.html`, the hash is regenerated automatically. Phase 02 Web Workers are allowed by `worker-src 'self'`.

### Design system (summary; full details in README)

- **Colour:** neutral zinc surfaces (`background`, `surface`, `surface-sunken`), lines (`border`, `border-strong`), a single `brand` accent, and status tones (`success`, `warning`, `destructive`, each with `-subtle`). Light is the default, and dark is fully defined.
- **Type scale:** `text-display` (1.625rem), `text-title`, `text-heading`, `text-body`, `text-caption`, `text-overline`. The font is Inter Variable.
- **Spacing tokens:** `p-page`, `p-page-sm`, `space-y-section`, `space-y-stack`, `w-sidebar`, `max-w-content`. Radius is based on a 10px `--radius`. Shadows are `shadow-panel` and `shadow-overlay`.
- **UI conventions established:**
  - The Continue bar is a **floating rounded bar** (sticky `bottom-4`, with its button set to `ml-auto`).
  - The dashboard stats grid uses gap-px hairlines.
  - PageHeader wraps on narrow widths.
  - AppMark has a `dark:ring` so it stays visible in dark mode.
  - Archive counts read as "2 archives".

---

## 7. Problems hit and how they were fixed (don't repeat them)

| Problem | Fix |
|---|---|
| TS 7 incompatible with typescript-eslint | Pinned `typescript ~6.0.3` |
| shadcn CLI installed the bogus `cn` package and `next-themes` | Uninstalled both, rewrote imports to `@/lib/utils`, rewrote `sonner.tsx` to use `useResolvedTheme` |
| Lint errors | Ran `--fix` for type imports, relaxed `no-confusing-void-expression` (arrow shorthand), removed a needless `window` cast, and turned a test fake class into a function |
| Vite warning about the native config import | Imported the manifest with an explicit `.ts` extension |
| Bundle over 500 KB | Rolldown `codeSplitting` groups |
| Non-Latin font files precached | Workbox `globIgnores` |
| Duplicate precache entries | Removed `includeAssets` and ignored `icon-source.svg` |
| `window-controls-overlay` in the manifest | Removed (plain `standalone`) |
| Forgetting the destination didn't survive a fast reload | Await `tx.done` before updating state |
| Stale error toast remained after a successful Continue | Call `toast.dismiss()` before the step change |
| Toasts overlapped the Continue bar | Gave the Toaster a bottom offset of 96 |
| Header squeezed at tablet width | PageHeader now flex-wraps; the title has `min-w-[min(100%,24rem)] flex-1` |
| Takeout example filename broke mid-name | Used `nowrap` and a shorter example |
| Icon invisible in dark mode | `dark:ring` on AppMark |
| Chrome-extension browser tools pointed at **Windows machines that can't reach this Mac's localhost** | Test with **playwright-core driving the local `/Applications/Google Chrome.app`** instead |
| (P02) `/// <reference lib="webworker" />` clashes with the DOM lib | Minimal `ScanWorkerScope` interface in `scan.worker.ts` |
| (P02) Recursive `type FakeTree = Record<…FakeTree>` → TS2456 | Use an interface with an index signature |
| (P02) Heartbeat-only interrupt detection missed a quick close-and-reopen (under 15 s) | A Web Lock held per running scan; no lock at startup → interrupted |
| (P02) Folder rows/results header squeezed at 390 px (the folder name showed as "G…") | `min-w-[min(100%-Xrem,16rem)]` on the text column so the buttons wrap below (also applied to the Phase 01 destination row) |
| (P02) The user's local Takeout folder in the project root was not git-ignored (only `*.zip`) | `.gitignore` ignores any top-level `*Takeout*` folder |
| (P03) `erasableSyntaxOnly`: constructor parameter properties are not allowed | Declare fields explicitly |
| (P03) TS narrowed `let stop = null` to `null` (assigned in closures) | `let stop = null as X \| null` |
| (P03) **Skip-if-identical never fired in the real flow**, because the plan had already renamed taken names (found by the browser e2e, not the unit tests) | Compare against the original name and its `(n)` copies regardless of the planned name; added regression tests |
| (P03) The 5-step progress list overflowed at 390 px | `max-w-full` on PageHeader actions and a wrapping step list |
| (P03) The Phase 02 e2e scan-cancel step can race (the scan finishes before Cancel is clicked) | A test-timing flake only; rerun |

---

## 8. Verification status (be honest about this)

**Phase 03, verified:**

- **Unit tests:** 201 passing. Engine safety behaviours are mutation-checked (see README → Testing).
- **Chrome 158 via Playwright** (OPFS fixtures, stubbed pickers, a `timezoneId` ahead of UTC): **31 organise checks** and **33 scan checks**, all passing. They cover:
  - byte-identical copies, correct layout, no JSON or system files copied, the source unchanged;
  - a re-run with skip-if-identical, cancel/resume, closing the tab then resume, a missing file then retry;
  - destination-inside-source blocked; 390 px layout.
- **Real data (engine level, Node adapters):** a sample of the real export was copied with checksum verification.
  - Every copy is SHA-256-identical to its original (checked independently with `shasum`).
  - New Year photos went into the following year's folder (local time); the `.MP` and emoji files were fine.
  - A second run with skip-if-identical skipped every file.
  - Sizes and mtimes of every source file were unchanged.
  - The scratch copies were deleted afterwards.

**NOT verified, so don't claim it:**

- **A full-library organisation, and any organisation through Chrome's real File System Access API on the user's disk.** The user runs it by hand. Speed in the browser is unmeasured.
- The real native pickers, real permission revocation, a real disk-full condition, and real `.crswap` behaviour after a crash. All were tested only with fakes or OPFS.
- Install as an app, the SW update banner, other browsers (unchanged from earlier phases).

**Scripts** (session scratchpad, may be deleted): `…/becd4aec-…/scratchpad/e2e/{scan-flow,organise-flow}.mjs` and `…/scratchpad/real/{real-export,organise-sample}.test.ts` (run with `npx vitest run --config …/real/vitest.config.mjs`). Recreating them:

- Install `playwright-core` in a scratch folder.
- Stub `showDirectoryPicker` by `options.id`: `takeout-source`, `backup-destination`, and `browse-backup`, which should throw AbortError.
- Use OPFS for both folders; use CDP CPU throttling plus a 300 MB file to catch cancels and reloads mid-copy.
- **The route is `/backup/new`.**

## 9. Suggested first steps for the new session

1. Read this file and `README.md`. Run `npm run validate`.
2. Ask whether the user ran the real full-library organisation and what the Complete screen reported (copied, skipped and failed counts, plus any `.crswap` leftovers). Compare it with the scan's own totals; the expected real-library baseline is in the local assistant memory, not in this file.
3. **Wait for the user's next spec.** Don't start new features unasked.
4. Keep the rules in §2, especially: never touch the source, never overwrite or clean the destination, and use the scan's local year.
5. Update `README.md` and this file at the end of each phase. Commit and push only when the user asks. The repo is on GitHub (see §1 and §10); use a feature branch for new work.

There is also a persistent memory note: `~/.claude/projects/<project-id>/memory/` (local to the developer's machine, not in the repo).

---

## 10. Repository and change log

**Repository:** https://github.com/revanth4033/Google-Photos-Organizer (`origin`, branch `main`).

**Never committed** (see `.gitignore`):
- any top-level `*Takeout*` folder (the user's private export, normally kept outside the project);
- `*.zip`, `node_modules/`, `dist/`, `dev-dist/`, `.env*`.

The private data was confirmed absent before the first push. Test fixtures are synthetic. Playwright and real-data scripts live only in the session scratchpad, never in the repo.

**What has changed so far (all contained in root commit `0b88f90`, 2026-12-06):**

| Phase | Summary |
|---|---|
| 01 · Foundation | React 19 + TS 6 + Vite 8 PWA, design system, Dashboard / New Backup / Activity / Settings, File System Access layer, IndexedDB, service worker + install, CSP. Originally ZIP-based selection. |
| 02 · Scanning | The input became an **extracted Takeout folder** (ZIP UI removed, ZIP contracts kept as dormant code). Read-only worker scan, media registry, sidecar matching across archives (library paths), related files (motion, live, edited), date resolution (Mac local year), duplicates by name, findings, scan sessions and inventory in IndexedDB v2, interrupted-scan detection via Web Locks. |
| 03 · Organisation | Copies into `Google Photos Backup/<year>/<Images\|Videos>/` from the stored inventory. Chunked commit-on-close copies in a worker, no overwrites (` (n)` names), optional skip-if-identical (SHA-256), size or checksum verification plus a final check, per-file records (IndexedDB v3 `organise-items`), stop / cancel / resume / retry, closed-tab recovery. Organise, progress and complete screens; Dashboard shows backups; Activity splits Backups and Scans. |
| Session housekeeping | `.gitignore` excludes local Takeout folders. Personal names, paths and library figures were removed from all docs, code comments and test fixtures (replaced with invented examples). README and HANDOFF updated per phase. Pushed to GitHub. |

**Validation at the time of the push:**
- `npm run validate` passes: 201 tests in 19 files, plus typecheck, lint and build.
- Browser e2e (in the scratchpad, not the repo): 31 organise checks and 33 scan checks pass.

**Still for the user to do:** run the real full-library organisation in Chrome (README → Using Phase 03 and the Phase 03 report steps).

**Repository history (2026-12-06):**
1. First pushed as a single commit. Later commits replaced personal names, paths and library figures with invented examples (rule 12).
2. The older commits still contained those details, so history was rewritten into one clean root commit and force-pushed.
3. GitHub still served the old commits by their direct links, so the user deleted and recreated the repository (same URL), and the clean commit `0b88f90` was pushed again.
4. Verified afterwards: the old commit links return 404, `main` = `0b88f90`, and the local reflog was pruned.
5. Commits after that one (such as this HANDOFF update) are normal commits on `main`.

