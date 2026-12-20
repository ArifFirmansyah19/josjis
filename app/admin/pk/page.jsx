"use client";

import { useEffect, useState } from "react";
import { useUnit } from "@/components/UnitContext";
import PkManager, { PAGE_SIZE } from "./components/PkManager";
import {
  EMPTY_FILTER,
  checkIsAdmin,
  fetchMksOptions,
  fetchPkList,
  friendlyError,
  peekIsAdmin,
  resolveUnit,
  unitCandidates,
} from "./components/pkData";

/** Halaman Data PK sisi Admin: unit mengikuti unit aktif di aplikasi. */
export default function PkPage() {
  const { activeUnit } = useUnit();
  const unitKey = unitCandidates(activeUnit)[0] || "";
  const [state, setState] = useState({
    ready: false,
    unit: null,
    isAdmin: peekIsAdmin() === true,
    mksOptions: [],
    error: "",
  });

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [u, admin] = await Promise.all([
          resolveUnit(activeUnit).then((unit) => {
            // daftar mulai diambil sekarang; PkManager memakai permintaan yang sama
            if (unit) fetchPkList(unit.id, EMPTY_FILTER, "last", PAGE_SIZE).catch(() => {});
            return unit;
          }),
          checkIsAdmin(),
        ]);
        if (!alive) return;
        if (!u) {
          setState({
            ready: true,
            unit: null,
            isAdmin: admin,
            mksOptions: [],
            error: "Unit kerja belum ditentukan.",
          });
          return;
        }
        setState({
          ready: true,
          unit: u,
          isAdmin: admin,
          mksOptions: [],
          error: "",
        });
        // nama MKS menyusul, daftar tidak perlu menunggunya
        const mks = admin ? await fetchMksOptions(u.id) : [];
        if (alive && mks.length) setState((cur) => (cur.unit?.id === u.id ? { ...cur, mksOptions: mks } : cur));
      } catch (err) {
        if (alive) {
          setState({
            ready: true,
            unit: null,
            isAdmin: false,
            mksOptions: [],
            error: friendlyError(err, "Data unit gagal dimuat."),
          });
        }
      }
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unitKey]);

  if (!state.ready) {
    return (
      <div className="w-full space-y-4" aria-busy="true">
        <div className="h-8 w-40 animate-pulse rounded-lg bg-zinc-200" />
        <div className="h-14 animate-pulse rounded-xl bg-zinc-100" />
        <div className="h-64 animate-pulse rounded-xl bg-zinc-100" />
      </div>
    );
  }

  return (
    <PkManager
      key={state.unit?.id || "tanpa-unit"}
      unit={state.unit}
      isAdmin={state.isAdmin}
      mksOptions={state.mksOptions}
      setupError={state.error}
    />
  );
}
