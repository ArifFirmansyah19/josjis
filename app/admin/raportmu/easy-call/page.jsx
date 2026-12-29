/* eslint-disable react-hooks/set-state-in-effect */

"use client";

import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { detailTersimpan, ingatDetail, SHEET_DETAIL, SHEET_POTENSI } from "@/lib/easycall-detail";
import FileDetailEasyCall from "../components/FileDetailEasyCall";
import FileRaport from "../components/FileRaport";
import { useRaport } from "../components/RaportProvider";
import { easyCallHariIni, simpanHasil } from "../components/simpanHasil";
import { gabungLabelUnit } from "@/lib/unit";
import { konfirmasi } from "@/lib/konfirmasi";

const Isi = dynamic(() => import("../components/EasyCallModal"));

const SUMBER = [
  ["raport", "RaportMU"],
  ["detail", "Detail Rek Easy Call"],
];

export default function Page() {
  const { raport, bolehLagi } = useRaport();
  const [sumber, setSumber] = useState("raport");
  const [detail, setDetail] = useState(null);
  const [potensi, setPotensi] = useState(false);
  const [simpan, setSimpan] = useState({ jalan: false, pesan: "", gagal: false });

  // kembali dari Advis: sumber dan file terakhir di tab ini dipakai lagi
  useEffect(() => {
    const simpanan = detailTersimpan();
    const diminta = new URLSearchParams(window.location.search).get("sumber") === "detail";
    if (diminta || simpanan?.sumber === "detail") setSumber("detail");
    if (!simpanan?.file) return;
    setDetail(simpanan.file);
    // file masih terbuka tetapi belum ada Easy Call hari ini di database: simpan sekarang
    easyCallHariIni()
      .then((ada) => (ada.length ? null : simpanKeLaporan(simpanan.file)))
      .catch((err) => console.error("Cek Easy Call tersimpan:", err));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pilihSumber = (id) => {
    setSumber(id);
    ingatDetail({ sumber: id, file: detail });
  };
  const pasangDetail = (file) => {
    setDetail(file);
    ingatDetail({ sumber: "detail", file });
    simpanKeLaporan(file);
  };

  // Rek Sudah DG to 2 dan Potensi DG H+1 disimpan ke database supaya muncul di Laporan Upgrade
  async function simpanKeLaporan(file) {
    setSimpan({ jalan: true, pesan: "", gagal: false });
    try {
      const lama = (await easyCallHariIni()).find((nama) => nama !== file.name);
      if (lama && !await konfirmasi(`Easy Call hari ini sudah tersimpan dari file:\n${lama}\n\nGanti dengan data dari file ini?`)) {
        setSimpan({ jalan: false, pesan: "Belum disimpan ke Laporan Upgrade.", gagal: true });
        return;
      }
      const { jumlah } = await simpanHasil("ecDetail", file);
      // hasil Easy Call RaportMU sudah tergantikan, jadi boleh diproses lagi bila perlu
      await bolehLagi("ec").catch((err) => console.error("Tanda proses Easy Call:", err));
      window.dispatchEvent(new Event("raportmu-data-updated"));
      setSimpan({ jalan: false, pesan: jumlah ? `${jumlah} debitur tersimpan ke Laporan Upgrade.` : `Tidak ada data ${gabungLabelUnit()} di file ini.`, gagal: false });
    } catch (err) {
      console.error("Simpan Detail Rek Easy Call:", err);
      setSimpan({ jalan: false, pesan: err?.message || "Gagal disimpan ke Laporan Upgrade.", gagal: true });
    }
  }

  const dariPotensi = sumber === "detail" && potensi;
  const file = useMemo(() => {
    if (sumber !== "detail") return raport;
    return detail && potensi ? { ...detail, baris: detail.potensi || [] } : detail;
  }, [sumber, raport, detail, potensi]);
  return (
    <div className="space-y-4">
      <div role="group" aria-label="Sumber data Easy Call" className="grid grid-cols-2 gap-1 rounded-xl bg-zinc-200/70 p-1 sm:inline-grid">
        {SUMBER.map(([id, teks]) => (
          <button
            key={id}
            type="button"
            aria-pressed={sumber === id}
            onClick={() => pilihSumber(id)}
            className={`min-h-11 rounded-lg px-4 text-sm font-semibold sm:min-h-11 ${sumber === id ? "bg-white text-zinc-900 shadow-sm" : "text-zinc-600"}`}
          >
            {teks}
          </button>
        ))}
      </div>
      {sumber === "detail" ? <FileDetailEasyCall file={detail} onFile={pasangDetail} /> : <FileRaport />}

      {sumber === "detail" && detail ? (
        <>
          {simpan.jalan || simpan.pesan ? (
            <p role={simpan.gagal ? "alert" : "status"} className={`flex flex-wrap items-center gap-x-3 gap-y-1 text-sm ${simpan.gagal ? "text-red-700" : "text-emerald-800"}`}>
              {simpan.jalan ? "Menyimpan ke Laporan Upgrade..." : simpan.pesan}
              {simpan.gagal ? (
                <button type="button" onClick={() => simpanKeLaporan(detail)} className="min-h-11 font-semibold underline">
                  Simpan lagi
                </button>
              ) : null}
            </p>
          ) : null}
          <div role="group" aria-label="Jenis data" className="grid grid-cols-2 gap-1 rounded-xl bg-zinc-200/70 p-1 sm:inline-grid">
            {[
              [false, SHEET_DETAIL, detail.baris.length],
              [true, SHEET_POTENSI, detail.potensi?.length ?? 0],
            ].map(([id, teks, jumlah]) => (
              <button
                key={teks}
                type="button"
                aria-pressed={potensi === id}
                onClick={() => setPotensi(id)}
                className={`min-h-11 rounded-lg px-4 text-sm font-semibold sm:min-h-11 ${potensi === id ? "bg-white text-zinc-900 shadow-sm" : "text-zinc-600"}`}
              >
                {teks} ({jumlah})
              </button>
            ))}
          </div>
          {potensi && !detail.potensi ? (
            <p role="alert" className="text-sm text-red-700">Sheet {SHEET_POTENSI} tidak ada di file ini.</p>
          ) : null}
        </>
      ) : null}

      {file ? <Isi key={`${sumber}-${dariPotensi}-${file.waktu}`} file={file} sumber={sumber} potensi={dariPotensi} /> : null}
    </div>
  );
}
