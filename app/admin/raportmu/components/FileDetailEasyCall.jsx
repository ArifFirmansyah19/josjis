"use client";

import { useRef, useState } from "react";
import { FileSpreadsheet, Loader2, Upload } from "lucide-react";
import { bacaDetailEasyCall, SHEET_DETAIL, SHEET_POTENSI } from "@/lib/easycall-detail";
import { jamProses } from "./TombolProses";
import { gabungLabelUnit } from "@/lib/unit";

/** Pemilih file Detail Rek Easy Call. */
export default function FileDetailEasyCall({ file, onFile }) {
  const inputRef = useRef(null);
  const [memuat, setMemuat] = useState(false);
  const [galat, setGalat] = useState("");
  const pilih = () => inputRef.current?.click();

  async function baca(dipilih) {
    if (!dipilih) return;
    setMemuat(true);
    setGalat("");
    try {
      onFile(await bacaDetailEasyCall(dipilih));
    } catch (err) {
      setGalat(err?.message || "File gagal dibaca.");
    } finally {
      setMemuat(false);
    }
  }

  return (
    <section aria-label="File Detail Rek Easy Call" className="space-y-2">
      <input
        ref={inputRef}
        type="file"
        className="hidden"
        onChange={(event) => {
          baca(event.target.files?.[0]);
          event.target.value = "";
        }}
      />
      {file ? (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-zinc-200 bg-white px-4 py-3">
          <FileSpreadsheet className="h-5 w-5 shrink-0 text-emerald-700" />
          <div className="min-w-0 flex-1 basis-40">
            <p className="truncate text-sm font-bold text-zinc-900" title={file.name}>{file.name}</p>
            <p className="text-xs text-zinc-500">
              Dibaca {jamProses(file.waktu)}
            </p>
          </div>
          <button
            type="button"
            onClick={pilih}
            disabled={memuat}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-zinc-300 px-3.5 text-sm font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-60"
          >
            {memuat ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
            {memuat ? "Membaca..." : "Ganti file"}
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={pilih}
          disabled={memuat}
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault();
            baca(event.dataTransfer.files?.[0]);
          }}
          className="flex w-full flex-col items-center rounded-2xl border-2 border-dashed border-zinc-300 bg-white px-6 py-9 text-center hover:bg-zinc-50"
        >
          {memuat ? <Loader2 className="h-7 w-7 animate-spin text-emerald-800" /> : <Upload className="h-7 w-7 text-emerald-800" />}
          <span className="mt-3 text-sm font-bold text-zinc-900">{memuat ? "Membaca data..." : "Pilih file Detail Rek Easy Call"}</span>
          <span className="mt-1 max-w-sm text-xs leading-5 text-zinc-500">Sheet {SHEET_DETAIL} dan {SHEET_POTENSI}, {gabungLabelUnit()}.</span>
        </button>
      )}
      {galat ? (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {galat}
        </p>
      ) : null}
    </section>
  );
}
