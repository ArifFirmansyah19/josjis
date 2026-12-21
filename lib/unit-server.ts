import "server-only";

import { supabaseAdmin } from "@/lib/supabase-admin";

// Daftar unit aktif dari Master Data > Unit untuk API (disimpan 30 detik)
type BarisUnit = {
  id: string;
  kode_unit: string;
  nama_unit: string | null;
  nama_pendek: string | null;
  kode_legacy: string | null;
};

let simpanan: { waktu: number; daftar: BarisUnit[] } | null = null;

export async function daftarUnitServer(): Promise<BarisUnit[]> {
  if (simpanan && Date.now() - simpanan.waktu < 30_000) return simpanan.daftar;
  const { data, error } = await supabaseAdmin
    .from("unit")
    .select("id, kode_unit, nama_unit, nama_pendek, kode_legacy")
    .eq("status", "AKTIF");
  if (error) throw error;
  simpanan = { waktu: Date.now(), daftar: (data || []) as BarisUnit[] };
  return simpanan.daftar;
}

const norm = (t: unknown) =>
  String(t ?? "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "");

/** Pencocok teks → kode unit (kode, kode legacy, nama unit, atau nama pendek); null bila tidak ada. */
export async function pencocokUnit(): Promise<(teks: unknown) => string | null> {
  const daftar = await daftarUnitServer();
  const peta = new Map<string, string>();
  for (const u of daftar) {
    for (const k of [u.kode_unit, u.kode_legacy, u.nama_unit, u.nama_pendek]) {
      const n = norm(k);
      if (n && !peta.has(n)) peta.set(n, u.kode_unit);
    }
  }
  return (teks) => peta.get(norm(teks)) || null;
}

/** Satu teks → kode unit */
export async function kodeUnitDari(teks: unknown): Promise<string | null> {
  return (await pencocokUnit())(teks);
}
