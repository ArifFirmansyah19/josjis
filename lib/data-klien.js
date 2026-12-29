"use client";

import { supabase } from "@/lib/supabase";

async function kirim(url, body) {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.success === false) {
    const err = new Error(data.error || "Permintaan gagal.");
    err.status = res.status;
    throw err;
  }
  return data;
}

/** Unduh lewat tautan sementara dari server. */
export function bukaUnduhan(url, namaFile) {
  const a = document.createElement("a");
  a.href = url;
  if (namaFile) a.download = namaFile;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export const eksporData = (paket, sandi) => kirim("/api/admin/data/ekspor", { paket, sandi });
export const buatBackup = (jenis = "MANUAL") => kirim("/api/admin/data/backup", { jenis });
export const unduhBackup = (id, sandi) => kirim("/api/admin/data/backup/unduh", { id, sandi });
export const resetCabang = (body) => kirim("/api/admin/pindah-cabang", body);

export async function daftarBackup() {
  const res = await fetch("/api/admin/data/backup", { cache: "no-store" });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Daftar backup gagal dimuat.");
  return data;
}

/** Unggah file langsung ke penyimpanan, kembalikan path untuk diperiksa/disimpan server. */
export async function unggahUntukImpor(file) {
  const { path, token } = await kirim("/api/admin/data/impor", { aksi: "unggah", namaFile: file.name });
  const { error } = await supabase.storage.from("backup").uploadToSignedUrl(path, token, file);
  if (error) throw new Error(`File gagal diunggah: ${error.message}`);
  return path;
}

export const periksaImpor = (sumber) => kirim("/api/admin/data/impor", { aksi: "periksa", ...sumber });
export const simpanImpor = (sumber, sandi) => kirim("/api/admin/data/impor", { aksi: "simpan", ...sumber, sandi });

export const formatUkuran = (b) =>
  !b ? "-" : b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1).replace(".", ",")} MB`;
