<script>
  import { onMount } from 'svelte';
  import { PDFDocument } from 'pdf-lib';
  import { fabric } from 'fabric';
  import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
  import workerSrc from 'pdfjs-dist/legacy/build/pdf.worker.mjs?url';

  pdfjsLib.GlobalWorkerOptions.workerSrc = workerSrc;

  let fileInput;
  let pdfCanvas;
  let overlayCanvasEl;
  let signaturePad;

  let pdfDoc;
  let pdfBytes;
  let currentPage = 1;
  let zoom = 1;
  let rotation = 0;
  let signatureImageData = null;
  let drawMode = false;

  let pageCount = 0;
  let zoomText = '100%';
  let placeSignatureDisabled = true;

  const pageAnnotations = new Map();
  let fabricCanvas;
  let pdfCtx;
  let drawing = false;
  let signatureOpen = false;

  onMount(() => {
    fabricCanvas = new fabric.Canvas('overlayCanvas', { selection: true });
    pdfCtx = pdfCanvas.getContext('2d');

    const stopDraw = () => {
      drawing = false;
    };

    window.addEventListener('mouseup', stopDraw);
    window.addEventListener('touchend', stopDraw);

    return () => {
      window.removeEventListener('mouseup', stopDraw);
      window.removeEventListener('touchend', stopDraw);
      fabricCanvas?.dispose();
    };
  });

  function saveCurrentPageAnnotations() {
    if (!pdfDoc || !fabricCanvas) return;
    pageAnnotations.set(currentPage, fabricCanvas.toJSON());
  }

  function loadPageAnnotations(page) {
    fabricCanvas.clear();
    const saved = pageAnnotations.get(page);
    if (!saved) return;
    fabricCanvas.loadFromJSON(saved, () => fabricCanvas.renderAll());
  }

  async function renderPage(pageNumber) {
    if (!pdfDoc || !fabricCanvas) return;
    const page = await pdfDoc.getPage(pageNumber);
    const viewport = page.getViewport({ scale: zoom, rotation });

    pdfCanvas.width = viewport.width;
    pdfCanvas.height = viewport.height;
    overlayCanvasEl.width = viewport.width;
    overlayCanvasEl.height = viewport.height;

    fabricCanvas.setWidth(viewport.width);
    fabricCanvas.setHeight(viewport.height);

    await page.render({ canvasContext: pdfCtx, viewport }).promise;
    loadPageAnnotations(pageNumber);

    pageCount = pdfDoc.numPages;
    zoomText = `${Math.round(zoom * 100)}%`;
  }

  async function handleFileChange(event) {
    const file = event.target.files[0];
    if (!file) return;

    pdfBytes = await file.arrayBuffer();
    pdfDoc = await pdfjsLib.getDocument({ data: pdfBytes }).promise;
    currentPage = 1;
    zoom = 1;
    rotation = 0;
    pageAnnotations.clear();
    await renderPage(currentPage);
  }

  async function nextPage() {
    if (!pdfDoc || currentPage >= pdfDoc.numPages) return;
    saveCurrentPageAnnotations();
    currentPage += 1;
    await renderPage(currentPage);
  }

  async function prevPage() {
    if (!pdfDoc || currentPage <= 1) return;
    saveCurrentPageAnnotations();
    currentPage -= 1;
    await renderPage(currentPage);
  }

  function scaleObjects(factor) {
    fabricCanvas.getObjects().forEach((obj) => {
      obj.scaleX *= factor;
      obj.scaleY *= factor;
      obj.left *= factor;
      obj.top *= factor;
      obj.setCoords();
    });
    fabricCanvas.renderAll();
  }

  async function zoomIn() {
    if (!pdfDoc || zoom >= 3) return;
    saveCurrentPageAnnotations();
    zoom = Math.min(3, zoom + 0.1);
    scaleObjects(zoom / (zoom - 0.1));
    saveCurrentPageAnnotations();
    await renderPage(currentPage);
  }

  async function zoomOut() {
    if (!pdfDoc || zoom <= 0.5) return;
    saveCurrentPageAnnotations();
    zoom = Math.max(0.5, zoom - 0.1);
    scaleObjects(zoom / (zoom + 0.1));
    saveCurrentPageAnnotations();
    await renderPage(currentPage);
  }

  async function rotateLeft() {
    if (!pdfDoc) return;
    saveCurrentPageAnnotations();
    rotation = (rotation - 90 + 360) % 360;
    await renderPage(currentPage);
  }

  async function rotateRight() {
    if (!pdfDoc) return;
    saveCurrentPageAnnotations();
    rotation = (rotation + 90) % 360;
    await renderPage(currentPage);
  }

  function addText() {
    const textbox = new fabric.Textbox('Double-click to edit', {
      left: 80,
      top: 100,
      fill: document.getElementById('textColor').value,
      fontSize: 18,
      width: 220,
      backgroundColor: 'rgba(255,255,255,0.4)'
    });
    fabricCanvas.add(textbox).setActiveObject(textbox);
  }

  function toggleDrawMode() {
    drawMode = !drawMode;
    fabricCanvas.isDrawingMode = drawMode;
    fabricCanvas.freeDrawingBrush.color = document.getElementById('strokeColor').value;
    fabricCanvas.freeDrawingBrush.width = 2;
  }

  function addRect() {
    const rect = new fabric.Rect({
      left: 60,
      top: 60,
      width: 180,
      height: 80,
      fill: 'rgba(225,29,72,0.1)',
      stroke: document.getElementById('strokeColor').value,
      strokeWidth: 2
    });
    fabricCanvas.add(rect).setActiveObject(rect);
  }

  function deleteSelected() {
    const active = fabricCanvas.getActiveObject();
    if (active) fabricCanvas.remove(active);
  }

  function signaturePos(evt) {
    const rect = signaturePad.getBoundingClientRect();
    const source = evt.touches ? evt.touches[0] : evt;
    return { x: source.clientX - rect.left, y: source.clientY - rect.top };
  }

  function startDraw(e) {
    if (!signaturePad) return;
    const sigCtx = signaturePad.getContext('2d');
    drawing = true;
    const { x, y } = signaturePos(e);
    sigCtx.beginPath();
    sigCtx.moveTo(x, y);
  }

  function moveDraw(e) {
    if (!drawing || !signaturePad) return;
    const sigCtx = signaturePad.getContext('2d');
    const { x, y } = signaturePos(e);
    sigCtx.lineWidth = 2;
    sigCtx.strokeStyle = '#111827';
    sigCtx.lineTo(x, y);
    sigCtx.stroke();
  }

  function clearSignature() {
    if (!signaturePad) return;
    const sigCtx = signaturePad.getContext('2d');
    sigCtx.clearRect(0, 0, signaturePad.width, signaturePad.height);
  }

  function saveSignature() {
    signatureImageData = signaturePad.toDataURL('image/png');
    placeSignatureDisabled = false;
    signatureOpen = false;
  }

  function placeSignature() {
    if (!signatureImageData) return;
    fabric.Image.fromURL(signatureImageData, (img) => {
      img.set({ left: 120, top: 130, scaleX: 0.6, scaleY: 0.6 });
      fabricCanvas.add(img).setActiveObject(img);
    });
  }

  async function exportPdf() {
    if (!pdfDoc || !pdfBytes) return;
    saveCurrentPageAnnotations();

    const pdfOut = await PDFDocument.load(pdfBytes);
    const pages = pdfOut.getPages();

    for (let i = 0; i < pages.length; i += 1) {
      const annotations = pageAnnotations.get(i + 1);
      if (!annotations || !annotations.objects?.length) continue;

      const page = pages[i];
      const { width, height } = page.getSize();

      const tempCanvas = new fabric.StaticCanvas(null, { width, height, backgroundColor: null });
      await new Promise((resolve) => tempCanvas.loadFromJSON(annotations, resolve));

      const scaleX = width / fabricCanvas.getWidth();
      const scaleY = height / fabricCanvas.getHeight();
      tempCanvas.getObjects().forEach((obj) => {
        obj.scaleX *= scaleX;
        obj.scaleY *= scaleY;
        obj.left *= scaleX;
        obj.top *= scaleY;
        obj.setCoords();
      });
      tempCanvas.renderAll();

      const pngBytes = await fetch(tempCanvas.toDataURL({ format: 'png' })).then((r) => r.arrayBuffer());
      const pngImage = await pdfOut.embedPng(pngBytes);
      page.drawImage(pngImage, { x: 0, y: 0, width, height });
    }

    const bytes = await pdfOut.save();
    const blob = new Blob([bytes], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'edited.pdf';
    a.click();
    URL.revokeObjectURL(url);
  }
</script>

<svelte:head>
  <title>PDF Void Pro</title>
</svelte:head>

<header class="topbar">
  <h1>PDF Void Pro (SvelteKit)</h1>
  <div class="actions">
    <label class="button file-upload">
      Open PDF
      <input bind:this={fileInput} on:change={handleFileChange} type="file" accept="application/pdf" />
    </label>
    <button on:click={exportPdf}>Export Edited PDF</button>
  </div>
</header>

<main class="workspace">
  <aside class="sidebar">
    <section>
      <h2>View</h2>
      <div class="field-row">
        <button on:click={zoomOut}>-</button>
        <span>{zoomText}</span>
        <button on:click={zoomIn}>+</button>
      </div>
      <div class="field-row">
        <button on:click={prevPage}>Previous</button>
        <span>{currentPage} / {pageCount}</span>
        <button on:click={nextPage}>Next</button>
      </div>
      <div class="field-row">
        <button on:click={rotateLeft}>⟲ Rotate Left</button>
        <button on:click={rotateRight}>⟳ Rotate Right</button>
      </div>
    </section>

    <section>
      <h2>Edit</h2>
      <div class="field-col">
        <button on:click={addText}>Add Text Note</button>
        <button on:click={toggleDrawMode}>{drawMode ? 'Disable Draw' : 'Enable Draw'}</button>
        <button on:click={addRect}>Add Rectangle</button>
        <button on:click={deleteSelected}>Delete Selected</button>
      </div>
      <label>Text color <input id="textColor" type="color" value="#1e293b" /></label>
      <label>Stroke color <input id="strokeColor" type="color" value="#e11d48" /></label>
    </section>

    <section>
      <h2>Sign</h2>
      <button on:click={() => (signatureOpen = true)}>Create Signature</button>
      <button on:click={placeSignature} disabled={placeSignatureDisabled}>Place Saved Signature</button>
    </section>
  </aside>

  <section class="viewer-wrap">
    <div class="viewer">
      <canvas bind:this={pdfCanvas} id="pdfCanvas"></canvas>
      <canvas bind:this={overlayCanvasEl} id="overlayCanvas"></canvas>
    </div>
  </section>
</main>

{#if signatureOpen}
  <div class="modal-backdrop" role="presentation" on:click={() => (signatureOpen = false)}></div>
  <section class="signature-dialog" role="dialog" aria-modal="true">
    <h3>Draw your signature</h3>
    <canvas
      bind:this={signaturePad}
      width="500"
      height="200"
      on:mousedown={startDraw}
      on:mousemove={moveDraw}
      on:touchstart|preventDefault={startDraw}
      on:touchmove|preventDefault={moveDraw}
    ></canvas>
    <div class="dialog-actions">
      <button on:click={clearSignature}>Clear</button>
      <button on:click={saveSignature}>Save Signature</button>
      <button on:click={() => (signatureOpen = false)}>Close</button>
    </div>
  </section>
{/if}

<style>
  .topbar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 1rem 1.5rem;
    border-bottom: 1px solid #334155;
    background: rgba(15, 23, 42, 0.88);
    position: sticky;
    top: 0;
    backdrop-filter: blur(10px);
    z-index: 40;
  }
  .actions { display: flex; gap: 0.75rem; }
  .file-upload input { display: none; }
  .workspace {
    display: grid;
    grid-template-columns: 320px 1fr;
    min-height: calc(100vh - 72px);
  }
  .sidebar {
    padding: 1rem;
    border-right: 1px solid #334155;
    background: rgba(30, 41, 59, 0.65);
    overflow-y: auto;
  }
  .sidebar section {
    background: rgba(15, 23, 42, 0.8);
    border: 1px solid #334155;
    border-radius: 12px;
    padding: 0.8rem;
    margin-bottom: 1rem;
  }
  .field-row { display: flex; gap: 0.5rem; align-items: center; margin-bottom: 0.7rem; }
  .field-col { display: grid; gap: 0.5rem; margin-bottom: 0.6rem; }
  label { display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.45rem; }
  .viewer-wrap { overflow: auto; padding: 1.25rem; }
  .viewer {
    position: relative;
    width: fit-content;
    margin: 0 auto;
    border: 1px solid #475569;
    background: #0b1120;
    box-shadow: 0 16px 60px rgba(0,0,0,0.45);
  }
  #pdfCanvas, #overlayCanvas { display: block; }
  #overlayCanvas { position: absolute; top: 0; left: 0; }
  .modal-backdrop {
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.5);
    z-index: 99;
  }
  .signature-dialog {
    position: fixed;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    border: 1px solid #334155;
    border-radius: 10px;
    background: #0f172a;
    color: #e2e8f0;
    padding: 1rem;
    z-index: 100;
  }
  canvas[width='500'] {
    border: 1px solid #475569;
    background: #fff;
    border-radius: 8px;
  }
  .dialog-actions {
    margin-top: 0.7rem;
    display: flex;
    gap: 0.5rem;
    justify-content: flex-end;
  }
  @media (max-width: 900px) {
    .workspace { grid-template-columns: 1fr; }
    .sidebar { border-right: none; border-bottom: 1px solid #334155; }
  }
</style>
