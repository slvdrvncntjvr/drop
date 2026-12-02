import { NextResponse } from "next/server";

// Block any legacy uploads still present in public/uploads.
export function proxy() {
  return new NextResponse(null, { status: 404 });
}

export const config = { matcher: "/uploads/:path*" };
