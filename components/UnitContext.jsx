"use client";

import { createContext, Fragment, useCallback, useContext, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { KOLOM_UNIT, UNIT_AWAL, dariBarisUnit, setDaftarUnit } from "@/lib/unit";

const UnitContext = createContext(null);

// Daftar awal; daftar sebenarnya dimuat dari Master Data > Unit (lihat lib/unit.js)
export const units = UNIT_AWAL;

// Unit terakhir yang dipilih diingat di browser ini, supaya tidak kembali ke unit pertama saat refresh
const KUNCI_UNIT = "josjis_unit_aktif";
// Salinan daftar unit dari database, supaya tampilan langsung benar sebelum database menjawab
const KUNCI_DAFTAR = "josjis_daftar_unit";

function bacaDaftarTersimpan() {
  try {
    const isi = JSON.parse(window.localStorage.getItem(KUNCI_DAFTAR) || "null");
    return Array.isArray(isi) && isi.length && isi.every((u) => u?.value) ? isi : null;
  } catch {
    return null;
  }
}

export function UnitProvider({ children }) {
  const [daftar, setDaftar] = useState(UNIT_AWAL);
  const [selectedUnit, setSelectedUnitRaw] = useState(UNIT_AWAL[0].value);
  const [unitAwal, setUnitAwal] = useState(UNIT_AWAL[0].value);
  const [siap, setSiap] = useState(false); // unit tersimpan sudah dibaca

  const pakaiDaftar = useCallback((list) => {
    if (!list?.length) return;
    setDaftar(list);
    setDaftarUnit(list);
  }, []);

  useEffect(() => {
    const tersimpan = bacaDaftarTersimpan();
    if (tersimpan) pakaiDaftar(tersimpan);
    const list = tersimpan || UNIT_AWAL;
    let simpan = null;
    try {
      simpan = window.localStorage.getItem(KUNCI_UNIT);
    } catch {
      // tanpa penyimpanan browser: tetap unit pertama
    }
    setSiap(true);
    const awal = list.some((unit) => unit.value === simpan) ? simpan : list[0].value;
    if (awal === UNIT_AWAL[0].value) return;
    setSelectedUnitRaw(awal);
    setUnitAwal(awal);
  }, [pakaiDaftar]);

  // muat ulang daftar unit dari database (saat dibuka dan setiap kali login berubah)
  useEffect(() => {
    let batal = false;
    async function muat() {
      const { data, error } = await supabase
        .from("unit")
        .select(KOLOM_UNIT)
        .eq("status", "AKTIF")
        .order("kode_unit");
      if (batal || error || !data?.length) return;
      const list = data.map(dariBarisUnit);
      pakaiDaftar(list);
      try {
        window.localStorage.setItem(KUNCI_DAFTAR, JSON.stringify(list));
      } catch {
        // tetap berjalan tanpa salinan
      }
    }
    muat();
    const { data: langganan } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN" || event === "TOKEN_REFRESHED" || event === "USER_UPDATED") muat();
    });
    const saatFokus = () => document.visibilityState === "visible" && muat();
    document.addEventListener("visibilitychange", saatFokus);
    // Master Data > Unit baru disimpan
    window.addEventListener("josjis-unit-berubah", muat);
    return () => {
      batal = true;
      langganan?.subscription?.unsubscribe();
      document.removeEventListener("visibilitychange", saatFokus);
      window.removeEventListener("josjis-unit-berubah", muat);
    };
  }, [pakaiDaftar]);

  // unit terkunci (akun MKS/Pengawas): unit tidak bisa diganti dari tampilan mana pun
  const [unitTerkunci, setUnitTerkunci] = useState(null);

  const setSelectedUnit = useCallback(
    (value) => {
      if (unitTerkunci) return;
      setSelectedUnitRaw(value);
      try {
        window.localStorage.setItem(KUNCI_UNIT, value);
      } catch {
        // pilihan unit tetap berlaku selama aplikasi terbuka
      }
    },
    [unitTerkunci],
  );

  const kunciUnit = useCallback((value) => {
    setUnitTerkunci(value || null);
    if (value) setSelectedUnitRaw(value);
  }, []);

  // unit yang dipilih dinonaktifkan → pindah ke unit aktif pertama
  useEffect(() => {
    if (unitTerkunci || !daftar.length || daftar.some((u) => u.value === selectedUnit)) return;
    setSelectedUnitRaw(daftar[0].value);
  }, [daftar, selectedUnit, unitTerkunci]);

  const aktif = unitTerkunci || selectedUnit;
  const activeUnit = daftar.find((unit) => unit.value === aktif) || daftar[0];

  return (
    <UnitContext.Provider
      value={{
        selectedUnit: aktif,
        setSelectedUnit,
        activeUnit,
        units: daftar,
        terkunci: Boolean(unitTerkunci),
        kunciUnit,
        siap,
      }}
    >
      {/* Halaman dimulai ulang saat unit tersimpan dipulihkan, agar data unit pertama
          yang sempat diminta tidak tampil di unit lain */}
      <Fragment key={unitAwal}>{children}</Fragment>
    </UnitContext.Provider>
  );
}

export function useUnit() {
  const context = useContext(UnitContext);

  if (!context) {
    throw new Error("useUnit harus digunakan di dalam UnitProvider");
  }

  return context;
}

/** Daftar unit aktif (di luar UnitProvider memakai daftar awal). */
export function useDaftarUnit() {
  const context = useContext(UnitContext);
  return context?.units || UNIT_AWAL;
}
