"use client";

import { useEffect, useMemo, useState } from "react";
import {
  buildPdf,
  loadImageFile,
  bestGrid,
  type LoadedImage,
  type Orientation,
} from "@/lib/pdf";

const PRESETS = [4, 6, 8, 9, 12, 14, 16, 20];

export default function Home() {
  const [perPage, setPerPage] = useState<number>(14);
  const [orientation, setOrientation] = useState<Orientation>("portrait");
  const [images, setImages] = useState<LoadedImage[]>([]);
  const [busy, setBusy] = useState(false);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);

  // Revoke object URLs on unmount to avoid leaks.
  useEffect(() => {
    return () => {
      images.forEach((i) => URL.revokeObjectURL(i.previewUrl));
      if (pdfUrl) URL.revokeObjectURL(pdfUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pageCount = Math.max(1, Math.ceil(images.length / perPage));
  const grid = useMemo(() => {
    const w = orientation === "portrait" ? 595.28 : 841.89;
    const h = orientation === "portrait" ? 841.89 : 595.28;
    return bestGrid(perPage, w, h);
  }, [perPage, orientation]);

  async function handleFiles(fileList: FileList | null) {
    if (!fileList) return;
    setBusy(true);
    const loaded: LoadedImage[] = [];
    for (const f of Array.from(fileList)) {
      const li = await loadImageFile(f);
      if (li) loaded.push(li);
    }
    setImages((prev) => [...prev, ...loaded]);
    setBusy(false);
  }

  function removeImage(id: string) {
    setImages((prev) => {
      const target = prev.find((p) => p.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((p) => p.id !== id);
    });
  }

  function clearAll() {
    images.forEach((i) => URL.revokeObjectURL(i.previewUrl));
    setImages([]);
    if (pdfUrl) {
      URL.revokeObjectURL(pdfUrl);
      setPdfUrl(null);
    }
  }

  async function generate() {
    if (!images.length) return;
    setBusy(true);
    try {
      const { bytes, skipped } = await buildPdf(images, perPage, orientation);
      const blob = new Blob([bytes.slice()], { type: "application/pdf" });
      if (pdfUrl) URL.revokeObjectURL(pdfUrl);
      setPdfUrl(URL.createObjectURL(blob));
      if (skipped.length) {
        alert(
          `${skipped.length} image(s) could not be read and were skipped:\n` +
            skipped.slice(0, 10).join("\n")
        );
      }
    } finally {
      setBusy(false);
    }
  }

  function download() {
    if (!pdfUrl) return;
    const a = document.createElement("a");
    a.href = pdfUrl;
    a.download = `images-a4-${perPage}perpage.pdf`;
    a.click();
  }

  return (
    <main className="wrap">
      <h1>Image → A4 PDF</h1>
      <p className="sub">
        Pack your images into A4 pages. Everything runs in your browser — images
        never leave your device.
      </p>

      {/* Step 1: how many per page */}
      <section className="card">
        <label>1 · Images per page</label>
        <div className="preset-grid">
          {PRESETS.map((n) => (
            <button
              key={n}
              className={`preset ${perPage === n ? "active" : ""}`}
              onClick={() => setPerPage(n)}
            >
              {n}
            </button>
          ))}
        </div>
        <p className="hint">
          Auto grid for {perPage}/page: {grid.cols} × {grid.rows} boxes.
        </p>

        <div className="row" style={{ marginTop: 18 }}>
          <div>
            <label>Orientation</label>
            <select
              value={orientation}
              onChange={(e) => setOrientation(e.target.value as Orientation)}
            >
              <option value="portrait">Portrait</option>
              <option value="landscape">Landscape</option>
            </select>
          </div>
        </div>
      </section>

      {/* Step 2: pick images */}
      <section className="card">
        <label>2 · Select images (JPG / PNG)</label>
        <div className="row">
          <input
            type="file"
            accept="image/png,image/jpeg"
            multiple
            onChange={(e) => handleFiles(e.target.files)}
          />
          {images.length > 0 && (
            <button className="btn ghost" onClick={clearAll}>
              Clear all
            </button>
          )}
        </div>

        {images.length > 0 && (
          <>
            <p className="meta">
              {images.length} images · {pageCount} page
              {pageCount > 1 ? "s" : ""} · {perPage}/page
            </p>
            <div className="thumbs">
              {images.map((img) => (
                <div className="thumb" key={img.id}>
                  <img src={img.previewUrl} alt={img.name} />
                  <button
                    className="x"
                    title="Remove"
                    onClick={() => removeImage(img.id)}
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
          </>
        )}
      </section>

      {/* Step 3: generate */}
      <section className="card">
        <label>3 · Generate</label>
        <div className="row">
          <button
            className="btn"
            disabled={!images.length || busy}
            onClick={generate}
          >
            {busy ? "Working…" : "Generate PDF"}
          </button>
          <button className="btn ghost" disabled={!pdfUrl} onClick={download}>
            Download
          </button>
        </div>

        {pdfUrl && (
          <>
            <p className="hint">Preview below. Use Download to save the file.</p>
            <iframe className="preview-frame" src={pdfUrl} title="PDF preview" />
          </>
        )}
      </section>
    </main>
  );
}
