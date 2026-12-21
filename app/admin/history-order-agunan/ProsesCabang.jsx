"use client";

import { useEffect, useState } from "react";
import { AlertCircle, Building2, Loader2, X } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { LapisKembali } from "@/lib/kembali";
import { labelUnit } from "@/lib/unit";

/*
 * Proses data di cabang: agunan hasil order yang sudah sampai di unit dipindahkan dari
 * History Order ke data agunan unit. Agunan Aktif dan Agunan Lunas satu tabel
 * (agunan_lunas_data), dibedakan status_pinjaman.
 */

export const TUJUAN = {
  PAID_OFF: "Agunan Lunas",
  OUTSTANDING: "Agunan Aktif",
};

const KE_AKTIF = [
  "TOP UP",
  "MIGRASI ULANG",
  "PENDINGAN NOTARIS SELESAI",
  "MIGRASI ULANG SAPU BERSIH",
];

/** Tujuan menurut keterangan order; kosong bila harus dipilih sendiri. */
export function tujuanOrder(keterangan) {
  const teks = String(keterangan || "").trim().toUpperCase();
  if (teks === "LUNAS") return "PAID_OFF";
  return KE_AKTIF.includes(teks) ? "OUTSTANDING" : "";
}

const rek = (value) => String(value || "").trim();

async function pindahkan(item, status, userId) {
  const { data: baru, error } = await supabase
    .from("agunan_lunas_data")
    .insert({
      unit_id: item.unit_id,
      unit_excel: item.kodeUnit,
      nama_debitur: item.debitur.trim(),
      nomor_rekening_pinjaman: rek(item.rekening_pinjaman) || null,
      jaminan_utama: item.agunan_utama || item.agunan_surat || null,
      moral_obligasi: item.moral_obligation || null,
      status_pinjaman: status,
      sumber_input: "MANUAL",
      created_by: userId,
      updated_by: userId,
    })
    .select("id")
    .single();
  if (error) throw error;

  // Keluarkan dari History; bila gagal, data yang baru dibuat dibatalkan supaya tidak dobel
  const { data: keluar, error: gagal } = await supabase
    .from("history_order_agunan_item")
    .delete()
    .eq("id", item.id)
    .select("id");
  if (gagal || !keluar?.length) {
    const batal = await supabase.from("agunan_lunas_data").delete().eq("id", baru.id);
    if (batal.error) {
      throw new Error(
        `Data sudah masuk ${TUJUAN[status]}, tetapi belum keluar dari History. Hapus manual di History.`,
      );
    }
    throw gagal || new Error("Data sudah tidak ada di History. Muat ulang halaman.");
  }
}

/**
 * items: baris history_order_agunan_item
 * onSelesai({ berhasil: [id], gagal: [pesan], ringkas })
 */
export default function ProsesCabang({ items, kodeUnit, onClose, onSelesai }) {
  const [ikut, setIkut] = useState(() => new Set(items.map((item) => item.id)));
  const [pilihan, setPilihan] = useState({});
  const [sudahAda, setSudahAda] = useState(null); // rekening -> "Agunan Aktif no. urut 12"
  const [galat, setGalat] = useState("");
  const [proses, setProses] = useState(false);

  useEffect(() => {
    let aktif = true;
    (async () => {
      const { data, error } = await supabase
        .from("agunan_lunas_data")
        .select("nomor_urut, nomor_rekening_pinjaman, status_pinjaman")
        .eq("unit_id", items[0].unit_id)
        .in("nomor_rekening_pinjaman", items.map((item) => rek(item.rekening_pinjaman)));
      if (!aktif) return;
      if (error) {
        setGalat(`Data agunan unit gagal diperiksa. ${error.message || ""}`);
        return;
      }
      setSudahAda(
        Object.fromEntries(
          (data || []).map((row) => [
            rek(row.nomor_rekening_pinjaman),
            `${TUJUAN[row.status_pinjaman]} no. urut ${row.nomor_urut}`,
          ]),
        ),
      );
    })();
    return () => {
      aktif = false;
    };
  }, [items]);

  const tujuan = (item) => tujuanOrder(item.keterangan) || pilihan[item.id] || "";
  const bentrok = (item) => sudahAda?.[rek(item.rekening_pinjaman)] || "";
  const terpilih = items.filter((item) => ikut.has(item.id) && !bentrok(item));
  const belumTujuan = terpilih.some((item) => !tujuan(item));
  const tutup = () => !proses && onClose();

  async function jalankan() {
    setProses(true);
    const berhasil = [];
    const gagal = [];
    const jumlah = { PAID_OFF: 0, OUTSTANDING: 0 };
    const { data: auth } = await supabase.auth.getUser();
    for (const item of terpilih) {
      try {
        await pindahkan({ ...item, kodeUnit }, tujuan(item), auth?.user?.id || null);
        berhasil.push(item.id);
        jumlah[tujuan(item)] += 1;
      } catch (error) {
        gagal.push(`${item.debitur}: ${error?.message || "gagal dipindahkan"}`);
      }
    }
    onSelesai({
      berhasil,
      gagal,
      ringkas: Object.keys(TUJUAN)
        .filter((key) => jumlah[key])
        .map((key) => `${jumlah[key]} data ke ${TUJUAN[key]}`)
        .join(", "),
    });
  }

  return (
    <div className="fixed inset-0 z-[75] flex items-end justify-center bg-black/60 md:items-center md:p-4" onClick={tutup}>
      <LapisKembali tutup={tutup} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Proses data di cabang"
        onClick={(event) => event.stopPropagation()}
        className="flex max-h-[92dvh] w-full flex-col rounded-t-2xl bg-white shadow-2xl md:max-w-xl md:rounded-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-4 py-3.5">
          <div>
            <h3 className="text-base font-bold text-slate-900">Proses data di cabang</h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Data pindah dari History ke data agunan {labelUnit(kodeUnit)}. PDF di folder ini tetap ada.
            </p>
          </div>
          <button type="button" onClick={tutup} disabled={proses} aria-label="Tutup" className="rounded-full bg-slate-100 p-2 text-slate-600 hover:bg-slate-200">
            <X className="h-5 w-5" />
          </button>
        </div>

        <ul className="min-h-0 flex-1 divide-y divide-slate-100 overflow-y-auto">
          {items.map((item) => {
            const ada = bentrok(item);
            const otomatis = tujuanOrder(item.keterangan);
            return (
              <li key={item.id} className="px-4 py-3">
                <label className={`flex items-start gap-3 ${ada ? "" : "cursor-pointer"}`}>
                  <input
                    type="checkbox"
                    checked={ikut.has(item.id) && !ada}
                    disabled={proses || Boolean(ada)}
                    onChange={() =>
                      setIkut((cur) => {
                        const baru = new Set(cur);
                        if (!baru.delete(item.id)) baru.add(item.id);
                        return baru;
                      })
                    }
                    className="mt-0.5 size-5 shrink-0 accent-[#003d79]"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block break-words text-sm font-bold text-slate-900">{item.debitur}</span>
                    <span className="block break-all font-mono text-xs text-slate-600">{item.rekening_pinjaman}</span>
                    <span className="mt-1 block whitespace-pre-line break-words text-xs text-slate-700">
                      {item.agunan_surat || item.agunan_utama || "-"}
                    </span>
                    <span className="mt-1.5 block text-xs text-slate-600">
                      Order: <b>{item.keterangan || "tanpa keterangan"}</b>
                      {otomatis && !ada ? (
                        <>
                          {" → "}
                          <b className={otomatis === "PAID_OFF" ? "text-emerald-700" : "text-[#003d79]"}>{TUJUAN[otomatis]}</b>
                        </>
                      ) : null}
                    </span>
                  </span>
                </label>
                {ada ? (
                  <p className="ml-8 mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900 ring-1 ring-amber-200">
                    Rekening ini sudah ada di {ada}, jadi tidak dipindahkan supaya tidak dobel.
                  </p>
                ) : !otomatis ? (
                  <select
                    value={pilihan[item.id] || ""}
                    onChange={(event) => setPilihan((cur) => ({ ...cur, [item.id]: event.target.value }))}
                    disabled={proses}
                    aria-label={`Tujuan ${item.debitur}`}
                    className="ml-8 mt-2 h-11 w-[calc(100%-2rem)] rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm"
                  >
                    <option value="">Pilih tujuan...</option>
                    <option value="OUTSTANDING">Agunan Aktif (belum lunas)</option>
                    <option value="PAID_OFF">Agunan Lunas</option>
                  </select>
                ) : null}
              </li>
            );
          })}
        </ul>

        <div className="border-t border-slate-200 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
          {galat ? (
            <p className="mb-2 flex items-start gap-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {galat}
            </p>
          ) : null}
          <button
            type="button"
            onClick={jalankan}
            disabled={proses || !sudahAda || !terpilih.length || belumTujuan}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#003d79] text-sm font-bold text-white hover:bg-[#002b57] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {proses || (!sudahAda && !galat) ? <Loader2 className="h-4 w-4 animate-spin" /> : <Building2 className="h-4 w-4" />}
            {proses ? "Memindahkan..." : `Pindahkan ${terpilih.length} data`}
          </button>
        </div>
      </div>
    </div>
  );
}
