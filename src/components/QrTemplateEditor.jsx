"use client";

import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";

export default function QrTemplateEditor({
  template,
  onChange,
  selectedCount = 0,
  onDownloadSelected,
  downloadingBatch = false,
}) {
  const containerRef = useRef(null);
  const [sampleQr, setSampleQr] = useState("");
  const [dragging, setDragging] = useState(false);
  const dragStartRef = useRef({ pointerX: 0, pointerY: 0, startX: 0, startY: 0 });

  useEffect(() => {
    QRCode.toDataURL("https://example.com/q/sample", {
      width: 300,
      margin: 1,
      color: { dark: "#09090b", light: "#ffffff" },
    })
      .then(setSampleQr)
      .catch(() => {});
  }, []);

  const widthPct = template?.widthPct ?? template?.sizePct ?? 26;
  const heightPct =
    template?.heightPct ??
    (template
      ? Number(
          (((widthPct / 100) * template.width) / template.height * 100).toFixed(1)
        )
      : 26);

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const defaultW = template?.widthPct ?? template?.sizePct ?? 26;
        const defaultH =
          template?.heightPct ??
          Number(
            (((defaultW / 100) * img.naturalWidth) / img.naturalHeight * 100).toFixed(
              1
            )
          );
        onChange({
          dataUrl: reader.result,
          width: img.naturalWidth,
          height: img.naturalHeight,
          xPct: template?.xPct ?? 63,
          yPct: template?.yPct ?? 60,
          widthPct: defaultW,
          heightPct: defaultH,
        });
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const handlePointerDown = (e) => {
    if (!template || !containerRef.current) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    dragStartRef.current = {
      pointerX: e.clientX,
      pointerY: e.clientY,
      startX: template.xPct,
      startY: template.yPct,
    };
  };

  const handlePointerMove = (e) => {
    if (!dragging || !template || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const dxPct = ((e.clientX - dragStartRef.current.pointerX) / rect.width) * 100;
    const dyPct = ((e.clientY - dragStartRef.current.pointerY) / rect.height) * 100;

    const maxXPct = Math.max(0, 100 - widthPct);
    const maxYPct = Math.max(0, 100 - heightPct);

    const nextX = Math.min(maxXPct, Math.max(0, dragStartRef.current.startX + dxPct));
    const nextY = Math.min(maxYPct, Math.max(0, dragStartRef.current.startY + dyPct));

    onChange({
      ...template,
      widthPct,
      heightPct,
      xPct: Number(nextX.toFixed(1)),
      yPct: Number(nextY.toFixed(1)),
    });
  };

  const handlePointerUp = () => {
    setDragging(false);
  };

  return (
    <div className="mb-6 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-white">
            Poster / Standee Template (Optional)
          </h2>
          <p className="text-xs text-zinc-400 mt-0.5">
            Select QR codes below, upload any picture, adjust width/height and
            position, then click{" "}
            <span className="text-emerald-400 font-medium">
              Download Selected
            </span>
            .
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white transition cursor-pointer">
            {template ? "Upload Another Picture" : "Upload Picture"}
            <input
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
            />
          </label>
          {onDownloadSelected && (
            <button
              type="button"
              onClick={onDownloadSelected}
              disabled={selectedCount === 0 || downloadingBatch}
              className="px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-xs font-semibold text-white transition cursor-pointer"
            >
              {downloadingBatch
                ? "Downloading..."
                : `Download Selected (${selectedCount})`}
            </button>
          )}
          {template && (
            <button
              type="button"
              onClick={() => onChange(null)}
              className="px-3.5 py-2 rounded-lg border border-zinc-700 hover:bg-zinc-800 text-xs font-medium text-zinc-300 transition cursor-pointer"
            >
              Remove Picture
            </button>
          )}
        </div>
      </div>

      {template && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start pt-2 border-t border-zinc-800/80">
          <div className="lg:col-span-2 flex justify-center bg-zinc-950/70 rounded-xl border border-zinc-800 p-3">
            <div
              ref={containerRef}
              className="relative inline-block max-w-full select-none touch-none"
            >
              <img
                src={template.dataUrl}
                alt="Uploaded QR template"
                className="max-h-[420px] w-auto rounded-lg block pointer-events-none"
              />
              <div
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                style={{
                  left: `${template.xPct}%`,
                  top: `${template.yPct}%`,
                  width: `${widthPct}%`,
                  height: `${heightPct}%`,
                }}
                className="absolute border-2 border-emerald-400 shadow-[0_0_0_9999px_rgba(0,0,0,0.22)] cursor-move rounded-sm overflow-hidden bg-white"
              >
                {sampleQr && (
                  <img
                    src={sampleQr}
                    alt="QR placement preview"
                    className="w-full h-full object-fill pointer-events-none"
                  />
                )}
              </div>
              <div
                style={{
                  left: `${template.xPct}%`,
                  top: `${template.yPct + heightPct}%`,
                  width: `${widthPct}%`,
                }}
                className="absolute pt-1 text-center pointer-events-none"
              >
                <span className="inline-block px-1.5 py-0.5 rounded bg-white/90 text-[10px] font-bold text-zinc-900 leading-tight truncate max-w-full">
                  QR Name
                </span>
              </div>
            </div>
          </div>

          <div className="space-y-3.5 rounded-xl border border-zinc-800 bg-zinc-950/60 p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Adjust Size &amp; Position
            </p>

            <div>
              <div className="flex justify-between text-xs text-zinc-300 mb-1">
                <span>Width</span>
                <span>{widthPct}%</span>
              </div>
              <input
                type="range"
                min={5}
                max={85}
                step={0.5}
                value={widthPct}
                onChange={(e) =>
                  onChange({
                    ...template,
                    widthPct: Number(e.target.value),
                    heightPct,
                  })
                }
                className="w-full accent-emerald-500 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs text-zinc-300 mb-1">
                <span>Height</span>
                <span>{heightPct}%</span>
              </div>
              <input
                type="range"
                min={5}
                max={85}
                step={0.5}
                value={heightPct}
                onChange={(e) =>
                  onChange({
                    ...template,
                    widthPct,
                    heightPct: Number(e.target.value),
                  })
                }
                className="w-full accent-emerald-500 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs text-zinc-300 mb-1">
                <span>Horizontal (X)</span>
                <span>{template.xPct}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={Math.max(0, Number((100 - widthPct).toFixed(1)))}
                step={0.5}
                value={template.xPct}
                onChange={(e) =>
                  onChange({ ...template, xPct: Number(e.target.value) })
                }
                className="w-full accent-emerald-500 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs text-zinc-300 mb-1">
                <span>Vertical (Y)</span>
                <span>{template.yPct}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={Math.max(0, Number((100 - heightPct).toFixed(1)))}
                step={0.5}
                value={template.yPct}
                onChange={(e) =>
                  onChange({ ...template, yPct: Number(e.target.value) })
                }
                className="w-full accent-emerald-500 cursor-pointer"
              />
            </div>

            {onDownloadSelected && (
              <button
                type="button"
                onClick={onDownloadSelected}
                disabled={selectedCount === 0 || downloadingBatch}
                className="w-full py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-xs font-semibold text-white transition cursor-pointer mt-1"
              >
                {downloadingBatch
                  ? "Downloading..."
                  : `Download Selected (${selectedCount})`}
              </button>
            )}

            <p className="text-[11px] text-zinc-500">
              Tip: Select QR codes using the checkboxes below, drag or resize
              the box, then click Download Selected.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
