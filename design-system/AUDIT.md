# ARobiX frontend audit

This source-only audit covers the existing Create React App frontend, its production route entry, and its UI tests. Snapshot 2026-12-11. Product context comes from [the SOW](../docs/SOW.md) and the existing app. ARobiX lets customers submit CCTV projects and share camera access by consent, while staff review requests and record progress. The assumed primary environment is a desktop browser. The audit distinguishes source observations from browser checks planned for migration.

## Routes and layouts

Routing lives in [App.js](../client/src/App.js). `client/public/index.html` mounts `client/src/index.js` at `#root`. No React Router, separate route folder, or layout library is present.

| URL or view | Audience and layout | Page and subviews |
| --- | --- | --- |
| `/`, `/#home`, and unrecognized hashes | Public `LandingPage` with its own header and footer. An authenticated customer gets the `.workspace-layout` shell with `PortalSidebar` beside that landing page. | Hero demo, use cases, setup, gallery, and contact. `#solutions`, `#examples`, and `#how-to-start` are in-page targets and use the home view. |
| `/#sign-in` | Customer account header `.account-back` and `AccountAccess` in `.access`, with a responsive preview column. | Username and password, registration tab, first-password setup, and OTP challenge as applicable. Existing customer sessions follow the authenticated shell. |
| `/#create-account` | Same customer account layout. | Registration tab, customer details, and verification when enabled. |
| `/#projects` | Customer `.workspace-layout` with `PortalSidebar` and `ProjectPortal`. Guests see the customer login. | Manage projects, search, stage filter, pagination, selected project detail, reference photo, camera consent, progress, and history. Selecting a project has no URL of its own. |
| `/#new-project` | Same Workspace shell. The project list stays mounted. Guests see the customer login. | Add-project panel and camera reference photo upload. A successful request selects its details in Workspace. |
| `/admin`, `/admin/` | Separate `.admin-shell` with `AdminHeader`. Express serves the built app for this route. | `AdminAccess` for visitors without a staff session, including customers. Staff see `ProjectPortal` with project review, stage updates, and consent-gated viewing. No customer sidebar or intake panel. |
| Session pending or failed | `App` chooses the applicable layout and status region. | Admin and protected customer flows show the session loading status. The public landing can render immediately. |

On sign-in, a customer returns to landing. The staff session remains restricted to the admin UI. API paths under `/api` and published media under `/demo` serve application data and assets.

## Stylesheets and load sites

All four stylesheets use ordinary global CSS with custom properties, native CSS grid/flex, media queries, and a container query. The imports are eager through the root React import graph, so the built bundle includes all four regardless of the displayed route. The scope column describes where their classes apply.

| File | Imported by | Scope | Declarations / qualified rules |
| --- | --- | --- | --- |
| [index.css](../client/src/index.css) (I) | `index.js` | Global light/dark properties, reset, body, form primitives, focus, primary buttons, theme switch and errors | 64 / 15 |
| [App.css](../client/src/App.css) (A) | `App.js` | Mount sizing, brand, customer account layout/tabs/forms/preview, admin header and login, status | 153 / 43 |
| [LandingPage.css](../client/src/LandingPage.css) (L) | `LandingPage.js` | Public and signed-in landing, hero media, gallery track, use cases, setup, CTA, footer | 291 / 110 |
| [ProjectPortal.css](../client/src/ProjectPortal.css) (P) | `ProjectPortal.js` | Customer shell/sidebar, admin and customer project workspace, panels, filters, rows, camera controls, delivery stages and history | 250 / 87 |

There are 758 declarations and 255 qualified rules, including rules inside conditional blocks and keyframes. The parser found no CSS `@import`, CSS modules, inline React `style` attributes, Tailwind, CSS-in-JS, or external font stylesheet. The CRA template still links its original favicon and touch icons. The source `logo.svg` is unreferenced in the React import graph.

## Component inventory

Paths in this table are relative to `client/src/`. The visual primitives are repeated class recipes over native elements. Their containing React props, events, relationships, and test names are the current interface.

| Family | Source and props | Existing markup and classes |
| --- | --- | --- |
| Root layout and page feedback | `App.js` / `App()` | `.workspace-layout`, `.account-back`, `.admin-shell`, `.page-status`, `.error`. Session loading and access errors are inline live messages. |
| Brand | `Brand.js` / `Brand({ href })` | `.brand`, `.brand-mark`, `.brand-copy`. Renders an anchor for a destination and a block for a static lockup. |
| Navbar and landing links | `LandingPage.js` / `LandingPage({ themeControl, signedIn = false })` | `.landing-header`, `.landing-nav`, `.landing-nav-jump`, `.hero-actions`, anchor variants `.landing-button.primary-link`, `.landing-button.secondary-link`, and `.landing-button.hero-example-link`. |
| Theme icon button and state | `Theme.js` / `ThemeToggle({ theme, onToggle })`, `useTheme()` returns `{ theme, toggleTheme }` | `.theme-toggle`, inline decorative sun/moon SVG, action name and title. |
| Customer account | `AccountAccess.js` / `AccountAccess({ onSignIn, initialMode = 'login' })` | `.access`, `.access-panel`, `.account-tabs`, `.account-form`, `.access-links`, `.access-preview`, `.primary`, `.error`. Native buttons, wrapped input labels, different fields by mode, disabled submit and tabs while pending. |
| Admin account and header | `AdminAccess.js` / `AdminAccess({ onSignIn, themeControl })`, `AdminHeader({ themeControl, onSignOut })` | `.admin-access`, `.admin-header`, `.admin-header-actions`, `.access-panel`, `.primary`, `.secondary`, `.error`. Sign-out is optional in the header. |
| Customer navigation and account | `PortalSidebar.js` / `PortalSidebar({ identity, view, onNavigate, onSignOut, themeControl })` | `.workspace-sidebar`, `.sidebar-header`, `.sidebar-toggle.secondary`, `.sidebar-content`, `.sidebar-account`, `.sidebar-account-actions`, `.sidebar-profile`, `.profile-avatar`, `.profile-username`. |
| Workspace shell, actions, filters | `ProjectPortal.js` / `ProjectPortal({ identity, view, onNavigate })` | `.portal`, `.portal-toolbar`, `.portal-toolbar-actions`, `.portal-body`, `.portal-notice`, `.portal-grid.with-details`, `.project-filters`, `.primary`, `.secondary`. Search input and stage select apply to loaded projects. |
| Request list and status badges | `ProjectPortal.js` / same props | `.panel.requests-panel`, `.requests-toolbar`, `.request-columns`, `.request-list` with native row buttons, `.request-name`, `.request-stage`, `.request-date`, `.request-message`, `.error`. CSS grid looks tabular. The DOM is a list, with loading, error, no requests, no matches, and load-more states. |
| Project intake | `ProjectSubmission.js` / `ProjectSubmission({ onCreated, onClose })` | Mounted under `.workspace-new-project`, uses `.panel`, textarea, file input, `.form-hint`, `.portal-toolbar-actions`, `.primary`, `.secondary`, `.error`. Form stays mounted when hidden. |
| Project detail | `ProjectDetail.js` / `ProjectDetail({ id, staff, stages, onChange, onClose })` | `.panel.project-detail`, `.section-heading`, `.portal-toolbar-actions`, `.project-description`, `.reference-photo`, `.form-hint`, `.secondary`, `.error`. |
| Camera access | `CameraAccess.js` / `CameraAccess({ project, path, staff, refresh })`; internal `StaffViewer({ path, status, refresh })` and `CustomerSharing({ status, path, refresh })` | `.detail-section`, `.current-stage`, `.camera-fields`, `.camera-consent`, `.checkbox`, `.reference-photo.live-camera`, `.form-hint`, `.primary`, `.secondary`, `.error`. Native consent checkbox, test/share/close controls, connection status and viewing/error states. |
| Delivery stage and history | `ProjectProgress.js` / `ProjectProgress({ project, path, stages, staff, onChange })`; internal `StageUpdate({ project, path, stages, onChange })` | `.detail-section`, `.stage-list`, `.history`, `.stage-form`, `.form-hint`, `.primary`, `.error`. Ordered stages, dated events and notes, staff form, save and empty messages. |
| Hero media and CTA | `LandingPage.js` / internal `DemoVideo()` and `LandingPage` props above | `.landing-hero`, `.hero-copy`, `.landing-eyebrow`, `.demo-stage`, `.demo-player`, `.demo-player-bar`, `.demo-player-footer`, `.demo-signal`, `.demo-fallback`, `.landing-cta`, `.landing-cta-inner`. Muted looping video and poster fallback. |
| Use cases and setup cards | `LandingContent.js` / `UseCases()`, `GettingStarted({ signedIn })` | `.landing-examples`, `.landing-info-grid`, `.use-case-grid`, `.landing-info-card`, `.safeguards-grid`, `.landing-start`, `.steps-grid`, `.camera-guide`, `.example-category`, `.examples-heading`, `.landing-container`. Native setup guide disclosure. |
| Solutions gallery | `LandingContent.js` / `Gallery({ media })` | `.landing-gallery`, `.gallery-viewport`, `.gallery-track`, `.gallery-cards`, `.gallery-repeat`, `.example-card`. Five source figures and an AT-hidden repeated track. |
| Footer | `LandingContent.js` / `LandingFooter({ signedIn })` | `.landing-footer`, `.footer-grid`, `.footer-portal`, `.footer-bottom`. Links and native details/summary for privacy and terms. |

No modal component or native `<dialog>` is present. The intake and detail panes are inline sections, account modes are inline forms, and alerts/status are live text. The project list is the sole table-like component. No generic `Button`, `Input`, `Card`, `Badge`, or `Alert` React component is exposed.

## Protected hooks and contracts

- **JavaScript and tests.** Keep `#root` (`index.js` and the HTML shell), `html[data-theme="light"|"dark"]`, `localStorage["arobix-theme"]`, the theme button's SVG, `.profile-avatar`, both `.gallery-cards` groups, and `.gallery-repeat` with `aria-hidden="true"`. `App.test.js` explicitly selects or asserts these. Keep the project intake wrapper/ref and its descendant `textarea` because `ProjectPortal` focuses it.
- **Hash paths and fragment anchors.** Keep `#home`, `#sign-in`, `#create-account`, `#projects`, `#new-project`, `#examples`, `#how-to-start`, and `#solutions`, plus `/admin`. The browser and `App` both consume them. The gallery demo source `/demo/detection-demo.mp4` and contact `mailto:` / `tel:` URLs are asserted in tests.
- **State selectors.** Keep `.account-form[data-mode]` values `login`, `register`, `initial`, `verify`; `.sidebar-content[data-expanded]` true/false; `.request-stage[data-stage]` and the exact delivery strings `Submitted`, `Camera review`, `Meeting`, `Training`, `Demo`, `Dashboard ready`. Keep the `aria-pressed` account/row states, `aria-current="page"` in the sidebar and `"step"` in delivery, `aria-expanded` on mobile navigation and Add project, and the `hidden` handling for the mounted intake.
- **DOM relationships.** `aria-controls` pairs the sidebar toggle with `#workspace-menu` and Add project with `#workspace-new-project`. `aria-labelledby` targets `#account-title`, `#admin-title`, `#landing-title`, `#examples-title`, `#start-title`, `#gallery-title`, `#cta-title`, `#company-title`, `#contact-title`, `#portal-title`, `#projects-heading`, `#submit-heading`, `#detail-heading`, `#camera-heading`, and `#progress-heading`. `aria-describedby` links the file input to `#photo-guidance` and progress note to `#stage-guidance`.
- **Form and data wiring.** Preserve control names `code`, `email`, `mobile`, `username`, `password` in customer auth, `password` in admin auth, `description` and `photo` in project intake, `address`, `username`, `password` in the camera test, and `stage` / `note` in stage updates. Handlers use `FormData`. Keep `submissionId`, the verified camera ticket and consent, `previousStage`, and existing role, status, project ID, and pagination behavior. Styling work must preserve the render paths that restrict staff controls and session access.
- **Accessible test names.** `App.test.js` queries customer/admin headings, **Sign in Create account**, **Log in Existing account**, **Login**, **Get Started**, input labels, **Dark mode** / **Light mode**, **Workspace**, **Add project**, **Manage projects**, **New project request**, **Filter by stage**, **Project details**, **Close details**, **Delivery stages**, and the media/gallery/contact names. Existing accessible meanings and selectors are part of the baseline. Visual text revisions need an intentional test update during migration.
- **CSS-only names.** The component inventory lists the current class contracts. Globally named variants such as `.primary`, `.secondary`, `.panel`, and `.error` are cross-route dependencies. Preserve selector relationships when moving their declarations.

## Top 10 findings

| Priority | Source finding | User impact and evidence |
| --- | --- | --- |
| 1 | Weak control outlines | Shared inputs and outlined controls use the divider `--line`. Its contrast on `--surface` is **1.71:1 light** and **2.33:1 dark**. On `--canvas` it is **1.55:1** and **2.69:1**. If the boundary is the distinguishing cue, those pairs fall short of the 3:1 design target for control boundaries. Body and primary label pairs are much stronger. [Global CSS](../client/src/index.css) |
| 2 | Continuous movement has no stop affordance | The demo autoplays in a loop and has no controls. The duplicated gallery animates for 26s indefinitely and still runs for 46s under reduced motion. This can distract from reading and navigation over long desktop sessions. [Hero](../client/src/LandingPage.js) · [Gallery CSS](../client/src/LandingPage.css) |
| 3 | Project rows look tabular but header context disappears | The visual column captions are `aria-hidden`, rows are buttons, and the container query removes Updated dates at 34rem. Long project names are also ellipsized. The design needs clearer association of project, stage and timestamp, with a detail route for full content. [Project list](../client/src/ProjectPortal.js) · [Row CSS](../client/src/ProjectPortal.css) |
| 4 | Pane focus has an incomplete round trip | Add project explicitly focuses its textarea, but Close form and Close details only change state. The originating action or row is not restored explicitly. Users can lose their place after a panel disappears. [Workspace](../client/src/ProjectPortal.js) · [Detail](../client/src/ProjectDetail.js) |
| 5 | Sign-in and registration labels are easy to confuse | Tabs pair **Sign in** with **Create account** and **Log in** with **Existing account**. The similar main verbs obscure the difference at a glance. Preserve their current tested semantics until copy changes are approved. [Account](../client/src/AccountAccess.js) |
| 6 | Controls lack a consistent sizing and state system | `.primary` and `.secondary` start with .25rem corners and different padding. Theme and landing controls use .35rem, account labels and controls use separate sizes, and detailed toolbar buttons get a contextual 2.75rem floor. Hover treatment varies between underline, filter, border changes, row fill and no explicit style. [Base](../client/src/index.css) · [Account](../client/src/App.css) · [Portal](../client/src/ProjectPortal.css) |
| 7 | Dense text has accidental near-duplicates | Sizes .8rem, .82rem, .85rem, .875rem, .88rem and .9rem all appear in labels, metadata, and captions. Current stage, row stage, and access state use different selectors and treatments. This weakens visual hierarchy and consistency across everyday review work. [Workspace CSS](../client/src/ProjectPortal.css) · [Landing CSS](../client/src/LandingPage.css) |
| 8 | Breakpoints and source order produce layout drift | Sidebar collapse at 53rem, account switching at 57/57.01rem, detail split at 69/69.01rem, and several landing breakpoints are independently configured. The small-screen hero title max-width of 14ch is superseded by a later 13ch rule, and staged styles duplicate effective figure and nav defaults. Sticky positioning at intermediate widths and zoom requires browser confirmation. [Landing CSS](../client/src/LandingPage.css) · [Portal CSS](../client/src/ProjectPortal.css) |
| 9 | Feedback is visually inconsistent | Validation and request failures are often plain red text, while loading, saved, empty, and camera verification use differently styled paragraphs. The behavior and live regions exist, but a consistent treatment would make results easier to scan without relying on text color. [Workspace](../client/src/ProjectPortal.js) · [Camera](../client/src/CameraAccess.js) · [Progress](../client/src/ProjectProgress.js) |
| 10 | Product branding stops at the browser shell | The visible portal has an ARobiX lockup. The manifest still says **React App** and **Create React App Sample**, and the HTML description and default icon assets remain linked. Installed and bookmarked entry points are less recognizable. [HTML shell](../client/public/index.html) · [Manifest](../client/public/manifest.json) |

Text contrast spot checks using WCAG relative luminance from the source values: `--ink` on `--surface` is 15.72:1 light and 14.55:1 dark. `--muted` on the same surface is 7.01:1 and 8.63:1. Primary labels are 6.94:1 and 10.26:1. These checks cover the stated pairs only; there was no rendered-browser audit or assistive technology test.

## Exact CSS value inventory

Counts are lexical source occurrences, before the cascade. Each sizing, spacing, radius, shadow, or type declaration is counted once per value. Typography shorthands are also decomposed into explicit stack and size occurrences. Space atoms include each explicit length, `0`, and `auto` in spacing values, including `clamp()` arguments. Hex aliases keep their original spelling. Colors inside gradients and `color-mix()` count as literals or token references, while complete mixes are recorded separately. Locations use stylesheet keys **A**, **I**, **L**, and **P** defined above. Multiple uses on one line can produce a higher count than the number of listed locations. Default browser styles and colors embedded in photo/video pixels are outside this inventory.

Outside CSS, the HTML theme metadata contributes `#000000` ×1 and the manifest contributes `#000000` ×1 and `#ffffff` ×1. The `ThemeToggle` SVG uses `fill="none"` ×1 and `stroke="currentColor"` ×1. 

### Duplicate and conflict examples

- Media backdrop `#101b18` appears four times across account imagery and landing treatments. The demo uses separate `#33483d`, `#344b40`, `#d5ebe0`, `#a0efbf`, and `#71e4a280` literals. Keep media roles explicit when consolidating colors.
- `--landing-frame` and `--landing-card-border` both alias `--line`. Landing background, header, ink, muted and accent are also aliases of the global palette. The avatar `#2855a2` and its white label are component literals.
- `--line` currently serves both decorative separators and control outlines. These roles have different contrast needs.
- Landing nav height `4.75rem` is superseded by `5rem`; hero text sizes `clamp(2.65rem, 5.35vw, 5rem)` and `clamp(2.85rem, 5.7vw, 6.15rem)` target the same heading. `.demo-player` and `.example-card` have split declarations with later radii overriding earlier ones. Gallery width has an intentional fallback pair and must be kept until browser coverage permits removal.
- The primary action recipe is split between a global native button and a landing link. Accent meaning also varies across `.current-stage`, inactive/active delivery labels, and request badges. Consolidate values while preserving native interaction semantics.

### Color literals

34 distinct values, 53 occurrences.

| Value | Count | Source lines |
| --- | ---: | --- |
| `#000` | 2 | L 193 |
| `#0d1520` | 1 | I 57 |
| `#4b5d55` | 1 | I 6 |
| `#8dcaff` | 1 | I 66 |
| `#66e8bc` | 1 | I 61 |
| `#71e4a280` | 1 | L 180 |
| `#101b18` | 4 | A 139, 148 · L 9, 142 |
| `#344b40` | 1 | L 181 |
| `#455d77` | 1 | I 62 |
| `#1859ad` | 1 | I 10 |
| `#2855a2` | 1 | P 41 |
| `#08664f` | 1 | I 7 |
| `#33483d` | 1 | L 174 |
| `#102822` | 1 | I 65 |
| `#162334` | 1 | I 58 |
| `#172621` | 1 | I 5 |
| `#a0efbf` | 1 | L 180 |
| `#a9b5ff` | 1 | I 64 |
| `#a5202c` | 1 | I 9 |
| `#afc1d6` | 1 | I 60 |
| `#bdc9c1` | 1 | I 8 |
| `#bfadff` | 1 | I 67 |
| `#d5ebe0` | 1 | L 179 |
| `#eef6ff` | 1 | I 59 |
| `#f2f4f1` | 1 | I 3 |
| `#ffa3b7` | 1 | I 63 |
| `#ffce8a` | 1 | I 68 |
| `#fff` | 4 | A 149 · P 41 · I 4, 11 |
| `rgb(10 29 20 / .15)` | 1 | L 168 |
| `rgb(10 29 20 / .21)` | 1 | L 176 |
| `rgb(12 32 22 / .08)` | 1 | A 74 |
| `rgb(12 32 22 / .12)` | 1 | L 214 |
| `rgb(12 32 22 / .055)` | 1 | L 225 |
| `transparent` | 13 | A 22, 90, 92, 121 · L 134, 193, 252 · P 30 |

### Color token references

21 distinct values, 174 occurrences.

| Value | Count | Source lines |
| --- | ---: | --- |
| `--accent` | 23 | A 20, 21, 64, 99, 122 · L 7, 79, 82, 96, 252 · P 37, 51, 54, 64, 100, 136, 145, 175 · I 45, 49, 83 |
| `--canvas` | 10 | A 83, 161 · L 2, 252, 258 · P 37, 53, 125, 135 · I 18 |
| `--error` | 1 | I 53 |
| `--focus` | 3 | L 38, 113 · I 42 |
| `--ink` | 8 | A 10, 72, 93 · L 5, 63 · P 33 · I 19, 80 |
| `--landing-accent` | 16 | L 35, 54, 61, 88, 92, 107, 111, 134, 142, 162, 166, 174, 214, 224, 225, 234 |
| `--landing-bg` | 5 | L 10, 63, 91, 134, 166 |
| `--landing-card-border` | 3 | L 67, 77, 81 |
| `--landing-frame` | 15 | L 20, 34, 58, 91, 102, 114, 137, 157, 185, 214, 224, 225, 227, 232, 235 |
| `--landing-header` | 8 | L 20, 58, 84, 134, 162, 184, 234 |
| `--landing-media-bg` | 3 | L 59, 68, 173 |
| `--landing-muted` | 6 | L 56, 60, 86, 93, 101, 105 |
| `--landing-text` | 2 | L 11, 91 |
| `--line` | 23 | A 55, 69, 81, 98, 138 · L 4, 8 · P 18, 36, 38, 46, 51, 55, 63, 67, 73, 93, 125, 127, 143, 177 · I 35, 77 |
| `--muted` | 10 | A 42, 102 · L 6, 66, 80 · P 50, 63, 68, 125, 139 |
| `--on-accent` | 6 | A 22, 29, 38 · L 35 · P 64 · I 48 |
| `--stage-color` | 3 | P 176, 177, 178 |
| `--surface` | 21 | A 56, 71, 97 · L 3, 67, 77, 252, 258, 261 · P 17, 46, 51, 94, 132, 169, 172, 178 · I 37, 79 |
| `--theme-amber` | 1 | P 184 |
| `--theme-sky` | 3 | L 261 · P 172, 181 |
| `--theme-violet` | 4 | L 252, 258 · P 169, 183 |

### Color mixes

18 distinct values, 18 occurrences.

| Value | Count | Source lines |
| --- | ---: | --- |
| `color-mix(in srgb, var(--accent) 17%, transparent)` | 1 | L 252 |
| `color-mix(in srgb, var(--landing-accent) 7%, var(--landing-bg))` | 1 | L 166 |
| `color-mix(in srgb, var(--landing-accent) 12%, var(--landing-header))` | 1 | L 234 |
| `color-mix(in srgb, var(--landing-accent) 14%, var(--landing-header))` | 1 | L 162 |
| `color-mix(in srgb, var(--landing-accent) 15%, transparent)` | 1 | L 134 |
| `color-mix(in srgb, var(--landing-accent) 45%, #33483d)` | 1 | L 174 |
| `color-mix(in srgb, var(--landing-accent) 62%, var(--landing-frame))` | 1 | L 224 |
| `color-mix(in srgb, var(--landing-accent) 73%, #101b18)` | 1 | L 142 |
| `color-mix(in srgb, var(--landing-frame) 76%, var(--landing-accent))` | 1 | L 214 |
| `color-mix(in srgb, var(--landing-frame) 88%, var(--landing-accent))` | 1 | L 225 |
| `color-mix(in srgb, var(--on-accent) 28%, transparent)` | 1 | A 22 |
| `color-mix(in srgb, var(--stage-color) 11%, var(--surface))` | 1 | P 178 |
| `color-mix(in srgb, var(--stage-color) 36%, var(--line))` | 1 | P 177 |
| `color-mix(in srgb, var(--theme-sky) 8%, var(--surface))` | 1 | P 172 |
| `color-mix(in srgb, var(--theme-sky) 12%, var(--surface))` | 1 | L 261 |
| `color-mix(in srgb, var(--theme-violet) 9%, var(--surface))` | 1 | L 258 |
| `color-mix(in srgb, var(--theme-violet) 10%, var(--surface))` | 1 | P 169 |
| `color-mix(in srgb, var(--theme-violet) 18%, transparent)` | 1 | L 252 |

### Font stacks

2 distinct values, 4 occurrences.

| Value | Count | Source lines |
| --- | ---: | --- |
| `system-ui, sans-serif` | 1 | I 20 |
| `ui-monospace, monospace` | 3 | L 50, 60, 92 |

### Font shorthand

5 distinct values, 5 occurrences.

| Value | Count | Source lines |
| --- | ---: | --- |
| `1rem/1.5 system-ui, sans-serif` | 1 | I 20 |
| `600 .72rem/1.35 ui-monospace, monospace` | 1 | L 60 |
| `700 .75rem/1.3 ui-monospace, monospace` | 1 | L 50 |
| `700 .82rem/1.3 ui-monospace, monospace` | 1 | L 92 |
| `inherit` | 1 | I 27 |

### Font size

19 distinct values, 27 occurrences.

| Value | Count | Source lines |
| --- | ---: | --- |
| `.8rem` | 2 | A 102 · P 146 |
| `.9rem` | 3 | A 106, 123 · P 50 |
| `.72rem` | 2 | A 42 · L 60 |
| `.75rem` | 1 | L 50 |
| `.82rem` | 3 | L 92 · P 125, 139 |
| `.85rem` | 1 | L 79 |
| `.88rem` | 1 | P 68 |
| `.875rem` | 1 | L 114 |
| `1.1rem` | 1 | P 114 |
| `1.3rem` | 1 | A 41 |
| `1.35rem` | 1 | P 47 |
| `1.075rem` | 1 | L 78 |
| `1rem` | 3 | A 107 · L 104 · I 20 |
| `clamp(1.5rem, 2.7vw, 2.35rem)` | 1 | P 96 |
| `clamp(1.7rem, 4vw, 2.2rem)` | 1 | A 104 |
| `clamp(1.9rem, 4vw, 3rem)` | 1 | L 65 |
| `clamp(1rem, 1.5vw, 1.15rem)` | 1 | L 56 |
| `clamp(2.65rem, 5.35vw, 5rem)` | 1 | L 55 |
| `clamp(2.85rem, 5.7vw, 6.15rem)` | 1 | L 139 |

### Type metrics

21 distinct values, 33 occurrences.

| Value | Count | Source lines |
| --- | ---: | --- |
| `font-style: normal` | 1 | L 106 |
| `font-weight: 600` | 1 | I 24 |
| `font-weight: 650` | 11 | A 64 · L 88, 97, 131 · P 42, 64, 100, 125, 147 · I 50, 81 |
| `font-weight: 680` | 1 | L 33 |
| `font-weight: 700` | 2 | P 37, 54 |
| `font-weight: 750` | 2 | A 108 · P 41 |
| `font-weight: 800` | 1 | A 41 |
| `letter-spacing: -.04em` | 1 | A 104 |
| `letter-spacing: -.035em` | 1 | A 41 |
| `letter-spacing: -.045em` | 1 | P 96 |
| `letter-spacing: -.055em` | 1 | L 65 |
| `letter-spacing: -.061em` | 1 | L 55 |
| `letter-spacing: .095em` | 1 | L 52 |
| `line-height: .99` | 1 | L 55 |
| `line-height: 1` | 1 | L 65 |
| `line-height: 1.1` | 1 | A 40 |
| `line-height: 1.3` | 1 | L 78 |
| `line-height: 1.6` | 1 | L 56 |
| `line-height: 1.15` | 1 | A 104 |
| `line-height: 1.25` | 1 | A 42 |
| `line-height: 1.35` | 1 | L 97 |

### Spacing patterns

84 distinct values, 165 occurrences.

| Value | Count | Source lines |
| --- | ---: | --- |
| `-3px` | 1 | P 137 |
| `.3rem` | 2 | A 79 · I 24 |
| `.4rem` | 1 | L 106 |
| `.5rem` | 7 | P 24, 39, 55, 59, 62, 97, 115 |
| `.5rem .65rem` | 1 | P 29 |
| `.5rem 0 .85rem` | 1 | P 57 |
| `.5rem 1rem` | 1 | L 114 |
| `.6rem` | 2 | P 40, 73 |
| `.6rem 1.5rem` | 1 | L 26 |
| `.6rem 1rem` | 1 | A 114 |
| `.7rem` | 5 | A 8 · L 33, 94 · P 92, 122 |
| `.7rem clamp(.8rem, 2.3vw, 1.5rem)` | 1 | L 32 |
| `.8rem` | 3 | L 82 · P 56 · I 23 |
| `.9rem` | 2 | A 115 · P 38 |
| `.14rem` | 1 | A 40 |
| `.14rem .48rem` | 1 | P 142 |
| `.15em` | 1 | A 125 |
| `.15rem` | 2 | L 36, 109 |
| `.15rem 0` | 1 | A 119 |
| `.18rem` | 1 | A 87 |
| `.25rem` | 1 | P 67 |
| `.25rem .55rem` | 1 | P 63 |
| `.25rem 0` | 1 | P 69 |
| `.32rem` | 1 | A 80 |
| `.35rem` | 1 | L 241 |
| `.35rem .65rem` | 1 | P 51 |
| `.35rem 1.5rem` | 1 | L 192 |
| `.45rem` | 3 | L 108, 112 · P 40 |
| `.45rem .7rem` | 1 | A 146 |
| `.52rem .65rem` | 1 | I 34 |
| `.54rem .7rem` | 1 | A 89 |
| `.55rem` | 3 | L 60, 96 · P 48 |
| `.55rem 0 0` | 1 | L 89 |
| `.55rem clamp(.7rem, 2vw, 1rem)` | 1 | L 60 |
| `.57rem .85rem` | 1 | I 47 |
| `.58rem .9rem` | 1 | L 33 |
| `.65rem` | 2 | P 22, 74 |
| `.65rem 0 .65rem .75rem` | 1 | P 67 |
| `.65rem 1rem` | 2 | A 61 · P 111 |
| `.75rem` | 3 | P 49, 61, 90 |
| `.75rem 1rem` | 1 | P 123 |
| `.75rem clamp(1rem, 3vw, 3rem)` | 1 | A 54 |
| `.76rem 1rem` | 1 | L 35 |
| `.85rem` | 4 | A 63 · L 92, 97 · P 59 |
| `.85rem 0 1rem` | 1 | L 55 |
| `0` | 34 | A 132, 141, 159 · L 20, 49, 58, 66, 67, 75, 80, 85, 100, 105, 206 · P 16, 50, 54, 56, 62, 66, 75, 76, 84, 96, 105, 114, 117, 126 · I 17, 76 |
| `0 0 .6rem` | 1 | L 104 |
| `0 0 .7rem` | 1 | L 65 |
| `0 0 .55rem` | 1 | L 78 |
| `0 0 .85rem` | 1 | P 47 |
| `0 0 1.5rem` | 1 | L 56 |
| `0 0 1rem` | 2 | P 62, 100 |
| `0 clamp(1rem, 3vw, 3rem)` | 1 | A 128 |
| `0 var(--gallery-gap) 0 0` | 1 | L 207 |
| `1.4rem` | 2 | L 64, 239 |
| `1.5rem` | 1 | P 55 |
| `1.7rem` | 1 | L 141 |
| `1.25rem` | 3 | L 81, 99 · P 65 |
| `1.35rem 0 1rem` | 1 | A 104 |
| `1rem` | 14 | A 105, 144, 145 · L 75, 86, 114, 216 · P 19, 25, 58, 101, 112, 117 |
| `1rem 0` | 1 | A 128 |
| `2px` | 1 | I 42 |
| `2rem` | 2 | L 81, 103 |
| `5.75rem` | 1 | P 158 |
| `6.5rem` | 1 | L 21 |
| `10% 3% 7% 6%` | 1 | L 155 |
| `auto` | 2 | L 130 · P 38 |
| `clamp(.4rem, 2.4vw, 2.25rem)` | 1 | L 148 |
| `clamp(.75rem, 1.6vw, 1.5rem)` | 1 | L 188 |
| `clamp(1.3rem, 3vw, 3rem)` | 1 | L 231 |
| `clamp(1.5rem, 8dvh, 6rem) clamp(1rem, 4vw, 3rem)` | 1 | A 156 |
| `clamp(1.15rem, 4vw, 2rem)` | 1 | A 67 |
| `clamp(1.25rem, 3vw, 3.5rem)` | 1 | A 49 |
| `clamp(1.25rem, 4vw, 3rem)` | 1 | L 103 |
| `clamp(1rem, 2.35vw, 2.5rem)` | 1 | P 81 |
| `clamp(1rem, 2vw, 1.3rem)` | 1 | L 77 |
| `clamp(1rem, 2vw, 2rem)` | 1 | P 99 |
| `clamp(1rem, 3.15vw, 3.5rem)` | 2 | L 17, 230 |
| `clamp(1rem, 3vw, 1.5rem)` | 1 | P 46 |
| `clamp(1rem, 3vw, 3rem)` | 1 | A 50 |
| `clamp(2.5rem, 5vw, 4.5rem)` | 2 | L 63, 74 |
| `clamp(2.5rem, 6vw, 5.5rem)` | 1 | L 45 |
| `clamp(2rem, 4.6vw, 4rem)` | 1 | L 43 |
| `var(--gallery-gap)` | 1 | L 203 |

### Spacing atoms

64 distinct values, 265 occurrences.

| Value | Count | Source lines |
| --- | ---: | --- |
| `-3px` | 1 | P 137 |
| `.3rem` | 2 | A 79 · I 24 |
| `.4rem` | 2 | L 106, 148 |
| `.5rem` | 10 | L 114 · P 24, 29, 39, 55, 57, 59, 62, 97, 115 |
| `.6rem` | 5 | A 114 · L 26, 104 · P 40, 73 |
| `.7rem` | 10 | A 8, 89, 146 · L 32, 33, 60, 65, 94 · P 92, 122 |
| `.8rem` | 4 | L 32, 82 · P 56 · I 23 |
| `.9rem` | 3 | A 115 · L 33 · P 38 |
| `.14rem` | 2 | A 40 · P 142 |
| `.15em` | 1 | A 125 |
| `.15rem` | 3 | A 119 · L 36, 109 |
| `.18rem` | 1 | A 87 |
| `.25rem` | 3 | P 63, 67, 69 |
| `.32rem` | 1 | A 80 |
| `.35rem` | 3 | L 192, 241 · P 51 |
| `.45rem` | 4 | A 146 · L 108, 112 · P 40 |
| `.48rem` | 1 | P 142 |
| `.52rem` | 1 | I 34 |
| `.54rem` | 1 | A 89 |
| `.55rem` | 7 | L 60, 78, 89, 96 · P 48, 63 |
| `.57rem` | 1 | I 47 |
| `.58rem` | 1 | L 33 |
| `.65rem` | 9 | A 61 · P 22, 29, 51, 67, 74, 111 · I 34 |
| `.75rem` | 7 | A 54 · L 188 · P 49, 61, 67, 90, 123 |
| `.76rem` | 1 | L 35 |
| `.85rem` | 8 | A 63 · L 55, 92, 97 · P 47, 57, 59 · I 47 |
| `0` | 61 | A 104, 119, 128, 132, 141, 159 · L 20, 49, 55, 56, 58, 65, 66, 67, 75, 78, 80, 85, 89, 100, 104, 105, 206, 207 · P 16, 47, 50, 54, 56, 57, 62, 66, 67, 69, 75, 76, 84, 96, 100, 105, 114, 117, 126 · I 17, 76 |
| `1.3rem` | 2 | L 77, 231 |
| `1.4rem` | 2 | L 64, 239 |
| `1.5rem` | 8 | A 156 · L 26, 32, 56, 188, 192 · P 46, 55 |
| `1.6vw` | 1 | L 188 |
| `1.7rem` | 1 | L 141 |
| `1.15rem` | 1 | A 67 |
| `1.25rem` | 5 | A 49 · L 81, 99, 103 · P 65 |
| `1.35rem` | 1 | A 104 |
| `1rem` | 36 | A 50, 54, 61, 104, 105, 114, 128, 144, 145, 156 · L 17, 35, 55, 60, 75, 77, 86, 114, 216, 230 · P 19, 25, 46, 58, 62, 81, 99, 100, 101, 111, 112, 117, 123 |
| `2.3vw` | 1 | L 32 |
| `2.4vw` | 1 | L 148 |
| `2.5rem` | 4 | L 45, 63, 74 · P 81 |
| `2.25rem` | 1 | L 148 |
| `2.35vw` | 1 | P 81 |
| `2px` | 1 | I 42 |
| `2rem` | 5 | A 67 · L 43, 81, 103 · P 99 |
| `2vw` | 3 | L 60, 77 · P 99 |
| `3.5rem` | 3 | A 49 · L 17, 230 |
| `3.15vw` | 2 | L 17, 230 |
| `3%` | 1 | L 155 |
| `3rem` | 6 | A 50, 54, 128, 156 · L 103, 231 |
| `3vw` | 6 | A 49, 50, 54, 128 · L 231 · P 46 |
| `4.5rem` | 2 | L 63, 74 |
| `4.6vw` | 1 | L 43 |
| `4rem` | 1 | L 43 |
| `4vw` | 3 | A 67, 156 · L 103 |
| `5.5rem` | 1 | L 45 |
| `5.75rem` | 1 | P 158 |
| `5vw` | 2 | L 63, 74 |
| `6.5rem` | 1 | L 21 |
| `6%` | 1 | L 155 |
| `6rem` | 1 | A 156 |
| `6vw` | 1 | L 45 |
| `7%` | 1 | L 155 |
| `8dvh` | 1 | A 156 |
| `10%` | 1 | L 155 |
| `auto` | 2 | L 130 · P 38 |

### Radii

14 distinct values, 29 occurrences.

| Value | Count | Source lines |
| --- | ---: | --- |
| `.3rem` | 2 | A 147 · P 144 |
| `.5rem` | 4 | A 107, 108 · L 67, 77 |
| `.7rem` | 2 | A 19 · L 58 |
| `.25rem` | 4 | P 51, 63 · I 36, 46 |
| `.35rem` | 3 | L 33 · P 31 · I 78 |
| `.36rem` | 1 | A 30 |
| `.52rem` | 1 | A 91 |
| `.65rem` | 1 | P 103 |
| `.75rem` | 1 | A 82 |
| `.85rem` | 2 | L 213, 223 |
| `.95rem` | 1 | L 175 |
| `1.2rem` | 1 | L 158 |
| `1rem` | 3 | A 70, 137 · L 233 |
| `50%` | 3 | A 37 · L 61 · P 41 |

### Shadows

11 distinct values, 11 occurrences.

| Value | Count | Source lines |
| --- | ---: | --- |
| `0 .3rem 0 color-mix(in srgb, var(--landing-frame) 88%, var(--landing-accent)), 0 .8rem 1.6rem rgb(12 32 22 / .055)` | 1 | L 225 |
| `0 .4rem 0 var(--landing-frame)` | 1 | L 235 |
| `0 .22rem 0 color-mix(in srgb, var(--landing-accent) 73%, #101b18)` | 1 | L 142 |
| `0 .32rem 0 color-mix(in srgb, var(--landing-frame) 76%, var(--landing-accent)), 0 .8rem 1.4rem rgb(12 32 22 / .12)` | 1 | L 214 |
| `0 .65rem 2rem rgb(12 32 22 / .08)` | 1 | A 74 |
| `0 0 .65rem #71e4a280` | 1 | L 180 |
| `0 1.1rem 2.7rem rgb(10 29 20 / .21)` | 1 | L 176 |
| `0 1.7rem 3rem rgb(10 29 20 / .15)` | 1 | L 168 |
| `inset 0 1px 1px color-mix(in srgb, var(--on-accent) 28%, transparent)` | 1 | A 22 |
| `inset 3px 0 var(--accent)` | 1 | P 136 |
| `none` | 1 | A 162 |

### Queries

11 distinct values, 13 occurrences.

| Value | Count | Source lines |
| --- | ---: | --- |
| `@container (max-width: 34rem)` | 1 | P 151 |
| `@media (max-width: 31rem)` | 1 | L 125 |
| `@media (max-width: 36rem)` | 1 | L 244 |
| `@media (max-width: 49rem)` | 3 | L 69, 120, 238 |
| `@media (max-width: 53rem)` | 1 | P 71 |
| `@media (max-width: 57rem)` | 1 | A 168 |
| `@media (max-width: 68rem)` | 1 | L 116 |
| `@media (max-width: 69rem)` | 1 | P 163 |
| `@media (min-width: 57.01rem)` | 1 | A 164 |
| `@media (min-width: 69.01rem)` | 1 | P 155 |
| `@media (prefers-reduced-motion: reduce)` | 1 | L 247 |

### Layout dimensions

46 distinct values, 104 occurrences.

| Value | Count | Source lines |
| --- | ---: | --- |
| `.5rem` | 2 | L 61 |
| `.39rem` | 2 | A 35, 36 |
| `0` | 17 | A 9, 68, 133, 169 · L 58, 110, 147, 210, 239 · P 9, 20, 40, 44, 46, 56, 104 · I 32 |
| `1.23rem` | 2 | A 27, 28 |
| `1.25fr 1fr .8fr` | 1 | L 103 |
| `1fr` | 3 | L 70, 122, 126 |
| `2.4rem` | 5 | A 16, 17, 118 · P 41 |
| `2.7rem` | 1 | L 60 |
| `2.75rem` | 7 | A 160 · P 28, 43, 98, 116 · I 74, 75 |
| `3.25rem` | 1 | P 129 |
| `3.65rem` | 1 | A 88 |
| `3rem` | 2 | A 107, 108 |
| `4.75rem` | 3 | A 53 · L 23 · P 91 |
| `5rem` | 1 | L 129 |
| `13ch` | 1 | L 139 |
| `14ch` | 1 | L 71 |
| `30rem` | 2 | L 56 · P 53 |
| `33rem` | 1 | A 74 |
| `37rem` | 1 | L 140 |
| `40rem` | 1 | L 89 |
| `42rem` | 1 | A 170 |
| `62vh` | 1 | L 59 |
| `80rem` | 1 | L 149 |
| `100%` | 12 | A 141 · L 16, 59, 68, 212 · P 5, 27, 53, 116, 130 · I 33 |
| `100dvh` | 3 | A 152 · P 6, 14 |
| `100vh` | 2 | A 2 · L 12 |
| `auto` | 4 | L 229 · P 60, 73, 116 |
| `calc(5 * var(--gallery-card-size) + 5 * var(--gallery-gap))` | 1 | L 204 |
| `calc(100dvh - 4.75rem)` | 1 | A 48 |
| `calc(100dvh - 6.75rem)` | 1 | P 159 |
| `clamp(12.5rem, 16vw, 17rem) minmax(0, 1fr)` | 1 | P 3 |
| `clamp(15rem, 22vw, 24rem)` | 1 | L 189 |
| `clamp(26rem, 65dvh, 52rem)` | 1 | A 134 |
| `max-content` | 1 | L 197 |
| `max(100cqi, calc(5 * var(--gallery-card-size) + 5 * var(--gallery-gap)))` | 1 | L 205 |
| `min(42rem, 75dvh)` | 1 | L 133 |
| `min(100%, 30rem)` | 1 | A 158 |
| `minmax(0, .88fr) minmax(0, 1.25fr)` | 1 | L 42 |
| `minmax(0, 1fr)` | 4 | A 169 · P 72, 101, 164 |
| `minmax(0, 1fr) minmax(5.5rem, .42fr)` | 1 | P 152 |
| `minmax(0, 1fr) minmax(7rem, .32fr) minmax(6.5rem, .24fr)` | 1 | P 120 |
| `minmax(18rem, 0.85fr) minmax(0, 1.15fr)` | 1 | P 102 |
| `minmax(22rem, .85fr) minmax(0, 1.15fr)` | 1 | A 46 |
| `repeat(2, minmax(0, 1fr))` | 4 | A 78, 165 · L 117, 121 |
| `repeat(3, minmax(0, 1fr))` | 1 | L 76 |
| `repeat(4, minmax(0, 1fr))` | 1 | L 90 |

### Custom property declarations

35 distinct values, 35 occurrences.

| Value | Count | Source lines |
| --- | ---: | --- |
| `--accent: #66e8bc` | 1 | I 61 |
| `--accent: #08664f` | 1 | I 7 |
| `--canvas: #0d1520` | 1 | I 57 |
| `--canvas: #f2f4f1` | 1 | I 3 |
| `--error: #a5202c` | 1 | I 9 |
| `--error: #ffa3b7` | 1 | I 63 |
| `--focus: #1859ad` | 1 | I 10 |
| `--focus: #a9b5ff` | 1 | I 64 |
| `--gallery-card-size: clamp(15rem, 22vw, 24rem)` | 1 | L 189 |
| `--gallery-gap: clamp(.75rem, 1.6vw, 1.5rem)` | 1 | L 188 |
| `--ink: #172621` | 1 | I 5 |
| `--ink: #eef6ff` | 1 | I 59 |
| `--landing-accent: var(--accent)` | 1 | L 7 |
| `--landing-bg: var(--canvas)` | 1 | L 2 |
| `--landing-card-border: var(--line)` | 1 | L 8 |
| `--landing-frame: var(--line)` | 1 | L 4 |
| `--landing-header: var(--surface)` | 1 | L 3 |
| `--landing-media-bg: #101b18` | 1 | L 9 |
| `--landing-muted: var(--muted)` | 1 | L 6 |
| `--landing-text: var(--ink)` | 1 | L 5 |
| `--line: #455d77` | 1 | I 62 |
| `--line: #bdc9c1` | 1 | I 8 |
| `--muted: #4b5d55` | 1 | I 6 |
| `--muted: #afc1d6` | 1 | I 60 |
| `--on-accent: #102822` | 1 | I 65 |
| `--on-accent: #fff` | 1 | I 11 |
| `--stage-color: var(--accent)` | 1 | P 175 |
| `--stage-color: var(--theme-amber)` | 1 | P 184 |
| `--stage-color: var(--theme-sky)` | 1 | P 181 |
| `--stage-color: var(--theme-violet)` | 1 | P 183 |
| `--surface: #162334` | 1 | I 58 |
| `--surface: #fff` | 1 | I 4 |
| `--theme-amber: #ffce8a` | 1 | I 68 |
| `--theme-sky: #8dcaff` | 1 | I 66 |
| `--theme-violet: #bfadff` | 1 | I 67 |

### Composite color recipes and inherited paint

12 distinct expressions. Gradients count as paints in this appendix in addition to their individual stops above.

| Value | Count | Source lines |
| --- | ---: | --- |
| `background: inherit` | 1 | P 32 |
| `color: inherit` | 2 | L 31 · I 28 |
| `linear-gradient(100deg, var(--surface), color-mix(in srgb, var(--theme-sky) 8%, var(--surface)))` | 1 | P 172 |
| `linear-gradient(120deg, color-mix(in srgb, var(--theme-violet) 9%, var(--surface)), var(--canvas) 85%)` | 1 | L 258 |
| `linear-gradient(125deg, var(--landing-header), color-mix(in srgb, var(--landing-accent) 12%, var(--landing-header)))` | 1 | L 234 |
| `linear-gradient(135deg, var(--surface), var(--canvas))` | 1 | L 252 |
| `linear-gradient(140deg, var(--landing-header), var(--landing-bg) 66%)` | 1 | L 134 |
| `linear-gradient(160deg, color-mix(in srgb, var(--theme-violet) 10%, var(--surface)), var(--surface) 58%)` | 1 | P 169 |
| `linear-gradient(90deg, transparent, #000 2.5%, #000 97.5%, transparent)` | 1 | L 193 |
| `radial-gradient(ellipse at 12% 28%, color-mix(in srgb, var(--theme-violet) 18%, transparent), transparent 60%)` | 1 | L 252 |
| `radial-gradient(ellipse at 78% 53%, color-mix(in srgb, var(--accent) 17%, transparent), transparent 60%)` | 1 | L 252 |
| `radial-gradient(ellipse at 78% 55%, color-mix(in srgb, var(--landing-accent) 15%, transparent), transparent 63%)` | 1 | L 134 |
