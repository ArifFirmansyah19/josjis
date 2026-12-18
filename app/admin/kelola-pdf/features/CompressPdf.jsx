"use client";

import { Archive } from "lucide-react";
import { ColorModeSelector, InfoItem, formatBytes } from "../components/PdfShared";
import { BYTES_PER_MB, TARGET_MB } from "../lib/pdf-utils";

export default function CompressPdf({ targetMb, setTargetMb, colorMode, setColorMode, originalSize, disabled }) {
  const sudahMuat = originalSize > 0 && originalSize <= targetMb * BYTES_PER_MB;

  return (
    <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
      <div className="flex items-center gap-2">
        <Archive className="h-4 w-4 text-zinc-500" />
        <h2 className="text-sm font-bold text-zinc-800">Pengaturan kompresi</h2>
      </div>

      <div className="mt-5">
        <div className="mb-2 text-xs font-semibold text-zinc-600">Ukuran maksimal hasil</div>
        <div className="grid grid-cols-2 gap-2">
          {TARGET_MB.map((mb) => {
            const active = targetMb === mb;
            return (
              <button
                key={mb}
                type="button"
                disabled={disabled}
                aria-pressed={active}
                onClick={() => setTargetMb(mb)}
                className={`min-h-11 rounded-xl border px-2 text-sm font-bold disabled:opacity-50 ${
                  active ? "border-zinc-900 bg-zinc-900 text-white" : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
                }`}
              >
                Maksimal {mb} MB
              </button>
            );
          })}
        </div>
      </div>

      <ColorModeSelector value={colorMode} onChange={setColorMode} title="Warna PDF hasil" />

      {originalSize > 0 ? (
        <div className="mt-4 rounded-xl bg-zinc-50 p-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <InfoItem label="Ukuran asli" value={formatBytes(originalSize)} />
            <InfoItem label="Maksimal hasil" value={`${targetMb} MB`} />
            <InfoItem label="Mode" value={colorMode === "grayscale" ? "Hitam putih" : "Berwarna"} />
          </div>
          <p className="mt-3 text-[11px] leading-4 text-zinc-500">
            {sudahMuat
              ? colorMode === "grayscale"
                ? "File ini sudah di bawah ukuran pilihan. Prosesnya hanya mengubah warna."
                : "File ini sudah di bawah ukuran pilihan, jadi kualitasnya tidak akan diturunkan."
              : "Sistem memilih kualitas paling jelas yang masih muat di ukuran ini."}
          </p>
        </div>
      ) : null}
    </div>
  );
}
