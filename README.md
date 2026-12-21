# ARobiX CCTV Analytics Portal

Customers verify their email, submit a request with one camera reference photo, share or close live access, and follow project progress. ARobiX staff sign in separately to review requests and record delivery updates. See the [Statement of Work](docs/SOW.md) and the [progress tracker](prograss.md).

## Run locally

Use Node.js 22 or later, npm, and a MongoDB database. Copy `server/.env.example` to `server/.env` and configure the settings below. Run `npm ci` in both `server/` and `client/`. Start both together from the root directory with `npm run dev` (or separately with `npm run dev` in `server/` and `npm start` in `client/`). Open the localhost address printed by the frontend. If the backend already uses port 3000, accept the frontend’s alternate port. The API health endpoint is `http://localhost:<server-port>/api/health`.

With `npm run dev`, new customers sign in immediately after registering. The API binds to `127.0.0.1` in this mode. Set `REQUIRE_EMAIL_VERIFICATION=true` in `server/.env` to exercise the normal verification flow locally. Production requires verified accounts, so use a separate development database for temporary accounts.

- Set `MONGO_URI` to a dedicated portal database. Supply a random `JWT_SECRET` of at least 32 characters and a strong shared `ADMIN_PASSWORD`.
- Set `RESEND_API_KEY` and the verified `MAIL_FROM` sender. List ARobiX recipients in `STAFF_EMAILS` separated by commas. Codes are sent immediately and project emails are queued for retry.
- The development UI sends same-origin `/api` requests through a localhost proxy that reads `PORT` from `server/.env`. Set `AROBIX_DEV_API_PORT` before starting the frontend if the backend port is supplied through a shell variable. For a separately hosted API, set `REACT_APP_API_URL` before starting or building the client and list the frontend origin in `CLIENT_ORIGINS`. Set `TRUST_PROXY_HOPS` only when the service sits behind that many trusted proxy hops.
- To provision first-password setup for an existing customer, supply a record in the `accounts` collection with a lowercase `email` and `username` and an empty `passwordHash`.

## Camera setup

Install FFmpeg with RTSP over TCP, MJPEG encoding, and RTSP TLS verification support. Set `FFMPEG_PATH` if that executable is outside the service's executable search path. Set `CAMERA_ENCRYPTION_KEY` to a stable 64-character hexadecimal value. Generate each secret independently with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`.

Configure `CAMERA_ALLOWED_TARGETS` as a comma-separated list such as `rtsps://camera.example:322,rtsp://other-camera.example:554`. Limit the service's camera network access to those endpoints and run FFmpeg under a dedicated service account. Confirm private cameras are reachable via an authorized network path such as a VPN. Customers can test credentials, grant consent, close access, and reconnect from the project page.

## Customer and admin access

Use the main application URL for customer registration, login, and project requests. Open `/admin` on that same URL for admin sign-in and project review. Admin access uses the existing `ADMIN_PASSWORD` setting.

## Production and verification

Run `npm run build` in `client/`. Express serves the compiled client when present. Deploy over HTTPS and set `NODE_ENV=production`. For a separate frontend origin, list it in `CLIENT_ORIGINS`.

Run `npm test` in `server/` and `npm test -- --watchAll=false --runInBand` in `client/`. Live verification requires MongoDB, Resend, FFmpeg, and approved test cameras. Check inbox recipients and live RTSP/RTSPS playback through consent, closure, and reconnection.
