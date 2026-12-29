"use client";

import { useState } from "react";
import { CheckCircle2, Loader2, Play } from "lucide-react";
import { useRaport } from "./RaportProvider";
import { namaProses, selisihPortUnit, simpanHasil } from "./simpanHasil";
import { konfirmasi } from "@/lib/konfirmasi";

export const jamProses = (iso) =>
  new Date(iso).toLocaleString("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" });

/** Memproses JKK 1 dan JKK 2 sekaligus. Satu file hanya bisa diproses sekali untuk tiap jenis. */
export default function TombolProses({ jenis, onSelesai }) {
  const { raport, proses, tandai, ambilTerkini } = useRaport();
  const [jalan, setJalan] = useState(false);
  const [gagal, setGagal] = useState("");
  const [hasil, setHasil] = useState("");
  const sudah = proses[jenis];

  async function mulai() {
    setGagal("");
    setHasil("");
    setJalan(true);
    try {
      // bisa saja sudah diproses atau filenya diganti dari perangkat lain
      const kini = await ambilTerkini();
      if (kini?.id !== raport.id) throw new Error("File sudah diganti dari perangkat lain. Periksa dulu, lalu klik Proses lagi.");
      if (kini.proses[jenis]) return;

      const beda = jenis === "kol" ? selisihPortUnit(raport) : [];
      if (beda.length && !await konfirmasi(`Total bade tidak sama dengan sheet PortUnit.\n\n${beda.join("\n")}\n\nTetap simpan?`)) return;

      const { jumlah, mks } = await simpanHasil(jenis, raport);
      await tandai(jenis);
      setHasil(jumlah ? `${jumlah} debitur dari ${mks} MKS tersimpan.` : "Tidak ada debitur di file ini.");
      window.dispatchEvent(new Event("raportmu-data-updated"));
      onSelesai?.();
    } catch (err) {
      console.error(`Proses ${namaProses(jenis)}:`, err);
      setGagal(err?.message || "Proses gagal. Coba lagi.");
    } finally {
      setJalan(false);
    }
  }

  return (
    <div className="space-y-1.5">
      {sudah ? (
        <p className="flex items-start gap-1.5 text-sm text-emerald-800">
          <CheckCircle2 size={16} className="mt-0.5 shrink-0" />
          <span>
            <b>Sudah diproses {jamProses(sudah)}.</b> {hasil} Untuk memproses ulang, ganti filenya dulu.
          </span>
        </p>
      ) : (
        <button
          type="button"
          onClick={mulai}
          disabled={!raport || jalan}
          className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#174C40] px-4 text-sm font-semibold text-white hover:bg-[#123d33] disabled:opacity-50"
        >
          {jalan ? <Loader2 size={16} className="animate-spin" /> : <Play size={16} />}
          {jalan ? "Memproses..." : `Proses ${namaProses(jenis)}`}
        </button>
      )}
      {gagal ? (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {gagal}
        </p>
      ) : null}
    </div>
  );
}
