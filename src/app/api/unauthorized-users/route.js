import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getUnauthorizedUsersCollection } from "@/lib/mongodb";

export async function GET() {
  try {
    const session = await getSession();
    if (!session || session.role !== "authorized") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const collection = await getUnauthorizedUsersCollection();
    const docs = await collection
      .find({}, { projection: { passwordHash: 0 } })
      .sort({ createdAt: -1 })
      .toArray();

    const users = docs.map((doc) => ({
      id: doc._id.toString(),
      name: doc.name || "Unnamed",
      email: doc.email || "",
      mobile: doc.mobile || "",
      location: doc.location || "",
    }));

    return NextResponse.json(
      { users },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("GET /api/unauthorized-users error:", error);
    return NextResponse.json(
      { error: "Failed to load unauthorized users." },
      { status: 500 }
    );
  }
}
