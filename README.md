# SafeZone — Meta Placement Checker

A single-file browser app that previews how a creative looks across every Meta ad
placement (Stories, Reels, Feed 1:1, Feed 4:5, In-Stream 16:9, Marketplace) and
auto-detects text in restricted UI areas via on-device OCR.

Everything runs in the browser — no backend.

## Files

| File | What it is |
|---|---|
| `index.html` | The whole app. Open it in any modern browser. |
| `vercel.json` | Optional. Vercel config: clean URLs + no caching. |
| `.vercelignore` | Optional. Excludes scratch files from Vercel deploys. |

## Run locally

Just double-click `index.html`. If OCR errors out (some browsers block workers
on `file://`), serve it instead:

```bash
python3 -m http.server 8000
# then open http://localhost:8000
```

## Deploy to GitHub Pages

1. Create a new GitHub repo (e.g. `safezone-checker`).
2. Drop these files in the repo root and push:
   ```bash
   git init
   git add .
   git commit -m "initial"
   git branch -M main
   git remote add origin https://github.com/YOUR_USER/safezone-checker.git
   git push -u origin main
   ```
3. In the repo on github.com → **Settings → Pages**:
   - **Source:** Deploy from a branch
   - **Branch:** `main`, folder `/ (root)`
   - Save.
4. Wait ~30s. Your site is at `https://YOUR_USER.github.io/safezone-checker/`.

GitHub Pages ignores `vercel.json` — that's fine, it's only used by Vercel.

## Deploy to Vercel

```bash
npx vercel@latest
```

Follow the prompts. Project name → `safezone`. Done.

## Deploy to Netlify (drag-and-drop)

Open https://app.netlify.com/drop and drag the folder onto the page. Live in
under a minute.

## Customise

- Safe-zone percentages live in the `PLACEMENTS` array near the top of the
  `<script>` block in `index.html`. Each placement has `aspect` and `insets`
  ({top, right, bottom, left} as fractions of the placement frame).
- The brand mark and wordmark live in the `<header>` block — tweak colours via
  the gradient stops in CSS (`--accent`, `header::after`, `.brand-mark`).
- OCR uses Tesseract.js v5 loaded from jsDelivr. Swap the CDN URL in the
  `<script src=...>` tag if you self-host.

## Notes

Safe-zone values are based on Meta's commonly published creative guidance and
may change. Always confirm in Ads Manager before final approval.
