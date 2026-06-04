# Image → A4 PDF

A Next.js app that packs many images into A4 PDF pages. Built for the case of
"I have 124 images and want 14 per page." Everything runs in the browser —
images never leave your device.

## Features

- **Pick images per page** from presets (4, 6, 8, 9, 12, 14, 16, 20).
- **Auto grid layout** — the app computes the best `cols × rows` for the count
  and orientation (14/page → 2×7 on portrait A4).
- **Portrait or landscape** A4, chosen in the app.
- **Multi-file select** — pick all 124 images at once.
- **Fit whole image** — aspect ratio preserved, centered in each box.
- **Small gap + thin border** around every box.
- **Preview + download** — see the PDF inline, then save it.
- Corrupt/unsupported images are skipped (not crash the whole batch); type is
  detected from file bytes, not just the extension.

## Run it

Requires Node.js 18.18+.

```bash
npm install
npm run dev
```

Open http://localhost:3000

To build for production:

```bash
npm run build
npm start
```

## How it works

- `lib/pdf.ts` — all PDF logic with **pdf-lib**. `bestGrid()` picks the layout,
  `buildPdf()` paginates and places images, `loadImageFile()` reads + sniffs
  each file.
- `app/page.tsx` — the 3-step UI (per-page → select → generate).

A4 is 595.28 × 841.89 pt. Images are embedded directly (JPG/PNG), so output
stays sharp and file size reasonable (~124 images ≈ a few hundred KB to a few MB
depending on your source images).

## Notes

- Only JPG and PNG are supported (pdf-lib embeds these natively). WebP/HEIC
  would need conversion first.
- Very large source images use more browser memory. If you hit limits with
  high-res photos, downscale them first.
