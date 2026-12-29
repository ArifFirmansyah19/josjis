import { NextResponse } from "next/server";
import { wajibAdmin } from "@/lib/sandi-admin";
import { buatTemplate, PAKET } from "@/lib/data-cadangan";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Template Excel kosong untuk satu jenis data (daftar pilihan unit/MKS/notaris ikut terisi). */
export async function GET(request) {
  const { tolak } = await wajibAdmin(request);
  if (tolak) return tolak;
  const paket = request.nextUrl.searchParams.get("paket");
  if (!paket) return NextResponse.json({ success: true, paket: PAKET });
  try {
    const { buffer, namaFile } = await buatTemplate(paket);
    return new NextResponse(buffer, {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(namaFile)}`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    return NextResponse.json({ success: false, error: err.message }, { status: 400 });
  }
}
