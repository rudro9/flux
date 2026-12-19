# Flux transfer engine

Code: `src/services/transfer/`. It sits on top of the crypto engine and is independent of WebRTC:
anything that implements `Transport` (an RTCDataChannel adapter comes with the networking phase) can carry it.

## Wire format
Every message = 13-byte header `kind | fileIndex | chunkIndex | totalChunks` || IV || AES-GCM ciphertext+tag.
The header is the AES-GCM associated data, so moving or editing it makes decryption fail.

## Flow
Sender: `Meta` -> wait `Accept` -> per file `Chunk*` then `FileEnd(digest)` -> wait `Complete`.
Receiver: validates the offer (count, sizes, names), asks the user, then checks every chunk's order and size,
verifies each file's digest, and only then closes (commits) the file and reports success.
Either side can send `Cancel`.

## Safety properties (covered by tests)
- Bounded memory: one chunk read at a time (`Blob.slice`); backpressure via `bufferedAmount` thresholds.
- Chunk size adapts to the peer's max message size (16 KiB assumed if unknown).
- Tampered, dropped, replayed or reordered messages abort the transfer; no silent gaps.
- File names are untrusted: separators, control characters and reserved Windows names are neutralised,
  duplicates renamed, and existing files are never overwritten.
- Size, file-count and total-size limits are enforced by the receiver (defaults: 100 files, 10 GiB each, 50 GiB total).

## Known limitations
- Needs a reliable, ordered channel (the DataChannel default).
- Browser saving: streaming to disk needs the File System Access API (Chromium). Elsewhere files are held in
  memory and downloaded, capped at 512 MiB total.
- Reconnection/resume is not implemented yet; an interrupted transfer fails and must be restarted.
- Incoming messages are queued without a limit; a hostile sender could still waste receiver memory
  until the session layer adds per-session timeouts and rate limits.
