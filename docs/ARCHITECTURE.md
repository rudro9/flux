# Architecture

    Sender browser                                   Receiver browser
        |  create session (HTTPS) -> Worker -> SessionRoom (Durable Object, one per code)
        |<================ WebSocket signaling: commit / key / reveal / SDP / ICE ===============>|
        |                                                                                         |
        |<============ encrypted WebRTC DataChannel: direct P2P, or via TURN relay ==============>|

The Worker never carries file data. TURN only forwards encrypted packets.

## Modules (`src/services`)
| Module | Role |
|---|---|
| `crypto/` | ECDH P-256 handshake with commitment and SAS, HKDF-derived directional AES-256-GCM keys, counter IVs, per-file digests |
| `transfer/` | Wire format, sender and receiver state machines, chunking, backpressure, progress, file-name and size validation, save sinks |
| `webrtc/` | RTCPeerConnection setup, ICE restart, route detection, DataChannel transport |
| `signaling/` | WebSocket client for the Worker |
| `session/` | `SenderSession` / `ReceiverSession`: tie signaling, handshake, SAS gate, WebRTC and transfer together |

## Backend (`workers/signaling`)
- `logic.ts`: pure, unit-tested: codes, token hashing, message validation, authentication, state machine, rate window.
- `room.ts`: Durable Object per pairing code: sockets, storage, alarms (expiry), TURN credential fetch.
- `limiter.ts`: per-IP rate limiting. `index.ts`: routing, origin checks, CORS.

## Session states
waiting -> receiver-connected -> connected -> transferring -> completed. Cancelled, failed and expired can happen
from any non-terminal state. Terminal states destroy the session. The server validates every transition.

## UI (`src/components`, `src/hooks`)
Presentation only. Hooks (`useSendSession`, `useReceiveSession`) own the session objects; components render state.
