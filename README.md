<p align="center">
  <img src="web/public/icons/icon.svg" width="104" alt="Pi Mobile" />
</p>

<h1 align="center">Pi Mobile</h1>

<p align="center">
  <strong>Your local <code>pi</code> coding agent in your pocket — private by design, over your LAN or VPN. Nothing goes to the cloud.</strong>
</p>

<p align="center">
  Created by <a href="https://github.com/DieikRamos"><strong>Dieik Ramos</strong></a> · Maintained by <a href="https://github.com/offclocklabs"><strong>offclocklabs</strong></a>
</p>

<p align="center">
  <a href="https://github.com/offclocklabs/pi-mobile-app"><img src="https://img.shields.io/badge/repo-offclocklabs%2Fpi--mobile--app-a99afb?logo=github" alt="Repository" /></a>
  <a href="https://github.com/offclocklabs/pi-mobile-app/releases/latest"><img src="https://img.shields.io/badge/version-0.11.3-a99afb" alt="Version 0.11.3" /></a>
  <a href="https://github.com/offclocklabs/pi-mobile-app/releases/latest"><img src="https://img.shields.io/badge/release-APK%20download-a99afb?logo=android&logoColor=white" alt="Download APK" /></a>
  <img src="https://img.shields.io/badge/license-MIT-green" alt="MIT License" />
  <img src="https://img.shields.io/badge/Node.js-%E2%89%A5%2022-339933?logo=node.js&logoColor=white" alt="Node.js 22+" />
  <img src="https://img.shields.io/badge/Android-APK%20%2B%20Capacitor%207-3ddc84?logo=android&logoColor=white" alt="Android" />
  <img src="https://img.shields.io/badge/PWA-React%2019%20%2B%20Vite%206-646cff?logo=vite&logoColor=white" alt="PWA" />
</p>

---

**Pi Mobile** puts your local [`pi`](https://pi.dev) agent in your pocket. A `pi` extension attaches your sessions to a tiny **zero-dependency Node.js hub**, which serves an installable **PWA** and an **Android app** (Capacitor 7). **Private by design — nothing goes to the cloud:** your sessions, transcripts, uploads and approvals stay on your own computer, and your phone talks only to your hub over a trusted local network (Wi‑Fi or a private VPN such as Tailscale). No cloud relay, no cloud uploads, no telemetry and no traffic leaving your network.

Watch replies stream, inspect thinking and tool calls live, answer `pi` dialogs from your phone — individually or from a centralized approval inbox — attach images, open external links, resume saved sessions, use `/` commands and `@file` completion like the `pi` editor, pin/favorite sessions, archive sessions, filter or hide projects, group sessions by project or manual folders, quote or reply to selected chat text, attach any file type, review real Git changes, watch up to three sessions live together, pair multiple computers, and control the standalone hub from the terminal. Finish notifications are routed smartly: system notifications while the app is hidden, silent for the session you are viewing, and an in-app toast when another session finishes. Idle hub sessions stop their `pi` process and resume on demand.

> Unofficial project created by [Dieik Ramos](https://github.com/DieikRamos) and maintained by [offclocklabs](https://github.com/offclocklabs). `pi` is a project by Earendil Works; Pi Mobile's UI was inspired by apps such as Paseo and Rex.

## Watch the commercial

<table align="center" width="380">
<tr>
<td>

https://github.com/user-attachments/assets/7811a382-2ac1-4069-b957-3f7020baeeed

</td>
</tr>
</table>

<p align="center">
  <sub><strong>Pi Mobile commercial</strong> — 32 seconds, with sound (unmute in the player) · <a href="docs/media/Pi-Mobile-EN-OffclockLabs.mp4">direct MP4</a></sub>
  <br/>
  <sub><strong>Private by design — nothing goes to the cloud.</strong> Your Pi stream stays on your computer and travels only over a trusted LAN or private VPN. No cloud uploads. No telemetry. Away from home? Connect through a private VPN such as Tailscale.</sub>
</p>

## Quick install with pi (no clone)

Requires Node.js 22+ and [`pi`](https://pi.dev) installed. No repository clone, build or npm install needed — Pi downloads the complete package: extension, hub and prebuilt PWA.

```bash
pi install git:github.com/offclocklabs/pi-mobile-app
```

This tracks `main`, so `pi update --extensions` picks up new commits. To pin this exact release instead, use `pi install git:github.com/offclocklabs/pi-mobile-app@v0.11.3` (pinned tags stay fixed and must be reinstalled with a newer tag).

Start `pi` in any project and run:

```text
/mobile
```

The extension starts the hub automatically and prints a **scannable terminal QR code**, the phone URL and the 6-character pairing code. Scan the QR or open the URL on your phone on the same Wi‑Fi and pair — the app also has **Scan QR code to pair** (live camera scanner with an image-picker fallback). On Android, the PWA shows an install popup with a **Download APK from GitHub** button (direct asset from [GitHub Releases](https://github.com/offclocklabs/pi-mobile-app/releases/latest)); the APK is not bundled or served by the hub.

Inside pi you can also control the server without leaving the prompt:

```text
/mobile                  show pairing URL, code and QR (starts the hub if needed)
/mobile-server start     start the hub detached (prints port, PID, URL, code and QR)
/mobile-server stop      stop the hub and keep it stopped (no respawn)
/mobile-server status    show port, PID, attached sessions and pairing code
```

After an extension update, run `/reload` inside pi (or restart pi) so the new `/mobile-server` commands are loaded.

- **Update:** run `pi update --extensions` (unpinned installs follow `main`). After an update, run `/reload` inside pi or restart pi to load the new extension code. If you installed a pinned tag such as `@v0.11.3`, run `pi install git:github.com/offclocklabs/pi-mobile-app` once to switch to the unpinned source; future `pi update --extensions` calls will then update it automatically.
- **Remove:** `pi remove git:github.com/offclocklabs/pi-mobile-app`.
- **Private repository note:** if the repository is not public, authenticate `git` on the computer first (`gh auth setup-git`) so Pi can clone it.
- **Pi package gallery ready:** the root package declares `"keywords": ["pi-package"]`, `pi.extensions`, `pi.changelogPath` and ships the prebuilt PWA (`web/dist`); publish it to npm to make `pi install npm:pi-mobile-app` available in the [Pi package gallery](https://pi.dev/packages).

## Standalone server (without opening pi)

The hub no longer depends on an open `pi` TUI session. You can control it from inside `pi` (extension slash commands) or from any terminal (`pi-mobile` CLI).

### Inside pi (extension commands)

| Command | What it does |
| --- | --- |
| `/mobile` | Shows the pairing URL, 6-character code and terminal QR; starts the hub if it is stopped and attaches the current pi session. |
| `/mobile-server start` | Starts the hub **detached** (prints port, PID, pairing URL, code and QR). The hub keeps running if you close pi; the current session attaches when connected. |
| `/mobile-server stop` | Stops the hub and its managed `pi` processes and writes the `stopped` marker, so the extension will not respawn it. Use `/mobile-server start` or `/mobile` to bring it back. |
| `/mobile-server status` | Shows whether the hub is running, its port, PID, version, attached session count and pairing code. |
| `/mobile-server` (no args) | Prints the usage above. |

The hub is spawned as a detached process, so closing the pi terminal does **not** stop it. Stop it explicitly with `/mobile-server stop` (or `pi-mobile stop` in a terminal). After updating the extension, run `/reload` inside pi (or restart pi) to load new slash commands.

### From a terminal (standalone CLI)

```bash
pi-mobile start            # start the hub in the background on :8787 (prints URLs, code and QR)
pi-mobile status           # show port, PID, sessions and pairing info
pi-mobile pair             # print URLs, pairing code and terminal QR again
pi-mobile stop             # stop the hub and its managed pi processes; stays stopped
pi-mobile restart          # stop then start
```

- `start` is idempotent and needs no `pi` session attached: pair from your phone and create sessions directly from the app (the hub spawns `pi --mode rpc` on demand), or open `pi` later and run `/mobile`.
- `stop` writes a `stopped` marker in the state directory, so a running `pi` extension does not respawn the hub; `pi-mobile start` (or `/mobile` inside pi) clears it and open sessions re-attach automatically.
- **Idle shutdown:** hub-managed `pi` processes stop after **5 minutes** without activity (`PI_MOBILE_IDLE_TIMEOUT_MS`; `0` disables). The session stays listed as **sleeping** and resumes automatically when you open it or send the next command. Brand-new empty sessions with no saved transcript are dropped.
- **Command availability:** the package exposes `pi-mobile` via `bin`. From a clone run `npm link` once; for a Pi package install, link it into Pi's bin directory:
  ```bash
  ln -sf ~/.pi/agent/git/github.com/offclocklabs/pi-mobile-app/bin/pi-mobile.mjs ~/.pi/agent/bin/pi-mobile
  ```
  Or invoke it directly with `node bin/pi-mobile.mjs start` / `node ~/.pi/agent/git/github.com/offclocklabs/pi-mobile-app/bin/pi-mobile.mjs start`.

## Table of contents

- [Watch the commercial](#watch-the-commercial)
- [Quick install with pi (no clone)](#quick-install-with-pi-no-clone)
- [Standalone server (without opening pi)](#standalone-server-without-opening-pi)
- [Screenshots](#screenshots)
  - [Android app / mobile PWA](#android-app--mobile-pwa)
  - [Web version (PWA)](#web-version-pwa)
- [Highlights](#highlights)
- [Architecture](#architecture)
- [Requirements](#requirements)
- [Installation](#installation)
- [Using it on your phone](#using-it-on-your-phone)
- [Web version / PWA](#web-version--pwa)
- [Android app (APK)](#android-app-apk)
- [Notifications and background](#notifications-and-background)
- [Security](#security)
- [Configuration and environment variables](#configuration-and-environment-variables)
- [Protocol](#protocol)
- [Development and tests](#development-and-tests)
- [Repository layout](#repository-layout)
- [Troubleshooting](#troubleshooting)
- [Known limitations](#known-limitations)
- [Roadmap](#roadmap)
- [Contributing](#contributing)
- [Changelog](#changelog)
- [License](#license)

## Screenshots

Every screenshot below is generated by the repository's own tests (`npm run test:visual` and `npm run test:browser`) and lives in [`docs/screens/`](docs/screens/). The PWA and the APK share the same UI; the web version adapts to large screens.

<p align="center">
  <img src="docs/screens/pi-mobile-tour.gif" width="340" alt="Animated tour of Pi Mobile: pairing, sessions workspace, chat, tools, commands, dialogs, Android and desktop screens" />
  <br/>
  <sub><strong>App tour</strong> — all mobile, Android and desktop screens in one loop</sub>
</p>

### Android app / mobile PWA

<table>
  <tr>
    <td align="center" width="33%"><img src="docs/screens/02-sessions.png" width="260" alt="Sessions workspace grouped as Needs attention, Running, Ready and Recent sessions" /><br/><sub><strong>Sessions workspace</strong> — attention first, search, saved by folder</sub></td>
    <td align="center" width="33%"><img src="docs/screens/26-tool-image.png" width="260" alt="Tool result image rendered inline in the chat workspace" /><br/><sub><strong>Images & tools</strong> — inline tool result images and lightbox</sub></td>
    <td align="center" width="33%"><img src="docs/screens/03-chat.png" width="260" alt="Chat with markdown, code and images" /><br/><sub><strong>Live chat</strong> — markdown, code, links and images</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screens/16-slash-commands.png" width="260" alt="Slash command palette" /><br/><sub><strong><code>/</code> commands</strong> — pi commands + app shortcuts</sub></td>
    <td align="center"><img src="docs/screens/17-at-files.png" width="260" alt="At-file autocomplete" /><br/><sub><strong><code>@files</code></strong> — fuzzy search in the session folder</sub></td>
    <td align="center"><img src="docs/screens/20-saved-sessions.png" width="260" alt="Saved sessions grouped by folder" /><br/><sub><strong>Saved sessions</strong> — resume any pi session</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screens/10-dialog.png" width="260" alt="Extension dialog answered from the phone" /><br/><sub><strong>Dialogs</strong> — confirm, select, input and editor</sub></td>
    <td align="center"><img src="docs/screens/42-approval-inbox.png" width="260" alt="Centralized Approval inbox sheet listing a pending agent request from another session" /><br/><sub><strong>Approval inbox</strong> — answer any session from one place</sub></td>
    <td align="center"><img src="docs/screens/43-git-diff.png" width="260" alt="Git changes sheet with branch, changed files and colored real diff" /><br/><sub><strong>Git changes</strong> — real branch, files and diff</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screens/44-split-view.png" width="260" alt="Multi-session view with two live session panes and a focused pane indicator" /><br/><sub><strong>Multi-session view</strong> — watch two live sessions together</sub></td>
    <td align="center"><img src="docs/screens/27-image-lightbox.png" width="260" alt="Image zoomed in lightbox" /><br/><sub><strong>Lightbox</strong> — tap any image to zoom</sub></td>
    <td align="center"><img src="docs/screens/25-links-images.png" width="260" alt="Conversation with attached image, links and markdown code" /><br/><sub><strong>Rich messages</strong> — links, images, code and markdown</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screens/47-archived-sessions.png" width="260" alt="Archived sessions sheet listing hidden live and saved sessions with restore controls" /><br/><sub><strong>Archived sessions</strong> — hide without ending; restore anytime</sub></td>
    <td align="center"><img src="docs/screens/48-visible-projects.png" width="260" alt="Visible projects sheet with per-project show or hide controls" /><br/><sub><strong>Visible projects</strong> — choose which folders appear</sub></td>
    <td align="center"><img src="docs/screens/41-project-filter.png" width="260" alt="Sessions workspace filtered to a single project" /><br/><sub><strong>Project filter</strong> — focus on one folder</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screens/49-manual-folders.png" width="260" alt="Drawer in My folders mode with a custom Focus folder containing a session and Unfiled sessions below" /><br/><sub><strong>Manual folders</strong> — create folders and file sessions yourself</sub></td>
    <td align="center"><img src="docs/screens/50-move-folder.png" width="260" alt="Move to folder bottom sheet listing Unfiled and custom folders for a session" /><br/><sub><strong>Move to folder</strong> — assign any session from the drawer</sub></td>
    <td align="center"><img src="docs/screens/04-drawer.png" width="260" alt="Sessions drawer grouping sessions by project folder with a grouping selector" /><br/><sub><strong>Drawer grouping</strong> — by project, by manual folder, or flat list</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screens/51-selection-toolbar.png" width="260" alt="Selected text in a chat message with a floating Reply and Quote action toolbar" /><br/><sub><strong>Selected text</strong> — Reply inline or Quote in the prompt</sub></td>
    <td align="center"><img src="docs/screens/52-quote-prompt.png" width="260" alt="Composer with a quoted excerpt block above the message input" /><br/><sub><strong>Quote in prompt</strong> — selected excerpt attached to the composer</sub></td>
    <td align="center"><img src="docs/screens/53-inline-reply.png" width="260" alt="Inline reply box under a message showing the quoted excerpt, reply text and Send reply button" /><br/><sub><strong>Inline reply</strong> — write a reply right under the excerpt</sub></td>
  </tr>
  <tr>
    <td align="center" colspan="3"><img src="docs/screens/54-file-attachment.png" width="300" alt="Composer with an attached release-notes.pdf file chip showing its name and size" /><br/><sub><strong>Any-file attachments</strong> — attach PDFs, notes, code, archives or any other file type for pi to read</sub></td>
  </tr>
</table>

<details>
<summary><strong>More app screenshots</strong> (pairing, streaming, tools, new session, commands, attachments and lightbox)</summary>
<br/>
<table>
  <tr>
    <td align="center" width="25%"><img src="docs/screens/01-pairing.png" width="200" alt="Pairing screen" /><br/><sub>Pairing</sub></td>
    <td align="center" width="25%"><img src="docs/screens/06-chat-complete.png" width="200" alt="Complete reply with toast" /><br/><sub>Reply + toast</sub></td>
    <td align="center" width="25%"><img src="docs/screens/07-tool-expanded.png" width="200" alt="Expanded tool card" /><br/><sub>Expanded tool</sub></td>
    <td align="center" width="25%"><img src="docs/screens/11-new-session.png" width="200" alt="New session sheet" /><br/><sub>New session</sub></td>
  </tr>
  <tr>
    <td align="center" width="25%"><img src="docs/screens/18-resume-sheet.png" width="200" alt="Saved sessions sheet" /><br/><sub><code>/resume</code></sub></td>
    <td align="center" width="25%"><img src="docs/screens/19-model-picker.png" width="200" alt="Model picker" /><br/><sub><code>/model</code></sub></td>
    <td align="center" width="25%"><img src="docs/screens/25-links-images.png" width="200" alt="Links and images" /><br/><sub>Links & images</sub></td>
    <td align="center" width="25%"><img src="docs/screens/05-streaming.png" width="200" alt="Streaming execution with Stop control" /><br/><sub>Streaming + Stop</sub></td>
  </tr>
  <tr>
    <td align="center" width="25%"><img src="docs/screens/39-tool-timeline.png" width="200" alt="Connected timeline of consecutive completed tool calls with Collapse tool calls control" /><br/><sub>Connected tool timeline</sub></td>
    <td align="center" width="25%"><img src="docs/screens/38-mobile-details.png" width="200" alt="Mobile Session details bottom sheet with project, model, token usage, files and recent activity" /><br/><sub>Session details sheet</sub></td>
    <td align="center" width="25%"><img src="docs/screens/47-archived-sessions.png" width="200" alt="Archived sessions sheet listing hidden live and saved sessions with restore controls" /><br/><sub>Archived sessions</sub></td>
    <td align="center" width="25%"><img src="docs/screens/48-visible-projects.png" width="200" alt="Visible projects sheet with per-project show or hide controls" /><br/><sub>Visible projects</sub></td>
  </tr>
  <tr>
    <td align="center" width="25%"><img src="docs/screens/05-streaming.png" width="200" alt="Streaming execution with Stop control" /><br/><sub>Streaming + Stop</sub></td>
    <td align="center" width="25%"><img src="docs/screens/04-drawer.png" width="200" alt="Sessions drawer grouping sessions by project folder with a grouping selector" /><br/><sub>Session drawer by project</sub></td>
    <td align="center" width="25%"><img src="docs/screens/06-chat-complete.png" width="200" alt="Complete reply" /><br/><sub>Reply complete</sub></td>
    <td align="center" width="25%"><img src="docs/screens/09-aborted.png" width="200" alt="Aborted run marked in the transcript" /><br/><sub>Aborted run</sub></td>
  </tr>
  <tr>
    <td align="center" width="25%"><img src="docs/screens/04-drawer.png" width="200" alt="Sessions drawer grouping sessions by project folder with a grouping selector" /><br/><sub>Drawer by project</sub></td>
    <td align="center" width="25%"><img src="docs/screens/51-selection-toolbar.png" width="200" alt="Selected chat text with Reply and Quote actions" /><br/><sub>Select text actions</sub></td>
    <td align="center" width="25%"><img src="docs/screens/52-quote-prompt.png" width="200" alt="Composer quote block with the selected excerpt" /><br/><sub>Quote in prompt</sub></td>
    <td align="center" width="25%"><img src="docs/screens/53-inline-reply.png" width="200" alt="Inline reply box below a message with quoted excerpt and reply text" /><br/><sub>Inline reply</sub></td>
  </tr>
  <tr>
    <td align="center" width="25%"><img src="docs/screens/54-file-attachment.png" width="200" alt="Composer with a release-notes.pdf file attachment chip" /><br/><sub>File attachments</sub></td>
  </tr>
</table>
</details>

### Web version (PWA)

The same React application is served by the hub at `http://<computer-ip>:8787` and can be installed as a PWA. On large screens the layout uses the full desktop width: a persistent sessions sidebar and centered conversation column in chat, a collapsible **Session details** panel on wide windows (opens automatically at ~1400px and can be toggled from the chat header; on mobile the same real session data opens as a bottom sheet), a side-by-side **multi-session split view**, a multi-column sessions screen, a **Computers** sheet for switching paired hubs, and a step-by-step **Connect pi** guide with a scannable PWA QR code on the pairing screen. On Android browsers, after choosing **Continue in browser** in the install popup, a prominent **Get the Android app** card with an **APK** download button stays at the top of the sessions screen (and a download link is also in the sessions drawer).

<table>
  <tr>
    <td align="center" colspan="2"><img src="docs/screens/37-desktop-workspace.png" width="820" alt="Wide desktop workspace with persistent sessions sidebar, centered conversation and collapsible Session details panel" /><br/><sub><strong>Web/PWA — wide workspace</strong> · sessions sidebar + conversation + real Session details panel</sub></td>
  </tr>
  <tr>
    <td align="center" width="50%"><img src="docs/screens/31-web-chat.png" width="520" alt="Web version — chat with persistent sessions sidebar on desktop" /><br/><sub><strong>Web/PWA — chat</strong> · wide conversation + sessions sidebar</sub></td>
    <td align="center" width="50%"><img src="docs/screens/32-web-sessions.png" width="520" alt="Web version — sessions workspace on desktop" /><br/><sub><strong>Web/PWA — sessions</strong> · attention groups and recent sessions side by side</sub></td>
  </tr>
  <tr>
    <td align="center" width="50%"><img src="docs/screens/45-desktop-split.png" width="520" alt="Desktop multi-session split view with two live conversation panes" /><br/><sub><strong>Web/PWA — split view</strong> · two live sessions, focused composer</sub></td>
    <td align="center" width="50%"><img src="docs/screens/46-computers.png" width="520" alt="Computers sheet listing two paired Pi hubs with the current computer marked" /><br/><sub><strong>Web/PWA — computers</strong> · pair and switch between local hubs</sub></td>
  </tr>
  <tr>
    <td align="center" colspan="2"><img src="docs/screens/33-web-pairing.png" width="820" alt="Web version — pairing screen with Connect pi steps and PWA QR code on desktop" /><br/><sub><strong>Web/PWA — connect pi</strong> · run <code>pi</code>, type <code>/mobile</code>, copy the URL and pairing code</sub></td>
  </tr>
  <tr>
    <td align="center" width="50%"><img src="docs/screens/34-android-install-prompt.png" width="260" alt="Android browser install popup with Download APK from GitHub" /><br/><sub><strong>Android browser</strong> — install popup with direct GitHub APK download</sub></td>
    <td align="center" width="50%"><img src="docs/screens/35-android-sessions-apk-cta.png" width="260" alt="Android sessions screen highlights the Get the Android app APK card" /><br/><sub><strong>Keep the APK within reach</strong> — Get the Android app card after Continue in browser</sub></td>
  </tr>
  <tr>
    <td align="center" colspan="2"><img src="docs/screens/36-inapp-notification.png" width="700" alt="Foreground chat showing an in-app notification toast for another session finishing" /><br/><sub><strong>Foreground notifications</strong> — silent for the active session; in-app toast when another session finishes</sub></td>
  </tr>
</table>

## Highlights

### Sessions and chat
- **Two session kinds** in one app:
  - **Terminal sessions** — you run `pi` normally; the extension attaches the session to the hub and streams events live.
  - **Hub sessions** — started from the phone via **New session**; the hub spawns `pi --mode rpc` in the chosen folder and speaks RPC to it. Idle hub processes stop after 5 minutes of inactivity and resume automatically when you open the session or send a command; sleeping sessions show a **sleeping** badge.
- **Token-by-token streaming**, collapsible thinking blocks, full markdown (headings, lists, tables, code blocks with *Copy*, inline code), errors and notices.
- **Selected-text quote and inline reply**: select part of any message text to open a floating action bar. **Reply** opens an inline reply block under that message with the quoted excerpt and a focused text box; **Send reply** sends the selected excerpt as a Markdown blockquote plus your reply and closes the block. **Quote** attaches the excerpt to a quote block inside the bottom composer (with a Remove quote button and focus), so you can write there, keep attachments, or steer a running turn. Sent quotes render as a blockquote in the user bubble. Escape dismisses the selector and clears the selection; selections are scoped to one message and work with desktop drag and mobile selection handles.
- **Tools** as a compact developer activity timeline: consecutive calls are connected chronologically and completed groups collapse with a single control; actual tool name and action, arguments, live output, distinct running/pending/completed/failed/aborted states, real durations, errors, expandable arguments/output with Copy output, and returned images (e.g. `read` on a PNG).
- **Sessions workspace**: priorities derived from real state — Needs attention (waiting for input), Running, Ready, Sleeping — with project/model/kind metadata, local search, session-type distinction (terminal vs hub-managed), saved sessions grouped by folder and deduplicated against live sessions, and a compact connection footer that opens settings. The **Sessions drawer/sidebar** has a grouping selector with three views: **By project** (collapsible project folders, attention/running projects first, per-project counts), **My folders** (user-created folders with sessions filed manually), and **Flat list**.
- **Pinned / favorite sessions**: star any live or saved session; pinned sessions appear in a dedicated **Pinned** group at the top (and first in the drawer). Pins are stored in `STATE_DIR/prefs.json` on the hub and broadcast to every connected device for that computer.
- **Archived sessions**: archive any live or saved session without ending its process or deleting its transcript. Archived sessions are hidden from the workspace, drawer, recent list and `/resume` picker, remain accessible from the **Archived sessions** sheet (header archive button), and can be restored individually; pinning an archived session restores it automatically. Archived keys are persisted in `prefs.json` and shared across devices for that computer.
- **Project filtering**: a compact project selector next to search narrows active sessions, saved sessions and counts to one working folder, with clear empty states.
- **Visible projects**: a **Visible projects** sheet beside the project filter toggles which project folders appear in the workspace, drawer, filter and saved groups. Hidden projects stay untouched on the hub (sessions keep running) and can be shown again from the same sheet or with **Show all projects**; visibility is persisted in `prefs.json` per computer.
- **Manual session folders**: in the drawer choose **My folders** to organize live sessions independently of their project. Create named folders (max 50, unique names, 60 characters), rename or delete them, and use the folder button on any session row to open **Move to folder** and pick a folder or **Unfiled**. Deleting a folder moves its sessions to Unfiled; sessions are never ended or deleted. Up to 500 assignments are persisted in `prefs.json` on the hub and shared across devices for that computer. Empty folders stay visible with a hint until sessions are moved in; hidden projects and archived sessions remain hidden from drawer counts.
- **Session details** — a collapsible desktop panel (and mobile bottom sheet) derived only from real session/transcript data: name, project path, terminal vs hub-managed type, status, duration, last activity, model/provider/id, thinking level, message count, token usage, files involved and recent tool activity. No synthetic metrics.
- **Git changes** — a dedicated sheet (desktop topbar / mobile Session tools) reads the session project's real Git state via the hub: branch and tracking, changed files (staged/unstaged/untracked), colored diff lines from `git diff HEAD`, Copy diff, Refresh and friendly non-repository errors. The client only sends a session id; the hub runs fixed Git commands in that session's folder.
- **Centralized approval inbox** — pending `confirm`/`select`/`input`/`editor` requests from all sessions are collected in one inbox accessible from the sessions header and from chat (desktop topbar / mobile Session tools). Opening a request shows the same real Agent dialog and answers the correct non-active session; terminal-only waits are listed as passive items. Nothing is auto-approved and command previews are never fabricated.
- **Multi-session view** — a split view watches up to three sessions live together: choose sessions in a picker, see each pane update in real time (the hub watches all selected sessions), focus a pane to target the shared composer, focus back or remove panes, and exit to the single-session view. Panes stack on mobile and sit side by side on desktop.
- **Multiple computers** — save multiple paired Pi hubs on this device (hostname, address and token locally), pair another from the **Computers** sheet without losing the current one, switch computers from the sessions header, drawer/settings card or sheet, and remove saved computers. Each computer keeps its own active session, notifications cursor, pinned sessions, archived sessions and hidden projects.
- **Full control**: send prompts, *steer* while running, abort, compact context and close hub sessions.
- **Multiple sessions**: side drawer to switch, remembers the last open session and reconnects after Wi‑Fi drops or hub restarts.

### Commands, files and saved sessions
- **`/` palette**: commands from your `pi` session (extensions, skills, prompt templates) + app shortcuts:
  | Command | Action |
  | --- | --- |
  | `/new [name]` | Starts a new session in the current folder |
  | `/resume` | Opens the saved sessions list for the folder |
  | `/model` | Opens the configured model picker |
  | `/thinking [level]` | Sets the reasoning level |
  | `/compact [instructions]` | Compacts context |
  | `/name <name>` | Renames the session |
  | `/abort` (or `/stop`) | Aborts the current run |
- **`@files`**: fuzzy autocomplete for files in the session folder, respecting `.gitignore` (`git ls-files`, with filesystem walk fallback), inserting `@relative/path`.
- **Saved sessions**: the sessions workspace groups `pi` history by folder; tapping a saved session starts `pi --mode rpc --session <file>` and loads the full transcript.
- **New session from the phone** with recent projects (from transcripts) or a free-form path.

### Files, images, links and media
- **Attach any file**: the composer **Attach** button, clipboard paste or drag-and-drop accepts any file type. PNG, JPEG, WebP and GIF images keep the inline image pipeline below; every other file (PDF, text, code, Markdown, JSON, CSV, docs, archives, binaries, SVG/HEIC and more) up to **20 MB** is uploaded to the hub, saved byte-for-byte under `STATE_DIR/uploads/<sessionId>/<batch>/` and listed in the prompt with its name, MIME type, size and absolute path so `pi` can read it with its tools. Up to **4 attachments** per message (images and files combined, max **22 MB** total) with a removable chip showing an image thumbnail or file icon, name and size; the same limits apply to drag-and-drop and paste.
- **Attach images to prompts**: PNG/JPEG/WebP/GIF images from the gallery/camera, clipboard paste or drag-and-drop share the 4-attachment, 22 MB total message limit; small originals are sent untouched and large ones are resized (up to 1600 px) and compressed on the device for inline vision.
- **Images render like in pi**: user attachments, images in tool results and images in extension custom messages display inline; tap to open a full-screen **lightbox**.
- **Links actually work**: markdown links, thinking blocks, tool output and user messages are clickable. In the APK a native plugin opens the system browser via `Intent.ACTION_VIEW`; in the PWA it opens a new tab. The app never navigates the WebView away from the conversation.
- **Extension dialogs**: in hub sessions, `confirm`, `select`, `input` and `editor` become native controls in the app; `notify` becomes a toast. Agent requests use an amber **Action required** hierarchy distinct from settings sheets/dialogs, show the actual request, kind and project/session context, and are never auto-approved. The **Approval inbox** collects pending requests across sessions so you can respond without switching panes.

### Background and notifications
- **Sessions run on your computer**, not on the phone: minimizing the app, switching apps, locking the screen or losing connectivity does not stop `pi`. When you return, the app reconnects and re-syncs the transcript.
- **Notification when a session finishes**: the hub queues a title + reply/error preview and broadcasts it to connected apps.
  - App visible, currently viewing the session that finished: **silent** (no toast — the reply is already on screen).
  - App visible, another session finished: **in-app toast** in the corner.
  - App in background (Android): a foreground service (`BackgroundWatchService`, `dataSync`) polls the queue every 3 s and posts a **system notification** on the “Pi sessions” channel, sharing a cursor to avoid duplicates.
  - App in background (PWA): with a hidden tab and permission, the browser `Notification` API; otherwise the toast is shown when the app is visible and the session is not active.
  - On reconnect, missed notifications are fetched via `notifications_since`.

### Visual design
- **Developer Workspace** identity: calm dark palette with consolidated semantic tokens, Pi violet reserved for primary actions/selection/focus/active execution, amber only for attention/action-required states, Inter + JetBrains Mono (technical content only), typography-led hierarchy, compact rows and 1px separators instead of nested cards.
- Mobile-first responsive layout with bottom sheets, 44px touch targets and safe-area handling; desktop uses a persistent ~300px sessions sidebar, centered conversation column (~840px max), a collapsible Session details panel on wide screens, a side-by-side multi-session split view, a Computers switcher and a multi-column sessions workspace.
- Accessible by default: visible focus, aria labels/roles, Escape/focus handling, reduced-motion support and status conveyed with text as well as color.
- **Installable PWA** with service worker and icons; **Android APK** with its own icons, splash screen, notifications and native links.

## Architecture

```mermaid
flowchart LR
  Phone["📱 Phone<br/>PWA or Capacitor APK"] <-->|"WS /ws + token/code<br/>LAN"| Hub["Zero-dependency Node.js hub<br/>:8787"]
  Hub <-->|"WS /ext<br/>loopback"| Ext["pi extension<br/>extension/index.ts"]
  Ext --> Terminal["pi in terminal<br/>(TUI)"]
  Hub <-->|"JSONL RPC<br/>stdio"| RPC["pi --mode rpc<br/>(hub sessions)"]
  Hub -->|"HTTP"| Web["web/dist<br/>PWA"]
  Phone -->|"Download APK from GitHub"| GH["GitHub Releases<br/>Pi-Mobile-debug.apk"]
  Hub -->|"GET /pi-mobile.apk → 302"| GH
  Svc["BackgroundWatchService<br/>(APK in background)"] -->|"GET /notifications<br/>every 3 s"| Hub
```

The hub (`hub/hub.mjs`) is pure Node with no production dependencies: HTTP + WebSocket (RFC 6455) implemented by hand, serves the built web app, keeps the session list and each transcript for late joiners, plus the notification queue.

| Component | Role |
| --- | --- |
| `extension/` | `pi` extension (TypeScript, loaded directly by `pi`). Attaches terminal sessions to the hub, sends events/state and executes phone commands. |
| `hub/hub.mjs` | HTTP/WebSocket server on `8787`, event relay, managed sessions (`pi --mode rpc`), file search, saved sessions and notification queue. |
| `web/` | React 19 + Vite + TypeScript app (PWA): pairing, sessions, chat, tools, composer, palettes, notifications. |
| `native/` | Capacitor 7 Android shell: app WebView + native plugins (`PiBackgroundPlugin`) and background service (`BackgroundWatchService`). |
| `scripts/` | Tests (`visual-check`, `e2e-test`, `browser-managed-test`, `native-origin-test`), icon generation, extension install and APK build. |
| `docs/screens/` | Deterministic screenshots generated by the tests and used in this README. |

## Requirements

| Use case | Requirements |
| --- | --- |
| Run hub + extension + PWA | Node.js **22+**, `pi` installed (`pi --version`), phone and computer on the same LAN (or VPN, e.g. Tailscale) |
| Build the web app | Node.js 22+, npm |
| Build the Android APK | Android SDK (platform 35), JDK 21 (`JAVA_HOME` or `~/.local/share/jdk21`), Gradle wrapper included |
| Tests | Google Chrome/Chromium (for Playwright), `pi` authenticated with a model (e2e/browser tests use the real model) |

## Installation

This section is for running from source or hacking on the repo. For normal use, prefer the one-line `pi install` above.

```bash
# 1. Clone
git clone https://github.com/offclocklabs/pi-mobile-app.git
cd pi-mobile-app

# 2. Install web app and test dependencies
npm install
npm --prefix web install

# 3. Build the PWA (web/dist)
npm run build

# 4. Register the extension with your pi (~/.pi/agent/settings.json)
node scripts/install-extension.mjs
```

Now use `pi` normally in any project:

```bash
cd ~/code-projects/my-project
pi
```

Inside `pi`, run:

```text
/mobile
```

The terminal prints the URLs and pair code, for example:

```text
📱 Pi Mobile — open on your phone connected to the same Wi-Fi:
http://192.168.0.10:8787/#pair=ABC123

Pairing code: ABC123
Android app (optional): https://github.com/offclocklabs/pi-mobile-app/releases/latest
```

The hub starts automatically the first time (and the extension respawns it if it dies). To run the hub manually: `npm run hub`.

### Quick extension install

`scripts/install-extension.mjs` only appends the extension directory to the `extensions` array in `~/.pi/agent/settings.json`, backing up the file first. To remove it: `node scripts/install-extension.mjs --remove`.

## Using it on your phone

1. Connect your phone to the same Wi‑Fi as the computer.
2. Scan the QR code printed by `/mobile` (or shown on the desktop pairing screen), or tap **Scan QR code to pair** in the app pairing screen and point the camera at it (or pick the QR image). You can also open `http://<computer-ip>:8787/#pair=YOURCODE` — pairing is automatic — or enter the address and code manually.
3. Pick an active session or a saved session, or create a **New session** by choosing the folder and a name.
4. Chat: new messages become *steer* if `pi` is working; the ■ button aborts.
5. If `pi` asks for approval in a hub session, the dialog appears as a sheet in the app. In terminal sessions dialogs remain in the terminal and the app shows “Pi needs you in the terminal”.

### Tips
- Type `/` for commands and `@` to search project files.
- Attach any file with the paperclip **Attach** button, clipboard paste or drag-and-drop. Images are sent inline for vision; other files are saved on the computer and their paths are added to the prompt so pi can read them with its tools. The model must accept images (`input: ["text","image"]`) to see image attachments inline.
- Tap any image to zoom; `Esc` or tap outside to close.
- Use the side drawer (☰) to switch sessions, create a new one or see all sessions.
- Home shows **Active sessions** and **Saved sessions** grouped by folder; sessions with no messages are hidden.

## Web version / PWA

The web version is the same React app served by the hub from `web/dist`.

```bash
npm run build        # builds web/dist (tsc + Vite)
npm run hub          # hub on 0.0.0.0:8787
npm run dev:web      # Vite dev server on :5173 (proxies /ws and /health → :8787)
```

- **Install as PWA**: Chrome Android menu ⋮ → *Install app* / *Add to Home screen*; iOS Safari Share → *Add to Home Screen*.
- **Offline shell**: the service worker (`web/public/sw.js`) caches the app shell; sessions still require the hub on the LAN.
- **Large screens**: the chat uses a persistent sessions sidebar and a wide conversation column; sessions shows the host/new-session rail, active sessions and saved sessions side by side; pairing includes the **Connect pi** steps and a **scannable QR code** for the PWA URL.
- **QR pairing**: tap **Scan QR code to pair** on the pairing screen to read the terminal/desktop QR with the live camera (Android app and HTTPS/localhost browsers) or choose a QR screenshot image; scanning fills address and code and connects automatically.
- **Android browser**: after dismissing the initial install popup with **Continue in browser**, the sessions screen keeps a highlighted **Get the Android app** card with an **APK** button (also available in the sessions drawer).
- **Updates**: the hub serves `web/dist`; after `npm run build`, reload the PWA (the service worker refreshes the cache).
- **Web app internals**: all code lives in `web/src`; build details, scripts and layout are in [`web/README.md`](web/README.md).

## Android app (APK)

The native shell in `native/` packages the same React app with Capacitor 7 and adds Android-only features: native link opening, background service and system notifications.

```bash
npm run apk
# generates Android icons, builds web, cap sync, gradlew assembleDebug
# output: dist/pi-mobile-debug.apk
```

Rebuild requirements:
- Android SDK with platform 35 (`ANDROID_HOME` or `~/Android/Sdk`);
- JDK 21 (`JAVA_HOME` or `~/.local/share/jdk21`);
- Gradle wrapper included in `native/android/gradlew`.

Install on the phone:
- Open the PWA URL on Android — the install popup offers **Download APK from GitHub**, which downloads `Pi-Mobile-debug.apk` directly from [GitHub Releases](https://github.com/offclocklabs/pi-mobile-app/releases/latest);
- or download the latest APK directly: [GitHub Releases](https://github.com/offclocklabs/pi-mobile-app/releases/latest/download/Pi-Mobile-debug.apk);
- the old hub URL `http://<computer-ip>:8787/pi-mobile.apk` redirects (302) to the same GitHub release asset; the hub no longer serves the binary itself;
- for local builds: `adb install -r dist/pi-mobile-debug.apk` (allow “install from unknown sources” on the device).

In the native app, the pairing screen asks for the computer address (`http://<lan-ip>:8787`) and the code shown by `/mobile` in `pi`. The APK is a **debug** build signed with the debug key, meant for sideloading; a store release would need a release keystore and an `assembleRelease`/AAB build.

### APK-only features
- **Links**: `PiBackgroundPlugin.openUrl` opens `http(s)/mailto/tel` via `Intent.ACTION_VIEW` in the system browser (Capacitor Browser as fallback).
- **Background notifications**: `BackgroundWatchService` (foreground service, `dataSync`) + `POST_NOTIFICATIONS` permission (Android 13+) + channels “Pi sessions” and “Pi Mobile in the background”.
- **Notification permission**: requested automatically when connecting; if denied, the system will not show alerts (the app still works and syncs on reopen).

## Notifications and background

### Where sessions run
- **Hub sessions** run as `pi --mode rpc` child processes of the hub; they keep running while active, even with no app connected (the e2e test disconnects the app, waits for the reply and reconnects). After **5 minutes** without activity (`PI_MOBILE_IDLE_TIMEOUT_MS`) an idle hub process is stopped and its session becomes **sleeping** — still listed in the app and saved sessions, and resumed automatically when opened or on the next command. Busy sessions and sessions waiting on a dialog are never stopped.
- **Terminal sessions** belong to the `pi` process on the computer; the hub only relays events. They also keep running regardless of the phone.
- When you return to the app, the WS reconnects, re-subscribes to the session and receives an updated transcript snapshot.

### How the finish notification is created
1. When a run finishes (non-aborted `agent_settled`), the hub creates a notification with a monotonic `seq`, `sessionId`, `sessionName`, `title` (`Session "name" finished` or `... finished with an error`), `body` (preview of the last reply or error), `kind` (`finished`/`error`) and `at`.
2. The hub keeps the latest 200 notifications and broadcasts `{type:"notification", notification}` to all connected apps.
3. In a visible app, a notification is shown as an in-app toast **only when `sessionId` is not the active session**; the active session finishing stays silent. When the app is hidden, it becomes a system notification (Android `PiBackground.notify` or browser `Notification` with permission). The cursor still advances so the same finish is not replayed later.
4. The hub also exposes `GET /notifications?token=...&after=<seq>` (and `baseline=1`) for the Android service.
5. The APK's `BackgroundWatchService` enters the foreground when the app goes to the background, polls the queue every 3 s, posts **one grouped system notification per session**, and advances a cursor in `SharedPreferences` shared with JS. Foreground and background delivery share the same session-keyed notification ID and skip a finish notification ID that was already posted, so the live socket and the poller cannot double-alert. Returning to the app stops the service, clears the tray/badge, and the WS reconnects; `notifications_since` catches up on anything missed.
6. On reconnect the app sends `notifications_since {after}` (using the `notificationCursor` and `notificationEpoch` from `hello`; a new epoch or lower cursor resets dedupe/cursor state) and receives `{type:"notifications", cursor, notifications}`. Live and catch-up copies of the same `seq` are delivered at most once, cursors only move forward, and a repeated toast for the same session replaces the previous toast instead of stacking.

## Security

- The hub listens on `0.0.0.0:8787` (configurable via `PI_MOBILE_PORT`). The phone app and WebSocket require a **32-hex token** or the **6-character pair code**; connections without valid credentials are rejected.
- State lives in `~/.pi/agent/mobile-bridge/` (`token`, `state.json`, `hub.log`) with `0600` permissions; the token is stable across hub restarts.
- Extension connections on `/ext` are accepted from loopback; the app only gets in with a token/code.
- Hub session commands (`create_session`, `close_session`, dialogs) are only accepted over an authenticated app connection; the hub only spawns `pi` in existing folders chosen by an authenticated user.
- `GET /notifications` also requires a token/code; the APK background service stores the address and token in the app's private `SharedPreferences` solely to poll this queue.
- Nothing leaves your local network — no telemetry, no cloud. Use it on trusted networks or behind a VPN.
- To report vulnerabilities, see [`SECURITY.md`](SECURITY.md).

## Configuration and environment variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `PI_MOBILE_PORT` | `8787` | Hub port |
| `PI_MOBILE_HOST` | `0.0.0.0` | Hub listen interface |
| `PI_MOBILE_STATE_DIR` | `~/.pi/agent/mobile-bridge` | State directory (token, `state.json`, `prefs.json`, `uploads/` for attached files, log) |
| `PI_MOBILE_HUB_PATH` | `<repo>/hub/hub.mjs` | Hub path used by the extension |
| `PI_MOBILE_IDLE_TIMEOUT_MS` | `300000` (5 min) | Stop idle hub-managed `pi` processes after this time; `0` disables. Sleeping sessions resume automatically. |
| `PI_MOBILE_PI_BIN` | pi wrapper / `pi` on PATH | Binary used for managed sessions |
| `PI_MOBILE_MANAGED` | — | Set by the hub on child `pi --mode rpc` processes; the extension does not attach to them |
| `PI_MOBILE_EXTRA_EXTENSION` | — | Loads extra extensions in hub sessions (used by tests) |
| `PI_CODING_AGENT_SESSION_DIR` | `~/.pi/agent/sessions` | Saved sessions directory read by the hub (supports grouped and flat layouts) |
| `PI_SETTINGS_FILE` | `~/.pi/agent/settings.json` | File modified by `scripts/install-extension.mjs` |
| `CHROME_PATH` | `/usr/bin/google-chrome` | Browser used by the Playwright tests |

## Protocol

### Extension ↔ hub (`/ext`)
- Extension → hub: `attach` (session + transcript, including `image` blocks), `event` (normalized `pi` events with full `message.content`), `state` (metadata/status patch), `cmd_result`.
- Hub → extension: `cmd` (including `prompt`, `list_commands`, `list_models`, `set_model`, `set_name`, `set_thinking_level`, `compact`, `list_files`), `dialog_response`.

### Hub ↔ `pi --mode rpc` (stdio JSONL)
- Commands: `get_state`, `get_messages`, `get_commands`, `get_available_models`, `set_model`, `set_session_name`, `set_thinking_level`, `prompt` (with `streamingBehavior` and `images: ImageContent[]`), `abort`, `compact`, `extension_ui_response`.
- Events: `message_*`, `tool_execution_*`, `agent_*`, `session_info_changed`, `thinking_level_changed`, `compaction_end`, `extension_ui_request` (dialogs/notify) — normalized to the same shape as extension events.

### App ↔ hub (`/ws?token=...`)
- Hub → app: `hello` (with `notificationCursor`, `notificationEpoch`, `hostname` and workspace `prefs`), `sessions`, `session` (primary snapshot), `watched_session` (snapshot for a watched non-active session), `session_state`, `event`, `notification`, `notifications`, `session_removed`, `cmd_result`, `create_result`, `projects`, `sessions_list`, `files`, `dialog_result`, `prefs_updated`, `prefs_result`, `git_diff_result`.
- App → hub: `subscribe`, `unsubscribe`, `watch_sessions {sessionIds}`, `set_pinned {key, pinned}`, `set_archived {key, archived}`, `set_project_hidden {path, hidden}`, `set_folders {folders}`, `set_session_folder {key, folderId}`, `git_diff {sessionId}`, `cmd` (`prompt {text, images?, files?}`, `abort`, `compact`, ...), `create_session {cwd, name?}`, `close_session`, `list_projects`, `list_files`, `list_sessions`, `resume_session`, `dialog_response` (with `sessionId` and `requestId`), `notifications_since`, `ping`.
- **Multi-session watching (additive)**: `watch_sessions` keeps a bounded set of extra sessions subscribed on the same app connection alongside the primary `subscribe` session. Non-active watched sessions receive `watched_session` snapshots plus live `event`/`session_state` updates; the primary contract is unchanged.
- **Any-file attachments (additive)**: `prompt` accepts an optional `files` array of `{name, mimeType, data}` base64 objects. The hub validates up to 8 files per prompt (the app sends up to 4 combined attachments), 20 MB per file and 30 MiB of base64 data per message (the app caps total attachments at 22 MB), sanitizes names and writes the bytes (mode `0600`) under `STATE_DIR/uploads/<sessionId>/<batch>/` before forwarding the prompt to either the terminal extension or a hub-managed `pi --mode rpc` process. `files` is stripped and the prompt text gains `Attached files saved on the computer:` with each file's name, MIME type, size and absolute path; the extension/RPC prompt contract itself is unchanged. Inline `images` remain separate for vision.
- **Workspace preferences (additive)**: `STATE_DIR/prefs.json` stores bounded lists `pinned`, `archived` and `hiddenProjects` (max 200 strings each), plus `folders` (max 50 `{id, name}` objects; unique id and case-insensitive name, name ≤ 60 chars) and `sessionFolders` (max 500 `{sessionKey: folderId}` entries pointing at existing folders). `set_pinned {key, pinned}`, `set_archived {key, archived}`, `set_project_hidden {path, hidden}`, `set_folders {folders}` and `set_session_folder {key, folderId}` update the matching prefs, persist them, broadcast `prefs_updated` to all apps and reply `prefs_result` with the full `prefs` object (`ok: false` + error for invalid keys, unknown folders or limits). `hello` carries `prefs` so pins, archives, hidden projects, manual folders and assignments survive reloads and hub restarts. Archiving a pinned key removes the pin, pinning an archived key removes the archive; deleting a folder (`set_folders` without it) unfiles its sessions; hidden projects and manual folders are workspace-only filters: sessions keep running and transcripts are never deleted.
- **Git changes (additive)**: `git_diff {sessionId}` asks the hub to run fixed read-only Git commands (`rev-parse`, `status --porcelain`, `diff HEAD --no-color --no-ext-diff --unified=3`) in that live session's working folder, returning `{branch, tracking, files, diff, truncated, clean}` in `git_diff_result`. Arbitrary paths and Git arguments are never accepted; output is bounded/truncated.
- **Approvals (additive behavior)**: `dialog_response` already accepted `sessionId`; the app uses it to answer pending dialogs from the centralized inbox for any session, not only the active one. Pending dialog summaries remain in the regular `sessions` list.
- Protocol images use `{type:"image", data: base64, mimeType}` (PNG/JPEG/WebP/GIF), with a hub limit of 8 images per command (the app sends up to 4) and WebSocket frames up to 32 MB.
- HTTP: `GET /health`, `GET /pi-mobile.apk` (302 redirect to GitHub Releases), `GET /notifications?token=...&after=<seq>&baseline=1`.

## Development and tests

```bash
npm run build          # build web/dist (tsc + Vite)
npm run hub            # run hub manually (port 8787)
npm run hub:start      # start hub via the pi-mobile CLI (no pi needed)
npm run hub:stop       # stop hub and keep it stopped
npm run hub:status     # show standalone hub status and pairing info
npm run dev:web        # Vite dev server (proxies /ws and /health → 8787)
npm run apk            # build Android APK (Capacitor + Gradle)
npm run icons          # generate PWA icons from the brand SVG
npm run icons:android  # generate Android icons from the SVG
```

### Test suite

| Script | Checks | Coverage |
| --- | --- | --- |
| `npm run test:visual` | **93** | Isolated hub + deterministic simulated extension: pairing, QR scanner auto-pair, active and saved sessions, pinning live and saved sessions, archiving/restoring live and saved sessions, project filtering, showing/hiding projects in the visible-projects sheet, drawer grouping selector (by project, manual folders, flat list), manual folders (create, move session via picker, rename, delete and unfile), selected chat text quote in composer and inline reply (blockquote rendering, focus, send, Escape dismissal), any-file attachment chip and upload (hub saves the exact binary bytes and adds the path to the prompt, including a >10 MB file up to the 20 MB limit), centralized approval inbox aggregation and answering a non-active session, real Git repository diff, multi-session picker/live watch/focus/exit on mobile and desktop, multi-computer pairing/listing/switching, chat, connected/collapsible tool timeline, mobile Session details sheet, streaming, abort, dialogs, new session, `/` commands, `@` files, `/resume`, `/model`, images, links, lightbox, foreground notification routing (silent active session, toast for another session), desktop web layout checks (persistent sidebar, wide chat, wide three-panel workspace with collapsible Session details panel, multi-column sessions, connect-pi guide, QR code), GitHub APK redirect, Android install popup and Android sessions APK CTA checks. Generates `docs/screens/`. |
| `npm run test:e2e` | **61** | Real `pi` in RPC mode + real model: hub auto-start, attach, prompt, images through the extension and managed RPC, recovery after killing the hub, managed sessions, real dialogs, commands/models/thinking/files, saved sessions, `/notifications` endpoint, a session continuing with no app connected and finish notification. |
| `npm run test:browser` | **23** | Real mobile Chrome against hub + real `pi`: creates a session, `@`, `/name`, `/model`, attaches a real image via the composer, sends a prompt to the real model and gets a reply, checks `/resume`, `/imgtest` with image + link, active-session finish stays silent, real dialogs, closes the session. Generates extra screenshots. |
| `npm run test:native` | **8** | Simulated Capacitor native origin (`http://localhost`) against a cross-origin hub: CORS, pairing, `PiBackground` plugin (configure, permission, `openUrl`, `notify` while hidden, shared cursor), plus Android adaptive launcher foreground safe-zone check. |
| `npm run test:cli` | **23** | `pi-mobile start/status/stop/restart` and `/mobile-server start/status/stop` inside pi: standalone hub with no `pi` session, pairing, `create_session` from the app, idempotent start, stopped marker blocks extension respawn, extension reconnects after CLI start, slash commands start/stop the detached hub. |
| `npm run test:idle` | **14** | Real hub + `pi`: managed session sleeps after idle timeout (process terminated, sleeping summary, saved list), auto-resumes on command or subscribe with the same session id and transcript, empty never-persisted session dropped with its process, close terminates the process. |

The e2e and browser tests use the model configured in your `pi` and a single short call per step; run them with `pi` authenticated. Tests aim to be deterministic and quick (a few minutes total).

## Repository layout

```text
pi-mobile-app/
├── extension/
│   ├── index.ts             # pi extension (hub auto-start, events, commands)
│   └── package.json         # pi package manifest
├── hub/
│   └── hub.mjs              # HTTP + WebSocket + RPC sessions + search + notifications
├── web/                     # React + Vite + TS app (PWA)
│   ├── public/              # manifest, service worker, icons
│   ├── src/
│   │   ├── components/      # Pairing, SessionsScreen, ChatScreen, Composer, ImageBlock...
│   │   ├── lib/             # useBridge, events, images, links, background, markdown...
│   │   └── app.css
│   ├── dist/                # prebuilt PWA served by the hub (tracked for pi installs)
│   └── README.md            # web version documentation
├── native/                  # Capacitor Android shell
│   ├── capacitor.config.json
│   └── android/app/src/main/
│       ├── java/com/pimobile/app/  # MainActivity, PiBackgroundPlugin, BackgroundWatchService
│       ├── res/             # icons, splash, notification drawable
│       └── AndroidManifest.xml
├── scripts/                 # tests, APK build, icons, extension installer
├── dist/                 # local APK build output (attached to GitHub Releases, not tracked)
├── docs/screens/            # screenshots generated by the tests (used in this README)
├── docs/media/              # commercial video + poster used in this README
├── README.md                # this file
├── CHANGELOG.md             # version history
├── CONTRIBUTING.md          # contributing guide and Conventional Commits
├── SECURITY.md              # security policy
└── LICENSE                  # MIT
```

## Troubleshooting

| Symptom | Likely cause / fix |
| --- | --- |
| “Could not find Pi Mobile at that address” while pairing | Check the IP and port printed by `/mobile`; verify firewall (`8787/tcp`) and that the phone is on the same network/VPN. Open `http://<ip>:8787/health` in the phone browser. |
| App cannot connect in the APK | Use the latest APK; the address must include `http://` (e.g. `http://192.168.0.10:8787`). Local HTTP requires `usesCleartextTraffic` (already enabled in the APK). |
| Links do not open in the APK | Update to APK 0.5.0+ (native `openUrl` plugin); make sure a browser is installed. In the PWA, allow pop-ups for the site. |
| Attached image is not seen by the model | Confirm the selected model accepts images (`input: ["text","image"]`). `pi` warns when a model does not support images; the attachment still shows in the transcript. |
| No finish notification on Android | Grant notification permission (Android 13+) in app settings; disable battery optimizations for Pi Mobile; open the app at least once after pairing (the service is configured on connect). If the app is force-stopped the service dies — sessions keep running on the hub and sync on reopen. |
| Duplicate or repeated notifications | The cursor is shared between app and service; if the hub restarts the queue restarts and the cursor resets automatically. |
| Port 8787 already in use | Run on another port: `pi-mobile start --port 9797` (or `PI_MOBILE_PORT=9797 node hub/hub.mjs`) and also set `PI_MOBILE_PORT=9797` in the extension/`pi` environment. |
| Hub keeps starting after `stop` | Make sure you used `pi-mobile stop` (it writes the `stopped` marker); starting it again with `pi-mobile start` or `/mobile` clears the marker. |
| Hub session stopped by itself | It was idle for `PI_MOBILE_IDLE_TIMEOUT_MS` (5 min default). It stays listed as **sleeping**; open it from the app or send a message to resume automatically. Set `PI_MOBILE_IDLE_TIMEOUT_MS=0` to disable idle shutdown. |
| PWA shows an old screen after updating | Reload with cache cleared or unregister the service worker; after `npm run build` the hub already serves the new files. |
| `/mobile` is not available in `pi` | Run `node scripts/install-extension.mjs` and restart `pi`; check the `extensions` field in `~/.pi/agent/settings.json`. |
| Saved sessions list is empty | Check `PI_CODING_AGENT_SESSION_DIR` / `~/.pi/agent/sessions`; sessions with no messages are hidden. |

## Known limitations

- **Dialogs in terminal sessions**: `pi` handles dialogs inside the TUI process; the extension cannot intercept them. They stay in the terminal and the app shows a notice. Use **New session** from the phone to answer dialogs in the app.
- **Hub sessions** are owned by the hub and stored as normal `pi` sessions under `~/.pi/agent/sessions`. Idle processes are stopped after 5 minutes (`PI_MOBILE_IDLE_TIMEOUT_MS`) and appear as **sleeping**; the hub resumes them on demand. Running `pi-mobile stop` or closing the hub terminates managed children, and sessions remain available from **Saved sessions**/`/resume`.
- **Saved sessions**: the hub reads `~/.pi/agent/sessions` (or `PI_CODING_AGENT_SESSION_DIR`), grouping by folder; sessions from other folders appear on the home screen and can be opened.
- **`@files`**: index capped at ~5000 files, skipping `node_modules`, `dist`, `build` etc. and `.gitignore` in git repositories.
- **Files and images in prompts**: up to 4 attachments per message (images and files combined, max 22 MB total). PNG/JPEG/WebP/GIF images are sent inline for vision (max 20 MB source each; large images are resized to up to 1600 px and recompressed on the device; the selected model must accept image input). Every other file is uploaded byte-for-byte (max 20 MB each) and saved under `STATE_DIR/uploads/<sessionId>/<batch>/`; the prompt lists its path so `pi` can read it with its tools — the phone never renders or executes those files. Uploaded files remain on the computer until you delete them, and unsupported image types (e.g. SVG, HEIC) are handled as generic files.
- **Android background notifications**: require notification permission; the foreground service shows the persistent notification “Pi Mobile — Watching your sessions in the background”. On Android 15, `dataSync` services are time-limited in the background and the system may stop it (hub sessions keep running; reopening the app re-syncs the transcript and pending notifications). Swipe-kill/force-stop or aggressive battery optimization can also stop the service.
- **PWA in background**: notifications with a hidden tab depend on browser permission and the tab staying alive; on reconnect, missed notifications appear as toasts. The service worker only caches the app shell; sessions still require the hub on the LAN.
- **No built-in HTTPS**: use on a LAN or via VPN/Tailscale. For a full installable PWA outside `localhost`, put an HTTPS proxy in front of the hub (the hub speaks plain HTTP).
- **Multi-computer support**: multiple computers are stored as local connection profiles and switched one active hub at a time (sessions are not aggregated from several hubs in one list). Each computer keeps its own active session, notification cursor, pinned sessions, archived sessions and hidden projects on its hub.
- **Multi-session view**: watches up to three active sessions side by side; the composer always replies to the focused pane. A sleeping companion wakes when focused; it is not woken just by watching.
- **Git changes**: shows the working-tree diff against `HEAD` for the session's project folder (branch, status, tracked/untracked files, truncated diff). It is read-only and does not stage, commit or browse history.
- **Approval inbox**: requests from hub-managed sessions are answerable from the inbox; prompts that `pi` keeps in a terminal TUI are listed as passive “Waiting in the terminal” items.
- **Manual folders**: organize live sessions in the drawer into up to 50 named folders (500 assignments); saved sessions remain grouped by project folder, and folders are shared per computer via `prefs.json` (not aggregated across computers). Removing a folder moves its sessions to Unfiled.
- **Selected-text quote / inline reply**: selecting text in the focused main chat message stream shows the floating **Reply** / **Quote** actions; selections spanning multiple messages are ignored, split-view panes do not show the selector, and inline replies are text-only (use **Quote** in the composer to attach images). Quote text is sent as a Markdown blockquote (`> excerpt`) followed by your reply; the selected rendered text is quoted as plain text.
- **Debug APK**: signed with the debug key, for sideloading; not a store build.

## Roadmap

- [ ] Follow-up queue support and session tree/fork/clone navigation in the app
- [ ] Optional HTTPS/TLS in the hub (installable PWA from any origin)
- [ ] Signed release build (AAB) and distribution via GitHub Releases
- [ ] iOS support (Capacitor) for the same codebase
- [ ] More notification options (sound/vibration, grouping by session, quiet hours)
- [ ] Additional UI languages (e.g. pt-BR)

Suggestions and fixes are welcome — open an issue or send a PR following [`CONTRIBUTING.md`](CONTRIBUTING.md).

## Contributing

Contributions are very welcome! Please read [`CONTRIBUTING.md`](CONTRIBUTING.md) before opening a PR. Key points:

- **Conventional Commits**: `feat(scope): ...`, `fix(scope): ...`, `docs: ...`, `test: ...`, `refactor: ...`, `chore: ...`, etc.
- Keep code, UI, documentation and new copy in English.
- Run the relevant tests (`npm run test:visual` whenever touching the UI; `test:e2e`, `test:browser`, `test:native` when applicable).
- For UI changes, update the screenshots under `docs/screens/` as needed.

## Changelog

Full version history is in [`CHANGELOG.md`](CHANGELOG.md). Latest version: **0.11.3** (deduplicated/grouped finish notifications with tray badge cleanup on resume; Android adaptive launcher icon sized inside the safe zone; attach any file type in chat — images stay inline for vision, all other files upload to the hub with a path listed for pi — plus selected-text quote/inline reply, archived sessions, visible project folders, drawer grouping by project or manual folders, pinned/favorite sessions, project filtering, centralized approval inbox, real Git changes sheet, multi-session split view, multiple-computer switching, Session details panel/sheet, connected tool timeline and refreshed tour GIF/screenshots).

## License

MIT © [offclocklabs](https://github.com/offclocklabs). See [`LICENSE`](LICENSE).

## Acknowledgements

- [`pi`](https://pi.dev) and the pi extension community.
- [Dieik Ramos](https://github.com/DieikRamos) — creator of Pi Mobile — and everyone who contributes to the project.
- UI inspiration: Paseo and Rex.
- Built with React, Vite, Capacitor, marked, DOMPurify, lucide-react and Playwright.
