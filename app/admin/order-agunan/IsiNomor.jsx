"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { Dialog, btnGhost, btnPrimary } from "../pk/components/ui";

const input =
  "h-11 w-full min-w-0 rounded-lg border border-zinc-300 bg-white px-3 text-base tabular-nums outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100 sm:text-sm";
const angka = (v) => v.replace(/\D/g, "");

/** Kolom isian nomor: notasi untuk Manual, folder dan rak untuk DMS. */
export function IsianNomor({ dms, nilai, onUbah, nama = "" }) {
  return dms ? (
    <div className="grid grid-cols-2 gap-2">
      {[
        ["folder", "Nomor folder"],
        ["rak", "Nomor rak"],
      ].map(([kunci, label]) => (
        <label key={kunci} className="block min-w-0">
          <span className="mb-1 block text-xs font-medium text-zinc-600">{label}</span>
          <input
            inputMode="numeric"
            value={nilai[kunci] || ""}
            onChange={(e) => onUbah({ ...nilai, [kunci]: angka(e.target.value) })}
            aria-label={nama ? `${label} ${nama}` : label}
            className={input}
          />
        </label>
      ))}
    </div>
  ) : (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-zinc-600">Nomor notasi (label)</span>
      <input
        inputMode="numeric"
        value={nilai.label || ""}
        onChange={(e) => onUbah({ ...nilai, label: e.target.value })}
        aria-label={nama ? `Nomor notasi ${nama}` : "Nomor notasi"}
        className={input}
      />
    </label>
  );
}

export const nomorLengkap = (dms, n = {}) => (dms ? Boolean(n.folder && n.rak) : Boolean(String(n.label || "").trim()));
export const keKolomNomor = (dms, n) => (dms ? { nomor_folder: n.folder || null, nomor_rak: n.rak || null } : { label: String(n.label || "").trim() || "-" });

/** Daftar data yang belum bernomor; yang diisi saja yang disimpan. */
export default function IsiNomor({ items, dms, unit, onClose, onSelesai }) {
  const [isi, setIsi] = useState({});
  const [cari, setCari] = useState("");
  const [simpan, setSimpan] = useState(false);
  const [galat, setGalat] = useState("");

  const mulai = items.filter((i) => Object.values(isi[i.id] || {}).some(Boolean));
  const siap = mulai.filter((i) => nomorLengkap(dms, isi[i.id]));
  const q = cari.trim().toLowerCase();
  const tampil = q ? items.filter((i) => `${i.debitur} ${i.rekeningPinjaman} ${i.agunanUtama}`.toLowerCase().includes(q)) : items;

  async function kirim(e) {
    e.preventDefault();
    if (siap.length < mulai.length) {
      setGalat("Nomor folder dan nomor rak harus diisi dua-duanya.");
      return;
    }
    setSimpan(true);
    setGalat("");
    const gagal = [];
    for (const item of siap) {
      const { data, error } = await supabase.from("siatomic_data").update(keKolomNomor(dms, isi[item.id])).eq("id", item.id).select("id");
      if (error || !data?.length) gagal.push(item.debitur);
    }
    setSimpan(false);
    await onSelesai(siap.length - gagal.length);
    if (gagal.length) setGalat(`Belum tersimpan: ${gagal.join(", ")}. Coba simpan lagi.`);
    else onClose();
  }

  return (
    <Dialog
      title={`${items.length} data belum berlabel`}
      subtitle={`${unit}. ${dms ? "Isi nomor folder dan rak" : "Isi nomor notasi"} supaya agunannya bisa diorder.`}
      onClose={onClose}
      busy={simpan}
      footer={
        <>
          <button type="button" onClick={onClose} disabled={simpan} className={btnGhost}>
            Tutup
          </button>
          <button type="submit" form="form-isi-nomor" disabled={simpan || !mulai.length} className={btnPrimary}>
            {simpan ? <Loader2 size={15} className="animate-spin" /> : null}
            {simpan ? "Menyimpan..." : mulai.length ? `Simpan ${mulai.length} nomor` : "Simpan"}
          </button>
        </>
      }
    >
      <form id="form-isi-nomor" onSubmit={kirim}>
        {galat ? <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{galat}</p> : null}
        {items.length > 5 ? (
          <input type="search" value={cari} onChange={(e) => setCari(e.target.value)} placeholder="Cari nama atau rekening" aria-label="Cari nama atau rekening" className={`${input} mb-2`} />
        ) : null}
        <ul className="divide-y divide-zinc-200">
          {tampil.map((item) => (
            <li key={item.id} className="py-3">
              <p className="break-words text-sm font-bold text-zinc-900">{item.debitur}</p>
              <p className="text-xs text-zinc-500">{item.rekeningPinjaman}</p>
              <p className="mb-2 whitespace-pre-line break-words text-xs text-zinc-600">{item.agunanUtama}</p>
              <IsianNomor dms={dms} nilai={isi[item.id] || {}} nama={item.debitur} onUbah={(v) => setIsi((lama) => ({ ...lama, [item.id]: v }))} />
            </li>
          ))}
        </ul>
        {!tampil.length ? <p className="py-8 text-center text-sm text-zinc-500">Tidak ada data yang cocok.</p> : null}
      </form>
    </Dialog>
  );
}
