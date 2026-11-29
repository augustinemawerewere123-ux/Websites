# BizToolbox

Static site (HTML, CSS, vanilla JS) with five free small-business tools. No build step: deploy the repository root as-is.

## Before you go live
1. **Domain:** find/replace `https://biztoolbox.example` with your real URL in all files (canonical tags, sitemap.xml, robots.txt, structured data, og tags).
2. **Contact form:** replace `YOUR_FORM_ID` in `contact/index.html` with your Formspree form ID.
3. **AdSense (after approval):** paste ad code into the three `ADSENSE PLACEHOLDER` blocks on each tool page, delete the `ad-slot__label` span, and add your AdSense script where marked in `<head>`.
4. Review `privacy/` and `terms/` for your situation (and add a consent banner if you serve EU/UK visitors ads).

## Structure
- `index.html`, `about/`, `contact/`, `privacy/`, `terms/`, `404.html`
- `tools/<tool>/index.html` – one page per tool
- `assets/` – CSS, JS (`pdf.js` is a tiny PDF writer; `vendor/qrcode.js` is MIT-licensed qrcode-generator), icons
- `_headers`, `sitemap.xml`, `robots.txt`

Local preview: `python3 -m http.server 8000` then open http://localhost:8000

## Pre-publish check

Run before every publish:

```bash
node scripts/check-site.mjs            # all checks, including a headless browser pass
node scripts/check-site.mjs --external # also test outbound links
node scripts/check-site.mjs --no-browser
```

It exits with code 1 if anything blocks publishing (broken links, missing alt text, placeholder domains, console errors, sideways scrolling on mobile), so it can also run in CI.
