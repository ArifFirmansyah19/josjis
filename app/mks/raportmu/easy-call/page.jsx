"use client";

import { useEffect, useMemo, useState } from "react";
import DaftarTagih from "@/components/mks/raportmu/DaftarTagih";
import { HalamanRaportMks, useRaportMks } from "@/components/mks/raportmu/RaportMks";
import { SHEET_DETAIL, SHEET_POTENSI } from "@/lib/easycall-detail";
import { daftarPinjaman } from "@/lib/raportmu-lokal";
import { supabase } from "@/lib/supabase";

const hariIni = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());

export default function Page() {
  const { data } = useRaportMks();
  const [sumber, setSumber] = useState("raport");
  const [detailRek, setDetailRek] = useState([]);

  // bila hari ini Admin memakai file Detail Rek Easy Call, daftarnya ikut ditampilkan
  // (RLS: hanya milik MKS yang login)
  useEffect(() => {
    let aktif = true;
    supabase
      .from("raportmu_hasil")
      .select("data")
      .eq("jenis_data", "EASYCALL")
      .eq("tanggal_data", hariIni())
      .then(({ data: isi, error }) => {
        if (error) console.error("Easy Call hari ini:", error);
        if (!aktif || error) return;
        const baris = (isi || []).flatMap((r) => (Array.isArray(r.data) ? r.data : []));
        setDetailRek(baris.filter((r) => r?.[28] === SHEET_DETAIL || r?.[28] === SHEET_POTENSI));
      });
    return () => {
      aktif = false;
    };
  }, []);

  const pilihan = useMemo(() => {
    const dari = (sheet) => daftarPinjaman({ baris: detailRek.filter((r) => r[28] === sheet) });
    return [
      ["raport", "RaportMU", (data?.pinjaman || []).filter((b) => /^easy/i.test(b.easyCall))],
      ...(detailRek.length ? [[SHEET_DETAIL, SHEET_DETAIL, dari(SHEET_DETAIL)], [SHEET_POTENSI, SHEET_POTENSI, dari(SHEET_POTENSI)]] : []),
    ];
  }, [data, detailRek]);
  const kini = pilihan.find(([id]) => id === sumber) || pilihan[0];

  return (
    <HalamanRaportMks judul="Easy Call">
      {pilihan.length > 1 ? (
        <div role="group" aria-label="Sumber data Easy Call" className="grid gap-1 rounded-xl bg-zinc-200/70 p-1 sm:inline-grid sm:grid-cols-3">
          {pilihan.map(([id, nama, isi]) => (
            <button
              key={id}
              type="button"
              aria-pressed={kini[0] === id}
              onClick={() => setSumber(id)}
              className={`min-h-11 rounded-lg px-4 text-sm font-semibold ${kini[0] === id ? "bg-white text-zinc-900 shadow-sm" : "text-zinc-600"}`}
            >
              {nama} ({isi.length})
            </button>
          ))}
        </div>
      ) : null}
      <DaftarTagih key={kini[0]} daftar={kini[2]} kosong="Tidak ada debitur Easy Call." />
    </HalamanRaportMks>
  );
}
