# Testing

Commands: `npm test` (unit/integration, Vitest), `npm run e2e` (Playwright, needs the dev server and `wrangler dev`).

## Spec checklist and honest status
| # | Item | Status |
|---|---|---|
| 1 | Two desktop browsers | e2e test written (`e2e/transfer.spec.ts`); **not yet run by us** |
| 2-3 | Desktop <-> Android | **Manual, not done** |
| 4 | Two different networks | **Manual, not done** |
| 5 | Direct P2P | Covered only by e2e on one machine |
| 6 | TURN relay fallback | **Manual, not done** (needs TURN configured; test with relay-only mode) |
| 7-9 | Small, large, multiple files | Automated with simulated transport (empty, 1 B, chunk-boundary, multi-chunk, multiple files). Large (GB) files **not tested** |
| 10 | Interrupted connections | Automated: dropped/closed transport fails cleanly. Reconnect/resume **not implemented** |
| 11 | Invalid pairing codes | Automated (validation) + e2e |
| 12 | Expired sessions | Automated (state machine); Durable Object alarms **not tested live** |
| 13 | Unauthorized access | Automated (token/slot checks) |
| 14 | Cancellation | Automated (sender, receiver, SAS mismatch) |
| 15 | Automatic cleanup | State machine tested; storage wipe in the Durable Object **not tested live** |
| 16 | Mobile responsiveness | **Manual, not done** |
| 17 | Browser permission failures | Camera/picker errors handled in code; **not tested** |
| 18 | Cryptographic integrity failures | Automated: tamper, replay, reorder, reflection, wrong AAD, bad digest, bad keys |

## Manual test script (two devices)
1. Run both servers (see README). Open the site on device A and device B (use the same Wi-Fi first, then different networks).
2. A: pick a file, Create session. B: enter the code (or scan the QR). Confirm both numbers match, confirm on both.
3. B: Accept, choose where to save. Check the saved file's hash matches the original.
4. Repeat with relay-only on both, with multiple files, with a file over 1 GB, and with Wi-Fi switched off mid-transfer.
5. Try a wrong code, an expired code (wait 10 minutes), and "Doesn't match".
