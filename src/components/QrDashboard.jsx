"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import QRCode from "qrcode";
import {
  AlignmentType,
  BorderStyle,
  Document,
  ImageRun,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  WidthType,
} from "docx";
import QrTemplateEditor from "./QrTemplateEditor";

function QrImage({ url, label }) {
  const [dataUrl, setDataUrl] = useState("");

  useEffect(() => {
    let active = true;
    if (!url) return;
    QRCode.toDataURL(url, {
      width: 280,
      margin: 2,
      color: {
        dark: "#09090b",
        light: "#ffffff",
      },
    })
      .then((res) => {
        if (active) setDataUrl(res);
      })
      .catch((err) => {
        console.error("QR generation failed:", err);
      });
    return () => {
      active = false;
    };
  }, [url]);

  if (!dataUrl) {
    return (
      <div className="w-44 h-44 rounded-xl bg-zinc-100 animate-pulse flex items-center justify-center text-xs text-zinc-400">
        Generating...
      </div>
    );
  }

  return (
    <img
      src={dataUrl}
      alt={`QR code for ${label}`}
      className="w-44 h-44 rounded-xl border border-zinc-200 bg-white p-1.5 shadow-sm"
    />
  );
}

export default function QrDashboard({ user }) {
  const router = useRouter();
  const isAuthorized = user?.role === "authorized";
  const [qrcodes, setQrcodes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [lanBaseUrl, setLanBaseUrl] = useState("");
  const [userEditedBaseUrl, setUserEditedBaseUrl] = useState(false);

  const [editingCode, setEditingCode] = useState(null);
  const [editName, setEditName] = useState("");
  const [editTargetUrl, setEditTargetUrl] = useState("");
  const [editPhoneNumber, setEditPhoneNumber] = useState("");
  const [editPayment, setEditPayment] = useState("");
  const [savingCode, setSavingCode] = useState(null);
  const [adding, setAdding] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [addCount, setAddCount] = useState("1");

  const [unauthorizedUsers, setUnauthorizedUsers] = useState([]);
  const [selectedCodes, setSelectedCodes] = useState([]);
  const [assignUserId, setAssignUserId] = useState("");
  const [assigning, setAssigning] = useState(false);
  const [assignMessage, setAssignMessage] = useState("");

  const [menuOpen, setMenuOpen] = useState(false);
  const [activeView, setActiveView] = useState("all"); // "all" | "assign" | "assigned" | "users"
  const [template, setTemplate] = useState(null);
  const [downloadingBatch, setDownloadingBatch] = useState(false);
  const [showDownloadModal, setShowDownloadModal] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("qr_poster_template");
      if (saved) {
        setTemplate(JSON.parse(saved));
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const handleTemplateChange = (nextTemplate) => {
    setTemplate(nextTemplate);
    try {
      if (nextTemplate) {
        localStorage.setItem("qr_poster_template", JSON.stringify(nextTemplate));
      } else {
        localStorage.removeItem("qr_poster_template");
      }
    } catch {
      // Ignore storage quota errors
    }
  };

  useEffect(() => {
    if (typeof window !== "undefined") {
      setBaseUrl(window.location.origin);
    }
  }, []);

  const fetchQrCodes = useCallback(async () => {
    try {
      setError("");
      const res = await fetch("/api/qrcodes", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to load QR codes");
      }
      setQrcodes(data.qrcodes || []);

      if (data.lanIp && typeof window !== "undefined") {
        const port = window.location.port ? `:${window.location.port}` : "";
        const detectedLanUrl = `${window.location.protocol}//${data.lanIp}${port}`;
        setLanBaseUrl(detectedLanUrl);
        const isLocalhost =
          window.location.hostname === "localhost" ||
          window.location.hostname === "127.0.0.1";
        if (isLocalhost && !userEditedBaseUrl) {
          setBaseUrl(detectedLanUrl);
        }
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [userEditedBaseUrl]);

  useEffect(() => {
    fetchQrCodes();
  }, [fetchQrCodes]);

  useEffect(() => {
    if (!isAuthorized) return;
    fetch("/api/unauthorized-users", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : { users: [] }))
      .then((data) => {
        setUnauthorizedUsers(data.users || []);
      })
      .catch(() => {});
  }, [isAuthorized]);

  const toggleSelectCode = (code) => {
    setSelectedCodes((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    );
  };

  const handleAssignSelected = async () => {
    if (selectedCodes.length === 0) {
      setError("Please select at least one QR code to assign.");
      return;
    }

    try {
      setAssigning(true);
      setError("");
      setAssignMessage("");
      const res = await fetch("/api/qrcodes/assign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          codes: selectedCodes,
          userId: assignUserId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to assign QR codes");
      }

      setQrcodes((prev) =>
        prev.map((qr) =>
          selectedCodes.includes(qr.code)
            ? {
                ...qr,
                assignedTo: data.assignedTo,
                assignedToName: data.assignedToName,
                assignedToEmail: data.assignedToEmail,
              }
            : qr
        )
      );
      setAssignMessage(
        data.assignedTo
          ? `Assigned ${selectedCodes.length} QR code(s) to ${data.assignedToName}.`
          : `Unassigned ${selectedCodes.length} QR code(s).`
      );
      setSelectedCodes([]);
    } catch (err) {
      setError(err.message);
    } finally {
      setAssigning(false);
    }
  };

  const startEditing = (qr) => {
    setEditingCode(qr.code);
    setEditName(qr.name || qr.label || "");
    setEditTargetUrl(qr.targetUrl || "");
    setEditPhoneNumber(qr.phoneNumber || "");
    setEditPayment(qr.payment || "");
    setError("");
  };

  const cancelEditing = () => {
    setEditingCode(null);
    setEditName("");
    setEditTargetUrl("");
    setEditPhoneNumber("");
    setEditPayment("");
  };

  const saveEdit = async (code, overrideTargetUrl) => {
    try {
      setSavingCode(code);
      setError("");
      const payload = {
        name: editName,
        label: editName,
        phoneNumber: editPhoneNumber,
        payment: editPayment,
        targetUrl:
          overrideTargetUrl !== undefined ? overrideTargetUrl : editTargetUrl,
      };

      const res = await fetch(`/api/qrcodes/${encodeURIComponent(code)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to update QR code");
      }

      setQrcodes((prev) =>
        prev.map((item) => (item.code === code ? data.qrcode : item))
      );
      cancelEditing();
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingCode(null);
    }
  };

  const handleAddQr = async (e) => {
    if (e) e.preventDefault();
    const parsedCount = Math.max(1, Math.min(100, Number(addCount) || 1));
    try {
      setAdding(true);
      setError("");
      const res = await fetch("/api/qrcodes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ count: parsedCount }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to add QR code");
      }
      setQrcodes((prev) => [...prev, ...(data.qrcodes || [])]);
      setShowAddModal(false);
      setAddCount("1");
    } catch (err) {
      setError(err.message);
    } finally {
      setAdding(false);
    }
  };

  const buildQrDownloadDataUrl = async (qr, imageFormat = "png") => {
    const cleanBase = (baseUrl || window.location.origin).replace(/\/+$/, "");
    const scanUrl = `${cleanBase}/q/${qr.code}`;
    const qrName = qr.name || qr.label || qr.code;
    const mime = imageFormat === "jpg" ? "image/jpeg" : "image/png";
    const ext = imageFormat === "jpg" ? "jpg" : "png";

    const loadImg = (src) =>
      new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = src;
      });

    if (!template) {
      const qrDataUrl = await QRCode.toDataURL(scanUrl, {
        width: 600,
        margin: 2,
        color: { dark: "#09090b", light: "#ffffff" },
      });
      const qrImg = await loadImg(qrDataUrl);
      const canvas = document.createElement("canvas");
      canvas.width = 600;
      canvas.height = 660;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(qrImg, 0, 0, 600, 600);
      ctx.fillStyle = "#09090b";
      ctx.font = "bold 28px system-ui, -apple-system, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(qrName, 300, 628, 560);
      return {
        dataUrl: canvas.toDataURL(mime, 0.95),
        filename: `${qr.code}.${ext}`,
        width: canvas.width,
        height: canvas.height,
      };
    }

    const wPct = template.widthPct ?? template.sizePct ?? 26;
    const hPct =
      template.heightPct ??
      (((wPct / 100) * template.width) / template.height) * 100;

    const boxWidthPx = Math.round((wPct / 100) * template.width);
    const boxHeightPx = Math.round((hPct / 100) * template.height);
    const boxXPx = Math.round((template.xPct / 100) * template.width);
    const boxYPx = Math.round((template.yPct / 100) * template.height);

    const qrDataUrl = await QRCode.toDataURL(scanUrl, {
      width: Math.max(600, boxWidthPx, boxHeightPx),
      margin: 1,
      color: { dark: "#09090b", light: "#ffffff" },
    });

    const [bgImg, qrImg] = await Promise.all([
      loadImg(template.dataUrl),
      loadImg(qrDataUrl),
    ]);

    const canvas = document.createElement("canvas");
    canvas.width = template.width;
    canvas.height = template.height;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bgImg, 0, 0, template.width, template.height);
    ctx.drawImage(qrImg, boxXPx, boxYPx, boxWidthPx, boxHeightPx);

    const fontSize = Math.max(14, Math.round(boxWidthPx * 0.1));
    ctx.font = `bold ${fontSize}px system-ui, -apple-system, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    const textCenterX = boxXPx + boxWidthPx / 2;
    const textTopY = Math.min(
      template.height - fontSize - 6,
      boxYPx + boxHeightPx + Math.max(6, Math.round(fontSize * 0.35))
    );
    ctx.fillStyle = "#09090b";
    ctx.fillText(qrName, textCenterX, textTopY, boxWidthPx * 1.15);

    return {
      dataUrl: canvas.toDataURL(mime, 0.95),
      filename: `${qr.code}-poster.${ext}`,
      width: canvas.width,
      height: canvas.height,
    };
  };

  const triggerDownload = (href, filename) => {
    const link = document.createElement("a");
    link.href = href;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const handleDownload = async (qr) => {
    const { dataUrl, filename } = await buildQrDownloadDataUrl(qr, "png");
    triggerDownload(dataUrl, filename);
  };

  const handleDownloadSelected = () => {
    if (selectedCodes.length === 0) {
      setError("Please select at least one QR code to download.");
      return;
    }
    setShowDownloadModal(true);
  };

  const handleDownloadSelectedImages = async (imageFormat) => {
    try {
      setShowDownloadModal(false);
      setDownloadingBatch(true);
      setError("");
      const selectedQrs = qrcodes.filter((q) => selectedCodes.includes(q.code));
      for (const qr of selectedQrs) {
        const { dataUrl, filename } = await buildQrDownloadDataUrl(
          qr,
          imageFormat
        );
        triggerDownload(dataUrl, filename);
        await new Promise((r) => setTimeout(r, 180));
      }
    } catch (err) {
      setError(err.message || "Failed to download selected QR codes.");
    } finally {
      setDownloadingBatch(false);
    }
  };

  const handleDownloadSelectedWord = async () => {
    try {
      setShowDownloadModal(false);
      setDownloadingBatch(true);
      setError("");
      const selectedQrs = qrcodes.filter((q) => selectedCodes.includes(q.code));

      const items = await Promise.all(
        selectedQrs.map(async (qr) => {
          const { dataUrl, width, height } = await buildQrDownloadDataUrl(
            qr,
            "png"
          );
          const res = await fetch(dataUrl);
          const buffer = new Uint8Array(await res.arrayBuffer());
          const targetWidth = 260;
          const targetHeight = Math.round((height / width) * targetWidth);
          return { buffer, targetWidth, targetHeight };
        })
      );

      const noBorder = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
      const cellBorders = {
        top: noBorder,
        bottom: noBorder,
        left: noBorder,
        right: noBorder,
      };

      const rows = [];
      for (let i = 0; i < items.length; i += 2) {
        const pair = [items[i], items[i + 1]];
        const cells = pair.map((item) => {
          if (!item) {
            return new TableCell({
              borders: cellBorders,
              width: { size: 50, type: WidthType.PERCENTAGE },
              children: [new Paragraph("")],
            });
          }
          return new TableCell({
            borders: cellBorders,
            width: { size: 50, type: WidthType.PERCENTAGE },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 120, after: 180 },
                children: [
                  new ImageRun({
                    data: item.buffer,
                    transformation: {
                      width: item.targetWidth,
                      height: item.targetHeight,
                    },
                    type: "png",
                  }),
                ],
              }),
            ],
          });
        });
        rows.push(new TableRow({ children: cells }));
      }

      const doc = new Document({
        sections: [
          {
            properties: {
              page: {
                margin: { top: 400, bottom: 400, left: 400, right: 400 },
              },
            },
            children: [
              new Table({
                width: { size: 100, type: WidthType.PERCENTAGE },
                rows,
              }),
            ],
          },
        ],
      });

      const blob = await Packer.toBlob(doc);
      const url = URL.createObjectURL(blob);
      triggerDownload(url, "qr-codes.docx");
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (err) {
      setError(err.message || "Failed to generate Word document.");
    } finally {
      setDownloadingBatch(false);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.assign("/");
  };

  const cleanBase = (baseUrl || "").replace(/\/+$/, "");
  const activeLinkedQrcodes = qrcodes.filter((qr) => Boolean(qr.targetUrl));

  const navItems = [
    { id: "all", label: "All QR Codes" },
    { id: "assign", label: "Assign QR Codes" },
    { id: "assigned", label: "Assigned QR Codes" },
    { id: "users", label: "Users" },
  ];

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-zinc-800 pb-6 mb-6">
          <div className="flex items-start gap-3">
            {isAuthorized && (
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                aria-label="Toggle navigation menu"
                className="md:hidden mt-0.5 p-2 rounded-lg border border-zinc-700 bg-zinc-900 hover:bg-zinc-800 text-zinc-200 transition cursor-pointer shrink-0"
              >
                <svg
                  className="w-5 h-5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M4 6h16M4 12h16M4 18h16"
                  />
                </svg>
              </button>
            )}
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-2xl font-bold tracking-tight text-white">
                  Dynamic QR Code Manager
                </h1>
                {user && (
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                      user.role === "authorized"
                        ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                        : "bg-amber-500/15 text-amber-300 border border-amber-500/30"
                    }`}
                  >
                    {user.role === "authorized" ? "Authorized" : "Unauthorized"}
                    {user.name ? ` · ${user.name}` : ""}
                  </span>
                )}
              </div>
              <p className="text-sm text-zinc-400 mt-1">
                Scan any QR code anytime. Unlinked QR codes do nothing until you
                click <span className="text-zinc-200 font-medium">Edit</span>{" "}
                and save a destination link.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {isAuthorized ? (
              <button
                onClick={() => setShowAddModal(true)}
                disabled={adding}
                className="px-4 py-2 text-sm font-medium rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white transition cursor-pointer"
              >
                + Add QR Code
              </button>
            ) : (
              <button
                type="button"
                onClick={handleLogout}
                className="px-4 py-2 text-sm font-medium rounded-lg bg-red-600 hover:bg-red-500 text-white transition cursor-pointer"
              >
                Logout
              </button>
            )}
          </div>
        </header>

        {showDownloadModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs px-4">
            <div className="w-full max-w-sm rounded-2xl border border-zinc-800 bg-zinc-900 p-6 shadow-2xl space-y-4">
              <div>
                <h2 className="text-lg font-semibold text-white">
                  Download Selected ({selectedCodes.length})
                </h2>
                <p className="text-xs text-zinc-400 mt-1">
                  Choose whether to download as individual images or all QR
                  codes in one Word document.
                </p>
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => handleDownloadSelectedImages("png")}
                  className="w-full py-2.5 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-sm font-semibold text-white transition cursor-pointer text-left flex items-center justify-between"
                >
                  <span>Download as PNG Images</span>
                  <span className="text-xs opacity-80">.png</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadSelectedImages("jpg")}
                  className="w-full py-2.5 px-4 rounded-lg bg-sky-600 hover:bg-sky-500 text-sm font-semibold text-white transition cursor-pointer text-left flex items-center justify-between"
                >
                  <span>Download as JPG Images</span>
                  <span className="text-xs opacity-80">.jpg</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadSelectedWord}
                  className="w-full py-2.5 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-sm font-semibold text-white transition cursor-pointer text-left flex items-center justify-between"
                >
                  <span>Download as Word Document</span>
                  <span className="text-xs opacity-80">.docx</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => setShowDownloadModal(false)}
                className="w-full py-2 rounded-lg border border-zinc-700 hover:bg-zinc-800 text-xs font-medium text-zinc-300 transition cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {showAddModal && isAuthorized && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs px-4">
            <form
              onSubmit={handleAddQr}
              className="w-full max-w-sm rounded-2xl border border-zinc-800 bg-zinc-900 p-6 shadow-2xl space-y-4"
            >
              <div>
                <h2 className="text-lg font-semibold text-white">
                  Generate QR Codes
                </h2>
                <p className="text-xs text-zinc-400 mt-1">
                  Enter how many QR codes you want to create at once (1–100).
                </p>
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                  Number of QR Codes
                </label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={addCount}
                  onChange={(e) => setAddCount(e.target.value)}
                  autoFocus
                  required
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-sm text-white focus:outline-none focus:border-emerald-500"
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 rounded-lg border border-zinc-700 hover:bg-zinc-800 text-sm text-zinc-300 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={adding}
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-sm font-semibold text-white transition cursor-pointer"
                >
                  {adding ? "Generating..." : "Generate"}
                </button>
              </div>
            </form>
          </div>
        )}

        {isAuthorized && (
          <>
            {/* Desktop / Laptop horizontal navbar */}
            <nav className="hidden md:flex mb-6 rounded-xl border border-zinc-800 bg-zinc-900/90 p-2 flex-wrap items-center justify-between gap-2 shadow-lg">
              <div className="flex flex-wrap gap-2">
                {navItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveView(item.id)}
                    className={`px-4 py-2 rounded-lg text-sm font-medium transition cursor-pointer ${
                      activeView === item.id
                        ? "bg-emerald-600 text-white"
                        : "text-zinc-300 hover:bg-zinc-800 hover:text-white"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <Link
                  href="/unauthorized-signup"
                  className="px-3.5 py-2 rounded-lg text-sm font-medium bg-amber-600/20 hover:bg-amber-600/30 text-amber-300 border border-amber-500/30 transition"
                >
                  Unauthorized Sign Up
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="px-3.5 py-2 rounded-lg text-sm font-medium bg-red-600 hover:bg-red-500 text-white transition cursor-pointer"
                >
                  Logout
                </button>
              </div>
            </nav>

            {/* Mobile left-side slide drawer */}
            <div
              className={`md:hidden fixed inset-0 z-50 transition-opacity duration-300 ${
                menuOpen
                  ? "opacity-100 pointer-events-auto"
                  : "opacity-0 pointer-events-none"
              }`}
            >
              <div
                onClick={() => setMenuOpen(false)}
                className="absolute inset-0 bg-black/60 backdrop-blur-xs"
              />
              <aside
                className={`relative h-full w-64 max-w-[80vw] bg-zinc-900 border-r border-zinc-800 p-5 flex flex-col gap-2 shadow-2xl transform transition-transform duration-300 ease-out ${
                  menuOpen ? "translate-x-0" : "-translate-x-full"
                }`}
              >
                <div className="flex items-center justify-between border-b border-zinc-800 pb-3 mb-2">
                  <span className="text-sm font-semibold text-white">Menu</span>
                  <button
                    type="button"
                    onClick={() => setMenuOpen(false)}
                    aria-label="Close menu"
                    className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
                {navItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveView(item.id);
                      setMenuOpen(false);
                    }}
                    className={`w-full text-left px-4 py-2.5 rounded-lg text-sm font-medium transition cursor-pointer ${
                      activeView === item.id
                        ? "bg-emerald-600 text-white"
                        : "text-zinc-300 hover:bg-zinc-800 hover:text-white"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
                <div className="mt-auto border-t border-zinc-800 pt-3 flex flex-col gap-2">
                  <Link
                    href="/unauthorized-signup"
                    onClick={() => setMenuOpen(false)}
                    className="w-full text-left px-4 py-2.5 rounded-lg text-sm font-medium bg-amber-600/20 text-amber-300 border border-amber-500/30"
                  >
                    Unauthorized Sign Up
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full text-left px-4 py-2.5 rounded-lg text-sm font-medium bg-red-600 hover:bg-red-500 text-white transition cursor-pointer"
                  >
                    Logout
                  </button>
                </div>
              </aside>
            </div>
          </>
        )}

        <div className="mb-6 rounded-xl border border-zinc-800 bg-zinc-900/60 p-4 space-y-2">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <label
              htmlFor="base-url"
              className="text-xs font-semibold uppercase tracking-wider text-zinc-400 shrink-0"
            >
              QR Base URL
            </label>
            <input
              id="base-url"
              type="url"
              value={baseUrl}
              onChange={(e) => {
                setUserEditedBaseUrl(true);
                setBaseUrl(e.target.value);
              }}
              placeholder="https://yourdomain.com"
              className="flex-1 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-sm text-zinc-100 focus:outline-none focus:border-emerald-500"
            />
            {lanBaseUrl && baseUrl !== lanBaseUrl && (
              <button
                type="button"
                onClick={() => {
                  setUserEditedBaseUrl(true);
                  setBaseUrl(lanBaseUrl);
                }}
                className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-emerald-400 transition cursor-pointer shrink-0"
              >
                Use Wi-Fi IP ({lanBaseUrl})
              </button>
            )}
          </div>
          {(baseUrl.includes("localhost") || baseUrl.includes("127.0.0.1")) && (
            <p className="text-xs text-amber-300">
              Warning: QR codes with <code>localhost</code> will NOT work when
              scanned from a phone. Use your Wi-Fi IP above (same Wi-Fi) or your
              deployed public URL.
            </p>
          )}
        </div>

        <QrTemplateEditor
          template={template}
          onChange={handleTemplateChange}
          selectedCount={selectedCodes.length}
          onDownloadSelected={handleDownloadSelected}
          downloadingBatch={downloadingBatch}
        />

        {isAuthorized && (activeView === "assign" || selectedCodes.length > 0) && (
          <div className="mb-6 rounded-xl border border-zinc-800 bg-zinc-900/60 p-4 flex flex-col lg:flex-row lg:items-center gap-3">
            <div className="flex items-center gap-3">
              <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Assign QR Codes
              </span>
              <span className="text-xs px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-200">
                {selectedCodes.length} selected
              </span>
              {qrcodes.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setSelectedCodes(
                      selectedCodes.length === qrcodes.length
                        ? []
                        : qrcodes.map((q) => q.code)
                    )
                  }
                  className="text-xs text-emerald-400 hover:underline cursor-pointer"
                >
                  {selectedCodes.length === qrcodes.length
                    ? "Clear selection"
                    : "Select all"}
                </button>
              )}
            </div>

            <div className="flex flex-1 flex-col sm:flex-row items-stretch sm:items-center gap-2.5 lg:justify-end">
              <select
                value={assignUserId}
                onChange={(e) => setAssignUserId(e.target.value)}
                className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-sm text-zinc-100 focus:outline-none focus:border-emerald-500 min-w-[240px]"
              >
                <option value="">-- Unassign (No user) --</option>
                {unauthorizedUsers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} ({u.email || u.mobile || u.id})
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleAssignSelected}
                disabled={assigning || selectedCodes.length === 0}
                className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-sm font-medium text-white transition cursor-pointer shrink-0"
              >
                {assigning ? "Assigning..." : "Assign"}
              </button>
            </div>
          </div>
        )}

        {assignMessage && (
          <div className="mb-6 rounded-xl border border-emerald-800/70 bg-emerald-950/50 px-4 py-3 text-sm text-emerald-200">
            {assignMessage}
          </div>
        )}

        {error && (
          <div className="mb-6 rounded-xl border border-red-800/70 bg-red-950/50 px-4 py-3 text-sm text-red-200">
            {error}
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {Array.from({ length: 5 }).map((_, i) => (
              <div
                key={i}
                className="h-96 rounded-2xl border border-zinc-800 bg-zinc-900/50 animate-pulse"
              />
            ))}
          </div>
        ) : isAuthorized && activeView === "assigned" ? (
          <div className="space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-white">
                Assigned QR Codes (Active Links)
              </h2>
              <span className="text-xs text-zinc-400">
                {activeLinkedQrcodes.length} active QR code(s)
              </span>
            </div>

            {activeLinkedQrcodes.length === 0 ? (
              <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-8 text-center text-sm text-zinc-400">
                No active QR codes yet. Click{" "}
                <button
                  type="button"
                  onClick={() => setActiveView("all")}
                  className="text-emerald-400 underline cursor-pointer"
                >
                  All QR Codes
                </button>{" "}
                and click Edit to add a link, name, phone number, and payment.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {activeLinkedQrcodes.map((qr) => (
                  <div
                    key={qr.code}
                    className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-base font-semibold text-white">
                          {qr.name || qr.label}
                        </h3>
                        <p className="text-xs font-mono text-zinc-400 mt-0.5">
                          /q/{qr.code}
                        </p>
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-medium shrink-0 bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                        Active
                      </span>
                    </div>

                    <div className="flex justify-center py-2">
                      <QrImage
                        url={`${cleanBase}/q/${qr.code}`}
                        label={qr.name || qr.label}
                      />
                    </div>

                    <div className="flex items-center justify-between text-xs text-zinc-400 px-1">
                      <span>Scans: {qr.scans ?? 0}</span>
                      <div className="flex items-center gap-3">
                        <a
                          href={`/q/${qr.code}`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-zinc-300 hover:text-white underline underline-offset-2"
                        >
                          Test Scan
                        </a>
                        <button
                          onClick={() => handleDownload(qr)}
                          className="text-emerald-400 hover:text-emerald-300 font-medium cursor-pointer"
                        >
                          Download PNG
                        </button>
                      </div>
                    </div>

                    <div className="rounded-lg border border-zinc-800 bg-zinc-950/70 p-3 text-xs space-y-1.5">
                      <p className="text-zinc-300">
                        <span className="text-zinc-500">Name:</span>{" "}
                        {qr.name || qr.label}
                      </p>
                      <p className="text-zinc-300 break-all">
                        <span className="text-zinc-500">Link:</span>{" "}
                        <a
                          href={qr.targetUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-emerald-400 hover:underline"
                        >
                          {qr.targetUrl}
                        </a>
                      </p>
                      <p className="text-zinc-300">
                        <span className="text-zinc-500">Phone Number:</span>{" "}
                        {qr.phoneNumber || "—"}
                      </p>
                      <p className="text-zinc-300">
                        <span className="text-zinc-500">Payment:</span>{" "}
                        {qr.payment || "—"}
                      </p>
                      <p className="text-indigo-300">
                        <span className="text-zinc-500">Activated By:</span>{" "}
                        {qr.activatedByName
                          ? `${qr.activatedByName}${
                              qr.activatedByEmail
                                ? ` (${qr.activatedByEmail})`
                                : ""
                            }${
                              qr.activatedByRole
                                ? ` · ${qr.activatedByRole}`
                                : ""
                            }`
                          : "—"}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : isAuthorized && activeView === "users" ? (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-white">
                Unauthorized Users
              </h2>
              <span className="text-xs text-zinc-400">
                {unauthorizedUsers.length} user(s)
              </span>
            </div>

            {unauthorizedUsers.length === 0 ? (
              <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-8 text-center text-sm text-zinc-400">
                No unauthorized users registered yet. Click{" "}
                <Link
                  href="/unauthorized-signup"
                  className="text-amber-400 underline"
                >
                  Unauthorized Sign Up
                </Link>{" "}
                to add one.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-zinc-800 bg-zinc-900/70">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-zinc-800 text-xs uppercase tracking-wider text-zinc-400 bg-zinc-950/60">
                    <tr>
                      <th className="px-4 py-3">Name</th>
                      <th className="px-4 py-3">Email</th>
                      <th className="px-4 py-3">Mobile</th>
                      <th className="px-4 py-3">Location</th>
                      <th className="px-4 py-3">Assigned QRs</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/80">
                    {unauthorizedUsers.map((u) => {
                      const count = qrcodes.filter(
                        (q) => q.assignedTo === u.id
                      ).length;
                      return (
                        <tr key={u.id} className="hover:bg-zinc-800/40">
                          <td className="px-4 py-3 font-medium text-white">
                            {u.name}
                          </td>
                          <td className="px-4 py-3 text-xs text-zinc-300">
                            {u.email || "—"}
                          </td>
                          <td className="px-4 py-3 text-xs text-zinc-300">
                            {u.mobile || "—"}
                          </td>
                          <td className="px-4 py-3 text-xs text-zinc-300">
                            {u.location || "—"}
                          </td>
                          <td className="px-4 py-3 text-xs">
                            <span className="px-2.5 py-0.5 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                              {count}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : qrcodes.length === 0 ? (
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-10 text-center text-sm text-zinc-400">
            {isAuthorized
              ? 'No QR codes yet. Click "+ Add QR Code" to generate QR codes.'
              : "No QR codes have been assigned to your account yet."}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {qrcodes.map((qr) => {
              const scanUrl = `${cleanBase}/q/${qr.code}`;
              const isEditing = editingCode === qr.code;
              const isActive = Boolean(qr.targetUrl);
              const isSelected = selectedCodes.includes(qr.code);

              return (
                <div
                  key={qr.code}
                  className={`rounded-2xl border p-5 flex flex-col justify-between gap-4 shadow-lg transition ${
                    isSelected
                      ? "border-indigo-500 bg-zinc-900/90"
                      : "border-zinc-800 bg-zinc-900/70"
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-4">
                      <div className="flex items-start gap-2.5">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelectCode(qr.code)}
                          aria-label={`Select ${qr.label}`}
                          className="mt-1 h-4 w-4 rounded border-zinc-600 bg-zinc-950 accent-indigo-500 cursor-pointer"
                        />
                        <div>
                          <h2 className="text-base font-semibold text-white">
                            {qr.name || qr.label}
                          </h2>
                          <p className="text-xs font-mono text-zinc-400 mt-0.5">
                            /q/{qr.code}
                          </p>
                          {isAuthorized && (
                            <p className="text-[11px] text-indigo-300 mt-1">
                              {qr.assignedTo
                                ? `Assigned to: ${qr.assignedToName}${
                                    qr.assignedToEmail
                                      ? ` (${qr.assignedToEmail})`
                                      : ""
                                  }`
                                : "Unassigned"}
                            </p>
                          )}
                        </div>
                      </div>
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium shrink-0 ${
                          isActive
                            ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                            : "bg-amber-500/10 text-amber-300 border border-amber-500/30"
                        }`}
                      >
                        {isActive ? "Active" : "Unlinked"}
                      </span>
                    </div>

                    <div className="flex justify-center my-3">
                      <QrImage url={scanUrl} label={qr.label} />
                    </div>

                    <div className="flex items-center justify-between text-xs text-zinc-400 mt-3 px-1">
                      <span>Scans: {qr.scans ?? 0}</span>
                      <div className="flex items-center gap-3">
                        <a
                          href={`/q/${qr.code}`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-zinc-300 hover:text-white underline underline-offset-2"
                        >
                          Test Scan
                        </a>
                        <button
                          onClick={() => handleDownload(qr)}
                          className="text-emerald-400 hover:text-emerald-300 font-medium cursor-pointer"
                        >
                          Download PNG
                        </button>
                      </div>
                    </div>
                  </div>

                  {isEditing ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        saveEdit(qr.code);
                      }}
                      className="border-t border-zinc-800 pt-4 space-y-3"
                    >
                      <div>
                        <label className="block text-xs font-medium text-zinc-400 mb-1">
                          Name
                        </label>
                        <input
                          type="text"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-sm text-white focus:outline-none focus:border-emerald-500"
                          placeholder="QR Code Name"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-zinc-400 mb-1">
                          Destination Link
                        </label>
                        <input
                          type="text"
                          value={editTargetUrl}
                          onChange={(e) => setEditTargetUrl(e.target.value)}
                          autoFocus
                          className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-sm text-white focus:outline-none focus:border-emerald-500"
                          placeholder="https://g.page/r/... or any link"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-xs font-medium text-zinc-400 mb-1">
                            Phone Number
                          </label>
                          <input
                            type="tel"
                            value={editPhoneNumber}
                            onChange={(e) => setEditPhoneNumber(e.target.value)}
                            className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-sm text-white focus:outline-none focus:border-emerald-500"
                            placeholder="9876543210"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-zinc-400 mb-1">
                            Payment
                          </label>
                          <input
                            type="text"
                            value={editPayment}
                            onChange={(e) => setEditPayment(e.target.value)}
                            className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-sm text-white focus:outline-none focus:border-emerald-500"
                            placeholder="Paid / Amount / UPI"
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="submit"
                          disabled={savingCode === qr.code}
                          className="flex-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-xs font-semibold text-white transition cursor-pointer"
                        >
                          {savingCode === qr.code ? "Saving..." : "Save Link"}
                        </button>
                        {isActive && (
                          <button
                            type="button"
                            disabled={savingCode === qr.code}
                            onClick={() => saveEdit(qr.code, "")}
                            className="px-3 py-1.5 rounded-lg bg-amber-600/20 hover:bg-amber-600/30 border border-amber-500/30 text-xs font-medium text-amber-300 transition cursor-pointer"
                          >
                            Clear
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={cancelEditing}
                          className="px-3 py-1.5 rounded-lg border border-zinc-700 hover:bg-zinc-800 text-xs font-medium text-zinc-300 transition cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div className="border-t border-zinc-800 pt-4 flex flex-col gap-3">
                      <div className="rounded-lg bg-zinc-950/80 border border-zinc-800/80 px-3 py-2">
                        <p className="text-[11px] uppercase tracking-wider text-zinc-500 font-semibold">
                          Destination
                        </p>
                        {isActive ? (
                          <a
                            href={qr.targetUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="text-xs text-emerald-400 hover:underline break-all line-clamp-2 mt-0.5 block"
                          >
                            {qr.targetUrl}
                          </a>
                        ) : (
                          <p className="text-xs text-zinc-500 mt-0.5 italic">
                            Not set — scanning does nothing
                          </p>
                        )}
                        {(qr.phoneNumber || qr.payment) && (
                          <div className="mt-2 pt-2 border-t border-zinc-800/80 flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-300">
                            {qr.phoneNumber && (
                              <span>Phone: {qr.phoneNumber}</span>
                            )}
                            {qr.payment && (
                              <span>Payment: {qr.payment}</span>
                            )}
                          </div>
                        )}
                      </div>

                      <button
                        onClick={() => startEditing(qr)}
                        className="w-full py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-sm font-medium text-white transition cursor-pointer"
                      >
                        Edit
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
