# Security Policy

## Reporting a vulnerability

Please **do not** open a public issue for security reports. Use GitHub's private
vulnerability reporting for this repository (`Security` → `Report a vulnerability`)
or reach the maintainers privately through the [offclocklabs organization](https://github.com/offclocklabs).

Include the affected version/commit, reproduction steps, impact and any suggested
fix. You can expect an acknowledgement within a few days.

## Threat model

Pi Mobile is designed for a trusted local network (home/office Wi‑Fi) or a private
VPN such as Tailscale. The hub binds to `0.0.0.0:8787` and speaks plain HTTP/WS:

- The phone app and the `/ws` WebSocket require the 32-hex token or the 6-character
  pairing code. Unauthenticated HTTP/WS requests are rejected (except `/health` and
  the debug APK download).
- Extension connections on `/ext` are accepted from loopback (`127.0.0.1` / `::1`)
  or with the token.
- Hub sessions (`pi --mode rpc`) are spawned only in existing directories chosen by
  an authenticated app connection; `close_session` only affects hub-owned sessions.
- `GET /notifications` requires a token or pairing code. The Android background
  service stores the hub URL and token in the app's private `SharedPreferences`
  only to poll this queue.
- Nothing is sent to any cloud service or third party. Session data, images and
  transcripts stay between the hub, the local `pi` process and the paired phone.

## Hardening recommendations

- Do not expose port `8787` directly to the public internet. Use a VPN (Tailscale,
  WireGuard) or an HTTPS reverse proxy with authentication.
- Use a strong pairing code if you change the token; state files live under
  `~/.pi/agent/mobile-bridge/` with mode `0600`.
- Rotate the token by deleting `~/.pi/agent/mobile-bridge/token` and restarting the
  hub and the app pairing if a device is lost.
- Treat the debug APK as development software; build a signed release with your own
  keystore before distributing it.

## Supported versions

Only the latest released minor version (`0.5.x` at the time of writing) receives
security fixes.
