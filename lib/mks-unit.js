"use client";

// Nama MKS per unit untuk pilihan di Booking Harian.
// Unit lama memakai nama panggilan yang sudah biasa dipakai di laporan; unit baru
// (ditambah di Master Data > Unit) otomatis memakai nama MKS dari data Pegawai Unit.
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

export const MKS_PANGGILAN = {
  JKK1: ["Sutrisno", "Efran", "Galih", "Deni"],
  JKK2: ["Andri", "Aris", "Fadil", "Syech"],
};

const judul = (t) =>
  String(t || "")
    .toLowerCase()
    .replace(/(^|\s)(\p{L})/gu, (m, a, b) => a + b.toUpperCase())
    .trim();

let cache = null;
async function muat() {
  if (cache) return cache;
  const { data, error } = await supabase
    .from("mks")
    .select("pegawai:pegawai_id!inner(nama, aktif, unit:unit_id(kode_unit))");
  if (error) return {};
  const hasil = {};
  for (const m of data || []) {
    const p = Array.isArray(m.pegawai) ? m.pegawai[0] : m.pegawai;
    const kode = (Array.isArray(p?.unit) ? p.unit[0] : p?.unit)?.kode_unit;
    if (!kode || p?.aktif === false) continue;
    (hasil[kode] ||= []).push(judul(p.nama));
  }
  Object.values(hasil).forEach((l) => l.sort((a, b) => a.localeCompare(b, "id")));
  cache = hasil;
  return hasil;
}

/** { kode unit: [nama MKS] } — nama panggilan untuk unit lama, nama pegawai untuk unit baru */
export function useMksPerUnit() {
  const [peta, setPeta] = useState(MKS_PANGGILAN);
  useEffect(() => {
    let batal = false;
    muat().then((dariDb) => {
      if (!batal) setPeta({ ...dariDb, ...MKS_PANGGILAN });
    });
    return () => {
      batal = true;
    };
  }, []);
  return peta;
}
