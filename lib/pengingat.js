"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

/*
 * Pengingat: to do list pribadi tiap akun (tabel pengingat).
 * Yang sudah dicentang tetap tampil dicoret sampai pukul 00.00 WIB, lalu dihapus
 * otomatis oleh database. Yang belum dicentang tetap ada.
 */

const EVT = "josjis-pengingat";
const kabari = () => window.dispatchEvent(new Event(EVT));

// awal hari ini (00.00 WIB) dalam ISO: yang selesai sebelum ini disembunyikan
function awalHariWib() {
  const tgl = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
  return new Date(`${tgl}T00:00:00+07:00`).toISOString();
}

export function usePengingat() {
  const [daftar, setDaftar] = useState([]);
  const [memuat, setMemuat] = useState(true);
  const [galat, setGalat] = useState("");

  const muat = useCallback(async () => {
    const { data, error } = await supabase
      .from("pengingat")
      .select("id, teks, selesai, selesai_at, created_at")
      .order("created_at", { ascending: true });
    if (error) setGalat(error.message);
    else {
      const batas = awalHariWib();
      setDaftar((data || []).filter((p) => !p.selesai || !p.selesai_at || p.selesai_at >= batas));
      setGalat("");
    }
    setMemuat(false);
  }, []);

  useEffect(() => {
    muat();
    window.addEventListener(EVT, muat);
    window.addEventListener("focus", muat);
    return () => {
      window.removeEventListener(EVT, muat);
      window.removeEventListener("focus", muat);
    };
  }, [muat]);

  const jalankan = async (kerja) => {
    const { error } = await kerja;
    if (error) {
      setGalat(error.message);
      await muat();
      return false;
    }
    kabari();
    return true;
  };

  return {
    daftar,
    memuat,
    galat,
    belum: daftar.filter((p) => !p.selesai).length,
    tambah: (teks) => jalankan(supabase.from("pengingat").insert({ teks: teks.trim() })),
    centang: (id, selesai) => {
      setDaftar((d) => d.map((p) => (p.id === id ? { ...p, selesai, selesai_at: selesai ? new Date().toISOString() : null } : p)));
      return jalankan(supabase.from("pengingat").update({ selesai }).eq("id", id));
    },
    ubah: (id, teks) => {
      setDaftar((d) => d.map((p) => (p.id === id ? { ...p, teks } : p)));
      return jalankan(supabase.from("pengingat").update({ teks: teks.trim() }).eq("id", id));
    },
    hapus: (id) => {
      setDaftar((d) => d.filter((p) => p.id !== id));
      return jalankan(supabase.from("pengingat").delete().eq("id", id));
    },
  };
}

/** Jumlah pengingat yang belum dicentang, untuk angka merah di menu. */
export function useJumlahPengingat() {
  const [n, setN] = useState(0);
  useEffect(() => {
    let batal = false;
    const muat = async () => {
      const { count } = await supabase.from("pengingat").select("id", { count: "exact", head: true }).eq("selesai", false);
      if (!batal) setN(count || 0);
    };
    muat();
    window.addEventListener(EVT, muat);
    window.addEventListener("focus", muat);
    return () => {
      batal = true;
      window.removeEventListener(EVT, muat);
      window.removeEventListener("focus", muat);
    };
  }, []);
  return n;
}
