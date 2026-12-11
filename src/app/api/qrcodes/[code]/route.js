import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getQrCollection } from "@/lib/mongodb";
import { normalizeTargetUrl } from "@/lib/qrcodes";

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

export async function PATCH(request, { params }) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { code } = await params;
    const body = await request.json();

    const updates = { updatedAt: new Date() };

    if (Object.prototype.hasOwnProperty.call(body, "targetUrl")) {
      const normalized = normalizeTargetUrl(body.targetUrl);
      updates.targetUrl = normalized;
      if (normalized) {
        updates.activatedBy = session.id || "";
        updates.activatedByName = session.name || "";
        updates.activatedByEmail = session.email || "";
        updates.activatedByRole = session.role || "";
        updates.activatedAt = new Date();
      } else {
        updates.activatedBy = "";
        updates.activatedByName = "";
        updates.activatedByEmail = "";
        updates.activatedByRole = "";
        updates.activatedAt = null;
      }
    }

    const rawName =
      typeof body.name === "string"
        ? body.name
        : typeof body.label === "string"
          ? body.label
          : null;

    if (rawName !== null) {
      const trimmedName = rawName.trim();
      if (trimmedName) {
        updates.name = trimmedName;
        updates.label = trimmedName;
      }
    }

    if (typeof body.phoneNumber === "string") {
      updates.phoneNumber = body.phoneNumber.trim();
    }

    if (typeof body.payment === "string") {
      updates.payment = body.payment.trim();
    }

    const collection = await getQrCollection();
    const filter =
      session.role === "authorized"
        ? { code }
        : { code, assignedTo: session.id };

    const result = await collection.findOneAndUpdate(
      filter,
      { $set: updates },
      { returnDocument: "after" }
    );

    if (!result) {
      return NextResponse.json(
        { error: "QR code not found." },
        { status: 404 }
      );
    }

    return NextResponse.json({ qrcode: serialize(result) });
  } catch (error) {
    console.error("PATCH /api/qrcodes/[code] error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to update QR code." },
      { status: 400 }
    );
  }
}

export async function DELETE(_request, { params }) {
  try {
    const session = await getSession();
    if (!session || session.role !== "authorized") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const { code } = await params;
    const collection = await getQrCollection();
    const result = await collection.deleteOne({ code });

    if (result.deletedCount === 0) {
      return NextResponse.json(
        { error: "QR code not found." },
        { status: 404 }
      );
    }

    return NextResponse.json({ deleted: true });
  } catch (error) {
    console.error("DELETE /api/qrcodes/[code] error:", error);
    return NextResponse.json(
      { error: "Failed to delete QR code." },
      { status: 500 }
    );
  }
}
