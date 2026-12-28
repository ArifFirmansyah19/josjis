"use client";

/** Tombol saring cepat di atas daftar: Semua, Sudah update, Belum update, Dicentang. */
export default function PilihKelompok({ opsi, nilai, onUbah, label = "Tampilkan" }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {opsi.map(([id, teks, jumlah]) => {
        const aktif = nilai === id;
        return (
          <button
            key={id}
            type="button"
            aria-pressed={aktif}
            onClick={() => onUbah(id)}
            className={`inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-sm font-semibold ${
              aktif ? "border-emerald-700 bg-emerald-700 text-white" : "border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50"
            }`}
          >
            {teks}
            <span
              className={`rounded-full px-1.5 text-xs tabular-nums ${aktif ? "bg-white/20 text-white" : "bg-zinc-100 text-zinc-600"}`}
            >
              {Number(jumlah || 0).toLocaleString("id-ID")}
            </span>
          </button>
        );
      })}
    </div>
  );
}
