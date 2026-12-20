import { NextResponse } from "next/server";
import { BUCKET_FOTO as BUCKET, izinAdmin, izinAdminPengawas } from "@/lib/akun-sesi";
import { supabaseAdmin } from "@/lib/supabase-admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/*
 * Rekap Produktivitas Mikro: raportmu/rekap-bulanan/<bulan yang dinilai>.<waktu>.json.
 * Satu rekap tiap bulan dan disimpan seterusnya.
 */
const FOLDER = "raportmu/rekap-bulanan";
const FOLDER_LAMA = "raportmu/rekap"; // dulu dinamai menurut bulan unggah, bukan bulan yang dinilai
const gagal = (error, status = 400) => NextResponse.json({ success: false, error }, { status });
const angka = (o) => ["bakiDebet", "lancar", "npl", "booking"].every((k) => Number.isFinite(o?.[k]));
const bulanSah = (b) => /^\d{4}-(0[1-9]|1[0-2])$/.test(b || "");
const kotak = () => supabaseAdmin.storage.from(BUCKET);

// { "2026-11": ["2026-11.<waktu>.json", ...] }, yang terbaru di depan
async function daftarBerkas() {
  const { data, error } = await kotak().list(FOLDER, { limit: 1000, sortBy: { column: "name", order: "desc" } });
  if (error) throw error;
  const hasil = {};
  (data || []).forEach(({ name }) => {
    if (bulanSah(name.slice(0, 7)) && name.endsWith(".json")) (hasil[name.slice(0, 7)] ??= []).push(name);
  });
  return hasil;
}

// rekap dari aturan lama dipindah sekali ke bulan yang dinilai (dari tanggal datanya)
async function pindahkanLama() {
  const { data, error } = await kotak().list(FOLDER_LAMA, { limit: 100 });
  if (error) throw error;
  for (const { name } of (data || []).filter((f) => f.name.endsWith(".json"))) {
    const unduh = await kotak().download(`${FOLDER_LAMA}/${name}`);
    if (unduh.error) throw unduh.error;
    const isi = JSON.parse(await unduh.data.text());
    const bulan = String(isi.posisi).slice(0, 7);
    if (!bulanSah(bulan)) continue;
    const simpan = await kotak().upload(`${FOLDER}/${bulan}.${name.split(".")[1]}.json`, Buffer.from(JSON.stringify({ ...isi, bulan })), {
      contentType: "application/json",
      upsert: true,
    });
    if (simpan.error) throw simpan.error;
    await kotak().remove([`${FOLDER_LAMA}/${name}`]);
  }
}

// ?bulan=2026-11, atau tanpa bulan untuk rekap terbaru. Pengawas hanya menerima unitnya sendiri.
export async function GET(request) {
  try {
    const { tolak, kodeUnit } = await izinAdminPengawas(request);
    if (tolak) return tolak;
    await pindahkanLama().catch((err) => console.error("Pindah rekap lama:", err));
    const berkas = await daftarBerkas();
    const tersedia = Object.keys(berkas).sort();
    const bulan = request.nextUrl.searchParams.get("bulan") || tersedia.at(-1) || "";
    let rekap = null;
    if (berkas[bulan]) {
      const { data, error } = await kotak().download(`${FOLDER}/${berkas[bulan][0]}`);
      if (error) throw error;
      rekap = JSON.parse(await data.text());
      if (kodeUnit) rekap = { ...rekap, unit: rekap.unit.filter((u) => u.kode === kodeUnit) };
    }
    return NextResponse.json({ success: true, tersedia, rekap }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("Rekap GET:", err);
    return gagal("Rekap gagal dimuat.", 500);
  }
}

// simpan rekap satu bulan, menggantikan unggahan sebelumnya untuk bulan yang sama
export async function PUT(request) {
  try {
    const tolak = await izinAdmin(request);
    if (tolak) return tolak;
    const isi = await request.json().catch(() => null);
    if (
      !bulanSah(isi?.bulan) ||
      !String(isi.posisi || "").startsWith(isi.bulan) ||
      !Array.isArray(isi.unit) ||
      !isi.unit.length ||
      !isi.unit.every((u) => angka(u) && Array.isArray(u.sgp) && u.sgp.length <= 50 && u.sgp.every(angka))
    ) {
      return gagal("Isi rekap tidak sesuai.");
    }
    const rekap = { ...isi, waktu: new Date().toISOString() };
    const teks = JSON.stringify(rekap);
    if (teks.length > 100_000) return gagal("Isi rekap terlalu besar.", 413);

    // nama berkas selalu baru, supaya salinan lama tidak pernah terbaca
    const nama = `${isi.bulan}.${Date.now()}.json`;
    const { error } = await kotak().upload(`${FOLDER}/${nama}`, Buffer.from(teks), { contentType: "application/json" });
    if (error) throw error;
    const berkas = await daftarBerkas();
    const lama = berkas[isi.bulan].filter((n) => n !== nama);
    if (lama.length) await kotak().remove(lama.map((n) => `${FOLDER}/${n}`));
    return NextResponse.json({ success: true, tersedia: Object.keys(berkas).sort(), rekap });
  } catch (err) {
    console.error("Rekap PUT:", err);
    return gagal("Rekap gagal disimpan.", 500);
  }
}
