import { NextResponse } from "next/server";
import { getSession, hashPassword } from "@/lib/auth";
import { getUnauthorizedUsersCollection } from "@/lib/mongodb";

export async function POST(request) {
  try {
    const session = await getSession();
    if (!session || session.role !== "authorized") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await request.json().catch(() => ({}));
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const age = Number(body.age);
    const email =
      typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    const mobile = typeof body.mobile === "string" ? body.mobile.trim() : "";
    const location =
      typeof body.location === "string" ? body.location.trim() : "";

    if (!name || !body.age || !email || !password || !mobile || !location) {
      return NextResponse.json(
        {
          error:
            "Name, age, email, password, mobile number, and location are all required.",
        },
        { status: 400 }
      );
    }

    if (!Number.isFinite(age) || age < 1 || age > 120) {
      return NextResponse.json(
        { error: "Please enter a valid age." },
        { status: 400 }
      );
    }

    if (password.length < 4) {
      return NextResponse.json(
        { error: "Password must be at least 4 characters." },
        { status: 400 }
      );
    }

    const collection = await getUnauthorizedUsersCollection();
    const doc = {
      name,
      age,
      email,
      passwordHash: hashPassword(password),
      mobile,
      location,
      role: "unauthorized",
      registeredBy: session.email || session.name || "user",
      createdAt: new Date(),
    };

    const result = await collection.insertOne(doc);

    return NextResponse.json(
      {
        user: {
          id: result.insertedId.toString(),
          name: doc.name,
          age: doc.age,
          email: doc.email,
          mobile: doc.mobile,
          location: doc.location,
          role: doc.role,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/auth/unauthorized-signup error:", error);
    return NextResponse.json(
      { error: "Failed to register unauthorized user." },
      { status: 500 }
    );
  }
}
