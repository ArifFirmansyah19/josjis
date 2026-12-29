"use client";

/**
 * Penyimpanan lokal untuk mode offline (IndexedDB):
 * - respon : salinan jawaban GET terakhir per alamat (dipakai saat offline)
 * - antrean: perubahan yang dibuat saat offline, dikirim berurutan saat online
 * - gagal  : perubahan yang ditolak server saat dikirim, menunggu keputusan Admin
 */
const NAMA_DB = "josjis-offline";
const VERSI = 1;
let janji = null;

function buka() {
  if (janji) return janji;
  janji = new Promise((resolve, reject) => {
    const req = indexedDB.open(NAMA_DB, VERSI);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("respon")) db.createObjectStore("respon", { keyPath: "kunci" });
      if (!db.objectStoreNames.contains("antrean")) db.createObjectStore("antrean", { keyPath: "id", autoIncrement: true });
      if (!db.objectStoreNames.contains("gagal")) db.createObjectStore("gagal", { keyPath: "id", autoIncrement: true });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      janji = null;
      reject(req.error);
    };
  });
  return janji;
}

async function jalan(toko, mode, kerja) {
  const db = await buka();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(toko, mode);
    const store = tx.objectStore(toko);
    let hasil;
    Promise.resolve(kerja(store)).then((h) => (hasil = h));
    tx.oncomplete = () => resolve(hasil);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

const minta = (req) =>
  new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

export const ambil = (toko, kunci) => jalan(toko, "readonly", (s) => minta(s.get(kunci)));
export const simpan = (toko, nilai) => jalan(toko, "readwrite", (s) => minta(s.put(nilai)));
export const hapus = (toko, kunci) => jalan(toko, "readwrite", (s) => minta(s.delete(kunci)));
export const semua = (toko) => jalan(toko, "readonly", (s) => minta(s.getAll()));
export const hitung = (toko) => jalan(toko, "readonly", (s) => minta(s.count()));
export const kosongkan = (toko) => jalan(toko, "readwrite", (s) => minta(s.clear()));

/** Hapus seluruh data offline (dipanggil saat logout). */
export async function hapusSemuaOffline() {
  try {
    await Promise.all(["respon", "antrean", "gagal"].map((t) => kosongkan(t)));
  } catch {
    // tidak apa-apa
  }
  try {
    const kunci = await caches.keys();
    await Promise.all(kunci.filter((k) => k.startsWith("josjis-")).map((k) => caches.delete(k)));
  } catch {
    // tidak apa-apa
  }
}
