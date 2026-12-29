"use client";

import { Archive, FileImage, FileText, Image as ImageIcon, Merge, Scissors, Upload, Info } from "lucide-react";
import { formatBytes } from "../lib/pdf-utils";

export function ModeSelector({ mode, onChange }) {
  const items = [
    { id: "compress", label: "Kompres", description: "Kecilkan ukuran PDF", icon: Archive },
    { id: "image-to-pdf", label: "Gambar ke PDF", description: "Foto jadi PDF A4", icon: ImageIcon },
    { id: "merge", label: "Gabungkan", description: "Satukan beberapa PDF", icon: Merge },
    { id: "pages", label: "Atur halaman", description: "Hapus, putar, urutkan", icon: FileText },
    { id: "split", label: "Pisahkan", description: "Ambil halaman tertentu", icon: Scissors },
  ];
  return (
    <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 lg:grid lg:grid-cols-5 lg:overflow-visible" role="tablist" aria-label="Pilih alat PDF">
      {items.map((item) => {
        const Icon = item.icon;
        const active = mode === item.id;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.id)}
            className={`flex min-h-14 shrink-0 items-center gap-2.5 rounded-2xl border px-3 py-2 text-left transition lg:min-h-16 ${
              active ? "border-teal-700 bg-teal-700 text-white shadow-sm" : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
            }`}
          >
            <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${active ? "bg-white/15" : "bg-orange-50 text-orange-700"}`}>
              <Icon className="h-4 w-4" />
            </span>
            <span className="min-w-0">
              <span className="block whitespace-nowrap text-sm font-bold">{item.label}</span>
              <span className={`hidden text-[11px] lg:block ${active ? "text-white/75" : "text-zinc-500"}`}>{item.description}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function UploadArea({ mode, files, loading, onClick }) {
  const imageMode = mode === "image-to-pdf";
  const total = files.reduce((n, f) => n + (f.size || 0), 0);
  if (files.length) {
    return (
      <div className="rounded-2xl border border-zinc-200 bg-white p-3 shadow-sm">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-red-50 text-red-700">
            {imageMode ? <FileImage className="h-5 w-5" /> : <FileText className="h-5 w-5" />}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold text-zinc-900">{files.length === 1 ? files[0].name : `${files.length} file dipilih`}</p>
            <p className="text-xs text-zinc-500">{formatBytes(total)}</p>
          </div>
          <button
            type="button"
            onClick={onClick}
            disabled={loading}
            className="inline-flex min-h-10 shrink-0 items-center rounded-lg border border-zinc-200 px-3 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-50"
          >
            {mode === "merge" || imageMode ? "Ganti/tambah" : "Ganti file"}
          </button>
        </div>
      </div>
    );
  }
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={loading}
      className="group flex w-full flex-col items-center justify-center rounded-2xl border-2 border-dashed border-zinc-300 bg-white px-4 py-8 text-center transition hover:border-teal-600 hover:bg-teal-50/30 disabled:cursor-not-allowed disabled:opacity-60"
    >
      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-50 text-teal-700">
        {imageMode ? <FileImage className="h-5 w-5" /> : <Upload className="h-5 w-5" />}
      </span>
      <span className="mt-3 text-sm font-bold text-zinc-800">{imageMode ? "Pilih foto atau gambar" : mode === "merge" ? "Pilih beberapa PDF" : "Pilih file PDF"}</span>
      <span className="mt-1 text-xs text-zinc-500">{imageMode ? "JPG, PNG, WEBP, BMP, GIF · bisa langsung dari kamera HP" : mode === "merge" ? "Dua file atau lebih" : "Satu file PDF"}</span>
    </button>
  );
}

export function ColorModeSelector({ value, onChange, title }) {
  return <div className="mt-5"><div className="mb-2 text-xs font-semibold text-zinc-600">{title}</div><div className="grid gap-2 sm:grid-cols-2">
    {[{ id: "color", title: "Tetap Berwarna", description: "Pertahankan warna asli" }, { id: "grayscale", title: "Hitam Putih", description: "Ubah halaman menjadi grayscale" }].map((option) => <button key={option.id} type="button" onClick={() => onChange(option.id)} className={`rounded-xl border p-3 text-left ${value === option.id ? "border-zinc-900 bg-zinc-900 text-white" : "border-zinc-200 bg-white hover:bg-zinc-50"}`}><div className="flex items-center gap-2"><div className={`flex h-8 w-8 items-center justify-center rounded-lg ${option.id === "color" ? "bg-gradient-to-br from-pink-400 via-yellow-300 to-blue-500" : "bg-zinc-200"}`}><span className={`text-xs font-bold ${option.id === "color" ? "text-white" : "text-zinc-600"}`}>{option.id === "color" ? "A" : "◐"}</span></div><div><div className="text-xs font-bold">{option.title}</div><div className={`mt-0.5 text-[10px] ${value === option.id ? "text-zinc-300" : "text-zinc-400"}`}>{option.description}</div></div></div></button>)}
  </div></div>;
}

export function InfoItem({ label, value }) { return <div><div className="text-[9px] font-medium uppercase tracking-wide text-zinc-400">{label}</div><div className="mt-1 text-xs font-bold text-zinc-700">{value}</div></div>; }

export function SmallActionButton({ children, onClick, disabled, danger, title }) {
  return <button type="button" title={title} onClick={onClick} disabled={disabled} className={`flex h-8 items-center justify-center rounded-lg border text-xs transition ${danger ? "border-red-100 text-red-500 hover:bg-red-50" : "border-zinc-200 text-zinc-500 hover:bg-zinc-50"} disabled:cursor-not-allowed disabled:opacity-25`}>{children}</button>;
}

export function PdfNotes() {
  return (
    <details className="rounded-2xl border border-zinc-200 bg-white p-4 text-sm text-zinc-600">
      <summary className="flex min-h-6 cursor-pointer items-center gap-2 font-semibold text-zinc-700">
        <Info className="h-4 w-4 text-zinc-400" /> Catatan
      </summary>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-xs leading-5 text-zinc-500">
        <li>File asli tidak diubah; hasil dibuat sebagai file baru.</li>
        <li>Kompres mencari kualitas paling jelas yang muat di ukuran pilihan. Bila halaman perlu dijadikan gambar, teksnya tidak bisa dipilih atau dicari lagi.</li>
        <li>PDF yang sangat panjang butuh memori dan waktu lebih banyak untuk membuat pratinjau.</li>
        <li>Di HP, lokasi penyimpanan mengikuti browser (biasanya folder Unduhan).</li>
      </ul>
    </details>
  );
}

export { formatBytes };
