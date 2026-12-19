"use client";

import { createContext, Fragment, useCallback, useContext, useEffect, useState } from "react";

const UnitContext = createContext(null);

export const units = [
  {
    value: "JKK1",
    code: "11081A",
    name: "Jambi Kuamang Kuning 1",
  },
  {
    value: "JKK2",
    code: "11081B",
    name: "Jambi Kuamang Kuning 2",
  },
];

// Unit terakhir yang dipilih diingat di browser ini, supaya tidak kembali ke JKK 1 saat refresh
const KUNCI_UNIT = "josjis_unit_aktif";

export function UnitProvider({ children }) {
  const [selectedUnit, setSelectedUnitRaw] = useState("JKK1");
  const [unitAwal, setUnitAwal] = useState("JKK1");
  const [siap, setSiap] = useState(false); // unit tersimpan sudah dibaca

  useEffect(() => {
    let simpan = null;
    try {
      simpan = window.localStorage.getItem(KUNCI_UNIT);
    } catch {
      // tanpa penyimpanan browser: tetap JKK 1
    }
    setSiap(true);
    if (simpan === "JKK1" || !units.some((unit) => unit.value === simpan)) return;
    setSelectedUnitRaw(simpan);
    setUnitAwal(simpan);
  }, []);

  // unit terkunci (akun MKS): unit tidak bisa diganti dari tampilan mana pun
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

  const aktif = unitTerkunci || selectedUnit;
  const activeUnit = units.find((unit) => unit.value === aktif) || units[0];

  return (
    <UnitContext.Provider
      value={{
        selectedUnit: aktif,
        setSelectedUnit,
        activeUnit,
        units,
        terkunci: Boolean(unitTerkunci),
        kunciUnit,
        siap,
      }}
    >
      {/* Halaman dimulai ulang saat unit tersimpan dipulihkan, agar data JKK 1 yang
          sempat diminta tidak tampil di unit lain */}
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
