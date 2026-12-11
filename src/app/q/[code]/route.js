import { NextResponse } from "next/server";
import { getQrCollection } from "@/lib/mongodb";

const NO_CACHE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
  Pragma: "no-cache",
  Expires: "0",
};

function emptyQrHtml(code) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>QR Code Inactive</title>
  <style>
    body {
      margin: 0;
      min-height: 100vh;
      display: grid;
      place-items: center;
      background: #09090b;
      color: #e4e4e7;
      font-family: system-ui, -apple-system, sans-serif;
      padding: 24px;
      text-align: center;
    }
    .card {
      max-width: 400px;
      padding: 32px;
      border-radius: 16px;
      background: #18181b;
      border: 1px solid #27272a;
    }
    .badge {
      display: inline-block;
      padding: 4px 10px;
      border-radius: 9999px;
      font-size: 12px;
      font-weight: 600;
      background: #27272a;
      color: #a1a1aa;
      margin-bottom: 14px;
    }
    h1 {
      margin: 0 0 8px;
      font-size: 20px;
      font-weight: 600;
    }
    p {
      margin: 0;
      font-size: 14px;
      color: #a1a1aa;
      line-height: 1.5;
    }
    code {
      color: #f4f4f5;
      background: #27272a;
      padding: 2px 6px;
      border-radius: 6px;
    }
  </style>
</head>
<body>
  <div class="card">
    <div class="badge">Unlinked QR Code</div>
    <h1>Nothing linked yet</h1>
    <p>QR code <code>${code.replace(/[<>&"']/g, "")}</code> has no destination link configured. Edit it in the dashboard to activate it.</p>
  </div>
</body>
</html>`;
}

export async function GET(_request, { params }) {
  try {
    const { code } = await params;
    const collection = await getQrCollection();
    const doc = await collection.findOne({ code });

    if (!doc || !doc.targetUrl) {
      return new NextResponse(emptyQrHtml(code), {
        status: 200,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          ...NO_CACHE_HEADERS,
        },
      });
    }

    await collection.updateOne(
      { code },
      { $inc: { scans: 1 }, $set: { lastScannedAt: new Date() } }
    );

    const response = NextResponse.redirect(doc.targetUrl, 307);
    Object.entries(NO_CACHE_HEADERS).forEach(([key, value]) => {
      response.headers.set(key, value);
    });
    return response;
  } catch (error) {
    console.error("GET /q/[code] error:", error);
    return new NextResponse("Service temporarily unavailable", {
      status: 500,
      headers: NO_CACHE_HEADERS,
    });
  }
}
