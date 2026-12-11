import { NextResponse } from "next/server";
import {
  getAuthorizedUsersCollection,
  getUnauthorizedUsersCollection,
} from "@/lib/mongodb";
import {
  createSessionToken,
  sessionCookieOptions,
  verifyPassword,
} from "@/lib/auth";

export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}));
    const rawIdentifier =
      typeof body.email === "string" ? body.email.trim() : "";
    const email = rawIdentifier.toLowerCase();
    const password = typeof body.password === "string" ? body.password : "";

    if (!email || !password) {
      return NextResponse.json(
        { error: "Email/username and password are required." },
        { status: 400 }
      );
    }

    const escaped = rawIdentifier.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const query = {
      $or: [
        { email },
        { name: { $regex: `^${escaped}$`, $options: "i" } },
        { username: email },
      ],
    };

    // 1. Check authorized_users first
    const authorizedCollection = await getAuthorizedUsersCollection();
    const authUser = await authorizedCollection.findOne(query);

    if (authUser) {
      if (!verifyPassword(password, authUser.passwordHash)) {
        return NextResponse.json(
          { error: "Invalid email or password." },
          { status: 401 }
        );
      }

      await authorizedCollection.updateOne(
        { _id: authUser._id },
        { $set: { lastLoginAt: new Date() } }
      );

      const user = {
        id: authUser._id.toString(),
        name: authUser.name,
        email: authUser.email,
        role: "authorized",
      };

      const token = createSessionToken(user);
      const response = NextResponse.json({ user });
      response.cookies.set({
        ...sessionCookieOptions(request),
        value: token,
      });
      return response;
    }

    // 2. Otherwise check unauthorized_users
    const unauthorizedCollection = await getUnauthorizedUsersCollection();
    const unauthUser = await unauthorizedCollection.findOne(query);

    if (unauthUser && verifyPassword(password, unauthUser.passwordHash)) {
      await unauthorizedCollection.updateOne(
        { _id: unauthUser._id },
        { $set: { lastLoginAt: new Date() } }
      );

      const user = {
        id: unauthUser._id.toString(),
        name: unauthUser.name,
        email: unauthUser.email,
        role: "unauthorized",
      };

      const token = createSessionToken(user);
      const response = NextResponse.json({ user });
      response.cookies.set({
        ...sessionCookieOptions(request),
        value: token,
      });
      return response;
    }

    return NextResponse.json(
      { error: "Invalid email or password." },
      { status: 401 }
    );
  } catch (error) {
    console.error("POST /api/auth/login error:", error);
    return NextResponse.json(
      { error: "Login failed. Please try again." },
      { status: 500 }
    );
  }
}
