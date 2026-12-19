# Privacy: who sees what

| Party | Can see | Cannot see |
|---|---|---|
| Sender and receiver browsers | The files, names, each other's IP (direct mode) | |
| Cloudflare Worker (signaling) | Both IPs, the pairing code, session timing, public keys, connection setup data (which includes network addresses), session state | File contents, file names, encryption keys |
| TURN relay (only if needed) | Both IPs, timing, traffic volume | File contents (encrypted end to end) |
| Vercel (website host) | Standard request logs: IP, user agent, pages loaded | Anything about transfers |
| Third parties | Nothing. No analytics, ads, or external fonts | |

## What is stored
- **Server:** a temporary session record (state, expiry, hashes of two random tokens). Deleted when the session completes, is cancelled or fails, expires (default 10 minutes), or 60 seconds after both devices disconnect.
- **Browser:** nothing in localStorage, sessionStorage or cookies. Session secrets live in memory only.
- **Files and names:** never stored on any server.

## What "disappear" means
The *session* disappears: the pairing code stops working, connections close, and keys are released from the page.
The receiver's saved copy stays on their device. Flux cannot remove it.

## Logging
The application code writes no logs. Cloudflare and Vercel keep their own platform logs; keep their settings minimal.
