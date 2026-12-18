import crypto from "node:crypto";
import { getQrCollection } from "./mongodb";

export function normalizeTargetUrl(rawUrl) {
  const trimmed = (rawUrl || "").trim();
  if (!trimmed) {
    return "";
  }

  const withProtocol = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;

  const parsed = new URL(withProtocol);
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Only http and https URLs are supported.");
  }

  return parsed.toString();
}

export function generateShortCode() {
  return crypto.randomBytes(4).toString("hex");
}

export async function ensureDefaultFiveQrCodes() {
  const collection = await getQrCollection();
  const count = await collection.countDocuments();

  if (count === 0) {
    const now = new Date();
    const initialDocs = Array.from({ length: 5 }, (_, index) => {
      const itemTime = new Date(now.getTime() + index);
      return {
        code: `qr-${index + 1}`,
        name: `QR Code #${index + 1}`,
        label: `QR Code #${index + 1}`,
        targetUrl: "",
        phoneNumber: "",
        payment: "",
        scans: 0,
        createdAt: itemTime,
        updatedAt: itemTime,
      };
    });

    await collection.insertMany(initialDocs);
  }

  return collection.find({}).sort({ createdAt: 1, _id: 1 }).toArray();
}
