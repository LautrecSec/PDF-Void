# PDF-Void

A desktop-style (Windows 11 inspired) web PDF editor/viewer with in-browser signing.

## Features
- Open and render local PDFs
- Page navigation and zoom controls
- Page rotation
- Add text notes
- Draw freehand annotations
- Add rectangle markups
- Delete selected annotation
- Draw and save a signature, then place it on pages
- Export edited PDF with flattened annotations/signatures

## Run locally
Because this is a browser app that loads ES modules, run it behind a local static server:

```bash
python3 -m http.server 4173
```

Then open:

```text
http://localhost:4173
```

## Tech
- PDF.js for rendering
- Fabric.js for annotation layer editing
- pdf-lib for exporting edited PDFs

## Notes
This project implements the most common Adobe-like viewing, annotation, and signing flows in a lightweight single-page app.
