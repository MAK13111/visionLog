# ARobiX design system

Approved for implementation. The [audit](AUDIT.md) records the original baseline. The [migration plan](MIGRATION.md) records the rollout and verification.

## Product direction

ARobiX is a customer and staff portal for CCTV analytics requests, reference photos, consent-controlled camera access, and delivery tracking. The working assumption is a desktop-first application for customers submitting and following projects and staff repeatedly reviewing them. Give the customer Workspace and admin queue a compact, calm scan path. Reserve media depth and richer surfaces for the public landing page. Keep the ARobiX lockup, mint/teal identity, navy dark mode, and existing light/dark choice. Limit large marketing type, saturated decoration, and animated effects inside task surfaces.

The app uses React with globally imported plain CSS. Use the existing CSS custom-property and class approach. Keep native controls and the existing component APIs. The reference implementations guide information density and focus clarity, while ARobiX retains its own layout, visuals, and terminology.

## UI/UX Pro Max input and decisions

Ran the installed skill's `scripts/search.py` with `--design-system --format markdown` twice. Both queries used the source audit and the MERN product context.

| Search focus | Results used | Adaptation for this app |
| --- | --- | --- |
| CCTV analytics, customer and admin desktop, existing navy/mint, low-contrast controls, offline type, reduced-motion carousel | **Video-First Hero**, **Dark Mode (OLED)**, strong focus and contrast checks | Keep the actual demo and a poster in a dedicated media panel next to the action text. Preserve both themes and the brand teal. The deep navy surfaces stay less severe than OLED black. |
| Dense workspace, sticky navigation, search and stage filters, compact rows, and keyboard use | **Data-Dense Dashboard** and the table-first direction from **Comparison Table Focus** | Apply the scan pattern to the request list and detail pane. Keep useful filtering and row feedback. Competitive content, chart widgets, generic orange/blue actions, and remote type are outside this product design. |

The tool suggested Fira Code and Fira Sans. The offline system pair below preserves the intended data/utility distinction and keeps the existing build dependency profile. Skill output is advisory. The palettes below were chosen for this app and checked as color pairs before any implementation.

## Color tokens

Tokens are CSS custom properties. Keep the root `html[data-theme="light"|"dark"]` convention and existing theme storage key. Native controls inherit `color-scheme`.

| CSS property | Light | Dark | Role |
| --- | --- | --- | --- |
| `--canvas` | `#f3f6f5` | `#0d1520` | Page background |
| `--surface` | `#ffffff` | `#162334` | Panel, input, nav and elevated-content base |
| `--surface-hover` | `#e7f1ee` | `#24374a` | Subtle hover on work surfaces |
| `--surface-selected` | `#e3f4ee` | `#163d39` | Selected row, nav item or tab |
| `--ink` | `#142620` | `#eef6ff` | Primary text and icons |
| `--muted` | `#4b5d55` | `#afc1d6` | Secondary copy and metadata |
| `--line` | `#d1ddd8` | `#3b526a` | Decorative separators |
| `--line-control` | `#71867d` | `#7892af` | Interactive outlines and essential control boundaries |
| `--accent` | `#08664f` | `#66e8bc` | ARobiX action color and current navigation cue |
| `--on-accent` | `#ffffff` | `#102822` | Label or icon on solid action fills |
| `--accent-hover` | `#075640` | `#8af0ce` | Solid primary hover |
| `--accent-pressed` | `#064635` | `#52d9ac` | Solid primary pressed |
| `--focus` | `#1859ad` | `#a9b5ff` | Keyboard focus ring |
| `--info-bg` | `#e8f2ff` | `#1c3653` | Information surface |
| `--info-ink` | `#174d83` | `#a5d5ff` | Information text and icon |
| `--success-bg` | `#e5f5ed` | `#163d39` | Success surface and ready state |
| `--success-ink` | `#146344` | `#97efd2` | Success text and icon |
| `--warning-bg` | `#fff4df` | `#42331f` | Warning surface and demo state |
| `--warning-ink` | `#754420` | `#ffdba3` | Warning text and icon |
| `--danger-bg` | `#fce9ed` | `#452537` | Error and destructive surface |
| `--danger-ink` | `#912236` | `#ffc0cd` | Error and destructive text and icon |
| `--review-bg` | `#f0ebff` | `#352d50` | Scheduling and review surface |
| `--review-ink` | `#573d8f` | `#d5c9ff` | Scheduling and review text and icon |
| `--media-bg` | `#101b18` | `#101b18` | Demo player backdrop and letterboxing |
| `--media-ink` | `#d5ebe0` | `#d5ebe0` | Text on the dark demo backdrop |
| `--avatar-bg` | `#2855a2` | `#2855a2` | Existing avatar identity color |
| `--avatar-ink` | `#ffffff` | `#ffffff` | Avatar initial |
| `--scrim` | `rgb(13 21 32 / .55)` | `rgb(5 10 17 / .68)` | Reserved for an approved dialog overlay |
| `--error` | `var(--danger-ink)` | `var(--danger-ink)` | Compatibility alias for existing error styles |

Use soft text/background pairs for status chips rather than a saturated fill. Use an explicit text label with every status or outcome. Use the control border for form fields and essential outlines, and the decorative line for grid separators and grouped sections.

| Checked pair | Light ratio | Dark ratio | Check |
| --- | ---: | ---: | --- |
| Ink on surface | 15.82 | 14.55 | Body |
| Muted text on surface | 7.01 | 8.63 | Metadata |
| Muted text on surface hover | 6.08 | 6.64 | Hovered rows |
| Ink on selected surface | 13.89 | 10.94 | Selected rows |
| On-accent on accent | 6.94 | 10.26 | Primary action |
| On-accent on accent-hover | 8.70 | 11.45 | Primary hover |
| On-accent on accent-pressed | 10.85 | 8.81 | Primary pressed |
| Line-control on surface | 3.88 | 4.93 | Essential outline |
| Line-control on canvas | 3.57 | 5.70 | Essential outline |
| Focus on selected surface | 6.00 | 6.10 | Keyboard focus |
| Info ink on info background | 7.66 | 7.97 | Status |
| Success ink on success background | 6.42 | 8.86 | Status |
| Warning ink on warning background | 7.40 | 9.23 | Status |
| Danger ink on danger background | 7.25 | 8.69 | Status |
| Review ink on review background | 7.30 | 8.30 | Status |

Target at least 4.5:1 for normal text and 3:1 for essential outlines and indicators. Ratios above are computed from solid token pairs. Test rendered focus outlines, gradients, images, active states, and browser defaults in both themes during migration.

## Typography and spacing

- `--font-ui: system-ui, -apple-system, "Segoe UI", sans-serif`. One offline proportional stack for labels, navigation, headings and descriptions.
- `--font-data: ui-monospace, "Cascadia Mono", "SFMono-Regular", Consolas, monospace`. Optional for camera addresses, IDs, and terse technical tags. Keep routine project labels and dates in the UI stack. Use `font-variant-numeric: tabular-nums` for comparison.
- Use weight 400 for reading, 500 for dense labels, 600 for actions and sections, and 700 for key emphasis. Reserve tight tracking for large landing headings. Keep body copy to about 65–72 characters per line where readable.

| Typography token | Value at 16px root | Line height | Use |
| --- | --- | --- | --- |
| `--type-caption` | `.75rem` / 12px | 1.4 | Optional media caption and supplementary tags |
| `--type-small` | `.8125rem` / 13px | 1.45 | Row metadata, filters, helper text, badges |
| `--type-body` | `.9375rem` / 15px | 1.5 | Desktop navigation, rows, forms and main copy |
| `--type-reading` | `1rem` / 16px | 1.55 | Landing copy and narrow-screen input text |
| `--type-section` | `1.125rem` / 18px | 1.35 | Panel headings |
| `--type-title` | `1.5rem` / 24px | 1.25 | Workspace headers and modal titles |
| `--type-page` | `2rem` / 32px | 1.2 | Account and content headings |
| `--type-display` | `clamp(2.375rem, 4.5vw, 4.5rem)` | 1.08 | Landing hero title only |

| Scale | CSS properties and values | Use |
| --- | --- | --- |
| Spacing | `--space-0: 0`, `--space-1: .25rem`, `--space-2: .5rem`, `--space-3: .75rem`, `--space-4: 1rem`, `--space-5: 1.25rem`, `--space-6: 1.5rem`, `--space-8: 2rem`, `--space-10: 2.5rem`, `--space-12: 3rem`, `--space-16: 4rem` | Four-pixel spacing rhythm. Start work surfaces at 12px internal gap, 16px panel padding, 16–24px shell gutters. |
| Radius | `--radius-sm: .25rem`, `--radius-md: .5rem`, `--radius-lg: .75rem`, `--radius-xl: 1rem`, `--radius-full: 999px` | Smaller status chips, medium controls, large panels, full circles. |
| Elevation | `--shadow-none: none`, `--shadow-sm: 0 1px 2px rgb(13 21 32 / .10)`, `--shadow-panel: 0 .5rem 1.5rem rgb(13 21 32 / .12)`, `--shadow-overlay: 0 1rem 3rem rgb(13 21 32 / .26)` | Flat workspace; restrained distinction for media, auth, and any later overlay. Dark overrides may use black at .28, .35, and .55 alpha respectively. |
| Density | `--control-height: 2.75rem`, `--row-height: 3rem`, `--row-height-compact: 2.75rem`, `--focus-width: 2px`, `--focus-offset: 2px` | 44px minimum product target for primary actions and compact row buttons, while taller wrapped content can expand. |
| Layout | `--rail-width: clamp(12.5rem, 16vw, 17rem)`, `--toolbar-height: 4.75rem`, `--pane-gap: 1rem` | Full desktop width with persistent navigation and two-pane work. Keep pane sizing content-aware. |
| Motion | `--motion-quick: 120ms`, `--motion-normal: 180ms` | Color/background transitions only on operational surfaces. Reduce or remove effects for reduced-motion users. |
| Layers | `--layer-base: 0`, `--layer-sticky: 10`, `--layer-overlay: 30`, `--layer-dialog: 40` | Manage stacking per shell. Decorative media 3D stays inside an isolated stacking context. |

### Layout breakpoints

Use native `@media` and `@container` with these numeric thresholds. CSS variables stay in declaration values because plain CSS cannot substitute them in query predicates. Prefer a mobile-first or desktop-first rule plus an override at the boundary, with consistent coverage at fractional widths. Validate at 375, 768, 1024, 1280 and 1440 CSS px and at 200% zoom.

| Threshold | Design behavior |
| --- | --- |
| 31rem / 496px | Stack compact landing card/footer grids and let labels wrap. |
| 49rem / 784px | Stack the hero and flatten its perspective. Keep media wide enough to interpret bounding boxes. |
| 53rem / 848px | Change workspace rail to in-flow collapsible navigation and keep account actions visible. |
| 57rem / 912px | Single-column customer account, with the preview hidden. Above it, two-column registration fields share a stable form rhythm with login. |
| 69rem / 1104px | Switch split Workspace to stacked list and detail/form. Above it, allow the list pane to stick below the actual toolbar and scroll when necessary. |
| 34rem request container | Compact the row representation. Keep date available in the row's accessible text or detail pane if it cannot fit as a separate column. |

Fold the existing 36rem/68rem landing query behavior into the nearest documented rule only after comparing the current narrow navigation and setup cards. Keep responsive controls in the flex flow and verify sticky headers at wrapped widths.

## Universal state rules

| State | Standard |
| --- | --- |
| Default | Use semantic native controls, descriptive labels and the correct role color. Readable text and boundaries carry essential information. |
| Hover | Eligible actions use `--surface-hover` or `--accent-hover`. Links gain underline. Static cards and badges stay visually static. |
| Keyboard focus | Show `:focus-visible` with the focus token on all controls, rows, links and summary elements. Keep the ring inside clipped rows and clear of sticky headers. |
| Active or selected | Pressed state uses `--accent-pressed` where applicable. Persistent selection uses `--surface-selected`, a border or indicator, and the existing ARIA state. |
| Disabled | Keep native `disabled` on unavailable buttons or fields. Use subdued but readable text and a stable footprint. Ensure hover and active visuals do not imply availability. |
| Loading | Keep the current action label or progress message semantically clear, reserve space, disable duplicate submissions where appropriate, and retain a concise `role="status"`. |
| Error | Place `--danger-ink` text near the affected control or action. Preserve error text and `role="alert"`; associate field errors when markup is approved. |
| Empty | Explain the reason in context. Distinguish first-use, filter-no-match, and history-empty. Offer a relevant existing action such as Add project or clearing filters. |

## Component rules and existing class mapping

| Component and existing classes | Default and interactive rules | Pending, errors, and empty rules |
| --- | --- | --- |
| Buttons and links • `.primary`, `.secondary`, `.landing-button.primary-link`, `.secondary-link`, `.hero-example-link`, `.theme-toggle`, `.access-links button` | 44px interactive floor. Primary solid, secondary outlined, tertiary link-style. Use stronger control outlines as needed, consistent 8px radius, theme-aware hover and pressed colors, and visible keyboard focus. Theme SVG keeps its present accessible action label. | Retain action-specific progress text such as **Submitting…** and button width. Keep primary/secondary hierarchy when disabled. Error messaging sits by the action. |
| Tabs and controls • `.account-tabs`, `.account-form`, `.project-filters`, `.camera-fields`, `.checkbox`, `.form-hint` | Native inputs, textarea, select, file picker and checkbox. Apply control borders and 44px floor to fields, hover border, clear focus ring, and comfortable label spacing. Tabs retain button roles and `aria-pressed`. Use a stable panel footprint across account modes without a rigid height that clips zoomed text. | Disabled fields retain readable content. Pending task groups remain disabled as today. Help and error remain associated with their fields. Search empty and no-match states remain distinct. |
| Data list • `.requests-panel`, `.requests-toolbar`, `.request-columns`, `.request-list`, `.request-name`, `.request-stage`, `.request-date`, `.portal-grid.with-details` | Style the existing list and native row buttons. Match header/row tracks, keep a sticky header in the desktop scrollable pane, and use stable row backgrounds with subtle zebra only where it improves scanning. Use 48px comfortable and 44px compact minimums, with wrapping where appropriate. Names first, stage scan column second, dates third. Align dates consistently and use tabular figures for numeric comparison. Preserve hover, focus and `aria-pressed` with distinct visuals. Ellipsis must leave the full description available in accessible text and detail. | Keep pagination and filtering scope. Stable loading message, first-use empty CTA, clear-filter action for no matches, retry for load failures. Deal with stale detail independently of list state. |
| Cards and inline panes • `.panel`, `.access-panel`, `.project-detail`, `.workspace-new-project`, `.landing-info-card`, `.example-card`, `.demo-player` | Use a flat bordered surface and a clear heading for operational panels. Add elevation to the public media frame where intentional. Static cards have no fake hover or button semantics. Active pane uses a title plus a visible Close action. | Keep loading and empty inside the corresponding pane. Avoid blank jumps with reserved media aspect ratio. Active form focus stays visible and returns to its opener or row when closed. |
| Badges and stages • `.request-stage[data-stage]`, `.current-stage`, `.stage-list li[aria-current="step"]` | Use status text beside modest tinted surfaces. Suggested mapping: Submitted neutral, Camera review and Training info, Meeting review, Demo warning, Dashboard ready success. Camera status uses its existing explicit description. Chips are passive unless already in an interactive container. | For an absent or unexpected stage use a neutral label only when there is a real source value or explicit unknown state. Represent loading in the list/pane, not with a pretend status. |
| Alerts and feedback • `.error`, `.page-status`, `.portal-notice`, `.request-message`, `.camera-consent [role="status"]`, and the stage-save status | Use a consistent notice rhythm. Map success, information and error to the paired tokens and retain readable text and existing role. Inline field errors remain local; page messages stay close to their related content. | Preserve alert ordering, error details and retry actions. No empty or loading masquerading as success. Reserve an appropriate amount of space for feedback. |
| Navbar and sidebar • `.landing-header`, `.landing-nav`, `.account-back`, `.admin-header`, `.workspace-sidebar`, `.sidebar-toggle`, `.sidebar-content`, `.sidebar-account`, `.sidebar-profile` | Use consistent gutters, sticky depths, and boundary separators. Keep logo/tagline top-left and profile bottom of the customer rail. Current route signal uses fill/marker and `aria-current`. Preserve menu toggle `aria-expanded`, a visible icon focus ring, and the separate admin header. | During auth load, status remains in the active route. Preserve sign-out errors near the shell. With a narrow rail, wrap profile name and maintain access to theme/actions. |
| Disclosures • `.camera-guide` and `.footer-portal details` | Keep native `details` and `summary` semantics, visible open/closed indicator, 44px target, and keyboard focus. | Use clear headings and existing copy. Any new pending/error state belongs in its content, not the toggle. |
| Modal/dialog • **reserved** | Existing detail and intake remain inline. If a future action requires a true modal, use an approved native dialog pattern with labelled title, scrim and overlay tokens, Escape dismissal when safe, initial focus, background inertness and focus restoration. | Keep current work visible when possible. A destructive confirmation carries explicit action and cancel labels plus pending/error recovery. An empty dialog is replaced by an inline empty state. |

### Media and interaction behavior

Keep landing motion separate from operational surfaces. The default demo and continuous gallery are existing product behavior. A later accessibility change should make a single motion preference discoverable outside the media frames, offer an explicit way to stop nonessential looping, and honor an opted-in or system reduced-motion experience. Record approval of that behavior before altering autoplay or gallery timing. Keep the poster/failure image and an equivalent text description. Branding treatments should not compete with forms, filtering, camera permission, or destructive actions.

## React component decisions

Restyle these in place. A new component replacement is unnecessary for the proposed migration. Keep props and authorization/request behavior unless a separately reviewed accessibility improvement explicitly changes the contract.

| Component | File | Decision and invariant |
| --- | --- | --- |
| `App` | `App.js` | Restyle shell and status wrappers in place. Preserve route branching, auth restoration, login and logout. |
| `Brand` | `Brand.js` | Restyle in place. Keep optional `href` and link-versus-static behavior. |
| `LandingPage`, internal `DemoVideo` | `LandingPage.js` | Restyle in place. Preserve `themeControl`, `signedIn`, source paths, fallback, and approved motion behavior. |
| `UseCases`, `GettingStarted`, `Gallery`, `LandingFooter` | `LandingContent.js` | Restyle in place. Keep `signedIn`, `media`, ids, disclosures and the assistive-technology-hidden gallery clone. |
| `AccountAccess` | `AccountAccess.js` | Restyle in place. Preserve `onSignIn`, `initialMode`, mode values, field names, challenge behavior and tab assertions. |
| `AdminAccess`, `AdminHeader` | `AdminAccess.js` | Restyle in place. Keep `onSignIn`, `themeControl`, optional `onSignOut` and separation from customer login. |
| `PortalSidebar` | `PortalSidebar.js` | Restyle in place. Preserve `identity`, `view`, `onNavigate`, `onSignOut`, `themeControl`, menu control IDs and avatar test class. |
| `ProjectPortal` | `ProjectPortal.js` | Restyle in place. Keep `identity`, `view`, `onNavigate`, request rows, filters, split view, and staff/customer branches. |
| `ProjectSubmission` | `ProjectSubmission.js` | Restyle in place. Preserve `onCreated`, `onClose`, native upload and draft behavior while hidden. |
| `ProjectDetail` | `ProjectDetail.js` | Restyle in place. Keep `id`, `staff`, `stages`, `onChange`, `onClose`, loading and error flow. |
| `CameraAccess`, `StaffViewer`, `CustomerSharing` | `CameraAccess.js` | Restyle in place. Keep project/path/staff/refresh inputs, internal status props, and test/share/close/consent behavior. |
| `ProjectProgress`, `StageUpdate` | `ProjectProgress.js` | Restyle in place. Keep project/path/stages/staff/onChange and the field/data contracts for audit history. |
| `ThemeToggle`, `useTheme` | `Theme.js` | Restyle icon button in place. Keep `theme`, `onToggle`, hook return values, root dataset and storage key. |

Review sequence and CSS ownership are in [MIGRATION.md](MIGRATION.md). Approval of this proposal is the gate for work beyond documentation.
