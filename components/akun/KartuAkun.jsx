"use client";

import { useRef, useState } from "react";
import { Camera, Loader2, Trash2 } from "lucide-react";
import FotoAkun from "./FotoAkun";
import { hapusFoto, namaPeran, unggahFoto, useAkun } from "@/lib/akun";
import { konfirmasiHapus } from "@/lib/konfirmasi";

/** Foto profil, nama, dan peran akun yang login. children: data tambahan di bawahnya. */
export default function KartuAkun({ children }) {
  const akun = useAkun();
  const input = useRef(null);
  const [sibuk, setSibuk] = useState(false);
  const [pesan, setPesan] = useState("");

  async function jalankan(proses) {
    setPesan("");
    setSibuk(true);
    try {
      await proses();
    } catch (err) {
      setPesan(err.message);
    } finally {
      setSibuk(false);
    }
  }

  return (
    <section className="rounded-xl border border-zinc-200 bg-white p-4">
      <div className="flex items-center gap-4">
        <FotoAkun src={akun?.foto} className="h-20 w-20" ikon="h-8 w-8" />
        <div className="min-w-0">
          <p className="truncate font-semibold text-zinc-900">{akun ? akun.nama : "Memuat..."}</p>
          <p className="text-sm text-zinc-500">{namaPeran(akun?.role)}</p>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => input.current?.click()}
          disabled={sibuk}
          className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#174C40] px-4 text-sm font-semibold text-white hover:bg-[#123d33] disabled:opacity-60 sm:h-10"
        >
          {sibuk ? <Loader2 size={15} className="animate-spin" /> : <Camera size={15} />}
          {akun?.foto ? "Ganti foto" : "Unggah foto"}
        </button>
        {akun?.foto ? (
          <button
            type="button"
            onClick={async (klik) => { if (!(await konfirmasiHapus("foto profil Anda"))) return; (() => jalankan(hapusFoto))(klik); }}
            disabled={sibuk}
            className="inline-flex h-11 items-center gap-2 rounded-lg border border-zinc-300 px-4 text-sm font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-60 sm:h-10"
          >
            <Trash2 size={15} /> Hapus foto
          </button>
        ) : null}
      </div>
      {pesan ? <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{pesan}</p> : null}
      <input
        ref={input}
        type="file"
        accept="image/*"
        aria-label="Pilih foto akun"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) jalankan(() => unggahFoto(file));
        }}
      />
      {children}
    </section>
  );
}
