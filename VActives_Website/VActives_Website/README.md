# VActives Website

A responsive three-page marketing and lead-generation website based on the **VActives Website Requirements & Content Brief (Version 1.0, July 2026)**.

## What is included

- **Home:** hero, market bar, About, industries, roles, six-step recruitment process, differentiators, staging testimonial structures, and conversion CTAs.
- **Services & Pricing:** service inclusions, indicative plans, role-specific monthly ranges, 7–14 business-day timeline, proposed 30-day replacement support, referral program, and FAQ accordion.
- **Start Hiring:** progressive three-step hiring inquiry form, referral form, discovery-call placeholder, direct-contact placeholders, and external candidate-path placeholder.
- **Minimal backend:** secure Express form endpoints, server-side validation, rate limiting, honeypot spam protection, consent capture, local JSONL storage, and optional SMTP notifications.
- **Launch foundation:** favicon, Open Graph preview, manifest, sitemap, robots file, structured data, custom 404 page, privacy and terms placeholders, responsive design, keyboard navigation, focus states, and reduced-motion support.

## Fastest way to preview

Open `index.html` directly in Chrome, Edge, Firefox, or Safari. The pages and interactions work immediately. In direct-file preview mode, forms validate but do not transmit or store information.

## Run the complete website with the form backend

### Windows

1. Install **Node.js 20 or newer**.
2. Double-click `run-site.bat`.
3. The site opens at `http://localhost:3000`.

### macOS / Linux

```bash
cd VActives_Website
./run-site.sh
```

Or run manually:

```bash
cp .env.example .env
node server.js
```

Then open `http://localhost:3000`.

## Configure production forms

Copy `.env.example` to `.env`, then replace the placeholder settings:

- `CONTACT_INBOX`
- `FROM_EMAIL`
- `SMTP_HOST`
- `SMTP_PORT`
- `SMTP_SECURE`
- `SMTP_USER`
- `SMTP_PASS`

Without SMTP, valid submissions are stored in `submissions/hiring_inquiry.jsonl` or `submissions/referral.jsonl`. To enable email notifications, run `npm install nodemailer`, then configure the SMTP values. The server will send an internal notification and a confirmation message.

Do not commit `.env` or submission files to a public repository.

## Required replacements before launch

1. **Official logo:** `assets/vactives-logo-placeholder.svg` is a staging-only wordmark because the approved transparent PNG/SVG was not included with the current website brief. Replace every reference with the approved VActives logo without redrawing, recoloring, stretching, cropping, or adding effects.
2. **Favicon and social preview:** replace the staging favicon and Open Graph asset with approved brand files.
3. **Business channels:** replace `hello@vactives.example`, WhatsApp, LinkedIn, candidate form, and discovery-call placeholders.
4. **Domain:** replace `https://vactives.example` in HTML canonical tags, structured data, `robots.txt`, and `sitemap.xml`.
5. **Testimonials:** publish only genuine, approved testimonials with permission.
6. **Referral terms:** confirm reward, eligibility, payment timing, excluded referrals, duplicate-referral rules, and consent requirements.
7. **Legal pages:** obtain suitable legal review for Privacy Policy, Terms of Use, referral terms, cookie requirements, and client-responsibility disclaimers.
8. **Pricing:** approve final ranges, inclusions, exclusions, currency, taxes, commission arrangements, and replacement conditions.

## Brand tokens used

```css
--bg: #F7F6F2;
--surface: rgba(255, 255, 255, 0.76);
--surface-solid: #FFFFFF;
--accent: #0D614A;
--secondary: #B39E81;
--teal: #198E99;
--text: #17352D;
```

## Deployment

This project can be deployed to any Node-compatible host such as Render, Railway, Fly.io, a VPS, or a traditional Node hosting service. Set environment variables in the host dashboard and use:

- Build command: none required (or `npm install` when using SMTP)
- Start command: `node server.js`
- Health endpoint: `/api/health`

For a static host, deploy the HTML/CSS/JS files and replace the form endpoint with an approved serverless handler.

## Suggested pre-launch checks

- Test all navigation and anchor links on desktop and mobile.
- Submit both forms using real inboxes.
- Confirm spam/rate protection and friendly error states.
- Replace all staging placeholders.
- Verify keyboard navigation, contrast, focus states, headings, labels, and alt text.
- Update analytics event handling and cookie consent if required.
- Test performance on a mobile connection.
- Verify canonical URLs, sitemap, robots file, and social-sharing preview.
