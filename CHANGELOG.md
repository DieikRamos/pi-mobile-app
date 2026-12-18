# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and versioning follows
[Semantic Versioning](https://semver.org/).

## [0.11.3] - 2026-12-18

### Fixed
- **Excessive notifications**: dedupe finish notifications by `seq` across
  live WebSocket events and reconnect catch-up, advance notification cursors
  monotonically, replace a repeated toast for the same session instead of
  stacking it, share a session-keyed Android notification ID between the
  foreground plugin and background watcher (skipping duplicate notification
  IDs), collapse each session to one tray notification, and clear tray/badge
  notifications when the app returns to the foreground. Added
  `notificationEpoch` to `hello` so hub restarts reset notification dedupe.

### Changed
- Version **0.11.3** (`versionCode 22` / `versionName "0.11.3"`); PWA shell
  cache bumped to `pi-mobile-v8`; rebuilt `web/dist` and the Android APK.

## [0.11.2] - 2026-12-18

### Fixed
- **Android adaptive launcher icon sizing**: scaled and centered the
  foreground glyph inside Android's 66dp safe zone (`0.7×`) so One UI / stock
  launchers no longer render the Pi glyph almost edge-to-edge on the tile.
  `npm run test:native` now checks the drawn foreground bounds and centering
  (7 → 8 checks).

### Changed
- **Organization move to `offclocklabs`**: repository links, package metadata,
  release/APK URLs, documentation commands and tests now point to
  `github.com/offclocklabs/pi-mobile-app`. Pi Mobile is maintained under the
  [offclocklabs](https://github.com/offclocklabs) organization, with
  [Dieik Ramos](https://github.com/DieikRamos) clearly credited as the project
  creator in the README and web README.
- Version **0.11.2** (`versionCode 21` / `versionName "0.11.2"`); PWA shell
  cache bumped to `pi-mobile-v7`; rebuilt `web/dist` and the Android APK.

### Added
- **Private-by-design commercial video in the README**: updated the 32-second
  vertical commercial (`Pi-Mobile-EN-OffclockLabs.mp4`) to reference the
  `offclocklabs` organization and embedded it in the **Watch the commercial**
  section of `README.md` and `web/README.md`. The clip was re-encoded to
  6.7 MB (1080×1920, H.264/AAC, with sound) to fit GitHub's 10 MB video
  attachment limit, uploaded to GitHub user attachments, and embedded as a
  bare `user-attachments` URL inside a centered 380 px table cell so GitHub
  renders its native inline player centered (GitHub starts it muted; unmute
  in the player for sound). A compressed copy stays versioned at
  `docs/media/Pi-Mobile-EN-OffclockLabs.mp4` as a direct fallback link.
- **README privacy emphasis**: tagline, introduction and `web/README.md` now
  state **"Private by design — nothing goes to the cloud"** — sessions,
  transcripts, uploads and approvals stay on the user's computer and traffic
  runs only over a trusted LAN or a private VPN (such as Tailscale); no cloud
  relay, no cloud uploads and no telemetry. The commercial caption repeats the
  same privacy message alongside the video.

## [0.11.1] - 2026-12-18

### Changed
- **Per-file attachment limit raised to 20 MB** (from 10 MB) and total
  attachment limit raised to 22 MB per message. The hub now accepts up to
  20 MB per file (28 MiB base64 cap) and 30 MiB of base64 data per prompt;
  client validation, error messages and documentation match the new limits.
- **Visual test coverage**: `npm run test:visual` grew from 92 to 93 checks,
  adding an end-to-end upload of a 10.5 MB binary file to prove files above the
  old 10 MB limit are accepted up to 20 MB and saved with exact bytes.
- **PWA shell cache** bumped to `pi-mobile-v6`.
- Version **0.11.1** (`versionCode 20` / `versionName "0.11.1"`); rebuilt
  `web/dist` and the Android debug APK.

## [0.11.0] - 2026-12-18

### Added
- **Attach any file type**: the composer **Attach** button, drag-and-drop and
  clipboard paste now accept every file type, not only images. PNG/JPEG/WebP/GIF
  images keep the inline resize/compression pipeline for vision; all other files
  (PDF, text, code, Markdown, JSON, CSV, docs, archives, binaries, SVG/HEIC, …)
  are uploaded to the hub and saved byte-for-byte (mode `0600`) under
  `STATE_DIR/uploads/<sessionId>/<batch>/`.
- **Attachment chips**: non-image files render as removable chips with a file
  icon, filename and formatted size (images keep thumbnails); drag/drop, paste
  and send-error restoration preserve all attachment kinds. Limits: up to 4
  attachments per message (images + files combined), 10 MB per non-image file,
  18 MB total per message.
- **Hub file uploads (additive protocol)**: `cmd prompt` accepts a new optional
  `files: [{name, mimeType, data}]` base64 array (max 8 files, 10 MB per file,
  24 MiB total base64). The hub validates and sanitizes names, writes bytes to
  `STATE_DIR/uploads/`, strips `files`, and appends an `Attached files saved on
  the computer:` list with name, MIME type, size and absolute path to the prompt
  text before forwarding to the terminal extension or a hub-managed
  `pi --mode rpc` process. The extension/RPC prompt contract is unchanged.
- **New screenshot and tour**: `docs/screens/54-file-attachment.png`; the
  animated tour GIF now has 44 frames.

### Changed
- **Visual test coverage**: `npm run test:visual` grew from 89 to 92 checks,
  adding the non-image file chip, the hub file upload (binary bytes verified on
  disk and path included in the prompt) and the sent-file user bubble/strip
  clearing. `README.md`, `web/README.md`, `CONTRIBUTING.md` and `AGENTS.md`
  document the flows, limits, protocol field, uploads directory and counts.
- **PWA shell cache** bumped to `pi-mobile-v5`.
- **Test isolation**: the CLI, e2e and browser suites now clear an inherited
  `PI_MOBILE_MANAGED=1` when spawning their child `pi`, so they still exercise
  extension attachment when launched from inside a hub-managed Pi Mobile session.
- Version **0.11.0** (`versionCode 19` / `versionName "0.11.0"`); rebuilt
  `web/dist` and the Android debug APK.

## [0.10.0] - 2026-12-18

### Added
- **Selected-text quote and inline reply**: selecting text inside a chat
  message opens a floating **Reply** / **Quote** action toolbar anchored above
  the selection. Selections are scoped to one message and work with desktop
  drag selection and mobile selection handles; selecting in the composer or
  interactive controls is ignored.
- **Reply inline**: **Reply** opens an inline reply block directly under the
  selected message with the quoted excerpt, a focused auto-growing text area,
  **Cancel**, **Send reply**, inline error handling and keyboard support (Enter
  sends on desktop, Shift+Enter adds a newline, Escape cancels). Sending closes
  the block and posts the excerpt as a Markdown blockquote followed by the
  reply, rendered in the user bubble.
- **Quote in prompt**: **Quote** attaches the selected excerpt to a quote block
  inside the composer above the input, focuses the prompt, keeps images and
  `/`/`@` controls available, and clears after a successful send. The quote
  block has a label showing the source (`Quoted Pi` / `Quoted You`), a scrollable
  preview and a Remove quote action; sending while the agent is running steers
  with the quote included.
- **New screenshots and tour**: `docs/screens/51-selection-toolbar.png`,
  `52-quote-prompt.png` and `53-inline-reply.png`; the animated tour GIF now has
  43 frames with selected-text actions, quoting in the prompt and inline reply.

### Changed
- **Visual test coverage**: `npm run test:visual` grew from 82 to 89 checks,
  covering selection toolbar actions, composer quote block focus and content,
  quoted prompt payload and rendered blockquote in chat, inline reply opening
  and sending, and Escape dismissal/selection clearing. `README.md`,
  `web/README.md`, `CONTRIBUTING.md` and `AGENTS.md` document the flows,
  screenshots and counts.
- **Client-side only**: no hub protocol changes; quoted text is sent as a
  standard Markdown blockquote (`> excerpt` + blank line + reply) through the
  existing `prompt` command and rendered by the existing markdown blockquote
  style.
- **PWA shell cache** bumped to `pi-mobile-v4`.
- Version **0.10.0** (`versionCode 18` / `versionName "0.10.0"`); rebuilt
  `web/dist` and the Android debug APK.

### Fixed
- Selection toolbar positioning now uses the whole selection bounds so it sits
  above the selected text instead of covering the first line.
- **Jump to latest** is hidden while an inline reply block is open so it cannot
  overlap the reply controls.

## [0.9.0] - 2026-12-18

### Added
- **Archived sessions**: archive live or saved sessions from the workspace,
  drawer or saved-session sheet without stopping the live process or deleting
  the transcript. Archived sessions disappear from active/workspace lists and
  the `/resume` picker, appear in a dedicated **Archived sessions** sheet with
  live/saved groups, and can be restored individually. Pinning an archived
  session restores it automatically. Archive keys are persisted in
  `STATE_DIR/prefs.json` (additive `set_archived` message, shared prefs in
  `hello`/`prefs_updated`/`prefs_result`).
- **Visible projects**: a **Visible projects** sheet beside the workspace
  project selector toggles which project folders appear in the workspace,
  drawer, filter options and saved groups. Hidden projects stay on the hub with
  sessions running, show a `Hidden` state and session count, and can be restored
  individually or with **Show all projects**. Persisted through additive
  `set_project_hidden` and `prefs.hiddenProjects`; the header button shows the
  hidden-folder count.
- **Drawer grouping**: the sessions drawer/sidebar (also the desktop persistent
  sidebar) now has a **Group sessions** selector with **By project**, **My
  folders**, and **Flat list**. Project groups are collapsible, ordered by
  attention/running state then recency, show folder path and session count, and
  retain the previous per-card pin/archive actions. The selected grouping is
  remembered locally.
- **Manual session folders**: create named folders in the drawer's **My
  folders** view (max 50; unique case-insensitive names, up to 60 characters),
  rename or delete them, and file live sessions with the per-row folder button.
  **Move to folder** bottom sheet lists **Unfiled** plus every custom folder and
  marks the current one. Deleting a folder moves its sessions to Unfiled;
  sessions are never ended or deleted. Empty folders show a hint. Folders and
  assignments are persisted on the hub in `prefs.json` (`folders` +
  `sessionFolders`, max 500 assignments) through additive `set_folders` and
  `set_session_folder` messages, broadcast to every connected device and
  carried in `hello`/`prefs_result`.
- **Screenshots and tour**: new `docs/screens/47-archived-sessions.png`,
  `48-visible-projects.png`, `49-manual-folders.png` and
  `50-move-folder.png`; refreshed `04-drawer.png` and desktop screenshots with
  grouped sidebars; regenerated `docs/screens/pi-mobile-tour.gif` (40 frames)
  covering archived sessions, visible projects, manual folders and the folder
  picker in addition to the existing tour.

### Changed
- **Workspace preferences protocol (additive)**: `prefs.json` now carries
  `pinned`, `archived`, `hiddenProjects`, `folders` and `sessionFolders`;
  `loadPrefs` sanitizes and bounds every field, validates unique folder ids and
  names, drops assignments to deleted folders, and returns full `prefs` on every
  `prefs_result`/`prefs_updated`. Archiving a pinned key removes it from pinned;
  pinning an archived key removes it from archived.
- **Visual test coverage**: `npm run test:visual` grew from 70 to 82 checks,
  adding archive/restore of live and saved sessions, project visibility sheet,
  drawer project grouping and flat-list switching, manual folder creation,
  moving a session through the folder picker, and folder rename/delete with
  unfiling. `README.md`, `web/README.md`, `CONTRIBUTING.md` and `AGENTS.md`
  document the new flows, protocol messages, screenshots and counts.
- **PWA shell cache** bumped to `pi-mobile-v3`.
- Version **0.9.0** (`versionCode 17` / `versionName "0.9.0"`); rebuilt
  `web/dist` and the Android debug APK.

## [0.8.0] - 2026-12-18

### Added
- **Pinned / favorite sessions**: star live or saved sessions from the
  sessions workspace, drawer or `/resume` sheet; pinned sessions render in a
  dedicated **Pinned** group at the top and first in the drawer. Pins are
  persisted on the hub in `STATE_DIR/prefs.json` (additive `set_pinned`,
  `prefs_updated`, `prefs_result` messages and `prefs` in `hello`) and shared
  with every connected device for that computer.
- **Project filtering**: a compact project selector beside workspace search
  narrows active sessions, saved sessions and counts to one working folder,
  with explicit empty states.
- **Centralized approval inbox**: a new `ApprovalInbox` collects pending
  `confirm`/`select`/`input`/`editor` requests across all sessions (sessions
  header, desktop chat topbar and mobile Session tools sheet). Requests open
  the real Agent dialog and answer the correct non-active session using the
  existing `dialog_response` contract; terminal-only waits are shown as passive
  items. Nothing is auto-approved and previews are never fabricated.
- **Git changes**: a dedicated `GitChanges` sheet reads the active session
  project's real Git state through an additive `git_diff` hub request: branch
  and tracking, changed files (staged/unstaged/untracked), colored real diff
  lines from `git diff HEAD`, Copy diff, Refresh and friendly non-repository
  errors. The hub runs only fixed read-only Git commands in the live session's
  folder with bounded output; the client sends only a session id.
- **Multi-session view**: split view watches up to three sessions live together
  using additive `watch_sessions` / `watched_session` messages. A picker selects
  companion sessions; panes update live even when not focused; focusing a pane
  switches the active session and shared composer target. Panes stack on mobile
  and render side by side on desktop; panes can be removed or split view exited.
- **Multiple computers**: pair and save several local Pi hubs as connection
  profiles; switch computers from the workspace header, Computers sheet, drawer
  or settings card, add another computer with a Back action, and remove profiles
  while each computer keeps its own active session, notification cursor and
  pinned sessions.
- **Session details**: a collapsible desktop panel and mobile bottom sheet
  derived only from real session/transcript data — project path, session type,
  status, duration, last activity, model/provider/id, thinking level, message
  count, token usage, files involved and recent tool activity.
- **Connected tool timeline checks**: visual fixtures include parallel/
  consecutive tool calls to verify the timeline rail and collapsible completed
  groups (`Collapse tool calls` / `Show N tool calls`).
- Animated app tour GIF (`docs/screens/pi-mobile-tour.gif`, 36 frames)
  regenerated to cover pairing, pinned sessions, project filtering, the approval
  inbox, chat, tools, session details, Git changes, multi-session view, commands,
  pickers, Android, multiple computers and desktop screens, embedded in
  `README.md` and `web/README.md`.

### Changed
- **Developer Workspace V2 polish**: consolidated remaining legacy CSS aliases
  into the approved semantic tokens (`--sidebar`, `--surface-interactive`,
  `--text-secondary`, `--text-muted`, `--accent-hover`, `--success`/`--warning`/
  `--danger`/`--info`), tightened workspace typography, touch targets and focus
  states, and refined the desktop chat layout to a ~840px centered column with a
  300px persistent sessions sidebar, side-by-side split view and collapsible
  Session details panel.
- **Workspace header and chat controls**: compact computers switcher, approval
  inbox badge and session tools sheet on mobile while keeping keyboard/Escape/
  aria behavior intact.
- **Agent approval hierarchy**: mobile bottom sheet / desktop dialog uses an
  amber "Action required" badge and top accent, displays project and session
  context, restores focus, cancels with Escape, and never auto-approves or
  fabricates command previews.
- **Sessions drawer**: status badges are hidden in compact drawer rows (status
  icons, summary pills and text remain), pins are available directly in rows,
  and the workspace connection footer opens settings on tap.
- **Visual test coverage**: `npm run test:visual` grew from 54 to 70 checks,
  adding pinned live/saved sessions, project filtering, approval inbox listing
  and non-active answering, real Git repository diff, multi-session picker/live
  watch/focus/exit on mobile and desktop, and multi-computer pairing/listing/
  switching, with screenshots `docs/screens/40-pinned-session.png` through
  `46-computers.png`. `README.md`, `web/README.md`, `CONTRIBUTING.md` and
  `AGENTS.md` document the new protocol messages and limits.
- **PWA shell cache** bumped to `pi-mobile-v2` and includes the simplified
  `favicon.svg`.
- Version **0.8.0** (`versionCode 16` / `versionName "0.8.0"`); rebuilt
  `web/dist` and the Android debug APK.

### Fixed
- More spacing between the Reasoning panel header and its body text.
- "Jump to latest" no longer overlaps the taller V2 composer; it is positioned
  inside the message region just above the composer.

## [0.7.0] - 2026-12-17

### Changed
- **UI/UX redesign — Developer Workspace**: consolidated `web/src/app.css`
  around the approved semantic design tokens (dark neutral surfaces, violet
  reserved for primary actions/selection/focus/active execution, semantic
  status colors), typography-led hierarchy and compact list rows instead of
  large cards, gradients, glow and glass effects.
- **Sessions workspace**: replaced the marketing landing header with a
  functional workspace — page title, New session, local search, connection
  settings, and sessions grouped by real state (Needs attention, Running,
  Ready, Sleeping, Offline) ahead of Recent sessions grouped by folder. Rows
  show project, model, terminal vs hub-managed kind and text status badges;
  saved sessions are deduplicated against live sessions.
- **Chat workspace**: compact header with project/model/status, conversation
  canvas with subtle user surfaces and explicit You/Pi labels, grouped tool
  timeline with actual tool name, action, arguments, duration, live output,
  errors, Copy output and result images; reasoning stays collapsed by default;
  “Jump to latest” control; centered ~800px column on desktop with a persistent
  ~300px sessions sidebar.
- **Composer**: clearly separated multiline input and action toolbar with
  Attach, `@` and `/` shortcuts wired to the existing autocomplete, Send, a
  labelled Stop action while running, model/thinking pickers and a steer hint.
  Palettes support keyboard navigation (arrows/Enter/Tab/Escape) and preserve
  dynamic extension commands, skills, prompt templates and image attachments.
- **Pickers, sheets and dialogs**: unified command-palette styling across
  slash commands, files, models, thinking and saved sessions; keyboard
  navigation and search in pickers; mobile bottom sheets with safe-area padding
  and centered desktop dialogs; agent requests are visually distinct from
  settings sheets and clearly show the request, context and kind without
  fabricating approval details.
- **Pairing/onboarding**: connection-task hierarchy with QR scanning as the
  primary mobile action, manual pairing, desktop connect-pi guide with a
  scannable QR code and local-first copy.
- **Brand mark**: refined flat Pi Mobile mark (terminal prompt + signal waves +
  pi glyph) across the app, PWA icons and Android launcher icons; refreshed
  manifest/index theme colors.
- **Accessibility/responsive states**: visible focus rings, aria labels and
  roles, Escape handling, keyboard-operable palettes/pickers, 44px mobile touch
  targets, reduced-motion support, explicit reconnecting copy that clarifies
  sessions keep running on the computer, and responsive layouts for Android,
  mobile PWA and desktop PWA.
- Regenerated `docs/screens/` via `npm run test:visual` (49/49 checks) and
  isolated the visual test home directory so recent-project fixtures stay
  deterministic with generic paths; rebuilt tracked `web/dist`.
- Version **0.7.0** (`versionCode 15` / `versionName "0.7.0"`); rebuilt
  `web/dist` and the Android debug APK.

## [0.6.2] - 2026-12-17

### Changed
- **Sanitized test fixtures and screenshots**: replaced hardcoded personal
  home paths and machine hostnames with generic demo fixture paths
  (`/tmp/pi-mobile-demo/...`), `pi-desktop` fixture hostnames and a generic
  placeholder address (`192.168.0.10`) in test fixtures and the pairing error
  example; regenerated `docs/screens/` screenshots. No personal LAN IP or
  hostname remains in source/docs.
- Rebuilt `web/dist` and the Android APK so the packaged PWA uses the
  sanitized placeholder; version **0.6.2** (`versionCode 14` / `versionName
  "0.6.2"`).

## [0.6.1] - 2026-12-17

### Added
- **Slash commands inside pi**: `/mobile-server start`, `/mobile-server stop`
  and `/mobile-server status` (registered by the extension) control the
  detached hub without leaving the pi prompt. `start` launches the hub
  detached and prints port, PID, pairing URL, code and QR; `stop` stops the
  hub and writes the `stopped` marker so the extension does not respawn it;
  `status` shows version, port, PID, attached sessions and pairing code.
  Usage is also printed when `/mobile-server` is called without arguments.
- `/mobile` now shares the pairing output helper and starts the hub in the
  same detached way; `/mobile-server start` clears any pending reconnect timer
  and reconnects cleanly after a stop.
- CLI test extended to invoke `/mobile-server status|stop|start` through a real
  pi RPC session (now 23 checks).

### Changed
- Version **0.6.1** (`versionCode 13` / `versionName "0.6.1"`); README quick
  install and standalone-server sections document the slash commands clearly.

## [0.6.0] - 2026-12-17

### Added
- **Standalone server CLI**: `bin/pi-mobile.mjs` (package `bin` as `pi-mobile`,
  with `npm run hub:start/hub:stop/hub:status`) supports `start`, `stop`,
  `restart`, `status` and `pair`. The hub runs without opening `pi`: it prints
  URLs, pairing code and terminal QR, serves the PWA and starts managed
  sessions from the app on demand.
- **Stop marker**: `pi-mobile stop` writes `stopped` in the state directory so
  a running pi extension will not respawn the hub; `pi-mobile start` or
  `/mobile` clears it and open extension sessions re-attach automatically.
- **Idle shutdown for hub-managed sessions**: idle `pi --mode rpc` processes
  are terminated after `PI_MOBILE_IDLE_TIMEOUT_MS` (default 5 minutes; `0`
  disables). The session stays listed as **sleeping** and resumes automatically
  when opened in the app or on the next command, keeping the same id and
  transcript. Empty never-persisted sessions are dropped; busy sessions and
  sessions waiting on a dialog are never stopped. Includes forced kill fallback
  for graceful shutdown.
- **Foreground notification routing**: with the app hidden, finish
  notifications use the system notification path; with the app visible, the
  currently viewed session finishing is silent, while another session's finish
  shows an in-app toast. Cursor still advances so old notifications are not
  replayed. Screenshot `docs/screens/36-inapp-notification.png` (desktop toast
  positioned in the chat corner).
- New tests: `npm run test:cli` (20 checks) and `npm run test:idle` (14
  checks); visual suite now 49 checks.

### Changed
- Version **0.6.0** (`versionCode 12` / `versionName "0.6.0"`); the root package
  includes `bin/` and declares the `pi-mobile` bin. Android APK rebuilt with
  the updated web bundle.
- Sleeping sessions show a **sleeping** badge in session lists; open chat shows
  a sleeping status until resumed.
- Hub shutdown and explicit session close stop managed children (SIGTERM with
  SIGKILL fallback); sleeping processes are waited on before respawning to
  avoid duplicate session locks.
- README quick install uses the unpinned git Pi package
  (`pi install git:github.com/offclocklabs/pi-mobile-app`) so
  `pi update --extensions` follows `main`; pinned tags stay fixed.

## [0.5.6] - 2026-12-17

### Added
- **In-app QR scanner**: **Scan QR code to pair** on the pairing screen opens
  the live camera (Android app; browsers with camera access) or accepts a QR
  image file, parses the Pi Mobile pairing URL and connects automatically.
  Uses `jsqr`; Android manifest adds the `CAMERA` permission.
- **Android APK call-to-action after Continue in browser**: sessions screen
  shows a highlighted **Get the Android app** card with an **APK** button and
  the sessions drawer has a **Download Android APK** link.
- Screenshot `docs/screens/35-android-sessions-apk-cta.png`; visual suite is
  now 47 checks (QR scanner auto-pair and Android CTA).

### Changed
- Android app version bumped to `versionCode 11` / `versionName 0.5.6`;
  GitHub Release `v0.5.6` carries `Pi-Mobile-debug.apk` and
  `Pi-Mobile-0.5.6-debug.apk`.

## [0.5.5] - 2026-12-17

### Added
- **QR code for the PWA URL**: the desktop pairing screen shows an inline SVG
  QR code (updates with the address/code fields; includes `#pair=CODE` when a
  code is typed), and `/mobile` prints a compact terminal QR (Unicode half
  blocks) that opens the auto-paired PWA URL when scanned.
- `qrcode-generator` dependency (bundled into the web build and installed by Pi
  for the extension); visual suite now 44 checks including QR rendering.

### Changed
- Android app version bumped to `versionCode 10` / `versionName 0.5.5`; GitHub
  Release `v0.5.5` carries the stable `Pi-Mobile-debug.apk` plus the versioned
  `Pi-Mobile-0.5.5-debug.apk`.

## [0.5.4] - 2026-12-17

### Added
- **Android browser install popup**: opening the PWA on Android offers
  **Download APK from GitHub** (direct GitHub Releases asset) or **Continue in
  browser**; shown once per 30 days.
- `/mobile` prints the optional Android app GitHub Releases URL alongside the
  PWA URL and pairing code.
- Screenshot `docs/screens/34-android-install-prompt.png`; visual suite is now
  43 checks (includes GitHub APK redirect and Android popup checks).

### Changed
- The Pi package and hub no longer bundle or serve the APK binary.
  `GET /pi-mobile.apk` (and `/download/pi-mobile.apk`) now 302-redirects to the
  latest GitHub Release asset `Pi-Mobile-debug.apk`; pairing and session
  download links open GitHub Releases (`RELEASES_URL`).
- `files` no longer includes the APK and `dist/` is untracked again; tracked
  `web/dist/` keeps `pi install git:...` self-contained.
- Android app version bumped to `versionCode 9` / `versionName 0.5.4`;
  GitHub Release `v0.5.4` carries `Pi-Mobile-debug.apk`.

## [0.5.3] - 2026-12-17

### Added
- **Install with `pi` — no repository clone**: the root `package.json` is now a
  Pi package (`pi-package` keyword, `pi.extensions` pointing to
  `extension/index.ts`, `pi.changelogPath`) and tracks the prebuilt
  `web/dist` + `dist/pi-mobile-debug.apk`, so
  `pi install git:github.com/offclocklabs/pi-mobile-app@v0.5.3` downloads and runs
  the complete app/hub/APK bundle. README documents the quick install at the top;
  package metadata is ready for npm/Pi package gallery publication.
- GitHub Release `v0.5.3` with `Pi-Mobile-0.5.3-debug.apk` attached.

### Changed
- Android app version bumped to `versionCode 8` / `versionName 0.5.3`.

## [0.5.2] - 2026-12-17

### Added
- Desktop pairing screen now shows a **Connect pi** guide with the `pi` →
  `/mobile` steps and sample terminal output (`docs/screens/33-web-pairing.png`).

### Changed
- Desktop web layout uses the full viewport: persistent sessions sidebar and a
  wide conversation column in chat, plus a multi-column sessions screen with the
  host/new-session rail and active/saved sessions side by side. Mobile layout is
  unchanged.
- `visual` test suite now has 39 checks (desktop sidebar, wide chat column,
  multi-column sessions and desktop pairing connect steps).
- Android app version bumped to `versionCode 7` / `versionName 0.5.2`.
- GitHub Release `v0.5.2` with `Pi-Mobile-0.5.2-debug.apk` attached for direct download.

## [0.5.1] - 2026-12-17

### Changed
- Full English localization of the app UI, web manifest (`lang="en"`), hub and
  extension errors, Android notification channels and messages, test fixtures
  and regenerated screenshots.
- Documentation consolidated in English: `README.md` (removed `README.en.md`),
  `web/README.md`, `CONTRIBUTING.md` and `CHANGELOG.md`.
- Android app version bumped to `versionCode 6` / `versionName 0.5.1`.

## [0.5.0] - 2026-12-17

### Added
- **Native links on Android**: `PiBackgroundPlugin.openUrl` opens links
  (`http`, `https`, `mailto`, `tel`) via `Intent.ACTION_VIEW` in the system
  browser; Capacitor Browser remains as fallback. Links in markdown, reasoning
  blocks, tool output and user messages are clickable.
- **Background sessions**: hub sessions keep running when the app is
  disconnected/minimized; on reconnect the app re-syncs the transcript.
- **Finish notifications**: the hub detects `agent_settled` (non-aborted),
  queues a notification with title and reply/error preview (latest 200) and
  broadcasts it to connected apps.
- **Android background notifications**: `BackgroundWatchService`
  (foreground service `dataSync`) polls `GET /notifications` every 3 s,
  posts a system notification on the “Pi sessions” channel and shares the
  cursor with the app; `POST_NOTIFICATIONS` permission requested (Android 13+);
  service starts when going to background and stops when returning.
- **HTTP endpoint** `GET /notifications?token=...&after=<seq>&baseline=1`.
- **WS protocol**: `hello.notificationCursor`, `notification` event,
  `notifications_since` → `notifications`.
- **PWA**: finish toasts, browser `Notification` with hidden tab and
  catch-up of missed notifications on reconnect.
- **Links in plain text**: `LinkifiedText` component for reasoning blocks
  and tool output.
- Mature docs (`README.md`, `web/README.md`), MIT license, contributing guide,
  changelog and security policy; desktop web screenshots (`31-web-chat.png`,
  `32-web-sessions.png`).

### Changed
- Tests: `visual` 37 checks, `e2e` 61 checks, `browser` 23 checks, `native`
  7 checks; e2e covers a session running with no app connected, HTTP queue and
  notification; native tests simulate the `PiBackground` plugin.
- Android app version updated to `versionCode 5` / `versionName 0.5.0`.

## [0.4.0] - 2026-12-17

### Added
- **External links**: markdown links open in the system browser in the APK
  (Capacitor Browser) or a new tab in the PWA, without navigating the WebView.
- **Images like in pi**: inline rendering of user attachments, images in tool
  results (`read`) and extension custom messages, with full-screen lightbox;
  images in markdown supported.
- **Prompt attachments**: image button in the composer (gallery/camera), paste,
  drag-and-drop; up to 4 images (PNG/JPEG/WebP/GIF), previews with remove,
  resizing up to 1600 px and compression on the device; validation and forwarding
  of `images` through the hub and extension; *steer* with images supported.
- User messages render markdown.
- Hub WebSocket `MAX_FRAME` increased to 32 MB.

### Changed
- Version 0.4.0 in packages and hub.
- Tests: `visual` 34 checks, `e2e` 50 checks, `browser` 22 checks, `native`
  4 checks.

## [0.3.0] - 2026-12-16

### Added
- **`/` commands**: palette with `pi` commands (`get_commands`) + app shortcuts
  (`/new`, `/resume`, `/model`, `/thinking`, `/compact`, `/name`, `/abort`).
- **`@files`**: fuzzy autocomplete for files in the session folder (respects
  `.gitignore` via `git ls-files` with walk fallback), inserting
  `@relative/path`.
- **Saved sessions**: list grouped by folder, reading `pi` storage (grouped
  folder layout and flat layout), resume via `pi --mode rpc --session <file>`.
- Remote actions: `list_commands`, `list_models`, `set_model`, `set_name`,
  `set_thinking_level`, `compact`, `list_files`, `list_sessions`, `resume_session`.
- UI: `ChoiceSheet`, `SavedSessions`, model/thinking pickers in `ChatScreen`,
  active/saved sections in `SessionsScreen`.

### Changed
- Tests: `visual` 30 checks, `e2e` 43 checks, `browser` 16 checks.
- Version 0.3.0 in packages and hub.

## [0.2.0] - 2026-12-16

### Added
- **Hub-managed sessions** (`pi --mode rpc` child of the hub;
  `PI_MOBILE_MANAGED=1` flag avoids duplicate extension connection).
- **Extension dialogs on the phone** (`confirm`, `select`, `input`, `editor`)
  for hub sessions; `notify` becomes a toast.
- **New session from the phone** with recent projects extracted from transcripts
  and free-form path.
- **End session** of a hub session from the side drawer.
- **Android shell** with Capacitor 7 (`native/`) and `npm run apk` script,
  custom icons/splash, debug APK.
- CORS fix on `/health` for the native shell (`http://localhost`).

### Changed
- Tests: `visual` 21 checks, `e2e` 32 checks, `browser` 9 checks, `native`
  3 checks.
- Version 0.2.0.

## [0.1.0] - 2026-12-16

### Added
- `pi` extension (`extension/index.ts`) with hub auto-start, terminal session
  attach over loopback WebSocket, streaming of messages, thinking, tools and
  status.
- Zero-dependency Node.js hub (`hub/hub.mjs`): static HTTP + RFC 6455 WebSocket,
  token/6-character code pairing, event relay, `prompt` command (with *steer*),
  `abort`, `compact`, `ping`.
- Mobile PWA in React 19 + Vite (dark theme, violet accent) with pairing,
  session list, chat, reasoning blocks, tool cards, markdown, auto-reconnect
  and service worker.
- `install-extension.mjs` script to register the extension in
  `~/.pi/agent/settings.json`.
- `/mobile` command in `pi` showing LAN URLs and pairing code.
- `visual-check` tests (21 checks with screenshots in `docs/screens/`).

[Unreleased]: https://github.com/offclocklabs/pi-mobile-app/compare/v0.11.3...HEAD
[0.11.3]: https://github.com/offclocklabs/pi-mobile-app/compare/v0.11.2...v0.11.3
[0.11.2]: https://github.com/offclocklabs/pi-mobile-app/compare/v0.11.1...v0.11.2
[0.11.1]: https://github.com/offclocklabs/pi-mobile-app/compare/v0.11.0...v0.11.1
[0.11.0]: https://github.com/offclocklabs/pi-mobile-app/compare/v0.10.0...v0.11.0
[0.10.0]: https://github.com/offclocklabs/pi-mobile-app/compare/v0.9.0...v0.10.0
[0.9.0]: https://github.com/offclocklabs/pi-mobile-app/compare/v0.8.0...v0.9.0
[0.8.0]: https://github.com/offclocklabs/pi-mobile-app/compare/v0.7.0...v0.8.0
[0.7.0]: https://github.com/offclocklabs/pi-mobile-app/compare/v0.6.2...v0.7.0
[0.6.2]: https://github.com/offclocklabs/pi-mobile-app/compare/v0.6.1...v0.6.2
[0.6.1]: https://github.com/offclocklabs/pi-mobile-app/compare/v0.6.0...v0.6.1
[0.6.0]: https://github.com/offclocklabs/pi-mobile-app/compare/v0.5.6...v0.6.0
[0.5.6]: https://github.com/offclocklabs/pi-mobile-app/compare/v0.5.5...v0.5.6
[0.5.5]: https://github.com/offclocklabs/pi-mobile-app/compare/v0.5.4...v0.5.5
[0.5.4]: https://github.com/offclocklabs/pi-mobile-app/compare/v0.5.3...v0.5.4
[0.5.3]: https://github.com/offclocklabs/pi-mobile-app/compare/v0.5.2...v0.5.3
[0.5.2]: https://github.com/offclocklabs/pi-mobile-app/compare/v0.5.1...v0.5.2
[0.5.1]: https://github.com/offclocklabs/pi-mobile-app/compare/v0.5.0...v0.5.1
[0.5.0]: https://github.com/offclocklabs/pi-mobile-app/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/offclocklabs/pi-mobile-app/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/offclocklabs/pi-mobile-app/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/offclocklabs/pi-mobile-app/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/offclocklabs/pi-mobile-app/tree/v0.1.0
