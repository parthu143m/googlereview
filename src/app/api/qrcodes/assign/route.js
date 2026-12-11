import { ObjectId } from "mongodb";
import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import {
  getQrCollection,
  getUnauthorizedUsersCollection,
} from "@/lib/mongodb";

export async function POST(request) {
  try {
    const session = await getSession();
    if (!session || session.role !== "authorized") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await request.json().catch(() => ({}));
    const codes = Array.isArray(body.codes)
      ? body.codes.filter((c) => typeof c === "string" && c.trim())
      : [];
    const userId = typeof body.userId === "string" ? body.userId.trim() : "";

    if (codes.length === 0) {
      return NextResponse.json(
        { error: "Please select at least one QR code." },
        { status: 400 }
      );
    }

    const qrCollection = await getQrCollection();

    if (!userId) {
      await qrCollection.updateMany(
        { code: { $in: codes } },
        {
          $set: {
            assignedTo: "",
            assignedToName: "",
            assignedToEmail: "",
            updatedAt: new Date(),
          },
        }
      );

      return NextResponse.json({
        assignedTo: "",
        assignedToName: "",
        assignedToEmail: "",
        codes,
      });
    }

    if (!ObjectId.isValid(userId)) {
      return NextResponse.json(
        { error: "Invalid unauthorized user ID." },
        { status: 400 }
      );
    }

    const unauthCollection = await getUnauthorizedUsersCollection();
    const targetUser = await unauthCollection.findOne(
      { _id: new ObjectId(userId) },
      { projection: { passwordHash: 0 } }
    );

    if (!targetUser) {
      return NextResponse.json(
        { error: "Unauthorized user not found." },
        { status: 404 }
      );
    }

    const assignedToName = targetUser.name || "Unnamed";
    const assignedToEmail = targetUser.email || "";

    await qrCollection.updateMany(
      { code: { $in: codes } },
      {
        $set: {
          assignedTo: userId,
          assignedToName,
          assignedToEmail,
          updatedAt: new Date(),
        },
      }
    );

    return NextResponse.json({
      assignedTo: userId,
      assignedToName,
      assignedToEmail,
      codes,
    });
  } catch (error) {
    console.error("POST /api/qrcodes/assign error:", error);
    return NextResponse.json(
      { error: "Failed to assign QR codes." },
      { status: 500 }
    );
  }
}
