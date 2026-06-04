import { PDFDocument, rgb } from "pdf-lib";

export type Orientation = "portrait" | "landscape";

export interface LoadedImage {
  id: string;
  name: string;
  bytes: Uint8Array;
  type: "jpg" | "png";
  width: number;
  height: number;
  previewUrl: string;
}

// A4 in PDF points (1pt = 1/72 inch). A4 = 210 x 297 mm.
const A4_PORTRAIT = { w: 595.28, h: 841.89 };
const PAGE_MARGIN = 28; // ~10mm outer margin
const GAP = 6; // small gap between boxes
const BORDER = 0.75; // thin border thickness

/**
 * Choose the grid (cols x rows) that best fits `perPage` boxes on a page of
 * the given aspect ratio, maximizing how much area each box can use.
 */
export function bestGrid(
  perPage: number,
  pageW: number,
  pageH: number
): { cols: number; rows: number } {
  let best = { cols: 1, rows: perPage, score: -Infinity };
  for (let cols = 1; cols <= perPage; cols++) {
    const rows = Math.ceil(perPage / cols);
    const cellW = (pageW - 2 * PAGE_MARGIN - (cols - 1) * GAP) / cols;
    const cellH = (pageH - 2 * PAGE_MARGIN - (rows - 1) * GAP) / rows;
    if (cellW <= 0 || cellH <= 0) continue;
    // Prefer cells closest to square-ish and largest area; penalize empty slots.
    const area = cellW * cellH;
    const emptyPenalty = (cols * rows - perPage) * area * 0.15;
    const score = area - emptyPenalty;
    if (score > best.score) best = { cols, rows, score };
  }
  return { cols: best.cols, rows: best.rows };
}

/** Detect image type from magic bytes — more reliable than MIME/extension. */
function sniffType(bytes: Uint8Array): "jpg" | "png" | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff)
    return "jpg";
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  )
    return "png";
  return null;
}

export interface BuildResult {
  bytes: Uint8Array;
  skipped: string[];
}

export async function buildPdf(
  images: LoadedImage[],
  perPage: number,
  orientation: Orientation
): Promise<BuildResult> {
  const skipped: string[] = [];
  const pdf = await PDFDocument.create();
  const pageW = orientation === "portrait" ? A4_PORTRAIT.w : A4_PORTRAIT.h;
  const pageH = orientation === "portrait" ? A4_PORTRAIT.h : A4_PORTRAIT.w;
  const { cols, rows } = bestGrid(perPage, pageW, pageH);

  const cellW = (pageW - 2 * PAGE_MARGIN - (cols - 1) * GAP) / cols;
  const cellH = (pageH - 2 * PAGE_MARGIN - (rows - 1) * GAP) / rows;

  for (let i = 0; i < images.length; i += perPage) {
    const slice = images.slice(i, i + perPage);
    const page = pdf.addPage([pageW, pageH]);

    for (let j = 0; j < slice.length; j++) {
      const img = slice[j];
      const col = j % cols;
      const row = Math.floor(j / cols);

      // pdf-lib origin is bottom-left; rows count from the top visually.
      const cellX = PAGE_MARGIN + col * (cellW + GAP);
      const cellY = pageH - PAGE_MARGIN - (row + 1) * cellH - row * GAP;

      // Thin border around each box.
      page.drawRectangle({
        x: cellX,
        y: cellY,
        width: cellW,
        height: cellH,
        borderColor: rgb(0.8, 0.8, 0.8),
        borderWidth: BORDER,
      });

      const sniffed = sniffType(img.bytes) ?? img.type;
      let embedded;
      try {
        embedded =
          sniffed === "png"
            ? await pdf.embedPng(img.bytes)
            : await pdf.embedJpg(img.bytes);
      } catch {
        // Corrupt/unsupported image: mark the box but don't crash the batch.
        skipped.push(img.name);
        page.drawText("image unreadable", {
          x: cellX + 6,
          y: cellY + cellH / 2,
          size: 7,
          color: rgb(0.6, 0.6, 0.6),
        });
        continue;
      }

      // "Fit whole image" — contain inside the box, preserve aspect ratio.
      const pad = 3;
      const availW = cellW - 2 * pad;
      const availH = cellH - 2 * pad;
      const scale = Math.min(availW / embedded.width, availH / embedded.height);
      const drawW = embedded.width * scale;
      const drawH = embedded.height * scale;
      const drawX = cellX + (cellW - drawW) / 2;
      const drawY = cellY + (cellH - drawH) / 2;

      page.drawImage(embedded, {
        x: drawX,
        y: drawY,
        width: drawW,
        height: drawH,
      });
    }
  }

  const bytes = await pdf.save();
  return { bytes, skipped };
}

/** Read a File into bytes + detect type. Returns null for unsupported files. */
export async function loadImageFile(file: File): Promise<LoadedImage | null> {
  const buf = new Uint8Array(await file.arrayBuffer());
  let type = sniffType(buf);
  if (!type) {
    if (file.type === "image/png") type = "png";
    else if (file.type === "image/jpeg" || file.type === "image/jpg") type = "jpg";
  }
  if (!type) return null;

  const previewUrl = URL.createObjectURL(file);
  const dims = await imageDimensions(previewUrl);

  return {
    id: `${file.name}-${file.size}-${Math.random().toString(36).slice(2)}`,
    name: file.name,
    bytes: buf,
    type,
    width: dims.w,
    height: dims.h,
    previewUrl,
  };
}

function imageDimensions(url: string): Promise<{ w: number; h: number }> {
  return new Promise((resolve) => {
    const im = new Image();
    im.onload = () => resolve({ w: im.naturalWidth, h: im.naturalHeight });
    im.onerror = () => resolve({ w: 1, h: 1 });
    im.src = url;
  });
}
