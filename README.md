<div align="center">

<img src="docs/assets/banner.png" alt="Flux: Share. Receive. Disappear." width="100%">

<br><br>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="public/flux-logo-dark.svg">
  <img alt="Flux" src="public/flux-logo-light.svg" width="240">
</picture>

### Anonymous · Ephemeral · End-to-end encrypted file sharing

Send files directly between devices. No accounts. No cloud storage. When the transfer is done, the session disappears.

<br>

[![CI](https://github.com/rudro9/flux/actions/workflows/ci.yml/badge.svg)](https://github.com/rudro9/flux/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-4A7FA7.svg)](LICENSE)
![React](https://img.shields.io/badge/React-18-1A3D63?logo=react&logoColor=B3CFE5)
![TypeScript](https://img.shields.io/badge/TypeScript-5-1A3D63?logo=typescript&logoColor=B3CFE5)
![Vite](https://img.shields.io/badge/Vite-6-1A3D63?logo=vite&logoColor=B3CFE5)
![WebRTC](https://img.shields.io/badge/WebRTC-P2P-1A3D63)
![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-1A3D63?logo=cloudflare&logoColor=B3CFE5)

**[Live demo](https://YOUR-VERCEL-URL.vercel.app)** · **[Documentation](docs/)** · **[Security model](docs/SECURITY.md)** · **[Report a vulnerability](SECURITY.md)**

</div>

---

## Why Flux

Most file-sharing tools upload your files to someone else's server, ask you to sign up, and keep data longer than you need.
Flux does the opposite:

- Files go **straight from one device to the other** over WebRTC. A relay is used only when the network blocks a direct path, and it only ever sees encrypted data.
- Everything is **encrypted on the sender's device** before it leaves, using keys that only the two devices know.
- A short **verification number** shown on both screens lets people confirm nobody is tampering with the connection.
- The temporary session, pairing code and keys are **destroyed after the transfer**.

> **Honest by design.** Flux is private by design, not anonymous in an absolute sense, and it has not been independently audited.
> See [what it protects and what it doesn't](#security-and-privacy).

## Screenshots

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/01-hero.png" alt="Flux landing page"><br><sub><b>Landing page</b> · Liquid-marble background and animated device link</sub></td>
    <td width="50%"><img src="docs/screenshots/03-pairing.png" alt="Pairing code and QR code"><br><sub><b>Create a session</b> · Pairing code and QR for the other device</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/04-verify.png" alt="Verification number shown for both devices to compare"><br><sub><b>Verify</b> · Both devices show the same 6-digit number</sub></td>
    <td width="50%"><img src="docs/screenshots/05-incoming.png" alt="Receiver reviews incoming files"><br><sub><b>Review</b> · The receiver sees the files before accepting</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/06-progress.png" alt="Live transfer progress"><br><sub><b>Transfer</b> · Progress, speed, time left and connection type</sub></td>
    <td width="50%"><img src="docs/screenshots/07-complete.png" alt="Session ended confirmation"><br><sub><b>Disappear</b> · The session ends and keys are released</sub></td>
  </tr>
</table>

<details>
<summary><b>More screenshots</b></summary>
<br>
<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/02-how-it-works.png" alt="How it works section"><br><sub>How it works</sub></td>
    <td width="50%"><img src="docs/screenshots/02b-send.png" alt="Choosing files to send"><br><sub>Choosing files to send</sub></td>
  </tr>
  <tr>
    <td colspan="2" align="center"><img src="docs/screenshots/08-mobile.png" alt="Flux on a phone" height="520"><br><sub>Mobile layout</sub></td>
  </tr>
</table>
</details>

## Features

| | |
|---|---|
| **Direct peer-to-peer** | WebRTC DataChannels connect the two browsers directly whenever the network allows it |
| **Encrypted relay fallback** | A TURN relay forwards already-encrypted traffic when a direct path is blocked. Relay-only mode hides your IP from the other device |
| **End-to-end encryption** | ECDH P-256 key agreement, HKDF-SHA-256 key derivation, AES-256-GCM per message, all through the Web Crypto API |
| **Verified pairing** | Commit-then-reveal key exchange plus a 6-digit verification number both people compare |
| **QR or code pairing** | Scan a QR code or type an 8-character code. The code is never used as an encryption key |
| **Large files, bounded memory** | Files are streamed in small chunks with back-pressure, so memory use stays flat. Saves straight to disk in Chromium browsers |
| **Multiple files** | Several files per session, each verified with its own integrity digest before success is reported |
| **Tamper-evident** | Edited, dropped, replayed or reordered messages stop the transfer. Nothing is reported as received unless it verified |
| **Temporary sessions** | Sessions expire on their own and are deleted after completion, cancellation or failure |
| **No accounts, no trackers** | No sign-up, no analytics, no ads, no third-party scripts or fonts |

## How it works

```mermaid
sequenceDiagram
    participant S as Sender
    participant W as Signaling Worker
    participant R as Receiver
    S->>W: Create session (HTTPS)
    W-->>S: Pairing code + secret token
    R->>W: Join with the code (WebSocket)
    R->>S: Key commitment (relayed by the Worker)
    S->>R: Sender public key
    R->>S: Receiver public key + nonce
    Note over S,R: Both screens show the same 6-digit number. People compare it.
    S-->>R: Encrypted files over WebRTC (direct, or via TURN relay)
    R->>S: Integrity verified, transfer complete
    Note over S,W: Session destroyed · keys released from the page
```

The signaling Worker only passes short setup messages. **File data never goes through it**, and the relay (if used) cannot read it.

## Security and privacy

| Question | Answer |
|---|---|
| Are my files stored on a server? | No. They go device to device. The signaling server stores only a short-lived session record (state, expiry, hashed tokens). |
| Who can read the files? | Only the two devices. Encryption keys never leave them. |
| What if the network or server tampers with the connection? | The verification number won't match. **This only protects you if both people actually compare it.** |
| Can the receiver's copy be deleted remotely? | No. "Disappear" means the *session* ends. A file the receiver saved stays on their device. |
| Is it anonymous? | No. A direct connection reveals each device's IP address to the other. Relay-only mode hides it from the peer, but not from the relay or Cloudflare. |
| Has it been audited? | **No.** The cryptography uses standard primitives composed in a custom protocol and has not been independently reviewed. |

Details: [`docs/SECURITY.md`](docs/SECURITY.md) (threat model) · [`docs/CRYPTOGRAPHY.md`](docs/CRYPTOGRAPHY.md) · [`docs/PRIVACY.md`](docs/PRIVACY.md)

## Tech stack

| Area | Technology |
|---|---|
| Frontend | React 18, TypeScript, Vite, Tailwind CSS 4, Motion, Lucide |
| Networking | WebRTC DataChannels, STUN/TURN, WebSocket signaling |
| Backend | Cloudflare Workers, Durable Objects (one per pairing code) |
| Cryptography | Web Crypto API: ECDH P-256, HKDF-SHA-256, AES-256-GCM, SHA-256 |
| Testing | Vitest, Playwright |
| Hosting | Vercel (site), Cloudflare (signaling and TURN) |

## Project structure

```text
src/
  components/      UI: navigation, hero, sections, transfer workspace
  hooks/           React hooks that own the send / receive sessions
  services/
    crypto/        handshake, secure channel, integrity digests
    transfer/      wire format, sender/receiver, chunking, back-pressure, save sinks
    webrtc/        peer connection, ICE restart, DataChannel transport
    signaling/     WebSocket client
    session/       SenderSession / ReceiverSession orchestration
workers/signaling/ Cloudflare Worker + Durable Objects (pairing server)
e2e/               Playwright end-to-end tests and screenshot capture
docs/              architecture, security, cryptography, privacy, deployment, testing
```

Business logic lives in `src/services` and is independent of the UI. See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## Getting started

**Requirements:** Node.js 20+ and a modern browser (Chrome, Edge, Firefox or Safari).

```bash
git clone https://github.com/rudro9/flux.git
cd flux
```

**1. Start the pairing server** (terminal 1)

```bash
cd workers/signaling
npm install
npx wrangler dev          # http://localhost:8787
```

**2. Start the website** (terminal 2, project root)

```bash
cp .env.example .env.local      # Windows: copy .env.example .env.local
npm install
npm run dev                     # http://localhost:5173
```

**3. Try it.** Open the site in two windows (one normal, one private). Choose a file in window A and press *Create session*.
In window B choose *Receive* and enter the code. Compare the two numbers, confirm on both, then accept.

### Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the website in development |
| `npm run build` | Type-check and build for production |
| `npm test` | Unit and integration tests (crypto, transfer engine, sessions, signaling logic) |
| `npm run e2e` | Playwright test: two real browsers pair, verify and transfer a file |
| `npm run screenshots` | Regenerate the screenshots in `docs/screenshots/` |

## Deployment

1. **Pairing server:** `npx wrangler deploy` from `workers/signaling` (Cloudflare Workers; the free plan works).
2. **Website:** import the repository into [Vercel](https://vercel.com) and set `VITE_SIGNALING_URL` to the Worker URL.
3. **Allow the site:** add the Vercel URL to `ALLOWED_ORIGIN` in `workers/signaling/wrangler.toml` and redeploy the Worker.
4. **Optional TURN relay:** add a Cloudflare TURN key (`TURN_KEY_ID` variable, `TURN_API_TOKEN` secret) so Flux can connect across restrictive networks.

Step-by-step instructions: [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md). No secrets belong in the repository or in `VITE_` variables.

## Project status

Flux is an early-stage project. Be clear about what is and isn't verified:

- **Covered by automated tests:** the handshake and encryption (tamper, replay, reorder, reflection, bad keys), the transfer engine (chunking, back-pressure, cancel, integrity), session orchestration, and the signaling state machine, using simulated connections.
- **Covered by the Playwright test:** a full transfer between two browser windows on one machine.
- **Still to verify on real hardware and networks:** phone-to-computer transfers, transfers across different networks, TURN relay, very large files.
- **Not built yet:** resuming an interrupted transfer.

The full checklist is in [`docs/TESTING.md`](docs/TESTING.md).

## Roadmap

- [ ] Resume interrupted transfers
- [ ] Real-device and cross-network test results
- [ ] Optional abuse protection (Cloudflare Turnstile)
- [ ] Folder transfer
- [ ] Installable app (PWA)
- [ ] Independent security review

## Contributing

Issues and pull requests are welcome. Please run `npm test` and `npm run build` before opening a PR.
For security problems, see [`SECURITY.md`](SECURITY.md) instead of opening a public issue.

## License

Released under the [MIT License](LICENSE).

## Author

**Created by [Ashanur Islam Rudro](https://www.rvrudro.me)** · [GitHub @rudro9](https://github.com/rudro9)

<div align="center"><sub>Share. Receive. Disappear.</sub></div>
