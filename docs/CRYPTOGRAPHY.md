# Flux cryptography (protocol v1, unaudited)

Code: `src/services/crypto/`. Primitives: Web Crypto only (ECDH P-256, HKDF-SHA-256, AES-256-GCM, SHA-256).

## Key agreement (commit-then-reveal)
1. Receiver -> sender: `C = SHA-256("flux/v1/commit" || pubB || nonceB)`
2. Sender -> receiver: `pubA`
3. Receiver -> sender: `pubB`, `nonceB`. Sender checks `C`.

Each side uses a fresh ephemeral ECDH key pair. Private keys are non-extractable and never leave the device.
Committing before revealing stops a signaling-server attacker from searching for keys that produce a chosen
short code. Public keys are checked for length, format and curve membership.

## Authentication
Both users compare a 6-digit SAS derived from `pubA`, `pubB` and `nonceB`. **Authentication only holds if the
users actually compare it.** A pairing code alone is not authentication. A 6-digit SAS gives roughly a
1-in-a-million chance that an active attacker goes unnoticed in a single attempt.

## Key derivation and encryption
- Shared secret from ECDH, then HKDF-SHA-256 with `salt = SHA-256(transcript)` and separate `info` labels
  give two directional AES-256-GCM keys (encrypt-only and decrypt-only per side).
- IV (96 bit) = 4 random bytes || 64-bit counter. Receiver requires strictly sequential counters, so replay,
  drop and reorder are rejected. Requires a reliable, ordered DataChannel.
- AAD binds each message to `kind | fileIndex | chunkIndex | totalChunks`.
- File integrity: SHA-256 of each plaintext chunk, file digest = SHA-256 of the concatenated chunk hashes,
  sent inside an encrypted FileEnd message and checked before reporting success.

## Limitations
- Not independently reviewed or audited. Do not describe it as such.
- No forward secrecy beyond the single session's ephemeral keys; no post-compromise recovery.
- Metadata (file sizes, timing, that a transfer happened) is visible to relays and signaling.
- JavaScript cannot guarantee memory is wiped; `close()` only drops key references.
- If the app's own JavaScript is served maliciously, the cryptography can be bypassed.
