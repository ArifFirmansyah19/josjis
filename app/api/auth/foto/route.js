import { NextResponse } from "next/server";
import { ambilAkunSesi, berkasFoto, BUCKET_FOTO, FOLDER_FOTO } from "@/lib/akun-sesi";
import { supabaseAdmin } from "@/lib/supabase-admin";

export const runtime = "nodejs";

// foto sudah diperkecil di browser; batas ini hanya pengaman
const MAKS = 300 * 1024;

const gagal = (error, status) => NextResponse.json({ success: false, error }, { status });

function beda(request) {
  const origin = request.headers.get("origin");
  return Boolean(origin && origin !== request.nextUrl.origin);
}

const jalur = (userId) => `${FOLDER_FOTO}/${berkasFoto(userId)}`;

// Setiap orang hanya bisa membuka, mengganti, dan menghapus fotonya sendiri.
export async function GET() {
  const profil = await ambilAkunSesi();
  if (!profil) return gagal("Sesi tidak valid.", 401);
  const { data, error } = await supabaseAdmin.storage.from(BUCKET_FOTO).download(jalur(profil.user_id));
  if (error || !data) return gagal("Foto belum ada.", 404);
  return new NextResponse(data, {
    headers: {
      "Content-Type": "image/jpeg",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=86400",
    },
  });
}

export async function POST(request) {
  if (beda(request)) return gagal("Permintaan tidak diizinkan.", 403);
  const profil = await ambilAkunSesi();
  if (!profil) return gagal("Sesi login tidak valid. Silakan login kembali.", 401);
  if (Number(request.headers.get("content-length")) > MAKS) return gagal("Ukuran foto terlalu besar.", 413);

  const isi = new Uint8Array(await request.arrayBuffer());
  if (!isi.length || isi.length > MAKS) return gagal("Ukuran foto terlalu besar.", 413);
  if (isi[0] !== 0xff || isi[1] !== 0xd8 || isi[2] !== 0xff) return gagal("Berkas bukan foto yang didukung.", 400);

  const { error } = await supabaseAdmin.storage
    .from(BUCKET_FOTO)
    .upload(jalur(profil.user_id), isi, { contentType: "image/jpeg", cacheControl: "0", upsert: true });
  if (error) {
    console.error("Unggah foto profil:", error.message);
    return gagal("Foto gagal disimpan. Coba lagi.", 500);
  }
  return NextResponse.json({ success: true, foto: `/api/auth/foto?v=${Date.now()}` });
}

export async function DELETE(request) {
  if (beda(request)) return gagal("Permintaan tidak diizinkan.", 403);
  const profil = await ambilAkunSesi();
  if (!profil) return gagal("Sesi login tidak valid. Silakan login kembali.", 401);
  const { error } = await supabaseAdmin.storage.from(BUCKET_FOTO).remove([jalur(profil.user_id)]);
  if (error) return gagal("Foto gagal dihapus. Coba lagi.", 500);
  return NextResponse.json({ success: true });
}
