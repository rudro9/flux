# Flux security: threat model

Flux is **private by design, not anonymous**. This document says what it defends against and what it does not.
It has not been audited or penetration-tested. Do not describe it as such.

## What is protected
File contents and names (end-to-end encrypted), the session keys (never leave the two devices), and the integrity of
each file (verified before success is reported).

## Who we defend against
| Adversary | Defence | Residual risk |
|---|---|---|
| Passive network observer | WebRTC (DTLS) plus application-layer AES-256-GCM on top | Sees IPs, timing and transfer size |
| Malicious or compromised signaling server (or an attacker in the middle) | Keys are agreed with ephemeral ECDH; commit-then-reveal plus a 6-digit SAS that both users compare | **Only works if the users really compare the number.** About a 1-in-a-million chance per attempt that an active attacker goes unnoticed |
| TURN relay operator | Relay only forwards already-encrypted data | Knows both IPs, timing and volume |
| Someone guessing pairing codes | 8 symbols (40 bits), rate limits per IP, 10-minute lifetime, one receiver per session, hashed tokens, SAS still required | A guessed code lets an attacker try to join, not read files. The SAS must still match |
| Hijacking a session after pairing | Single receiver slot claimed with a secret token; sender needs a secret token; 2 sockets max per role | None known |
| Replay of old codes or messages | Sessions deleted after use or expiry; strictly sequential message counters; AAD binds position | None known |
| Malicious sender (receiver's risk) | Receiver validates count, sizes, names, order and digests; names sanitised; no overwrites; user must accept | A sender can still send harmful *content*. Only accept files from people you know |
| Malicious receiver | Sender only sends after the SAS is confirmed and the receiver accepts | The receiver keeps whatever they receive |
| Resource exhaustion | Message size and rate limits, socket caps, session TTL, per-IP create/join limits | No CAPTCHA/Turnstile yet; a large botnet could still cause cost or noise |
| Malformed signaling input | Strict parsing, whitelist of kinds, size limits | |
| Malicious web page content | Strict CSP, no third-party scripts, fonts self-hosted, no analytics | See "trust in the app code" below |

## Assumptions
- Users compare the SAS honestly and out of band (looking at both screens, or calling each other).
- Browsers' Web Crypto and WebRTC implementations are correct.
- The website is delivered over HTTPS from a host you control.

## Known limitations
- **Trust in app code:** if the hosting or build pipeline is compromised, an attacker can ship code that leaks keys. End-to-end encryption in a web app cannot prevent that.
- **IP exposure:** a direct connection reveals each device's IP to the other. Relay-only mode hides it from the peer but not from the relay or Cloudflare.
- **Metadata:** Cloudflare sees IPs, pairing codes, timing and message sizes of signaling. The relay sees traffic volume.
- **Memory:** JavaScript cannot wipe memory. Keys are dropped by releasing references only.
- **Receiver's copy:** Flux cannot delete a file once the receiver has saved it.
- **No resume:** an interrupted transfer fails and must restart.
- **Fallback saving** holds the whole file in memory (limit 512 MiB) in browsers without the File System Access API.
- **Cryptography:** custom composition of standard primitives (see `CRYPTOGRAPHY.md`). A reviewed protocol such as a PAKE or the Noise framework would be a stronger long-term choice.
- **CSP:** `style-src 'unsafe-inline'` is allowed because the animation library sets inline styles. `connect-src` allows any `*.workers.dev`; tighten it to your exact Worker domain (or a custom domain) in `vercel.json`.

## Not yet done
Independent code review, penetration test, Turnstile or similar abuse protection, dependency audit automation, and
tests across real networks and devices (see `TESTING.md`).

## Reporting
Report suspected vulnerabilities privately to the project owner before publishing details.
