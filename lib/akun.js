"use client";

import { useEffect, useState } from "react";
import { konfirmasi } from "@/lib/konfirmasi";

/* Akun yang sedang login: dipakai bersama oleh bar atas dan halaman Pengaturan akun. */

let akun = null;
let permintaan = null;
const pendengar = new Set();

function siarkan(baru) {
  akun = baru;
  pendengar.forEach((f) => f(akun));
}

function muat() {
  permintaan ??= fetch("/api/auth/akun", { credentials: "same-origin" })
    .then((r) => (r.ok ? r.json() : null))
    .then((data) => data && siarkan(data))
    .catch(() => {})
    .finally(() => {
      permintaan = null;
    });
}

export function useAkun() {
  const [data, setData] = useState(akun);
  useEffect(() => {
    pendengar.add(setData);
    if (!akun) muat();
    return () => pendengar.delete(setData);
  }, []);
  return data;
}

export function namaPeran(role) {
  return { ADMIN: "Superadmin", PENGAWAS: "Pengawas", MKS: "MKS" }[role] || "";
}

// potong tengah jadi persegi lalu perkecil ke 320 px
async function perkecil(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode().catch(() => {
      throw new Error("Foto tidak bisa dibaca. Gunakan JPG atau PNG.");
    });
    const sisi = Math.min(img.naturalWidth, img.naturalHeight);
    const kanvas = document.createElement("canvas");
    kanvas.width = 320;
    kanvas.height = 320;
    const ctx = kanvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, 320, 320);
    ctx.drawImage(img, (img.naturalWidth - sisi) / 2, (img.naturalHeight - sisi) / 2, sisi, sisi, 0, 0, 320, 320);
    return await new Promise((ok) => kanvas.toBlob(ok, "image/jpeg", 0.85));
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function kirim(opsi) {
  const res = await fetch("/api/auth/foto", { credentials: "same-origin", ...opsi }).catch(() => {
    throw new Error("Tidak dapat terhubung ke server.");
  });
  const hasil = await res.json().catch(() => null);
  if (!res.ok || !hasil?.success) throw new Error(hasil?.error || "Foto gagal diproses.");
  return hasil;
}

export async function unggahFoto(file) {
  const hasil = await kirim({ method: "POST", headers: { "Content-Type": "image/jpeg" }, body: await perkecil(file) });
  siarkan({ ...akun, foto: hasil.foto });
}

export async function hapusFoto() {
  await kirim({ method: "DELETE" });
  siarkan({ ...akun, foto: "" });
}

export async function keluarAkun() {
  // perubahan offline yang belum terkirim akan hilang saat keluar
  try {
    const { hitung, hapusSemuaOffline } = await import("@/lib/offline/db");
    const n = await hitung("antrean").catch(() => 0);
    if (n && !await konfirmasi(`Ada ${n} perubahan offline yang belum terkirim dan akan hilang bila keluar sekarang. Tetap keluar?`)) return false;
    keluarAkun.bersihkan = hapusSemuaOffline;
  } catch {
    // mode offline tidak tersedia
  }
  try {
    const res = await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" });
    const hasil = await res.json().catch(() => null);
    if (!res.ok || !hasil?.success) {
      alert(hasil?.error || "Logout gagal. Silakan coba lagi.");
      return false;
    }
    await keluarAkun.bersihkan?.();
    navigator.serviceWorker?.controller?.postMessage("hapus-semua");
    window.location.replace("/");
    return true;
  } catch {
    alert("Tidak dapat terhubung ke server. Silakan coba lagi.");
    return false;
  }
}
