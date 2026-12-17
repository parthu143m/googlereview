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
  const viewportRef = useRef(null);
  const containerRef = useRef(null);
  const [sampleQr, setSampleQr] = useState("");
  const [zoom, setZoom] = useState(1);
  const showSizePositionSliders = false;

  const [dragMode, setDragMode] = useState(null); // "move-qr" | "resize-qr" | "pan-image" | "pinch" | null
  const activePointersRef = useRef(new Map());
  const pinchStartRef = useRef({ distance: 0, zoom: 1 });
  const dragStartRef = useRef({
    pointerX: 0,
    pointerY: 0,
    startX: 0,
    startY: 0,
    startW: 0,
    startH: 0,
    scrollLeft: 0,
    scrollTop: 0,
  });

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
        setZoom(1);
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

  const startQrMove = (e) => {
    if (!template) return;
    e.stopPropagation();
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragMode("move-qr");
    dragStartRef.current = {
      ...dragStartRef.current,
      pointerX: e.clientX,
      pointerY: e.clientY,
      startX: template.xPct,
      startY: template.yPct,
    };
  };

  const startQrResize = (e) => {
    if (!template) return;
    e.stopPropagation();
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragMode("resize-qr");
    dragStartRef.current = {
      ...dragStartRef.current,
      pointerX: e.clientX,
      pointerY: e.clientY,
      startW: widthPct,
      startH: heightPct,
    };
  };

  const getPinchDistance = () => {
    const pts = Array.from(activePointersRef.current.values());
    if (pts.length < 2) return 0;
    return Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
  };

  const startImagePan = (e) => {
    if (!viewportRef.current) return;
    e.preventDefault();
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if capture is unavailable
    }

    if (activePointersRef.current.size === 2) {
      setDragMode("pinch");
      pinchStartRef.current = {
        distance: getPinchDistance(),
        zoom,
      };
      return;
    }

    setDragMode("pan-image");
    dragStartRef.current = {
      ...dragStartRef.current,
      pointerX: e.clientX,
      pointerY: e.clientY,
      scrollLeft: viewportRef.current.scrollLeft,
      scrollTop: viewportRef.current.scrollTop,
    };
  };

  const handlePointerMove = (e) => {
    if (activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    if (dragMode === "pinch" && activePointersRef.current.size >= 2) {
      const dist = getPinchDistance();
      if (pinchStartRef.current.distance > 0 && dist > 0) {
        const nextZoom = Math.min(
          3,
          Math.max(1, pinchStartRef.current.zoom * (dist / pinchStartRef.current.distance))
        );
        setZoom(Number(nextZoom.toFixed(2)));
      }
      return;
    }

    if (!dragMode || !template) return;

    if (dragMode === "pan-image" && viewportRef.current) {
      const dx = e.clientX - dragStartRef.current.pointerX;
      const dy = e.clientY - dragStartRef.current.pointerY;
      viewportRef.current.scrollLeft = dragStartRef.current.scrollLeft - dx;
      viewportRef.current.scrollTop = dragStartRef.current.scrollTop - dy;
      return;
    }

    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const dxPct = ((e.clientX - dragStartRef.current.pointerX) / rect.width) * 100;
    const dyPct = ((e.clientY - dragStartRef.current.pointerY) / rect.height) * 100;

    if (dragMode === "move-qr") {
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
    } else if (dragMode === "resize-qr") {
      const maxW = Math.max(5, 100 - template.xPct);
      const maxH = Math.max(5, 100 - template.yPct);
      const nextW = Math.min(maxW, Math.max(5, dragStartRef.current.startW + dxPct));
      const nextH = Math.min(maxH, Math.max(5, dragStartRef.current.startH + dyPct));

      onChange({
        ...template,
        widthPct: Number(nextW.toFixed(1)),
        heightPct: Number(nextH.toFixed(1)),
      });
    }
  };

  const handlePointerUp = (e) => {
    if (e?.pointerId !== undefined) {
      activePointersRef.current.delete(e.pointerId);
    }
    if (activePointersRef.current.size < 2 && dragMode === "pinch") {
      setDragMode(null);
      return;
    }
    if (activePointersRef.current.size === 0) {
      setDragMode(null);
    }
  };

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport || !template) return;

    const onWheel = (e) => {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.15 : -0.15;
      setZoom((z) => Math.min(3, Math.max(1, Number((z + delta).toFixed(2)))));
    };

    viewport.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      viewport.removeEventListener("wheel", onWheel);
    };
  }, [template]);

  return (
    <div className="mb-6 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-white">
            Poster / Standee Template (Optional)
          </h2>
          <p className="text-xs text-zinc-400 mt-0.5">
            Zoom the picture, drag the picture with your hand to pan, and drag
            the QR box (or its corner) to place it cleanly.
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
        <div
          className={`grid grid-cols-1 ${
            showSizePositionSliders ? "lg:grid-cols-3" : ""
          } gap-5 items-start pt-2 border-t border-zinc-800/80`}
        >
          <div
            className={`${
              showSizePositionSliders ? "lg:col-span-2" : ""
            } space-y-2.5`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950/70 px-3 py-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-zinc-400">
                  Zoom ({Math.round(zoom * 100)}%)
                </span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(1, Number((z - 0.25).toFixed(2))))}
                  className="px-2 py-0.5 rounded border border-zinc-700 bg-zinc-900 hover:bg-zinc-800 text-xs text-zinc-200 cursor-pointer"
                >
                  −
                </button>
                <input
                  type="range"
                  min={1}
                  max={3}
                  step={0.1}
                  value={zoom}
                  onChange={(e) => setZoom(Number(e.target.value))}
                  className="w-28 sm:w-36 accent-emerald-500 cursor-pointer"
                />
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))))}
                  className="px-2 py-0.5 rounded border border-zinc-700 bg-zinc-900 hover:bg-zinc-800 text-xs text-zinc-200 cursor-pointer"
                >
                  +
                </button>
              </div>
              {zoom !== 1 && (
                <button
                  type="button"
                  onClick={() => setZoom(1)}
                  className="text-xs text-emerald-400 hover:underline cursor-pointer"
                >
                  Reset Zoom
                </button>
              )}
            </div>

            <div
              ref={viewportRef}
              onPointerDown={startImagePan}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className={`bg-zinc-950/70 rounded-xl border border-zinc-800 p-3 overflow-auto max-h-[460px] touch-none select-none ${
                dragMode === "pan-image" ? "cursor-grabbing" : "cursor-grab"
              }`}
            >
              <div className="flex justify-center min-w-full">
                <div
                  ref={containerRef}
                  style={{
                    width: `${Math.round(
                      Math.min(520, 440 * (template.width / template.height)) *
                        zoom
                    )}px`,
                    maxWidth: zoom === 1 ? "100%" : "none",
                  }}
                  className="relative inline-block shrink-0"
                >
                  <img
                    src={template.dataUrl}
                    alt="Uploaded QR template"
                    className="w-full h-auto rounded-lg block pointer-events-none"
                  />
                  <div
                    onPointerDown={startQrMove}
                    onPointerMove={handlePointerMove}
                    onPointerUp={handlePointerUp}
                    onPointerCancel={handlePointerUp}
                    style={{
                      left: `${template.xPct}%`,
                      top: `${template.yPct}%`,
                      width: `${widthPct}%`,
                      height: `${heightPct}%`,
                    }}
                    className="absolute border-2 border-emerald-400 shadow-[0_0_0_9999px_rgba(0,0,0,0.22)] cursor-move rounded-sm bg-white touch-none"
                  >
                    {sampleQr && (
                      <img
                        src={sampleQr}
                        alt="QR placement preview"
                        className="w-full h-full object-fill pointer-events-none"
                      />
                    )}
                    {/* Bottom-right corner resize handle */}
                    <div
                      onPointerDown={startQrResize}
                      onPointerMove={handlePointerMove}
                      onPointerUp={handlePointerUp}
                      onPointerCancel={handlePointerUp}
                      title="Drag to resize QR box"
                      className="absolute -bottom-2 -right-2 w-5 h-5 rounded-full bg-emerald-500 border-2 border-white shadow cursor-nwse-resize touch-none"
                    />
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
            </div>
          </div>

          {showSizePositionSliders && (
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
                Drag on the picture to pan when zoomed, drag inside the QR box
                to move it, or drag the green corner dot to resize.
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
