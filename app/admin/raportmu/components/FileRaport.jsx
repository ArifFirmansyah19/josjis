"use client";

import { useRef, useState } from "react";
import { FileSpreadsheet, Loader2, Upload } from "lucide-react";
import { posisiData } from "@/lib/raportmu-lokal";
import { useRaport } from "./RaportProvider";
import { jamProses } from "./TombolProses";
import { gabungLabelUnit } from "@/lib/unit";

const tanggalPanjang = (iso) =>
  iso
    ? new Intl.DateTimeFormat("id-ID", { dateStyle: "long", timeZone: "Asia/Jakarta" }).format(new Date(`${iso}T00:00:00+07:00`))
    : "-";

/** Pemilih file RaportMU; setelah dibaca menjadi satu baris ringkas. */
export default function FileRaport() {
  const { raport, siap, memuat, galat, aktif, unggah } = useRaport();
  const inputRef = useRef(null);
  const [seret, setSeret] = useState(false);
  const pilih = () => inputRef.current?.click();

  return (
    <section aria-label="File RaportMU" className="space-y-2">
      {/* tanpa accept: banyak HP tidak mengenali .xlsb, jenis file diperiksa setelah dipilih */}
      <input
        ref={inputRef}
        type="file"
        className="hidden"
        onChange={(event) => {
          unggah(event.target.files?.[0]);
          event.target.value = "";
        }}
      />

      {raport ? (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-zinc-200 bg-white px-4 py-3">
          <FileSpreadsheet className="h-5 w-5 shrink-0 text-emerald-700" />
          <div className="min-w-0 flex-1 basis-40">
            <p className="text-sm font-bold text-zinc-900">Posisi data {tanggalPanjang(posisiData(raport))}</p>
            <p className="truncate text-xs text-zinc-500" title={raport.name}>
              {raport.name} · {raport.baris.length.toLocaleString("id-ID")} pinjaman {gabungLabelUnit()} · diunggah {jamProses(raport.waktu)}
            </p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={pilih}
              disabled={memuat}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-zinc-300 px-3.5 text-sm font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-60"
            >
              {memuat ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
              {memuat ? "Mengunggah..." : "Ganti file"}
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={pilih}
          disabled={memuat || !siap}
          onDragOver={(event) => {
            event.preventDefault();
            setSeret(true);
          }}
          onDragLeave={() => setSeret(false)}
          onDrop={(event) => {
            event.preventDefault();
            setSeret(false);
            unggah(event.dataTransfer.files?.[0]);
          }}
          className={`flex w-full flex-col items-center rounded-2xl border-2 border-dashed px-6 py-9 text-center ${
            seret ? "border-emerald-700 bg-emerald-50" : "border-zinc-300 bg-white hover:bg-zinc-50"
          }`}
        >
          {memuat || !siap ? <Loader2 className="h-7 w-7 animate-spin text-emerald-800" /> : <Upload className="h-7 w-7 text-emerald-800" />}
          <span className="mt-3 text-sm font-bold text-zinc-900">{!siap ? "Memuat data tersimpan..." : memuat ? "Mengunggah data..." : "Unggah file RaportMU (.xlsb)"}</span>
          <span className="mt-1 max-w-sm text-xs leading-5 text-zinc-500">
            {memuat ? "Di HP bisa sekitar 10 detik." : "Datanya tersimpan dan bisa diproses kapan saja dari HP atau komputer, sampai diganti file baru."}
          </span>
        </button>
      )}

      {aktif && !aktif.tersimpan ? (
        <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {aktif.galat || `Pantau Pinjaman SGP tetap memakai data ${tanggalPanjang(aktif.posisi)} karena lebih baru dari file ini.`}
        </p>
      ) : null}

      {galat ? (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {galat}
        </p>
      ) : null}
    </section>
  );
}
