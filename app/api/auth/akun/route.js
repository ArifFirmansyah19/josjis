import { NextResponse } from "next/server";
import { ambilAkunSesi, berkasFoto, BUCKET_FOTO, FOLDER_FOTO } from "@/lib/akun-sesi";
import { supabaseAdmin } from "@/lib/supabase-admin";

export const runtime = "nodejs";

/** Data akun yang sedang login untuk bar atas dan Pengaturan akun. */
export async function GET() {
  const profil = await ambilAkunSesi();
  if (!profil) return NextResponse.json({ error: "Sesi tidak valid." }, { status: 401 });

  const nama = berkasFoto(profil.user_id);
  const [{ data: pengguna }, { data: daftar }] = await Promise.all([
    supabaseAdmin.from("pengguna").select("username, pegawai:pegawai_id(nama)").eq("auth_user_id", profil.user_id).maybeSingle(),
    supabaseAdmin.storage.from(BUCKET_FOTO).list(FOLDER_FOTO, { search: nama }),
  ]);
  const foto = (daftar || []).find((f) => f.name === nama);

  return NextResponse.json(
    {
      nama: pengguna?.pegawai?.nama || pengguna?.username || "",
      username: pengguna?.username || "",
      email: profil.email_utama || "",
      role: profil.role,
      foto: foto ? `/api/auth/foto?v=${Date.parse(foto.updated_at) || 1}` : "",
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
