# Design Handoff — Stitch Reference (BloodBridge)

> **Status:** complete handoff derived from the official design export. Nothing in this file is guessed — every statement is extracted from the export files listed under *Provenance*. Where information is absent, it is listed under **Missing / incomplete**.

## Provenance & access

| Item | Detail |
|---|---|
| Design tool | **Google Stitch** (not Figma), project *"BloodBridge Healthcare Platform"* |
| Link | `https://stitch.google.com/projects/4768636511857116776` |
| Live link access | ❌ Auth-walled single-page app — HTML shell only, no inspectable design data (verified) |
| Public cover preview | ✅ `stitch.google.com/og/projects/...` — shows the Profile screen (matches export) |
| **Source used** | ✅ `BloodBridge/stitch_bloodbridge_healthcare_platform.zip` (repo root, **outside** the server repo — not committed) |
| Export contents | 17 screens, each `<screen>/code.html` (full styled HTML) + `bloodbridge_design_system.md` |
| Canonical tokens | Copied verbatim → [STITCH_DESIGN_SYSTEM.md](./STITCH_DESIGN_SYSTEM.md) |

## Design system summary (canonical: STITCH_DESIGN_SYSTEM.md)

**Aesthetic:** editorial healthcare — warm ivory grounds, crisp white elevated cards, deep burgundy trust anchors, coral highlights, deep teal supporting accents. No glassmorphism, neon, or heavy gradients.

| Token group | Key values |
|---|---|
| Primary | `#8F2635` burgundy (CTAs, active nav, blood-group badges) · container `#FFEDEC` |
| Secondary | `#F07868` coral (sparing accents) |
| Tertiary | `#176B68` deep teal (trust/verification signals) |
| Surfaces | page `#FAF7F2` ivory · cards `#FFFFFF` · input fill `#F3EFE8` · text `#252B32` · secondary text `#5C6066` |
| Borders | `#EAE4DD` (outline), `#D5CCC2` (strong) |
| Semantic | success `#23845B` / container `#E8F5EE` · danger `#C53C4C` / `#FDECEE` · warning `#D99A32` · info `#3978B8` |
| Typography | **Plus Jakarta Sans** headings/stats (`tabular-nums`) · **Inter** body/labels · display 52/32px, headline 36/28px, title 22/18px, stat 40/28px, body 18/16/14px, label 14/12px |
| Icons | **Material Symbols Outlined** (used throughout exports) |
| Spacing | strict **8px** rhythm: 4/8/16/24/32 · sections 48/80 · 12-col grid, max **1280px**, margins 24–32px, mobile 390px |
| Radius | 6 / 8 / 12 (inputs, buttons) / **16 (cards)** / full (pills) |
| Elevation | white card on ivory + `1px #EAE4DD`; subtle warm hover shadows only |
| Motion | 150ms ease-out states · 240ms enter `cubic-bezier(0.2,0,0,1)` |
| Content | dates `MMM D, YYYY` · times 12-hour · buttons = action verbs ("Become a Donor", "View Details") |

**Export delivery mechanism (important for implementation):** the `code.html` files use **Tailwind CDN** (`cdn.tailwindcss.com?plugins=forms,container-queries`) with design tokens mapped to Tailwind names (`bg-surface-ivory`, `text-primary`, `rounded-card`, `gap-gutter-md`, `font-headline`, `text-label-lg`…), Google Fonts links, and Material Symbols. In the real Next.js app: install Tailwind properly, define these tokens in `tailwind.config` + CSS variables, load fonts via `next/font` — do **not** ship the CDN.

## Screens inventory (17 exported)

| # | Export folder | App route (per Assignment 10) | Role | Key content |
|---|---|---|---|---|
| 1 | `bloodbridge_homepage` | `/` | public | Sticky nav, hero ("Join as a donor" / "Search Donors"), featured sections, donor cards, contact form, footer, **floating AI chatbot widget** |
| 2 | `bloodbridge_login` | `/login` | public | "Welcome back", email, password, "Remember me on this device", link to register |
| 3 | `bloodbridge_register` | `/register` | public | "Become a Verified Blood Donor": avatar file upload, name, email, blood group, district, upazila, password (min 8), confirm password |
| 4 | `bloodbridge_search_donors` | `/search` | public | Blood group + district + upazila selects; results state ("3 Verified Donors Found", donor cards) **and** empty state ("No Donors Matched Your Search") |
| 5 | `bloodbridge_donation_requests` | `/donation-requests` | public | "Pending Donation Requests" — card grid (recipient name, location, blood group, date, time, view) |
| 6 | `bloodbridge_donation_request_details` | `/donation-requests/[id]` | private | Full request info, **Donate button → confirm modal** (read-only donor name/email), success banner |
| 7 | `bloodbridge_funding` | `/funding` | private | "Give Fund" → payment modal (preset **$25/$50/$100/$250**, lock "Complete Payment"), "Recent Contributions" table (Contributor name, Fund amount, Funding date) |
| 8 | `bloodbridge_donor_dashboard_home` | `/dashboard` (donor) | donor | "Welcome back, Dr. Nusrat Jahan!", "Recent Donation Requests" table (≤3), empty state, "View All My Requests", status Done/Cancel + edit/delete/view actions |
| 9 | `bloodbridge_my_donation_requests` | `/dashboard/my-donation-requests` | donor | Table (Recipient, Location, Date & Time, Blood Group, Status, Actions), **status filter tabs**, **pagination** (Previous \| 1 \| Next) |
| 10 | `bloodbridge_create_donation_request` | `/dashboard/create-donation-request` | donor | Read-only requester name/email + recipient name, district, upazila, hospital, full address, blood group, date, time, message → "Submit Donation Request" (no status input ✅) |
| 11 | `bloodbridge_edit_donation_request` | `/dashboard/edit-donation-request/[id]` | donor | Same form → "Update Donation Request" |
| 12 | `bloodbridge_donor_profile` | `/dashboard/profile` | all roles | Avatar + Active/Donor badges, name, email · location, "Edit Profile" toggle, form (name, **email read-only "Always Read-Only"**, blood group, district, upazila, Account Status, Account Role), Cancel/Save |
| 13 | `bloodbridge_admin_dashboard_home` | `/dashboard` (admin) | admin | "Admin Overview", **3 stat cards** (Total Donors, Total Funding, Total Donation Requests), "Donation Requests Analytics" chart, Recent Donation Requests, Recent Users, "Manage all"/"Manage users" shortcuts |
| 14 | `bloodbridge_admin_all_users` | `/dashboard/all-users` | admin | "User Management" table (User, Email, Role, Status, Actions), status filter tabs, **3-dot menu** (Make Volunteer, Make Admin, Block/Unblock) + confirmation dialog |
| 15 | `bloodbridge_admin_all_donation_requests` | `/dashboard/all-blood-donation-request` | admin | Same table as donor's own list + Admin Actions (incl. delete), filter tabs, pagination (1 \| 2 \| Next) |
| 16 | `bloodbridge_volunteer_dashboard_home` | `/dashboard` (volunteer) | volunteer | "Volunteer Overview", stat cards, "Donation Analytics", Recent Donation Requests |
| 17 | `bloodbridge_volunteer_donation_requests` | `/dashboard/all-blood-donation-request` | volunteer | "Donation Status Coordination" — same table, **Update Status + Details columns only** (no edit/delete ✅ §4.3) |

## Shared layouts & navigation

**Public header (logged-out state only):** logo (drop-and-arch mark) + "BloodBridge" · Home · Donation Requests · Search Donors · Login · "Join as Donor" · hamburger menu on mobile (`hidden lg:flex` + "Open menu").

**Footer:** "Connecting Lives Through Every Drop." · © 2026 BloodBridge · link columns *Platform* and *Contact & Community*.

**Contact section (`#contact`):** "Need Urgent Coordination?" + name, email, message textarea ("Share hospital name, required blood group, or inquiry details…").

**Chatbot:** floating burgundy pill (bottom-right) → 340/370px panel with message list + input (`#chatbot-panel`), open/close buttons — **exported on homepage only**.

**Dashboard shell (all roles):**
- Left **sidebar** (white): role-specific items with Material icons —
  - **Donor:** Dashboard Home · My Donation Requests · Create Request · Profile (active = pink pill `primary-container`)
  - **Admin:** Dashboard Home · All Users · All Donation Requests
  - **Volunteer:** Dashboard Home · All Donation Requests
- **Topbar:** hamburger (mobile), notifications bell (design extra), avatar + name + `expand_more` dropdown — donor: **Profile, Logout**; admin/volunteer: **Logout** only
- Page background ivory; content in white `rounded-card` panels.

## Component patterns (from exports)

- **Buttons:** primary = burgundy fill, white text, 12px radius, `label-lg`, optional leading Material icon; secondary = outline (`border-outline-strong`); icon buttons square; payment CTA has lock icon. States via 150ms opacity/hover.
- **Inputs:** label above (`label-lg`), filled `#F3EFE8`, 12px radius, no border, focus ring outline-primary; selects = native with chevron (forms plugin); readonly inputs same fill with muted text.
- **Filter tabs:** pill row — All / Pending / In Progress / Done / Canceled (volunteer export lacks *Canceled*).
- **Tables:** white card, header row `label` styling, row dividers `outline`, actions as icon buttons or `more_vert` 3-dot menu; pagination "Previous | n | Next".
- **Modals:** fixed overlay `bg-on-surface/50`, white `rounded-card` panel, title `title-lg`, Cancel (outline) + Confirm (primary). Used for: donate confirmation, block/unblock, make volunteer/admin.
- **Badges/pills:** status colors via `*-container` pairs; blood-group badges radius-8/full; profile "Active"/"Donor" green pills.
- **Stat cards:** icon tile + `stat-lg` number (`tabular-nums`) + label.
- **Empty states:** centered icon + title + hint ("No Donation Requests Yet", "No Donors Matched Your Search").
- **Charts:** admin/volunteer analytics sections (bar/line visuals in export).

## Assignment 10 coverage matrix

| Assignment § | Requirement | Design screen | Status |
|---|---|---|---|
| §3.1 | Registration (all 8 fields, default donor) | 3 · register | ✅ |
| §3.2 | Login + register cross-links | 2 · login | ✅ |
| §4 | Profile for **every** role, edit toggle, email non-editable | 12 · profile | ⚠️ screen ✅, but **admin/volunteer have no Profile nav entry** (gap G3) |
| §4.1 | Donor home: welcome, ≤3 recent, actions, view-all | 8 · donor home | ✅ |
| §4.1 | My requests: table + pagination + status filter | 9 | ✅ |
| §4.1 | Create request (all fields, status server-set) | 10 | ✅ |
| §4.1 | Edit / delete-confirm / view details | 11, 8, 6 | ✅ |
| §4.1 | Blocked user cannot create | n/a (backend) | ➖ design-independent |
| §4.2 | Admin: welcome + 3 stat cards | 13 | ✅ (+ analytics, extra) |
| §4.2 | All users: filter, block/unblock, make volunteer/admin | 14 | ✅ (3-dot menu as suggested; no pagination — optional) |
| §4.2 | Admin all requests = donor's list for everyone | 15 | ✅ |
| §4.3 | Volunteer: view all + filter + status update **only** | 16, 17 | ✅ design enforces restriction |
| §5 | Home: nav, banner, featured, contact, footer | 1 | ✅ logged-out; ⚠️ **logged-in nav state not exported** (gap G2) |
| §6 | Public pending requests + view | 5, 6 | ✅ |
| §7 | Details + donate modal (read-only donor fields) → inprogress | 6 | ✅ |
| §8 | Funding: give fund, table (name/amount/date), total on dashboards | 7, 13, 16 | ✅ (presets in **USD** — see Q1) |
| §9 | Search: 3 filters, empty default, results after search | 4 | ⚠️ results + no-match states ✅, **pre-search default state not exported** (gap G5) |
| §10 | JWT for private APIs | n/a (backend) | ➖ |
| §11 | AI chatbot widget | 1 (homepage) | ⚠️ widget designed **on homepage only** (gap G4) |
| §4 | Dashboard: sidebar, responsive, charts | all dashboards | ✅ responsive via Tailwind `sm/md/lg` + hamburger; **no mobile frames exported** (gap G4) |
| Optional | Donation charts in admin/volunteer dashboard | 13, 16 | ✅ designed-in |

## Missing / incomplete design references

| # | Gap | Impact |
|---|---|---|
| G1 | `components/` sticker-sheet files (`badge.html`, `button.html`, `card.html`, `input-field.html`) referenced by the design system are **absent from the ZIP** | Low — canonical component markup exists inside each `code.html` |
| G2 | **Logged-in public navbar state** (assignment §5: Funding link, avatar → Dashboard/Logout) not exported | Medium — must be composed from design tokens; no frame to copy |
| G3 | **Admin & volunteer have no Profile entry point** (no sidebar item, no dropdown item) though the profile screen exists | Medium — assignment §4 requires profile for every role; needs design-consistent nav addition |
| G4 | **No separate mobile/tablet frames**; chatbot widget exported only on homepage | Low/Medium — responsive behavior expressed as Tailwind breakpoints only |
| G5 | Search **pre-search default** (assignment: no data until Search clicked) not exported — only populated + no-match states | Low |
| G6 | Volunteer status filter **lacks "Canceled"** tab (donor/admin have it) | Low — likely oversight; volunteers may cancel per §4.3 |
| G7 | Admin **All Users table has no pagination** control (assignment: "You can implement pagination") | Low — optional per assignment |
| G8 | **Notifications bell** in dashboard topbar has no assignment or backend counterpart | Low — treat as decorative or omit; do not invent an API |
| G9 | No exported **loading / error / validation states** | Low — follow `docs/ERROR_HANDLING.md` + design tokens |
| G10 | Stitch artifact: "Preview Empty State" button on donor home is **tooling chrome, not app UI** | Ignore |
| G11 | Funding presets are **USD ($25–$250)**; Bangladesh context (assignment recommends SSLCommerz) unresolved | Ties to [OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md) **Q1** |

## Design ↔ existing docs conflicts (recorded, not silently resolved)

1. **Volunteer scope (Q2):** design gives volunteers *view + status only* (screen 17, no create/edit/delete in their sidebar) — **evidence favoring the §4.3 reading** already proposed in OPEN_QUESTIONS.md. Recorded for your approval.
2. **Payment currency/provider (Q1):** design assumes card-payment presets in USD (Stripe-style). Does not resolve Stripe-vs-SSLCommerz; reinforces that the payment modal hands off to a provider checkout.
3. **Assignment nav vs design nav:** assignment §5 mandates *Funding* in the logged-in navbar; the design's only exported navbar is logged-out. Implement per assignment (Funding link appears when logged in) using design tokens.

## API data needs per screen (frontend ↔ backend wiring)

| Screen | Endpoints (see API_ENDPOINTS.md) |
|---|---|
| 1 homepage | `POST /contact`; chatbot widget → `POST /chatbot` |
| 2/3 login·register | Better Auth `/api/auth/sign-in/email`, `/api/auth/sign-up/email`; `GET /auth/me` |
| 4 search | `GET /users/search?bloodGroup&district&upazila` |
| 5/6 public list·details | `GET /donations/public`, `GET /donations/:id`; accept → `POST /donations/:id/accept` |
| 7 funding | `POST /funding/create-session`, `GET /funding`, webhook (server-side) |
| 8/9/10/11 donor list·forms | `GET /donations/mine?page&limit&status`, `POST /donations`, `PATCH /donations/:id`, `DELETE /donations/:id`, `PATCH /donations/:id/status` |
| 12 profile | `GET /auth/me`, `PATCH /users/profile` |
| 13/16 dashboards | `GET /dashboard/stats` |
| 14 all users | `GET /users?page&limit&status`, `PATCH /users/:id/status`, `PATCH /users/:id/role` |
| 15/17 all requests | `GET /donations/all?page&limit&status`, `PATCH /donations/:id/status` |

## Implementation rules

1. **Match the export exactly** — tokens, spacing, radii, component anatomy. No redesigning, no invented styles.
2. Build components from the `code.html` markup as the visual source of truth; wire real data to the endpoints above.
3. Tailwind tokens from the export map 1:1 into the Next.js Tailwind config (`colors.primary`, `surfaceIvory`, `rounded.card`, `gutter.*`, font families `jakarta`/`inter`).
4. Gaps G2/G3/G6/G7 need small design-consistent decisions at implementation time — flag them in the client repo's docs, never invent new visual language.
5. The ZIP stays outside both repos (root of `BloodBridge/`); this file + [STITCH_DESIGN_SYSTEM.md](./STITCH_DESIGN_SYSTEM.md) are the committed references.
