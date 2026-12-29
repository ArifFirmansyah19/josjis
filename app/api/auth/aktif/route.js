import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { ambilAkunSesi } from "@/lib/akun-sesi";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { bacaPerangkat } from "@/lib/perangkat-info";

export const runtime = "nodejs";

/**
 * Detak aktif: dipanggil browser pengguna tiap menit selama aplikasi terbuka.
 * Mencatat kapan terakhir aktif dan perangkat yang dipakai, untuk halaman Pengguna.
 */
export async function POST(request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== request.nextUrl.origin) {
    return NextResponse.json({ ok: false }, { status: 403 });
  }

  const akun = await ambilAkunSesi();
  if (!akun) return NextResponse.json({ ok: false }, { status: 401 });

  let body = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }
  const kunci = typeof body.kunci === "string" ? body.kunci.slice(0, 100) : "";

  const { data: pengguna } = await supabaseAdmin
    .from("pengguna")
    .select("id")
    .eq("auth_user_id", akun.user_id)
    .maybeSingle();
  if (!pengguna) return NextResponse.json({ ok: true });

  const kini = new Date().toISOString();
  const ip = (request.headers.get("x-forwarded-for") || request.headers.get("x-real-ip") || "").split(",")[0].trim() || null;

  await supabaseAdmin.from("pengguna").update({ last_seen_at: kini }).eq("id", pengguna.id);

  if (/^[a-z0-9-]{16,100}$/i.test(kunci)) {
    const info = bacaPerangkat(request.headers.get("user-agent") || "", {
      model: typeof body.model === "string" ? body.model.slice(0, 60) : "",
      platformVersion: typeof body.versi === "string" ? body.versi.slice(0, 20) : "",
    });
    const hash = createHash("sha256").update(`${pengguna.id}:${kunci}`).digest("hex");

    const { error } = await supabaseAdmin.from("perangkat").upsert(
      {
        pengguna_id: pengguna.id,
        device_key_hash: hash,
        ...info,
        aktif: true,
        last_seen_at: kini,
        last_ip: ip,
        revoked_at: null,
        revoked_reason: null,
        updated_at: kini,
      },
      { onConflict: "device_key_hash" },
    );
    if (error) console.error("Gagal mencatat perangkat:", error.message);
  }

  return NextResponse.json({ ok: true });
}
