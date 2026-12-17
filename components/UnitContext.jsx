"use client";

import { createContext, useCallback, useContext, useState } from "react";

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

export function UnitProvider({ children }) {
  const [selectedUnit, setSelectedUnitRaw] = useState("JKK1");
  // unit terkunci (akun MKS): unit tidak bisa diganti dari tampilan mana pun
  const [unitTerkunci, setUnitTerkunci] = useState(null);

  const setSelectedUnit = useCallback(
    (value) => {
      if (unitTerkunci) return;
      setSelectedUnitRaw(value);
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
      }}
    >
      {children}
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
