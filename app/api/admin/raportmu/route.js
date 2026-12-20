import { NextResponse } from "next/server";
import { gunzipSync } from "node:zlib";
import { BUCKET_FOTO as BUCKET, izinAdmin } from "@/lib/akun-sesi";
import { supabaseAdmin } from "@/lib/supabase-admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/*
 * Data RaportMU terakhir (hanya JKK 1 dan JKK 2), disimpan di bucket privat:
 *   raportmu/data/<id>.json.gz          isi file, satu saja yang disimpan
 *   raportmu/proses/<id>.<jenis>.json   tanda bahwa file itu sudah diproses
 * <id> dihitung dari isi file, jadi file yang sama tetap dianggap sudah diproses.
 */
const FOLDER = "raportmu/data";
const TANDA = "raportmu/proses";
const JENIS = ["kol", "ec"];
const MAKS = 4 * 1024 * 1024;

const gagal = (error, status = 400) => NextResponse.json({ success: false, error }, { status });
const idSah = (id) => /^[a-f0-9]{32}$/.test(id || "");
const kotak = () => supabaseAdmin.storage.from(BUCKET);

const bukaIsi = (isi) => JSON.parse(gunzipSync(isi, { maxOutputLength: 40 * 1024 * 1024 }).toString("utf8"));

async function daftar(folder, opsi) {
  const { data, error } = await kotak().list(folder, opsi);
  if (error) throw error;
  return (data || []).filter((f) => f.name.includes("."));
}

async function terkini() {
  const [berkas] = await daftar(FOLDER, { limit: 5, sortBy: { column: "updated_at", order: "desc" } });
  if (!berkas) return null;
  const id = berkas.name.split(".")[0];
  const tanda = await daftar(TANDA, { search: id });
  return {
    id,
    waktu: berkas.updated_at,
    proses: Object.fromEntries(tanda.map((f) => [f.name.split(".")[1], f.created_at])),
  };
}

/*
 * Seluruh kolom pinjaman JKK 1 dan JKK 2 ke tabel raportmu_aktif, untuk Pantau Pinjaman dan
 * sinkron Data PK. Database menolak sendiri bila tanggal datanya lebih lama dari yang tersimpan.
 * Gagal di sini tidak menggagalkan unggahan: Kol > 1, Easy Call, dan lainnya tetap jalan.
 */
async function simpanAktif(id, data) {
  try {
    const { data: hasil, error } = await supabaseAdmin.rpc("raportmu_simpan_aktif", {
      p_file_id: id,
      p_posisi: String(data.baris[0]?.[0] ?? "").slice(0, 10),
      p_nama_file: String(data.name || ""),
      p_judul: data.judul || [],
      p_baris: data.baris,
    });
    if (error) throw error;
    return hasil;
  } catch (err) {
    console.error("RaportMU simpan aktif:", err);
    return { tersimpan: false, galat: "Data untuk Pantau Pinjaman SGP gagal disimpan. Unggah lagi filenya." };
  }
}

// file yang diunggah sebelum tabelnya ada: disalin sekali saat halaman RaportMU dibuka
async function salinYangSudahAda(file) {
  const { data: info, error } = await supabaseAdmin.from("raportmu_aktif_info").select("file_id").maybeSingle();
  if (error || info) return;
  const { data } = await kotak().download(`${FOLDER}/${file.id}.json.gz`);
  if (data) await simpanAktif(file.id, bukaIsi(Buffer.from(await data.arrayBuffer())));
}

// tanpa ?id: keterangan file terakhir; dengan ?id: isinya
export async function GET(request) {
  try {
    const tolak = await izinAdmin(request);
    if (tolak) return tolak;
    const id = request.nextUrl.searchParams.get("id");
    if (!id) {
      const file = await terkini();
      if (file) await salinYangSudahAda(file).catch((err) => console.error("RaportMU salin aktif:", err));
      return NextResponse.json({ success: true, file }, { headers: { "Cache-Control": "no-store" } });
    }
    if (!idSah(id)) return gagal("File tidak dikenal.");
    const { data, error } = await kotak().download(`${FOLDER}/${id}.json.gz`);
    if (error || !data) return gagal("Data RaportMU tidak ditemukan. Unggah lagi filenya.", 404);
    return new NextResponse(data, {
      headers: { "Content-Type": "application/json", "Content-Encoding": "gzip", "Cache-Control": "private, no-store" },
    });
  } catch (err) {
    console.error("RaportMU GET:", err);
    return gagal("Data RaportMU gagal dimuat.", 500);
  }
}

// simpan file baru, menggantikan yang lama
export async function PUT(request) {
  try {
    const tolak = await izinAdmin(request);
    if (tolak) return tolak;
    const id = request.nextUrl.searchParams.get("id");
    if (!idSah(id)) return gagal("File tidak dikenal.");
    const isi = Buffer.from(await request.arrayBuffer());
    if (!isi.length || isi.length > MAKS) return gagal("Ukuran data tidak sesuai.", 413);
    let data;
    try {
      data = bukaIsi(isi);
      if (!Array.isArray(data?.baris) || !data.baris.length) throw new Error("kosong");
    } catch {
      return gagal("Isi data RaportMU tidak sesuai.");
    }

    const { error } = await kotak().upload(`${FOLDER}/${id}.json.gz`, isi, {
      contentType: "application/gzip",
      cacheControl: "0",
      upsert: true,
    });
    if (error) throw error;

    const lama = (await daftar(FOLDER, { limit: 100 })).filter((f) => f.name !== `${id}.json.gz`);
    if (lama.length) await kotak().remove(lama.map((f) => `${FOLDER}/${f.name}`));
    const aktif = await simpanAktif(id, data);
    return NextResponse.json({ success: true, file: await terkini(), aktif });
  } catch (err) {
    console.error("RaportMU PUT:", err);
    return gagal("Data RaportMU gagal disimpan.", 500);
  }
}

// tandai sudah diproses; hanya bisa sekali untuk file yang sama
export async function POST(request) {
  try {
    const tolak = await izinAdmin(request);
    if (tolak) return tolak;
    const { id, jenis } = await request.json().catch(() => ({}));
    if (!idSah(id) || !JENIS.includes(jenis)) return gagal("Permintaan tidak sesuai.");
    const { error } = await kotak().upload(`${TANDA}/${id}.${jenis}.json`, Buffer.from("{}"), {
      contentType: "application/json",
      upsert: false,
    });
    // sudah ada tandanya: hasil akhirnya tetap sama
    if (error && !/exist|duplicate/i.test(error.message || "")) throw error;
    return NextResponse.json({ success: true, file: await terkini() });
  } catch (err) {
    console.error("RaportMU POST:", err);
    return gagal("Status proses gagal disimpan.", 500);
  }
}

// hasilnya dibersihkan Admin: file ini boleh diproses lagi
export async function DELETE(request) {
  try {
    const tolak = await izinAdmin(request);
    if (tolak) return tolak;
    const id = request.nextUrl.searchParams.get("id");
    const jenis = request.nextUrl.searchParams.get("jenis");
    if (!idSah(id) || !JENIS.includes(jenis)) return gagal("Permintaan tidak sesuai.");
    const { error } = await kotak().remove([`${TANDA}/${id}.${jenis}.json`]);
    if (error) throw error;
    return NextResponse.json({ success: true, file: await terkini() });
  } catch (err) {
    console.error("RaportMU DELETE:", err);
    return gagal("Status proses gagal diubah.", 500);
  }
}
