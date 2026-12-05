# Contour Skill Visualizer (v0.15)

Contour Skill Visualizer is a designer self-assessment web app for mapping skill depth, classifying profile shape (I / T / Pi / M / X), and exporting results.

The **canonical app** lives in **`t-shaped/`**: [SolidJS](https://www.solidjs.com/) shell + [Vite](https://vitejs.dev/), step flow in **`appRuntime.js`**, templates in **`index.html`**.

Hosted on **Cloudflare Workers** at https://contour.daneoleary.com: `wrangler.toml` at the **repo root** serves **`t-shaped/dist`** as static assets, and `worker/index.js` handles the one API route, `POST /api/send-shape-email`. Workers Builds runs `npm run build`, then `npx wrangler deploy`. Asset headers live in `t-shaped/public/_headers`; `t-shaped/public/.assetsignore` keeps design sources (`*.ai`) out of the upload (Workers caps each asset at 25 MiB).

Deploy by hand from the repo root: `npm run deploy` (needs a Cloudflare token with Workers Scripts edit). Preview the Worker locally: `npm run preview:cf`.

## Stack

- **UI shell:** SolidJS + Vite (`t-shaped/src/main.tsx`, `t-shaped/src/App.tsx`)
- **Runtime logic:** DOM-driven steps in `t-shaped/src/appRuntime.js` with templates in `t-shaped/index.html`
- **Export pipeline:** `t-shaped/src/exportRuntime.js` (SVG + raster export)
- **Styling:** Tailwind v4 CLI — source `t-shaped/styles.css`, output `t-shaped/styles.out.css` (generated; commit or regenerate in CI)
- **Animation / UX:** GSAP (`t-shaped/src/gsap-animations.js`), Tippy.js (`t-shaped/src/tippy-tooltips.js`)
- **Email:** `worker/index.js` (Cloudflare Worker) sends the results email with Cloudflare Email Service; copy lives in `worker/emailContent.js`

### Tools and libraries

- **Build:** Vite, TypeScript, Tailwind CSS (+ PostCSS + Autoprefixer)
- **Email:** Cloudflare Email Service (`send_email` binding), rate-limited per IP (`ratelimits` binding)
- **Image / export helpers:** `html-to-image` (PNG/JPEG in the browser), `fflate` (zips the files for email in the browser)
- **E2E (optional):** Playwright (`t-shaped` — `npm run test:e2e` after `npm run test:e2e:install`)

## User flow (5 steps)

1. **Start** — Optional name + email; condensed demo T-chart (hover on desktop, tap on touch).
2. **Profile** — Generalist (**8–12** skills) or Specialist (**5–6** skills).
3. **Select** — Categories and specializations; **Random** and clear (**⟲**).
4. **Rank** — Thermometer per skill (0–10); **8**, **9**, and **10** are globally unique (quota panel). **Rate All** presets and reset.
5. **Shape** — Auto-detected archetype; Labels/Key visualization toggle; export PNG / JPEG / SVG; optional email: the browser zips the PNG, JPEG and SVG and the Worker emails them. Step 5 blurb (`#shape-result-sub`) is newline-split into stacked paragraphs for spacing; **Learn More** sits in a sibling row for screen-reader order.

## Project structure

```text
.
├── wrangler.toml             # Worker: assets (t-shaped/dist), email + rate-limit bindings
├── worker/
│   ├── index.js              # POST /api/send-shape-email; everything else is static assets
│   └── emailContent.js       # Shape guide + email HTML
├── package.json              # Root: scripts (build, deploy, preview:cf), wrangler + Tailwind
├── t-shaped/                 # Vite + Solid app
│   ├── public/
│   ├── src/
│   │   ├── main.tsx
│   │   ├── App.tsx
│   │   ├── appRuntime.js
│   │   ├── exportRuntime.js
│   │   ├── gsap-animations.js
│   │   ├── tippy-tooltips.js
│   │   └── theme-toggle.js
│   ├── index.html
│   ├── styles.css            # Tailwind source
│   ├── styles.out.css        # Built CSS (run build:css or npm run build)
│   ├── package.json
│   └── vite.config.ts
└── README.md
```

## Run locally

### Prerequisites

- **Node.js** LTS (20.x or newer) and **npm** — [nodejs.org](https://nodejs.org); confirm `node -v` and `npm -v`.
- Clone or download this repo so you have the folders above.

Commands below use **repository root** as `.` unless noted. Replace paths with yours.

---

### Development (Solid + Vite)

From **repository root**:

```bash
cd t-shaped
npm install
npm run dev
```

Open the URL Vite prints (usually **http://localhost:5173**). Stop with **Ctrl+C**.

**Shortcut from repo root** (after `t-shaped/node_modules` exists):

```bash
npm run dev:shape
```

(`dev:shape` runs `cd t-shaped && npm run dev` — see root `package.json`.)

**Production build + preview:**

```bash
cd t-shaped
npm run build          # runs build:css then vite build
npm run preview        # serves t-shaped/dist via Vite preview
```

**Or from repo root:**

```bash
npm run build:shape
npm run serve          # npx serve t-shaped/dist
```

**CSS only** (when editing `t-shaped/styles.css` without a full Vite build):

```bash
npm run build:css      # from repo root → t-shaped/styles.out.css
# or
cd t-shaped && npm run build:css
```

> **Note:** Do not open `t-shaped/index.html` as `file://`; use the dev server or a built `dist` served over HTTP.

**Optional E2E** (from `t-shaped/`):

```bash
npm run test:e2e:install   # once
npm run test:e2e
```

---

### Full stack (Worker + email)

`npm run preview:cf` builds the app and runs it in `wrangler dev` (usually **http://localhost:8787**), with the email endpoint. Locally, sends don't leave your machine: wrangler writes each email and its zip to `.wrangler/tmp/email/` and logs the paths.

---

### Windows

Same commands in **PowerShell** or **Command Prompt**; quote paths with spaces, e.g. `cd "C:\Users\You\Projects\Claude Code"`. Allow Node through the firewall if prompted on first `wrangler dev`.

## Email setup (Cloudflare)

- **Sender:** `contour@daneoleary.com`, replies to `hello@daneoleary.com`. daneoleary.com is onboarded in **Email Service → Email Sending** (its SPF/DKIM records are already in DNS).
- **Who it can send to:** on the Workers Free plan, Email Sending only delivers to verified destination addresses. Sending to any user needs **Workers Paid**.
- **Abuse limits:** the endpoint only accepts requests from the app's own origins, at most 3 per minute per IP, with a zip of up to 5 MB.

## Lockfiles (`npm ci`)

**Never** add `package-lock.json`, `yarn.lock`, or `pnpm-lock.yaml` to `.gitignore`. Install steps need the lockfile beside each `package.json`.

This repo **tracks**:

- **`package-lock.json`** at the repo root (wrangler + root scripts).
- **`t-shaped/package-lock.json`** next to the Vite app.

Confirm on GitHub that both files appear in the file tree on `main`.

## Deploy (Cloudflare Workers Builds)

Workers Builds is connected to this repo: every push to `main` runs `npm run build`, then `npx wrangler deploy`. Pull requests get preview builds.

## Notes

- Theme toggle uses hash routing (`#light` / `#dark`) with scroll-preserving logic in `appRuntime.js`.
- Shape chart hover pill uses viewport-clamped positioning (desktop hover + mobile tap).
- In-browser logic self-check: add **`?selftest=1`** to the URL.

## Possible next steps

- Deeper migration of step UI from DOM templates to Solid + shared state
- Save/load profile (storage or backend)
- Mobile polish for rank toggles
- Share links / export metadata
- Broader accessibility and automated tests in CI
