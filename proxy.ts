import { NextResponse, type NextRequest } from "next/server";

/**
 * Menandai alamat halaman yang diminta supaya pemeriksaan akses di server
 * bisa mencatat halaman mana yang dicoba dibuka (untuk Audit Log keamanan).
 */
export function proxy(request: NextRequest) {
  const headers = new Headers(request.headers);
  headers.set("x-josjis-path", request.nextUrl.pathname);
  return NextResponse.next({ request: { headers } });
}

export const config = {
  matcher: ["/admin/:path*", "/mks/:path*", "/pengawas/:path*"],
};
