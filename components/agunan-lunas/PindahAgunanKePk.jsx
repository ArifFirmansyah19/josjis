"use client";

// Pindahkan satu agunan (per SHM) dari Agunan Lunas ke pinjaman baru di database PK.
// Alur: cari PK tujuan → pilih status agunan (Utama / Moral Obligation) dan
// apakah ditautkan ke agunan yang sudah tercatat di PK itu → proses.
// Semua langkah di database dijalankan sekaligus oleh fungsi pindah_agunan_lunas.

import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRightLeft, Check, Loader2, Search, X } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { LapisKembali } from "@/lib/kembali";

// Koma yang diikuti SHM/SHGB/... memulai agunan baru (sama dengan fungsi agunan_lunas_pisah di database)
const BATAS = /,\s*(?=(?:SHM|SHGB|HGB|AJB|SKT|BPKB|SERTIFIKAT)(?![A-Za-z]))/i;

export function pisahAgunanLunas(teks) {
  return String(teks || "")
    .split(BATAS)
    .map((x) => x.trim())
    .filter(Boolean);
}

const nomorDari = (teks) =>
  (String(teks || "").match(/(?:SHM|SERTIFIKAT|SHGB|HGB)[^0-9]{0,12}?([0-9][0-9.]*)/i) || [])[1]?.replace(/\.$/, "") || "";

const PERAN = [
  { value: "UTAMA", label: "Agunan Utama" },
  { value: "MORAL_OBLIGATION", label: "Moral Obligation" },
];

function pesanGalat(err) {
  const m = String(err?.message || "");
  if (/failed to fetch|networkerror|load failed/i.test(m)) return "Koneksi terputus. Periksa internet Anda lalu coba lagi.";
  if (err?.code === "42501") return "Hanya Admin yang boleh memindahkan agunan.";
  return m || "Agunan gagal dipindahkan.";
}

export default function PindahAgunanKePk({ item, kolom, uraian, onClose, onSelesai }) {
  const [cari, setCari] = useState(item?.nama_debitur || "");
  const [hasil, setHasil] = useState([]);
  const [memuat, setMemuat] = useState(false);
  const [galat, setGalat] = useState("");
  const [pk, setPk] = useState(null);
  const [agunanPk, setAgunanPk] = useState([]);
  const [peran, setPeran] = useState(kolom === "MORAL" ? "MORAL_OBLIGATION" : "UTAMA");
  const [tautan, setTautan] = useState(""); // "" = agunan baru, selain itu id pk_agunan
  const [proses, setProses] = useState(false);
  const nomor = nomorDari(uraian);

  // pencarian PK (nama debitur, rekening, nomor PK)
  useEffect(() => {
    const q = cari.trim().replace(/[,%()"]/g, "");
    if (q.length < 2) {
      setHasil([]);
      return;
    }
    let batal = false;
    const t = setTimeout(async () => {
      setMemuat(true);
      setGalat("");
      const { data, error } = await supabase
        .from("pk")
        .select("id, nama_debitur, rekening_kredit, nomor_pk, tanggal_pk, status_pk, jenis_pengajuan_kredit, unit:unit_id(nama_unit, kode_unit)")
        .or(`nama_debitur.ilike.%${q}%,rekening_kredit.ilike.%${q}%,nomor_pk.ilike.%${q}%`)
        .order("tanggal_pk", { ascending: false, nullsFirst: false })
        .limit(30);
      if (batal) return;
      setMemuat(false);
      if (error) setGalat(pesanGalat(error));
      else setHasil(data || []);
    }, 300);
    return () => {
      batal = true;
      clearTimeout(t);
    };
  }, [cari]);

  // agunan yang sudah tercatat di PK tujuan
  useEffect(() => {
    if (!pk) return;
    let batal = false;
    (async () => {
      const { data, error } = await supabase
        .from("pk_agunan")
        .select("id, jenis_agunan, nomor_sertifikat, nama_pemilik, peran_agunan, asal_agunan_lunas")
        .eq("pk_id", pk.id)
        .order("created_at");
      if (batal) return;
      if (error) {
        setGalat(pesanGalat(error));
        return;
      }
      const daftar = data || [];
      setAgunanPk(daftar);
      // SHM dengan nomor yang sama sudah ada di PK → sarankan ditautkan, bukan dibuat dobel
      const sama = nomor && daftar.find((a) => String(a.nomor_sertifikat || "").replace(/\D/g, "") === nomor.replace(/\D/g, "") && !a.asal_agunan_lunas);
      setTautan(sama ? sama.id : "");
      if (sama?.peran_agunan) setPeran(sama.peran_agunan);
    })();
    return () => {
      batal = true;
    };
  }, [pk, nomor]);

  const pilihanTautan = useMemo(() => agunanPk.filter((a) => !a.asal_agunan_lunas), [agunanPk]);

  async function jalankan() {
    if (!pk || proses) return;
    setProses(true);
    setGalat("");
    const { error } = await supabase.rpc("pindah_agunan_lunas", {
      p_lunas_id: item.id,
      p_kolom: kolom,
      p_uraian: uraian,
      p_pk_id: pk.id,
      p_peran: peran,
      p_pk_agunan_id: tautan || null,
    });
    setProses(false);
    if (error) {
      setGalat(pesanGalat(error));
      return;
    }
    onSelesai?.(`${uraian} dipindah ke pinjaman ${pk.nama_debitur}${pk.nomor_pk ? ` (${pk.nomor_pk})` : ""}.`);
  }

  return (
    <div className="fixed inset-0 z-[150] flex items-end justify-center bg-slate-950/50 p-0 sm:items-center sm:p-4">
      <LapisKembali tutup={onClose} />
      <div className="flex max-h-[94dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-4 py-4 sm:px-5">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-400">PINDAHKAN KE PINJAMAN BARU</p>
            <h2 className="mt-1 break-words text-base font-bold text-slate-900">{uraian}</h2>
            <p className="mt-1 text-xs text-slate-500">
              Dari {item.nama_debitur}
              {item.nomor_rekening_pinjaman ? ` · Rek ${item.nomor_rekening_pinjaman}` : ""}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Tutup" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100">
            <X size={19} />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
          {!pk ? (
            <>
              <label className="block">
                <span className="mb-1.5 block text-xs font-semibold text-slate-600">Cari pinjaman tujuan (nama debitur, rekening, atau nomor PK)</span>
                <div className="relative">
                  <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    autoFocus
                    value={cari}
                    onChange={(e) => setCari(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 py-3 pl-9 pr-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                    placeholder="Ketik minimal 2 huruf"
                  />
                </div>
              </label>
              {memuat ? (
                <p className="flex items-center gap-2 text-sm text-slate-500">
                  <Loader2 size={15} className="animate-spin" /> Mencari...
                </p>
              ) : cari.trim().length >= 2 && !hasil.length ? (
                <p className="text-sm text-slate-500">Tidak ada PK yang cocok.</p>
              ) : null}
              <ul className="space-y-2">
                {hasil.map((h) => (
                  <li key={h.id}>
                    <button
                      type="button"
                      onClick={() => setPk(h)}
                      className="w-full rounded-xl border border-slate-200 p-3 text-left hover:border-blue-300 hover:bg-blue-50"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="min-w-0 break-words text-sm font-semibold text-slate-900">{h.nama_debitur}</span>
                        <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${h.status_pk === "AKTIF" ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>
                          {h.status_pk || "-"}
                        </span>
                      </div>
                      <p className="mt-1 break-words text-xs text-slate-500">
                        Rek {h.rekening_kredit || "-"} · {h.nomor_pk || "Nomor PK belum ada"}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-400">
                        {h.unit?.nama_unit || h.unit?.kode_unit || ""}
                        {h.jenis_pengajuan_kredit ? ` · ${h.jenis_pengajuan_kredit}` : ""}
                      </p>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <>
              <div className="rounded-xl border border-blue-200 bg-blue-50 p-3">
                <p className="text-xs font-semibold text-blue-700">Pinjaman tujuan</p>
                <p className="mt-1 break-words text-sm font-bold text-slate-900">{pk.nama_debitur}</p>
                <p className="mt-0.5 break-words text-xs text-slate-600">
                  Rek {pk.rekening_kredit || "-"} · {pk.nomor_pk || "Nomor PK belum ada"}
                </p>
                <button type="button" onClick={() => setPk(null)} className="mt-2 inline-flex min-h-11 items-center gap-1 text-xs font-semibold text-blue-700">
                  <ArrowLeft size={14} /> Ganti pinjaman
                </button>
              </div>

              <fieldset>
                <legend className="mb-2 text-xs font-semibold text-slate-600">Status agunan di pinjaman baru</legend>
                <div className="grid grid-cols-2 gap-2">
                  {PERAN.map((p) => (
                    <label key={p.value} className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold ${peran === p.value ? "border-blue-500 bg-blue-50 text-blue-800" : "border-slate-200 text-slate-700"}`}>
                      <input type="radio" name="peran" value={p.value} checked={peran === p.value} onChange={() => setPeran(p.value)} className="h-4 w-4" />
                      {p.label}
                    </label>
                  ))}
                </div>
              </fieldset>

              {pilihanTautan.length > 0 && (
                <fieldset>
                  <legend className="mb-2 text-xs font-semibold text-slate-600">Agunan ini di PK tujuan</legend>
                  <div className="space-y-2">
                    <label className={`flex min-h-11 cursor-pointer items-start gap-2 rounded-xl border px-3 py-2 text-sm ${!tautan ? "border-blue-500 bg-blue-50" : "border-slate-200"}`}>
                      <input type="radio" name="tautan" checked={!tautan} onChange={() => setTautan("")} className="mt-0.5 h-4 w-4" />
                      <span>Tambahkan sebagai agunan baru</span>
                    </label>
                    {pilihanTautan.map((a) => (
                      <label key={a.id} className={`flex min-h-11 cursor-pointer items-start gap-2 rounded-xl border px-3 py-2 text-sm ${tautan === a.id ? "border-blue-500 bg-blue-50" : "border-slate-200"}`}>
                        <input type="radio" name="tautan" checked={tautan === a.id} onChange={() => setTautan(a.id)} className="mt-0.5 h-4 w-4" />
                        <span className="min-w-0 break-words">
                          Sama dengan yang sudah tercatat: {a.jenis_agunan === "SHM_NIB" ? "SHM NIB" : a.jenis_agunan} {a.nomor_sertifikat || ""}
                          {a.nama_pemilik ? ` an ${a.nama_pemilik}` : ""}
                        </span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              )}

              <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
                Setelah diproses, agunan ini hilang dari Agunan Lunas {item.nama_debitur}, dan di PK {pk.nama_debitur} tercatat sebagai agunan dari pinjaman an. {item.nama_debitur}
                {item.nomor_rekening_pinjaman ? `, rek ${item.nomor_rekening_pinjaman}` : ""}
                {item.nomor_pk ? `, PK ${item.nomor_pk}` : ""}. Riwayat pemindahan tetap tersimpan.
              </p>
            </>
          )}
          {galat && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{galat}</p>}
        </div>

        {pk && (
          <div className="flex gap-2 border-t border-slate-200 p-4">
            <button type="button" onClick={onClose} className="min-h-11 flex-1 rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 sm:flex-none">
              Batal
            </button>
            <button
              type="button"
              onClick={jalankan}
              disabled={proses}
              className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
            >
              {proses ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
              Proses Pindah
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// Daftar agunan per SHM di detail Agunan Lunas + riwayat yang sudah dipindah
export function DaftarAgunanPerShm({ item, isAdmin, onPilih }) {
  const [riwayat, setRiwayat] = useState([]);
  useEffect(() => {
    if (!isAdmin || !item?.id) return;
    let batal = false;
    supabase
      .from("agunan_lunas_pindah")
      .select("id, uraian, peran_agunan, info_pk, created_at")
      .eq("agunan_lunas_id", item.id)
      .order("created_at")
      .then(({ data }) => {
        if (!batal) setRiwayat(data || []);
      });
    return () => {
      batal = true;
    };
  }, [item?.id, item?.jaminan_utama, item?.moral_obligasi, isAdmin]);

  const daftar = [
    ...pisahAgunanLunas(item?.jaminan_utama).map((u) => ({ kolom: "UTAMA", uraian: u })),
    ...pisahAgunanLunas(item?.moral_obligasi).map((u) => ({ kolom: "MORAL", uraian: u })),
  ];
  if (!isAdmin || (!daftar.length && !riwayat.length)) return null;

  return (
    <section>
      <h3 className="mb-2 flex items-center gap-2 text-sm font-bold text-slate-800">
        <ArrowRightLeft size={16} />
        Agunan per SHM
      </h3>
      <ul className="space-y-2">
        {daftar.map((d, i) => (
          <li key={`${d.kolom}-${i}`} className="flex flex-col gap-2 rounded-xl border border-slate-200 p-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-slate-400">{d.kolom === "UTAMA" ? "Jaminan Utama" : "Moral Obligasi"}</p>
              <p className="break-words text-sm font-semibold text-slate-800">{d.uraian}</p>
            </div>
            <button
              type="button"
              onClick={() => onPilih(d)}
              className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3 text-xs font-semibold text-blue-800 hover:bg-blue-100"
            >
              <ArrowRightLeft size={14} />
              Pakai di Pinjaman Baru
            </button>
          </li>
        ))}
        {riwayat.map((r) => (
          <li key={r.id} className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-3">
            <p className="break-words text-sm font-semibold text-slate-500 line-through">{r.uraian}</p>
            <p className="mt-1 break-words text-xs text-slate-600">
              Sudah dipindah ke pinjaman an. {r.info_pk?.nama || "-"}
              {r.info_pk?.rekening ? `, rek ${r.info_pk.rekening}` : ""}
              {r.info_pk?.nomor_pk ? `, PK ${r.info_pk.nomor_pk}` : ""} ({r.peran_agunan === "UTAMA" ? "Utama" : "Moral Obligation"})
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
