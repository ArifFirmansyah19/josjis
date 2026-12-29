"use client";

import { supabase } from "@/lib/supabase";
import { hapus, semua, simpan } from "./db";
import { PERISTIWA, ambilFetchAsli, bukaBody, sedangOffline } from "./fetch";

let berjalan = false;
const kabari = (detail) => window.dispatchEvent(new CustomEvent(PERISTIWA, { detail }));

/**
 * Kirim antrean perubahan offline berurutan. Yang ditolak server dipindah ke daftar "gagal"
 * supaya Admin bisa melihat, mencoba lagi, atau membuangnya.
 * Hasil: { terkirim, gagal, perluLogin }.
 */
export async function kirimAntrean() {
  if (berjalan || sedangOffline()) return { terkirim: 0, gagal: 0 };
  berjalan = true;
  kabari({ sinkron: true });
  let terkirim = 0;
  let ditolak = 0;
  let perluLogin = false;
  try {
    const daftar = (await semua("antrean")).sort((a, b) => a.id - b.id);
    if (!daftar.length) return { terkirim: 0, gagal: 0 };
    const { data } = await supabase.auth.getSession();
    const token = data?.session?.access_token;
    const fetchAsli = ambilFetchAsli();

    for (const item of daftar) {
      const headers = { ...item.headers };
      if (item.jenis !== "api" && token) headers.authorization = `Bearer ${token}`;
      let res;
      try {
        res = await fetchAsli(item.url, { method: item.method, headers, body: bukaBody(item.body), credentials: "same-origin" });
      } catch {
        break; // jaringan putus lagi: lanjut nanti
      }
      if (res.status === 401 || (res.status === 403 && item.jenis === "api")) {
        perluLogin = true;
        break;
      }
      if (res.ok) {
        await hapus("antrean", item.id);
        terkirim += 1;
      } else {
        const pesan = await res.text().catch(() => "");
        let teks = pesan;
        try {
          const j = JSON.parse(pesan);
          teks = j.message || j.error || j.msg || pesan;
        } catch {
          // bukan JSON
        }
        const { id: idAsal, ...sisa } = item;
        await simpan("gagal", { ...sisa, idAsal, status: res.status, pesan: String(teks).slice(0, 500), waktuGagal: Date.now() });
        await hapus("antrean", item.id);
        ditolak += 1;
      }
      kabari({ sinkron: true });
    }
  } finally {
    berjalan = false;
    kabari({ sinkron: false, terkirim, gagal: ditolak, perluLogin });
  }
  return { terkirim, gagal: ditolak, perluLogin };
}

/** Kembalikan item gagal ke antrean untuk dicoba lagi. */
export async function cobaLagi(item) {
  const { id, idAsal, status, pesan, waktuGagal, ...isi } = item;
  await simpan("antrean", { ...isi, waktu: Date.now() });
  await hapus("gagal", id);
  kabari({});
  return kirimAntrean();
}

export async function buang(item) {
  await hapus("gagal", item.id);
  kabari({});
}
