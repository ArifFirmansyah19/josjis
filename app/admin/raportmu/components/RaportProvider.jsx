"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { bacaRaport, idFile } from "@/lib/raportmu-lokal";

/*
 * File RaportMU cukup diunggah sekali. Hasil bacanya (hanya JKK 1 dan JKK 2) disimpan
 * di server JOSJIS, jadi bisa dibuka kapan saja dari HP atau komputer sampai diganti
 * file baru. Salinan di tab ini hanya supaya pindah menu tidak mengunduh ulang.
 *
 * proses: { kol: waktu, ec: waktu } proses yang sudah dijalankan untuk file ini.
 */
const KUNCI = "josjis_raportmu_tab";
const API = "/api/admin/raportmu";
const RaportContext = createContext(null);

async function panggil(url, opsi) {
  const res = await fetch(url, { credentials: "same-origin", cache: "no-store", ...opsi }).catch(() => {
    throw new Error("Tidak dapat terhubung ke server.");
  });
  const hasil = await res.json().catch(() => null);
  if (!res.ok || !hasil) throw new Error(hasil?.error || "Server JOSJIS tidak merespons.");
  return hasil;
}

async function padatkan(teks) {
  const aliran = new Blob([teks]).stream().pipeThrough(new CompressionStream("gzip"));
  return new Response(aliran).blob();
}

function ingat(raport) {
  try {
    window.sessionStorage.setItem(KUNCI, JSON.stringify(raport));
  } catch {
    // ruang tab penuh: diambil lagi dari server saat dibuka ulang
    window.sessionStorage.removeItem(KUNCI);
  }
}

function salinanTab(id) {
  try {
    const isi = JSON.parse(window.sessionStorage.getItem(KUNCI) || "null");
    return isi?.id === id && Array.isArray(isi.baris) ? isi : null;
  } catch {
    return null;
  }
}

export function RaportProvider({ children }) {
  const [raport, setRaport] = useState(null);
  const [proses, setProses] = useState({});
  const [siap, setSiap] = useState(false); // sudah memeriksa data tersimpan
  const [memuat, setMemuat] = useState(false);
  const [galat, setGalat] = useState("");
  const [aktif, setAktif] = useState(null); // hasil simpan ke database saat unggahan terakhir
  const idRef = useRef("");

  const ambilTerkini = useCallback(async () => {
    const { file } = await panggil(API);
    if (!file) return null;
    if (idRef.current !== file.id) {
      const isi = salinanTab(file.id) || (await panggil(`${API}?id=${file.id}`));
      idRef.current = file.id;
      setRaport({ ...isi, waktu: file.waktu });
      ingat(isi);
    }
    setProses(file.proses);
    return file;
  }, []);

  useEffect(() => {
    let aktif = true;
    ambilTerkini()
      .catch((err) => aktif && setGalat(err.message))
      .finally(() => aktif && setSiap(true));
    return () => {
      aktif = false;
    };
  }, [ambilTerkini]);

  const unggah = useCallback(async (file) => {
    if (!file) return;
    setMemuat(true);
    setGalat("");
    setAktif(null);
    try {
      const isi = { id: await idFile(file), ...(await bacaRaport(file)) };
      const hasil = await panggil(`${API}?id=${isi.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/gzip" },
        body: await padatkan(JSON.stringify(isi)),
      });
      idRef.current = isi.id;
      setRaport({ ...isi, waktu: hasil.file.waktu });
      setProses(hasil.file.proses);
      setAktif(hasil.aktif || null);
      ingat(isi);
    } catch (err) {
      setGalat(err?.message || "File gagal diunggah.");
    } finally {
      setMemuat(false);
    }
  }, []);

  const tandai = useCallback(async (jenis) => {
    const { file } = await panggil(API, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: idRef.current, jenis }),
    });
    setProses(file.proses);
  }, []);

  const bolehLagi = useCallback(async (jenis) => {
    if (!idRef.current) return;
    const { file } = await panggil(`${API}?id=${idRef.current}&jenis=${jenis}`, { method: "DELETE" });
    setProses(file?.proses || {});
  }, []);

  const nilai = useMemo(
    () => ({ raport, proses, siap, memuat, galat, aktif, unggah, tandai, bolehLagi, ambilTerkini }),
    [raport, proses, siap, memuat, galat, aktif, unggah, tandai, bolehLagi, ambilTerkini],
  );
  return <RaportContext.Provider value={nilai}>{children}</RaportContext.Provider>;
}

export const useRaport = () => useContext(RaportContext);
