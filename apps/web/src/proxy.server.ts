import { NextResponse } from "next/server";

export function proxy(request: Request) {
  const password = process.env.SITE_PASSWORD;
  if (!password) return new NextResponse("SITE_PASSWORD is not set", { status: 503 });
  const expected = `Basic ${Buffer.from(`cad-ai:${password}`).toString("base64")}`;
  if (request.headers.get("Authorization") === expected) return NextResponse.next();
  return new NextResponse("Sign in to open this site", {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="cad-ai"' },
  });
}
