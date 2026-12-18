# Pi Mobile — Web Version (PWA)

The web version of Pi Mobile is an **installable PWA** built with **React 19 + Vite 6 + TypeScript**, served by the local hub (`hub/hub.mjs`) from `web/dist`. It shares 100% of the UI and logic with the Android app (Capacitor) and can be used in any modern browser on the same network as the computer running `pi`. It is **private by design — nothing goes to the cloud**: your sessions and files stay on your computer and the PWA connects directly to your local hub over a trusted LAN or private VPN (e.g. Tailscale), with no cloud relay, no cloud uploads and no telemetry.

> Created by [Dieik Ramos](https://github.com/DieikRamos) · Maintained by [offclocklabs](https://github.com/offclocklabs).
>
> Full project documentation (installation, `pi` extension, APK, notifications, protocol and security): [`../README.md`](../README.md).

## Screenshots

<table align="center" width="380">
<tr>
<td>

https://github.com/user-attachments/assets/7811a382-2ac1-4069-b957-3f7020baeeed

</td>
</tr>
</table>

<p align="center">
  <sub><strong>Pi Mobile commercial</strong> — 32 seconds, with sound (unmute in the player) · <a href="../docs/media/Pi-Mobile-EN-OffclockLabs.mp4">direct MP4</a></sub>
  <br/>
  <sub><strong>Private by design — nothing goes to the cloud.</strong> Your Pi stream stays on your computer and travels only over a trusted LAN or private VPN. No cloud uploads. No telemetry. Away from home? Connect through a private VPN such as Tailscale.</sub>
</p>

<p align="center">
  <img src="../docs/screens/pi-mobile-tour.gif" width="300" alt="Animated tour of Pi Mobile: pairing, sessions workspace, chat, tools, commands, dialogs, Android and desktop screens" />
  <br/>
  <sub><strong>App tour</strong> — all mobile, Android and desktop screens in one loop</sub>
</p>

<table>
  <tr>
    <td align="center" colspan="2"><img src="../docs/screens/37-desktop-workspace.png" width="820" alt="Wide desktop workspace with sessions sidebar, centered conversation and collapsible Session details panel" /><br/><sub><strong>Wide workspace</strong> — sessions sidebar + conversation + real Session details panel</sub></td>
  </tr>
  <tr>
    <td align="center" width="50%"><img src="../docs/screens/45-desktop-split.png" width="520" alt="Desktop multi-session split view with two live conversation panes" /><br/><sub><strong>Split view</strong> — two live sessions + focused composer</sub></td>
    <td align="center" width="50%"><img src="../docs/screens/46-computers.png" width="520" alt="Computers sheet listing paired Pi hubs with the current one marked" /><br/><sub><strong>Computers</strong> — pair and switch between local hubs</sub></td>
  </tr>
  <tr>
    <td align="center" width="50%"><img src="../docs/screens/31-web-chat.png" width="520" alt="Web version chat with persistent sessions sidebar on desktop" /><br/><sub><strong>Chat</strong> — wide conversation + persistent sessions sidebar</sub></td>
    <td align="center" width="50%"><img src="../docs/screens/32-web-sessions.png" width="520" alt="Web version sessions workspace on desktop" /><br/><sub><strong>Sessions</strong> — attention groups and recent sessions side by side</sub></td>
  </tr>
  <tr>
    <td align="center" colspan="2"><img src="../docs/screens/33-web-pairing.png" width="820" alt="Web version pairing screen with Connect pi steps and PWA QR code on desktop" /><br/><sub><strong>Connect pi</strong> — run <code>pi</code>, type <code>/mobile</code>, copy the URL and pairing code</sub></td>
  </tr>
  <tr>
    <td align="center" width="50%"><img src="../docs/screens/34-android-install-prompt.png" width="260" alt="Android browser install popup with Download APK from GitHub" /><br/><sub><strong>Android browser</strong> — install popup links to the GitHub Releases APK</sub></td>
    <td align="center" width="50%"><img src="../docs/screens/35-android-sessions-apk-cta.png" width="260" alt="Android sessions screen highlights the Get the Android app APK card" /><br/><sub><strong>Get the Android app</strong> — highlighted APK card after Continue in browser</sub></td>
  </tr>
  <tr>
    <td align="center" colspan="2"><img src="../docs/screens/36-inapp-notification.png" width="700" alt="Foreground chat showing an in-app notification toast for another session finishing" /><br/><sub><strong>Foreground notifications</strong> — silent for the active session; toast when another session finishes</sub></td>
  </tr>
  <tr>
    <td align="center" width="50%"><img src="../docs/screens/16-slash-commands.png" width="200" alt="Slash command palette" /><br/><sub><strong><code>/</code> commands</strong></sub></td>
    <td align="center" width="50%"><img src="../docs/screens/25-links-images.png" width="200" alt="Conversation with attached image, links and markdown code" /><br/><sub><strong>Images and links</strong></sub></td>
  </tr>
  <tr>
    <td align="center" width="50%"><img src="../docs/screens/39-tool-timeline.png" width="200" alt="Connected consecutive tool calls with collapse control" /><br/><sub><strong>Tool timeline</strong> — connected calls + collapse</sub></td>
    <td align="center" width="50%"><img src="../docs/screens/38-mobile-details.png" width="200" alt="Mobile Session details sheet with real project, model, files and activity" /><br/><sub><strong>Session details</strong> — real data sheet on mobile</sub></td>
  </tr>
  <tr>
    <td align="center" width="50%"><img src="../docs/screens/42-approval-inbox.png" width="200" alt="Approval inbox sheet aggregating pending agent requests" /><br/><sub><strong>Approval inbox</strong> — respond across sessions</sub></td>
    <td align="center" width="50%"><img src="../docs/screens/43-git-diff.png" width="200" alt="Git changes sheet with branch, changed files and real diff" /><br/><sub><strong>Git changes</strong> — branch, files and diff</sub></td>
  </tr>
  <tr>
    <td align="center" width="50%"><img src="../docs/screens/44-split-view.png" width="200" alt="Mobile multi-session split view with two live panes" /><br/><sub><strong>Multi-session view</strong> — live stacked panes</sub></td>
    <td align="center" width="50%"><img src="../docs/screens/40-pinned-session.png" width="200" alt="Sessions workspace with a pinned session group" /><br/><sub><strong>Pinned sessions</strong> — favorites on top</sub></td>
  </tr>
  <tr>
    <td align="center" width="50%"><img src="../docs/screens/47-archived-sessions.png" width="200" alt="Archived sessions sheet listing hidden live and saved sessions with restore controls" /><br/><sub><strong>Archived sessions</strong> — hidden without ending</sub></td>
    <td align="center" width="50%"><img src="../docs/screens/48-visible-projects.png" width="200" alt="Visible projects sheet with per-project show or hide controls" /><br/><sub><strong>Visible projects</strong> — choose workspace folders</sub></td>
  </tr>
  <tr>
    <td align="center" width="50%"><img src="../docs/screens/49-manual-folders.png" width="200" alt="Drawer My folders view with a custom Focus folder and Unfiled sessions" /><br/><sub><strong>Manual folders</strong> — create folders and file sessions</sub></td>
    <td align="center" width="50%"><img src="../docs/screens/50-move-folder.png" width="200" alt="Move to folder sheet listing Unfiled and custom folders" /><br/><sub><strong>Move to folder</strong> — pick a folder for any session</sub></td>
  </tr>
  <tr>
    <td align="center" width="50%"><img src="../docs/screens/51-selection-toolbar.png" width="200" alt="Selected text in a chat message with Reply and Quote action toolbar" /><br/><sub><strong>Selected text</strong> — Reply inline or Quote in prompt</sub></td>
    <td align="center" width="50%"><img src="../docs/screens/52-quote-prompt.png" width="200" alt="Composer quote block with the selected excerpt" /><br/><sub><strong>Quote in prompt</strong> — selected excerpt attached to composer</sub></td>
  </tr>
  <tr>
    <td align="center" colspan="2"><img src="../docs/screens/53-inline-reply.png" width="360" alt="Inline reply box under a message with quoted excerpt, reply text and Send reply button" /><br/><sub><strong>Inline reply</strong> — reply directly under the selected excerpt</sub></td>
  </tr>
  <tr>
    <td align="center" colspan="2"><img src="../docs/screens/54-file-attachment.png" width="360" alt="Composer with an attached release-notes.pdf file chip showing name and size" /><br/><sub><strong>Any-file attachments</strong> — PDFs, notes, code, archives and more for pi to read</sub></td>
  </tr>
</table>

Screenshots in `../docs/screens/` are generated automatically by `npm run test:visual` and `npm run test:browser` from the repository root.

## What the web version offers

- Pairing via the `#pair=CODE` link or by entering an address and code; on desktop the pairing screen shows the **Connect pi** steps (`pi` → `/mobile` → copy URL and code) and a **scannable QR code** (inline SVG, updates as the address/code fields change).
- **Sessions workspace** with priorities derived from real state (Needs attention, Running, Ready, Sleeping), local search, project filtering, terminal vs hub-managed distinction, pinned/favorite live and saved sessions, archived sessions with a restore sheet, visible-project controls, and saved sessions grouped by folder (deduplicated against live sessions). The sessions drawer/sidebar groups sessions by project folder, by user-created manual folders, or as a flat list (with collapsible headers, counts and a grouping selector). Manual folders can be created, renamed and deleted in the drawer, and any session can be moved via the **Move to folder** sheet.
- Live chat with streaming, collapsible reasoning, markdown, copyable code blocks, tables, images and clickable links.
- **Attach any file**: the paperclip button, paste and drag-and-drop accept any type; PNG/JPEG/WebP/GIF images stay inline for vision, while other files (PDF, text, code, archives, binaries, SVG/HEIC) up to 20 MB are uploaded to the hub, saved under `STATE_DIR/uploads/` and listed by path in the prompt so pi can read them. Up to 4 attachments and 22 MB total per message, with removable image thumbnails or file name/size chips.
- **Selected-text quote and inline reply**: select text inside a chat message to show **Reply** and **Quote** actions. Reply opens an inline reply box under that message; Quote attaches the excerpt to a quote block in the composer with focus and remove controls. Sent prompts include the excerpt as a Markdown blockquote and render it in the user bubble; Escape dismisses the selector and clears the selection.
- Compact expandable tool timeline with connected consecutive calls, collapsible completed groups, actual tool name/action, arguments, live output, real duration, errors, Copy output and result images.
- **Session details** sheet/panel derived from real session data: project, type, status, duration, model/provider/id, thinking level, message count, token usage, files involved and recent activity.
- **Git changes** sheet with branch, tracking, changed files (staged/unstaged/untracked), colored real diff, Copy diff, Refresh and friendly non-repository errors.
- **Centralized approval inbox** in the sessions header and chat tools (desktop topbar) aggregating pending requests from every session so you can answer one without switching away.
- **Multi-session view** with up to three live panes (stacked on mobile, side by side on desktop), live updates for non-focused panes and a shared composer targeting the focused pane.
- **Multiple computers** saved as local profiles: pair another hub without losing the current one, switch between paired computers from the Computers sheet/header/drawer card and remove profiles.
- Composer with clearly separated actions — any-file attachment, `@` file mention, `/` command palette, model/thinking pickers, send and Stop — preserving attachments across send errors, with removable image thumbnails or file chips (up to 4 total, 22 MB total per message).
- Extension dialogs (`confirm`, `select`, `input`, `editor`) in hub sessions and toasts for `notify`.
- **Notification routing**: session finish is silent when the app is visible and that session is active; another session finishing shows an in-app toast; a hidden app/tab uses the system `Notification` path (browser permission or Android `PiBackground`). Missed notifications catch up on reconnect.
- **Sleeping hub sessions**: after 5 minutes idle (`PI_MOBILE_IDLE_TIMEOUT_MS`) a hub-managed session's `pi` process is stopped and the session shows a **sleeping** badge; opening it in the app, subscribing or sending a command resumes it automatically with the same transcript.
- **QR scanner pairing**: **Scan QR code to pair** reads the terminal/desktop QR with the live camera (Android app; browsers with camera access) or decodes a chosen QR image, then fills address/code and connects automatically.
- **Android browser install popup**: opening the PWA on Android shows a popup offering **Download APK from GitHub** (direct release asset) or **Continue in browser**; after continuing, the sessions screen keeps a highlighted **Get the Android app** card with an **APK** button (and the sessions drawer has a download link).
- **Desktop layout on large screens**: persistent ~300px sessions sidebar and centered conversation column (~840px max) in chat; a collapsible Session details panel opens automatically at ~1400px and toggles from the chat header, and collapses at narrower widths; side-by-side multi-session split view; sessions rail plus attention groups and recent sessions side by side on the sessions workspace; Computers switcher in the workspace header.
- Installable PWA with a service worker (offline shell) and manifest (`public/manifest.webmanifest`).

## Run locally

```bash
# from the repository root
npm install
npm --prefix web install
npm run build        # builds web/dist (tsc + Vite)
npm run hub          # hub on http://0.0.0.0:8787 (serves web/dist)
```

Open `http://<computer-ip>:8787` on your phone (same Wi-Fi network) or desktop.

### Development

```bash
npm run dev:web      # Vite on http://localhost:5173 with proxy for /ws, /health and /pi-mobile.apk to :8787
```

The development proxy lives in [`vite.config.ts`](vite.config.ts).

## Web app layout

```text
web/
├── index.html
├── vite.config.ts
├── public/
│   ├── manifest.webmanifest
│   ├── sw.js                  # service worker (offline shell)
│   └── icons/                 # PWA icons (SVG + PNGs)
└── src/
    ├── main.tsx
    ├── App.tsx                # pairing, connection persistence
    ├── app.css                # Developer Workspace design tokens + component styles
    ├── types.ts
    ├── components/
    │   ├── Pairing.tsx        # pairing screen (address + code)
    │   ├── SessionsScreen.tsx # active sessions + saved by folder
    │   ├── ChatScreen.tsx     # session, commands, pickers, dialogs, notifications
    │   ├── Composer.tsx       # text, / commands, @ files, image attachments
    │   ├── MessageItem.tsx    # user/assistant/tool/custom messages + tool grouping
    │   ├── SessionDetails.tsx # desktop details panel + mobile details sheet
    │   ├── ApprovalInbox.tsx  # centralized approval inbox + header button
    │   ├── GitChanges.tsx     # real Git branch/files/diff sheet
    │   ├── SplitView.tsx      # multi-session picker + live panes
    │   ├── ComputersSheet.tsx # paired computers list + switcher
    │   ├── ArchivedSessions.tsx # archived live/saved sessions + restore
    │   ├── ProjectsSheet.tsx  # visible project folders sheet
    │   ├── FolderPicker.tsx   # move a session to a manual folder
    │   ├── SelectionQuote.tsx # selected-text toolbar + inline reply box
    │   ├── SessionToolsSheet.tsx # mobile session tools menu
    │   ├── ImageBlock.tsx     # image + full-screen lightbox
    │   ├── Markdown.tsx       # sanitized markdown with external links
    │   ├── LinkifiedText.tsx  # clickable links in plain text
    │   ├── ToolCard.tsx       # expandable tool card (text + images)
    │   ├── SavedSessions.tsx  # saved sessions list
    │   ├── ChoiceSheet.tsx    # generic picker (models, thinking)
    │   ├── DialogPrompt.tsx   # extension dialogs
    │   ├── NewSessionSheet.tsx
    │   ├── Drawer.tsx         # side session menu
    │   └── ...
    └── lib/
        ├── useBridge.ts       # WebSocket, state, commands, notifications, cursor
        ├── events.ts          # pi event reduction (streaming, tools)
        ├── commands.ts        # built-in commands and merge
        ├── attachments.ts     # any-file preparation, limits, byte formatting
        ├── images.ts          # image validation/resize/compression
        ├── links.ts           # external link opening (native plugin or window.open)
        ├── background.ts      # PiBackground plugin (APK) + Notification (PWA) + cursor
        ├── markdown.ts        # marked + DOMPurify + URL sanitization
        └── format.ts
```

## Build and PWA

```bash
npm --prefix web run build
npm --prefix web run preview
```

- `web/dist` is tracked intentionally as a prebuilt asset and produced by `npm run build`; the hub serves it directly.
- The manifest and service worker live in `web/public/` and are copied to `web/dist` by Vite.
- To install as a PWA, serve over `http://<ip>:8787` (or HTTPS via a reverse proxy). On `localhost` Chrome also offers installation.
- The service worker (`public/sw.js`) caches the shell (`/`, `index.html`, manifest and icons) and refreshes the cache in the background.

## Tests covering the web version

```bash
npm run test:visual    # 93 checks — mobile UI, desktop layout, QR scanner/code, pinned/archived sessions, project filter and visible projects, drawer project grouping and manual folders (create, move, rename, delete), selected-text quote in prompt and inline reply, any-file attachment upload, approval inbox, Git changes, multi-session view, multiple computers, tool timeline grouping/collapse, Session details sheet and wide three-panel workspace, foreground notification routing, GitHub APK redirect/link, Android install popup and Android APK CTA (docs/screens/31-web-*.png … 54-file-attachment.png)
npm run test:browser   # 23 checks — real mobile Chrome against hub + real pi
npm run test:native    # 8 checks  — Capacitor native origin + PiBackground plugin + launcher icon safe zone
npm run test:cli       # 23 checks — standalone pi-mobile server CLI + /mobile-server slash commands
npm run test:idle      # 14 checks — idle hub-managed session shutdown/resume
```

See the full test matrix and each test's details in the [main README](../README.md#development-and-tests).

## Notes

- The PWA talks to the hub over WebSocket (`/ws?token=...`) and HTTP (`/health`, `/notifications`). `/health` and `/notifications` have CORS enabled for the native shell; WebSocket authenticates by token or pairing code. `/pi-mobile.apk` is a 302 redirect to the GitHub Releases APK, not a local download.
- No built-in HTTPS in the hub; to install the PWA on another device outside `localhost`, use an HTTPS proxy (e.g. Caddy/Nginx) or the local network over `http://`.
- The web version has no access to the Android background service; notifications with a hidden tab use the browser `Notification` API.

## License

MIT © [offclocklabs](https://github.com/offclocklabs). See [`../LICENSE`](../LICENSE).
