# Deployment

Frontend: Vercel. Signaling: Cloudflare Workers + Durable Objects. TURN: Cloudflare Realtime TURN (or any TURN service).
Status: the Worker code is unit-tested at the logic level only; its Cloudflare glue (`room.ts`, `index.ts`) has not been
run in a real Workers runtime yet. Follow "Verify" below before trusting it.

## 1. Signaling Worker
    cd workers/signaling
    npm install
    npx wrangler login
    npx wrangler dev          # local, http://localhost:8787
    npx wrangler deploy       # production, prints https://flux-signaling.<you>.workers.dev

Edit `wrangler.toml`:
- `ALLOWED_ORIGIN`: comma-separated list of web origins allowed to use the API (your Vercel domain and `http://localhost:5173`).
- `SESSION_TTL_SECONDS` (default 600), `TURN_TTL_SECONDS` (default 3600, credentials expire after this).

Durable Objects with SQLite storage work on the Workers free plan.

## 2. TURN (needed when a direct connection is impossible)
1. Cloudflare dashboard -> Realtime -> TURN -> create a TURN key.
2. Put the key's ID in `wrangler.toml` as `TURN_KEY_ID`.
3. Store the key's API token as a secret (never commit it): `npx wrangler secret put TURN_API_TOKEN`.
Without these, Flux falls back to STUN only and relay mode will not work. The Worker requests short-lived credentials
per session; no TURN credentials exist in the repository or the browser bundle. Check the response shape of
`generate-ice-servers` against Cloudflare's current docs if relay connections fail.

## 3. Frontend
Set `VITE_SIGNALING_URL` (copy `.env.example` to `.env.local` for local dev). On Vercel add it under Project Settings -> Environment Variables.

## Verify the Worker
With `npx wrangler dev` running:

    curl -X POST http://localhost:8787/api/sessions -H "Origin: http://localhost:5173"

Expect JSON with `code`, `senderToken`, `sessionId`, `expiresAt`. A request from another origin should return 403.
Sending 11 requests within a minute should return 429.

## Operational notes
- The Worker stores no files, file names or encryption keys. Session records hold only token hashes, state and expiry.
- Sessions are deleted on completion/cancel/failure, on expiry, and 60 s after both devices disconnect.
- Logs: none are written by the code. Keep Cloudflare's own observability settings minimal.

## Deploy checklist (in this order)
1. `npm run build` in the project root. Fix any error before deploying.
2. Worker: `cd workers/signaling`, `npx wrangler login`, `npx wrangler deploy`. Note the URL it prints
   (`https://flux-signaling.<your-subdomain>.workers.dev`). Opening `<that URL>/api/health` should show `{"ok":true}`.
3. Website on Vercel: import the project (Git) or run `vercel`. Add the environment variable `VITE_SIGNALING_URL` = the Worker URL
   (no trailing slash) **before** building. Deploy and note the site URL (`https://<name>.vercel.app`).
4. Allow the site to use the Worker: in `workers/signaling/wrangler.toml` set
   `ALLOWED_ORIGIN = "https://<name>.vercel.app,http://localhost:5173"` and run `npx wrangler deploy` again.
5. In `vercel.json`, change `connect-src` from `https://*.workers.dev wss://*.workers.dev` to your exact Worker host
   (for example `https://flux-signaling.me.workers.dev wss://flux-signaling.me.workers.dev`), then redeploy the site.
6. Open the site on two devices over HTTPS and run the manual script in `TESTING.md`.
