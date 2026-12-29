"use client";

import { useEffect, useState } from "react";
import { Loader2, Lock, PackageSearch } from "lucide-react";
import { supabase } from "@/lib/supabase";

const MENU = { MANUAL: "Siatomic & Order Agunan Manual", DMS: "Siatomic & Order DMS" };
const normRek = (v) => String(v ?? "").replace(/\.0+$/, "").replace(/\D/g, "");
const kunciNama = (v) => String(v ?? "").trim().toUpperCase().replace(/\s+/g, " ");

/**
 * Agunan debitur di Siatomic (order agunan manual dan DMS) yang cocok dengan pinjaman yang akan Paid Off.
 * Cocok rekening: langsung dipilih bila masih tersedia. Cocok nama saja: ditampilkan, tidak dipilih otomatis.
 */
export async function cariAgunanTerkait({ unitId, rekening, nama }) {
  const rek = normRek(rekening);
  const key = kunciNama(nama);
  const syarat = [rek && `rekening_key.eq.${rek}`, key && `debitur_key.eq.${key.replace(/[,()"]/g, "")}`].filter(Boolean);
  if (!unitId || !syarat.length) return [];
  const { data, error } = await supabase
    .from("siatomic_data")
    .select("id, debitur, rekening_pinjaman, rekening_key, agunan_utama, moral_obligation, label, jenis_migrasi, nomor_folder, nomor_rak, kelengkapan, tanggal_migrasi, status, locked_by_name, status_dokumen")
    .eq("unit_id", unitId)
    .or(syarat.join(","))
    .order("no_urut")
    .limit(50);
  if (error) throw error;
  return (data || []).map((d) => ({ ...d, cocokRekening: Boolean(rek) && d.rekening_key === rek }));
}

export const bisaDiorder = (d) => d.status === "AVAILABLE" && String(d.label || "-").trim() !== "-";

export default function AgunanTerkait({ item, dipilih, setDipilih, onHasil }) {
  const [hasil, setHasil] = useState(null);
  const [galat, setGalat] = useState("");

  useEffect(() => {
    let hidup = true;
    setHasil(null);
    setGalat("");
    cariAgunanTerkait({ unitId: item.unitId, rekening: item.norek, nama: item.nama })
      .then((daftar) => {
        if (!hidup) return;
        setHasil(daftar);
        onHasil?.(daftar);
        setDipilih(new Set(daftar.filter((d) => d.cocokRekening && bisaDiorder(d)).map((d) => d.id)));
      })
      .catch((err) => {
        console.error("Cari agunan Siatomic:", err);
        if (hidup) setGalat("Data agunan di Siatomic gagal dicari. Coba tutup lalu buka lagi.");
      });
    return () => {
      hidup = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.unitId, item.norek, item.nama]);

  if (galat) return <p className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{galat}</p>;
  if (!hasil)
    return (
      <p className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50 p-3 text-sm text-zinc-600">
        <Loader2 className="h-4 w-4 animate-spin" /> Mencari agunan di Siatomic &amp; order agunan...
      </p>
    );

  if (!hasil.length)
    return (
      <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3 text-sm text-zinc-700">
        <p className="flex items-center gap-2 font-semibold">
          <PackageSearch className="h-4 w-4 text-zinc-500" /> Agunan tidak ditemukan
        </p>
        <p className="mt-1 text-xs text-zinc-600">
          Data {item.nama} tidak ada di {MENU.MANUAL} maupun {MENU.DMS}. Paid Off tetap bisa diproses tanpa order agunan.
        </p>
      </div>
    );

  const menu = [...new Set(hasil.map((d) => MENU[d.jenis_migrasi] || MENU.MANUAL))];
  return (
    <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/60 p-3">
      <p className="text-sm text-emerald-950">
        Data debitur <b>{item.nama}</b> ditemukan pada <b>{menu.join(" dan ")}</b>.
      </p>
      <ul className="space-y-2">
        {hasil.map((d) => {
          const boleh = bisaDiorder(d);
          return (
            <li key={d.id} className="rounded-lg border border-zinc-200 bg-white">
              <label className={`flex gap-3 p-3 ${boleh ? "cursor-pointer" : ""}`}>
                <input
                  type="checkbox"
                  checked={dipilih.has(d.id)}
                  disabled={!boleh}
                  onChange={(e) =>
                    setDipilih((cur) => {
                      const baru = new Set(cur);
                      if (e.target.checked) baru.add(d.id);
                      else baru.delete(d.id);
                      return baru;
                    })
                  }
                  aria-label={`Order agunan ${d.debitur}`}
                  className="mt-0.5 h-5 w-5 shrink-0 accent-emerald-700 disabled:opacity-40"
                />
                <span className="min-w-0 flex-1 text-sm">
                  <span className="block font-semibold text-zinc-900">
                    {d.debitur} <span className="font-mono text-xs font-normal text-zinc-500">{d.rekening_pinjaman}</span>
                  </span>
                  <span className="mt-0.5 block text-xs text-zinc-600">{MENU[d.jenis_migrasi] || MENU.MANUAL}</span>
                  <span className="mt-1 block whitespace-pre-line break-words text-zinc-800">
                    <b className="font-semibold">Agunan utama:</b> {d.agunan_utama || "-"}
                  </span>
                  {d.moral_obligation && d.moral_obligation !== "-" ? (
                    <span className="block whitespace-pre-line break-words text-zinc-800">
                      <b className="font-semibold">Moral obligasi:</b> {d.moral_obligation}
                    </span>
                  ) : null}
                  <span className="mt-1 block text-xs text-zinc-600">
                    {d.jenis_migrasi === "DMS" ? d.label : `Notasi ${d.label || "-"}`}
                    {d.kelengkapan ? ` · ${d.kelengkapan}` : ""}
                    {d.tanggal_migrasi ? ` · migrasi ${d.tanggal_migrasi}` : ""}
                  </span>
                  {!d.cocokRekening ? (
                    <span className="mt-1 block text-xs font-semibold text-amber-800">Cocok nama saja, rekening berbeda. Periksa dulu sebelum diorder.</span>
                  ) : null}
                  {d.status === "LOCKED" ? (
                    <span className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-zinc-700">
                      <Lock className="h-3 w-3" /> Sudah diorder oleh {d.locked_by_name || "pengguna lain"}
                    </span>
                  ) : !boleh ? (
                    <span className="mt-1 block text-xs font-semibold text-amber-800">Nomor notasi / folder belum diisi, belum bisa diorder.</span>
                  ) : null}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
