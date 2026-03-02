# PDF-Void (SvelteKit)

A Windows 11-style PDF web app built with **SvelteKit** for viewing, annotating, signing, and exporting PDFs in-browser.

## Features
- Open and render local PDF files
- Page navigation, zoom, and rotation
- Add/edit text annotations
- Freehand drawing annotations
- Rectangle markup tools
- Delete selected annotation objects
- Signature pad (draw, save, place)
- Export edited PDFs with flattened annotations/signatures

## Run locally (SvelteKit)
```bash
npm install
npm run dev -- --host 0.0.0.0 --port 4173
```

Open:

```text
http://localhost:4173
```

## Build
```bash
npm run build
npm run preview
```

## Stack
- SvelteKit + Vite
- PDF.js (`pdfjs-dist`) for rendering
- Fabric.js for annotation editing
- pdf-lib for exporting edited PDFs
