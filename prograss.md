# ARobiX CCTV Analytics progress

Source: [Statement of Work](docs/SOW.md). Start each task from this progress file and update it when that task is finished.

## Tasks

- [x] Read the SOW and map the acceptance criteria.
- [x] Implement customer registration, email verification, username login, first-password setup, and separate staff sign-in.
- [x] Implement project submission with one reference photo and queue customer and staff email notifications.
- [x] Implement connection testing, customer consent, staff live viewing, closure, and reconnection. Closure clears stored camera credentials and queues staff-only email.
- [x] Implement staff delivery updates and customer-visible stages, progress notes, and history.
- [x] Document configuration, build the client, and run the available local tests.
- [ ] Verify live SOW acceptance in a configured test environment.

## Current change

- [x] Temporarily sign in new local-development customers as soon as they register. Backend and frontend tests passed. `npm run dev` enables the bypass locally. Set `REQUIRE_EMAIL_VERIFICATION=true` to restore verification in development. Production requires verified accounts.

- [x] Add a public landing page with a muted, looping CCTV demo, a still-image gallery, and links to sign in or create an account. The media is illustrative.

- [x] Replace the landing-page copy with ARobiX’s supplied content. Add six use cases, setup instructions and guide, a five-image gallery, a final sign-in link, company contact details, and short portal privacy and usage notes. The camera-access copy reflects staff authorization and consent. Timestamped live-view audit logging is pending.

- [x] Add a persistent light/dark switch to the landing page, account forms, and workspace. Add a responsive workspace sidebar for project navigation, account controls, and sign-out.
- [x] Fix local sign-in origin handling. The frontend proxies `/api` to the backend port configured in `server/.env`. The backend accepts its own origin and configured frontend origins. Verified login and the follow-up session through the proxy with mocked MongoDB models. The production build and all eight client and API tests passed.

- [x] Restyle account access to follow [the supplied reference](changes/image.png), including separate registration and login tabs, a navy and orange dark palette, and a light variant. Customer login, automatic registration sign-in, and restored customer sessions now open the landing page with the workspace sidebar. The sidebar shows the username and colored initial avatar at the bottom. The theme switch uses sun and moon icons.
- [x] Verify the two customer sign-in flows, profile display, theme persistence, and project navigation. All five client tests passed. A browser preview was blocked when Chrome’s GPU process failed to start.

- [x] Expand the landing, account screen, and workspace to use the desktop viewport. The workspace uses a persistent navigation rail, a filterable project list, and a side-by-side detail panel. Patterns were researched in [Notion’s sidebar guide](https://www.notion.com/help/navigate-with-the-sidebar) and [Linear’s split-view notes](https://linear.app/changelog/2022-01-20-linear-preview-new-sidebar-and-team-icons).
- [x] Separate customer access from admin login and review at `/admin`. The browser only opens the workspace for the role matching its route, and the existing API role checks continue to protect project actions.

- [x] Redesign the landing page with a layered video frame, dimensional cards, and a shared ARobiX portal mark with the Industrial Vision & Automation tagline. The hero autoplays and loops without player controls. Solution cards move continuously left to right, with motion behavior tracked below.
- [x] Apply the portal theme to account access and keep a stable panel size across its tabs. Simplify `/admin` to a branded header and the project review area. All seven client tests and the production build passed.

- [x] Refresh dark mode with navy surfaces and mint, blue, violet, and amber accents. Keep the solutions gallery moving left to right, with a slower loop under reduced-motion settings. Verified dark-theme text contrast and the gallery animation rules.
- [x] Combine project creation and management in one customer Workspace. Add project opens the intake form alongside the existing list, and selecting a project switches the pane to its details. All seven client tests and the production build passed.

- [x] Implement the approved ARobiX design system across the landing page, customer account access, customer Workspace, and separate admin review. Share light and dark tokens, controls, and layouts. Keep compact project dates visible, add a filter reset, and restore keyboard focus when panels close. See [migration record](design-system/MIGRATION.md).

- [x] Apply [UI_v1](changes/UI_v1.png) to the customer landing page. Use the compact split hero, cyan-accented panels, six use-case cards, and the paired setup and project actions. Keep the existing light/dark switch, autoplaying CCTV compilation, and left-to-right ARobiX Solutions image gallery.

- [x] Add automated backend tests (`node --test`, Supertest, `mongodb-memory-server`), frontend tests (Jest + React Testing Library), ESLint/build scripts, strict test isolation (skip `.env` loading when `NODE_ENV=test`, fail immediately on non-local DB connections and unmocked network requests), and GitHub Actions CI (`.github/workflows/ci.yml` using `actions/checkout@v7`, `actions/setup-node@v7`, Node 24).

- [x] Temporarily remove email verification code flow (`POST /api/auth/code`, `POST /api/auth/verify`, and the verification code UI). Add direct registration (`POST /api/auth/register`) and username/password reset by email (`POST /api/auth/reset`, form fields: `Email address`, `New username`, `New password`). Resets invalidate existing customer sessions and sign into a new session. **Security warning:** restore email verification before exposing real customer accounts in production — without verification, anyone who knows an account's email can reset its credentials.

## Known findings for later (not fixed yet)

1. **`PATCH /api/projects/:id/stage` returns `409` instead of `404` for a missing project** (`server/routes/projects.js`): `findOneAndUpdate` filters on both `_id` and `stage: previousStage`, so a nonexistent valid ObjectId cannot be distinguished from a stale stage conflict.
2. **`GET /api/projects/:id/camera/view` does not catch `unseal()` failures** (`server/routes/cameras.js`): corrupted credentials or a rotated `CAMERA_ENCRYPTION_KEY` fall through to the generic `500` handler.
3. **`POST /api/auth/verify` increments `attempts` before validating `password` in `initial` mode** (`server/routes/auth.js`): a weak password consumes a verification attempt even when the code is valid.
4. **`AdminAccess` does not display `App`'s `error` banner** (`client/src/App.js`): if `/auth/session` fails with a non-401 error on `/admin` while signed out, the error message is hidden.
5. **Other minor notes**: `jsonwebtoken` in `server/package.json` appears unused; Mongoose warns that the `new` option on `findOneAndUpdate()` is deprecated (use `returnDocument: 'after'`).

## Next task

Run the end-to-end acceptance checks with a dedicated MongoDB database, a verified Resend sender, authorized test inboxes, FFmpeg, and approved RTSP/RTSPS test cameras. Setup is documented in [README.md](README.md).

- Verify registration, first-password setup, returning login, and staff sign-in.
- Submit one camera photo and confirm the customer confirmation and staff request notices arrive.
- Test the camera, grant consent, confirm staff playback, close sharing while staff are viewing, and verify recipient scope. Reconnect with current credentials and fresh consent.
- Update the delivery stage as staff and confirm the customer can read the updated stage and history.

## Landing page media

Files are in `client/public/demo/`. The built-in image generator was prompted for photorealistic CCTV views with detection boxes around people walking through a gate, a person resting at a table, and vehicles in a parking area. The PPE scene uses green `PPE available` and red `PPE absent` boxes around two workers. The 14.8-second MP4 animates these generated stills.

The built-in image generator also created `people-monitored-area.jpg` from a prompt for a worker crossing a marked production aisle, and `vehicle-entry-gate.jpg` from a prompt for a car passing an open gate barrier. Both use illustrative detection boxes.

## Verification log

- Automated tests and CI verified on Node `v24.24.0` (`npm 11.21.3`):
  - Backend: `npm ci`, `npm run lint` (0 errors), `node node_modules/mongodb-memory-server/postinstall.js`, `npm test` (42/42 passed, 0 skipped; 91.53% line / 89.97% branch / 91.30% function coverage via `npm run test:coverage`), and `npm run build` (syntax check passed for 28 files).
  - Frontend: `npm ci` (on the committed lockfile), `npm run lint` (0 errors), `npm test -- --watchAll=false --runInBand` (11/11 suites, 31/31 tests passed; 87.50% line / 89.05% branch / 91.15% function coverage via `npm run test:coverage`), and `CI=true npm run build` (compiled cleanly with 0 lint/CRA warnings; only Node 24's internal `[DEP0176] fs.F_OK` deprecation from `react-scripts`).
  - Added `.github/workflows/ci.yml` with separate `backend` and `frontend` jobs on `push` to `main` and `pull_request` using dummy env vars and no deployment steps.

- UI_v1 passed all seven client tests and the production build. The served build included the gallery animation, all five image files, and MP4 byte-range support. The checked landing text pairs met contrast targets in both themes. Chrome still failed during GPU initialization, which prevented a live visual and playback check.

- The design-system migration passed seven client and four server tests, the production build, and a local HTTP smoke test for the landing page, both admin URLs, protected project access, and video byte ranges. Static checks passed for custom-property references, contrast, hero autoplay wiring, and gallery animation rules. Chrome could not initialize its GPU process, so browser rendering, responsive layouts, and media playback still need a visual check.

- The desktop workspace and separate admin route passed seven client tests and four server tests. The production build passed, and direct requests to `/admin` and `/admin/` served it. An unauthenticated API request still returned HTTP 401.

- The landing page production build passed. The MP4 decoded to 296 frames, and the built server response supported video byte-range requests. Browser playback was unavailable in the workspace because Edge's GPU process failed to initialize.

- The production client build passed.
- Both client tests passed. They cover signed-out account options and customer visibility of the current stage and history.
- Both API tests passed. They cover authorization boundaries, idempotent closure, notice recipients, approved endpoints, and encrypted credentials bound to the project and purpose. The API tests use mocked database methods.
- No local MongoDB listener or FFmpeg executable was available. Live email delivery, camera playback, and end-to-end persistence still need verification. The portal uses the Resend HTTPS API for email.
