import * as pdfjsLib from "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.5.136/pdf.min.mjs";

pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.5.136/pdf.worker.min.mjs";

const fileInput = document.getElementById("fileInput");
const pdfCanvas = document.getElementById("pdfCanvas");
const overlayCanvasEl = document.getElementById("overlayCanvas");
const zoomLabel = document.getElementById("zoomLabel");
const pageNumLabel = document.getElementById("pageNum");
const pageCountLabel = document.getElementById("pageCount");
const placeSignatureBtn = document.getElementById("placeSignature");

const fabricCanvas = new fabric.Canvas("overlayCanvas", { selection: true });
let pdfDoc;
let pdfBytes;
let currentPage = 1;
let zoom = 1;
let rotation = 0;
let signatureImageData = null;
const pageAnnotations = new Map();

const pdfCtx = pdfCanvas.getContext("2d");

function saveCurrentPageAnnotations() {
  if (!pdfDoc) return;
  pageAnnotations.set(currentPage, fabricCanvas.toJSON());
}

function loadPageAnnotations(page) {
  fabricCanvas.clear();
  const saved = pageAnnotations.get(page);
  if (!saved) return;
  fabricCanvas.loadFromJSON(saved, () => {
    fabricCanvas.renderAll();
  });
}

async function renderPage(pageNumber) {
  if (!pdfDoc) return;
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

  pageNumLabel.textContent = pageNumber;
  pageCountLabel.textContent = pdfDoc.numPages;
  zoomLabel.textContent = `${Math.round(zoom * 100)}%`;
}

fileInput.addEventListener("change", async (event) => {
  const file = event.target.files[0];
  if (!file) return;

  pdfBytes = await file.arrayBuffer();
  pdfDoc = await pdfjsLib.getDocument({ data: pdfBytes }).promise;
  currentPage = 1;
  zoom = 1;
  rotation = 0;
  pageAnnotations.clear();
  await renderPage(currentPage);
});

document.getElementById("nextPage").onclick = async () => {
  if (!pdfDoc || currentPage >= pdfDoc.numPages) return;
  saveCurrentPageAnnotations();
  currentPage += 1;
  await renderPage(currentPage);
};

document.getElementById("prevPage").onclick = async () => {
  if (!pdfDoc || currentPage <= 1) return;
  saveCurrentPageAnnotations();
  currentPage -= 1;
  await renderPage(currentPage);
};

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

document.getElementById("zoomIn").onclick = async () => {
  if (!pdfDoc || zoom >= 3) return;
  saveCurrentPageAnnotations();
  zoom = Math.min(3, zoom + 0.1);
  const factor = zoom / (zoom - 0.1);
  scaleObjects(factor);
  saveCurrentPageAnnotations();
  await renderPage(currentPage);
};

document.getElementById("zoomOut").onclick = async () => {
  if (!pdfDoc || zoom <= 0.5) return;
  saveCurrentPageAnnotations();
  zoom = Math.max(0.5, zoom - 0.1);
  const factor = zoom / (zoom + 0.1);
  scaleObjects(factor);
  saveCurrentPageAnnotations();
  await renderPage(currentPage);
};

document.getElementById("rotateLeft").onclick = async () => {
  if (!pdfDoc) return;
  saveCurrentPageAnnotations();
  rotation = (rotation - 90 + 360) % 360;
  await renderPage(currentPage);
};

document.getElementById("rotateRight").onclick = async () => {
  if (!pdfDoc) return;
  saveCurrentPageAnnotations();
  rotation = (rotation + 90) % 360;
  await renderPage(currentPage);
};

document.getElementById("addText").onclick = () => {
  const color = document.getElementById("textColor").value;
  const textbox = new fabric.Textbox("Double-click to edit", {
    left: 80,
    top: 100,
    fill: color,
    fontSize: 18,
    width: 220,
    backgroundColor: "rgba(255,255,255,0.4)",
  });
  fabricCanvas.add(textbox).setActiveObject(textbox);
};

document.getElementById("drawMode").onclick = () => {
  fabricCanvas.isDrawingMode = !fabricCanvas.isDrawingMode;
  fabricCanvas.freeDrawingBrush.color = document.getElementById("strokeColor").value;
  fabricCanvas.freeDrawingBrush.width = 2;
};

document.getElementById("addRect").onclick = () => {
  const color = document.getElementById("strokeColor").value;
  const rect = new fabric.Rect({
    left: 60,
    top: 60,
    width: 180,
    height: 80,
    fill: "rgba(225,29,72,0.1)",
    stroke: color,
    strokeWidth: 2,
  });
  fabricCanvas.add(rect).setActiveObject(rect);
};

document.getElementById("deleteSelected").onclick = () => {
  const active = fabricCanvas.getActiveObject();
  if (active) fabricCanvas.remove(active);
};

const signatureDialog = document.getElementById("signatureDialog");
const signaturePad = document.getElementById("signaturePad");
const sigCtx = signaturePad.getContext("2d");
let drawing = false;

function signaturePos(evt) {
  const rect = signaturePad.getBoundingClientRect();
  const source = evt.touches ? evt.touches[0] : evt;
  return { x: source.clientX - rect.left, y: source.clientY - rect.top };
}

function startDraw(e) {
  drawing = true;
  const { x, y } = signaturePos(e);
  sigCtx.beginPath();
  sigCtx.moveTo(x, y);
}

function moveDraw(e) {
  if (!drawing) return;
  const { x, y } = signaturePos(e);
  sigCtx.lineWidth = 2;
  sigCtx.strokeStyle = "#111827";
  sigCtx.lineTo(x, y);
  sigCtx.stroke();
}

function stopDraw() {
  drawing = false;
}

signaturePad.addEventListener("mousedown", startDraw);
signaturePad.addEventListener("mousemove", moveDraw);
window.addEventListener("mouseup", stopDraw);
signaturePad.addEventListener("touchstart", (e) => { e.preventDefault(); startDraw(e); });
signaturePad.addEventListener("touchmove", (e) => { e.preventDefault(); moveDraw(e); });
window.addEventListener("touchend", stopDraw);

document.getElementById("openSignaturePad").onclick = () => signatureDialog.showModal();
document.getElementById("closeSignature").onclick = () => signatureDialog.close();
document.getElementById("clearSignature").onclick = () => sigCtx.clearRect(0, 0, signaturePad.width, signaturePad.height);
document.getElementById("saveSignature").onclick = () => {
  signatureImageData = signaturePad.toDataURL("image/png");
  placeSignatureBtn.disabled = false;
  signatureDialog.close();
};

document.getElementById("placeSignature").onclick = () => {
  if (!signatureImageData) return;
  fabric.Image.fromURL(signatureImageData, (img) => {
    img.set({ left: 120, top: 130, scaleX: 0.6, scaleY: 0.6 });
    fabricCanvas.add(img).setActiveObject(img);
  });
};

document.getElementById("exportBtn").onclick = async () => {
  if (!pdfDoc || !pdfBytes) return;
  saveCurrentPageAnnotations();

  const pdfOut = await PDFLib.PDFDocument.load(pdfBytes);
  const pages = pdfOut.getPages();

  for (let i = 0; i < pages.length; i += 1) {
    const pgNum = i + 1;
    const annotations = pageAnnotations.get(pgNum);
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

    const pngBytes = await fetch(tempCanvas.toDataURL({ format: "png" })).then((r) => r.arrayBuffer());
    const pngImage = await pdfOut.embedPng(pngBytes);
    page.drawImage(pngImage, { x: 0, y: 0, width, height });
  }

  const bytes = await pdfOut.save();
  const blob = new Blob([bytes], { type: "application/pdf" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "edited.pdf";
  a.click();
  URL.revokeObjectURL(a.href);
};
