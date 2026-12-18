import os from "node:os";
import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getQrCollection } from "@/lib/mongodb";
import { generateShortCode, normalizeTargetUrl } from "@/lib/qrcodes";

function getLanIp() {
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name] || []) {
      if (iface.family === "IPv4" && !iface.internal) {
        return iface.address;
      }
    }
  }
  return null;
}

function serialize(doc) {
  const name = doc.name || doc.label || doc.code;
  return {
    id: doc._id.toString(),
    code: doc.code,
    name,
    label: name,
    targetUrl: doc.targetUrl || "",
    phoneNumber: doc.phoneNumber || "",
    payment: doc.payment || "",
    scans: doc.scans || 0,
    assignedTo: doc.assignedTo || "",
    assignedToName: doc.assignedToName || "",
    assignedToEmail: doc.assignedToEmail || "",
    activatedByName: doc.activatedByName || "",
    activatedByEmail: doc.activatedByEmail || "",
    activatedByRole: doc.activatedByRole || "",
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export async function GET() {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const collection = await getQrCollection();
    const filter =
      session.role === "authorized" ? {} : { assignedTo: session.id };
    const docs = await collection
      .find(filter)
      .sort({ createdAt: 1, _id: 1 })
      .toArray();

    return NextResponse.json(
      { qrcodes: docs.map(serialize), lanIp: getLanIp() },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("GET /api/qrcodes error:", error);
    return NextResponse.json(
      { error: "Failed to load QR codes from MongoDB." },
      { status: 500 }
    );
  }
}

export async function POST(request) {
  try {
    const session = await getSession();
    if (!session || session.role !== "authorized") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const body = await request.json().catch(() => ({}));
    const count = Math.min(Math.max(Number(body.count) || 1, 1), 100);
    const labelPrefix =
      typeof body.label === "string" && body.label.trim()
        ? body.label.trim()
        : "QR Code";
    const targetUrl = normalizeTargetUrl(body.targetUrl || "");

    const collection = await getQrCollection();
    const existingCount = await collection.countDocuments();
    const now = new Date();

    const newDocs = Array.from({ length: count }, (_, idx) => {
      const qrName =
        count === 1 && body.label
          ? labelPrefix
          : `${labelPrefix} #${existingCount + idx + 1}`;
      const itemTime = new Date(now.getTime() + idx);
      return {
        code: `qr-${generateShortCode()}`,
        name: qrName,
        label: qrName,
        targetUrl,
        phoneNumber: "",
        payment: "",
        scans: 0,
        createdAt: itemTime,
        updatedAt: itemTime,
      };
    });

    await collection.insertMany(newDocs);

    return NextResponse.json(
      { qrcodes: newDocs.map(serialize) },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/qrcodes error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to create QR code." },
      { status: 400 }
    );
  }
}
