/* eslint-disable react-hooks/set-state-in-effect */
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, Copy, FilePlus2, Loader2, MessageCircle, Pencil, RefreshCw, Search, Trash2, X } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useUnit } from "@/components/UnitContext";
import { OPSI_AWAL, dataDariPk, limitJuta, susunMemo } from "./memoText";
import { LapisKembali, useKembali } from "@/lib/kembali";
import { cariUnit, daftarUnit, warnaUnit } from "@/lib/unit";
import { konfirmasi } from "@/lib/konfirmasi";

const STORAGE_KEY = "josjis_memo_aktivasi";

const hariIni = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

// memo hanya disimpan untuk hari ini; ganti hari otomatis kosong
function bacaMemo() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const p = JSON.parse(raw);
    if (!p || p.date !== hariIni()) {
      localStorage.removeItem(STORAGE_KEY);
      return [];
    }
    return Array.isArray(p.items) ? p.items : [];
  } catch {
    return [];
  }
}

function simpanMemo(items) {
  try {
    if (items.length) localStorage.setItem(STORAGE_KEY, JSON.stringify({ date: hariIni(), items }));
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* penyimpanan perangkat tidak tersedia */
  }
}

// label, nama & warna unit dari Master Data > Unit
const GARIS = ["border-l-sky-500", "border-l-amber-500", "border-l-violet-500", "border-l-emerald-500", "border-l-rose-500"];
const UNIT_GAYA = new Proxy(
  {},
  {
    get: (_, kode) => {
      const u = cariUnit(kode);
      if (!u) return undefined;
      const i = Math.max(0, daftarUnit().findIndex((x) => x.value === u.value));
      return { label: u.label, nama: u.shortName, tone: warnaUnit(u.value), garis: GARIS[i % GARIS.length] };
    },
  },
);

function UnitBadge({ unit }) {
  const g = UNIT_GAYA[unit];
  if (!g) return <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[10px] font-semibold text-zinc-500">Unit ?</span>;
  return <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ring-1 ${g.tone}`}>{g.label}</span>;
}

const PK_KOLOM =
  "id, nama_debitur, nomor_aplikasi, jenis_pengajuan_kredit, limit_kredit, jangka_waktu, angsuran_kredit, nomor_handphone, tanggal_pk, status_pk";
const AGUNAN_KOLOM =
  "peran_agunan, jenis_agunan, nomor_sertifikat, nomor_bpkb, nama_pemilik, hubungan_dengan_debitur, luas_tanah, desa_kelurahan, status_pengikatan, created_at";

// ambil data terbaru satu PK beserta agunannya
async function ambilDataPk(pk) {
  let row = pk;
  if (!pk.nama_debitur) {
    const { data, error } = await supabase.from("pk").select(PK_KOLOM).eq("id", pk.id).maybeSingle();
    if (error) throw error;
    if (!data) throw new Error("PK ini sudah tidak ada di Database PK.");
    row = data;
  }
  const { data: ag, error: aErr } = await supabase.from("pk_agunan").select(AGUNAN_KOLOM).eq("pk_id", row.id).order("created_at");
  if (aErr) throw aErr;
  return dataDariPk(row, ag || []);
}

const uid = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

const inputCls =
  "h-11 w-full rounded-xl border border-zinc-300 bg-white px-3 text-base outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100 sm:h-10 sm:text-sm";

function Toggle({ checked, onChange, label, hint }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-zinc-200 px-3 py-2.5">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-emerald-700" />
      <span className="min-w-0">
        <span className="block text-sm font-medium text-zinc-800">{label}</span>
        {hint ? <span className="mt-0.5 block text-xs leading-5 text-zinc-500">{hint}</span> : null}
      </span>
    </label>
  );
}

/* ---------------- modal ---------------- */

function MemoModal({ unitKode, awal, onClose, onSave }) {
  const unitMemo = awal?.unit || unitKode;
  const [langkah, setLangkah] = useState(awal ? "isi" : "pilih");
  useKembali(() => setLangkah("pilih"), langkah === "isi" && !awal);
  const [q, setQ] = useState("");
  const [hasil, setHasil] = useState([]);
  const [mencari, setMencari] = useState(false);
  const [memuat, setMemuat] = useState(false);
  const [error, setError] = useState("");
  const [data, setData] = useState(awal?.data || null);
  const [opsi, setOpsi] = useState(awal?.opsi || OPSI_AWAL);
  const [teks, setTeks] = useState(awal?.teks || "");
  const [diubah, setDiubah] = useState(Boolean(awal?.diubah));
  const [tersalin, setTersalin] = useState(false);

  // teks otomatis mengikuti isian, kecuali sudah diedit manual
  useEffect(() => {
    if (data && !diubah) setTeks(susunMemo(data, opsi));
  }, [data, opsi, diubah]);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const esc = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", esc);
    };
  }, [onClose]);

  const cari = useCallback(async () => {
    setMencari(true);
    setError("");
    try {
      const { data: u, error: uErr } = await supabase.from("unit").select("id").eq("kode_unit", unitMemo).maybeSingle();
      if (uErr) throw uErr;
      let query = supabase
        .from("pk")
        .select(PK_KOLOM)
        .neq("status_pk", "LUNAS")
        .order("tanggal_pk", { ascending: false, nullsFirst: true })
        .order("created_at", { ascending: false })
        .limit(30);
      if (u?.id) query = query.eq("unit_id", u.id);
      const s = q.trim().replace(/[,()%*\\]/g, " ");
      if (s) query = query.or(`nama_debitur.ilike.%${s}%,nomor_aplikasi.ilike.%${s}%,rekening_kredit.ilike.%${s}%`);
      const { data: rows, error: pErr } = await query;
      if (pErr) throw pErr;
      setHasil(rows || []);
    } catch (err) {
      setError(err?.message || "Database PK gagal dimuat.");
    } finally {
      setMencari(false);
    }
  }, [q, unitMemo]);

  useEffect(() => {
    if (langkah !== "pilih") return undefined;
    const t = window.setTimeout(cari, 250);
    return () => window.clearTimeout(t);
  }, [cari, langkah]);

  async function pilihPk(pk) {
    setMemuat(true);
    setError("");
    try {
      setData(await ambilDataPk(pk));
      setOpsi({ ...OPSI_AWAL });
      setDiubah(false);
      setLangkah("isi");
    } catch (err) {
      setError(err?.message || "Data agunan gagal dimuat.");
    } finally {
      setMemuat(false);
    }
  }

  async function muatUlang() {
    if (!data?.pkId) return;
    if (diubah && !await konfirmasi("Teks memo sudah diedit manual. Muat ulang akan menyusun ulang teks dari data terbaru. Lanjutkan?")) return;
    setMemuat(true);
    setError("");
    try {
      setData(await ambilDataPk({ id: data.pkId }));
      setDiubah(false);
    } catch (err) {
      setError(err?.message || "Data PK gagal dimuat ulang.");
    } finally {
      setMemuat(false);
    }
  }

  async function salin() {
    try {
      await navigator.clipboard.writeText(teks);
      setTersalin(true);
      window.setTimeout(() => setTersalin(false), 1800);
    } catch {
      alert("Gagal menyalin. Salin langsung dari kotak teks.");
    }
  }

  function simpan(tutup = true) {
    onSave({ id: awal?.id || uid(), unit: unitMemo, data, opsi, teks, diubah, waktu: new Date().toISOString() });
    if (tutup) onClose();
  }

  const setO = (k) => (v) => {
    setOpsi((o) => ({ ...o, [k]: v }));
  };

  return (
    <div className="fixed inset-0 z-[150] flex items-end justify-center bg-zinc-950/50 sm:items-center sm:p-4" onMouseDown={onClose}>
      <LapisKembali tutup={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Memo Aktivasi"
        onMouseDown={(e) => e.stopPropagation()}
        style={{ maxHeight: "94dvh" }}
        className="flex w-full flex-col rounded-t-2xl bg-white shadow-2xl sm:max-w-4xl sm:rounded-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-zinc-200 px-4 py-3.5 sm:px-5">
          <div className="min-w-0">
            <h3 className="flex items-center gap-2 text-base font-bold text-zinc-900">
              {awal ? "Ubah Memo Aktivasi" : "Buat Memo Aktivasi"}
              <UnitBadge unit={unitMemo} />
            </h3>
            <p className="mt-0.5 truncate text-xs text-zinc-500">
              {langkah === "pilih" ? `Pilih debitur dari Database PK ${UNIT_GAYA[unitMemo]?.nama || unitMemo}` : data?.nama}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Tutup" className="-mr-1 rounded-lg p-2 text-zinc-400 hover:bg-zinc-100">
            <X size={18} />
          </button>
        </div>

        {langkah === "pilih" ? (
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="px-4 py-3 sm:px-5">
              <div className="relative">
                <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
                <input
                  autoFocus
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Cari nama debitur, nomor aplikasi, atau rekening"
                  className={`${inputCls} pl-9`}
                />
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4 sm:px-5">
              {error ? <p className="mb-2 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p> : null}
              {mencari && !hasil.length ? (
                <p className="flex items-center justify-center gap-2 py-10 text-sm text-zinc-500">
                  <Loader2 size={16} className="animate-spin" /> Memuat Database PK...
                </p>
              ) : !hasil.length ? (
                <p className="rounded-xl border border-dashed border-zinc-200 py-10 text-center text-sm text-zinc-400">Tidak ada PK yang cocok.</p>
              ) : (
                <ul className="space-y-2">
                  {hasil.map((p) => (
                    <li key={p.id}>
                      <button
                        type="button"
                        disabled={memuat}
                        onClick={() => pilihPk(p)}
                        className="w-full rounded-xl border border-zinc-200 px-3 py-3 text-left transition hover:border-emerald-300 hover:bg-emerald-50 disabled:opacity-60"
                      >
                        <p className="break-words text-sm font-semibold text-zinc-900">{p.nama_debitur}</p>
                        <p className="mt-0.5 break-all font-mono text-xs text-zinc-500">{p.nomor_aplikasi || "No. aplikasi belum ada"}</p>
                        <p className="mt-1 flex flex-wrap gap-x-3 text-xs text-zinc-600">
                          <span className="font-semibold">{p.jenis_pengajuan_kredit || "-"}</span>
                          <span>{p.limit_kredit ? limitJuta(p.limit_kredit) : "-"}</span>
                          <span>{p.jangka_waktu ? `${p.jangka_waktu} bln` : "-"}</span>
                        </p>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        ) : (
          <>
            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5">
              <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
                <div className="space-y-3">
                  <div className="rounded-xl bg-zinc-50 px-3 py-2.5 text-xs leading-5 text-zinc-600">
                    <p>
                      <b>{data?.jenis}</b> · {data?.limit ? limitJuta(data.limit) : "-"} · {data?.tenor ? `${data.tenor} bulan` : "-"} · Pengikatan{" "}
                      {data?.pengikatan}
                    </p>
                    <p className="mt-1 break-words">Jaminan: {data?.jaminan}</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={muatUlang}
                        disabled={memuat}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3 text-xs font-semibold text-zinc-700 disabled:opacity-60"
                      >
                        <RefreshCw size={14} className={memuat ? "animate-spin" : ""} />
                        Muat ulang dari Database PK
                      </button>
                      {!awal ? (
                        <button type="button" onClick={() => setLangkah("pilih")} className="h-9 px-1 text-xs font-semibold text-emerald-700 underline">
                          Ganti debitur
                        </button>
                      ) : null}
                    </div>
                    {error ? <p className="mt-2 rounded-lg bg-red-50 px-2 py-1.5 text-red-700">{error}</p> : null}
                  </div>
                  <Toggle checked={opsi.privy} onChange={setO("privy")} label="PK tidak menggunakan PrivyID" />
                  <Toggle checked={opsi.profil} onChange={setO("profil")} label="Profil, alamat, dokumen identitas sesuai Manpin" />
                  <Toggle
                    checked={opsi.ots}
                    onChange={setO("ots")}
                    label="OTS oleh SGP, BM, Penyelia dan virtual oleh MBCM"
                    hint="Termasuk kalimat form delegasi terlampir pada surat pernyataan debitur."
                  />
                  <Toggle
                    checked={opsi.bedaHp}
                    onChange={setO("bedaHp")}
                    label="Nomor HP debitur berbeda"
                    hint={data?.hpAplikasi ? `Nomor di aplikasi: ${data.hpAplikasi}` : "Tambahkan keterangan nomor HP yang aktif."}
                  />
                  {opsi.bedaHp ? (
                    <input
                      value={opsi.hpBaru}
                      onChange={(e) => setO("hpBaru")(e.target.value.replace(/[^\d+ -]/g, ""))}
                      inputMode="tel"
                      placeholder="Nomor HP yang aktif, mis. 0812xxxx"
                      className={inputCls}
                    />
                  ) : null}
                  {data?.jaminan === "-" ? (
                    <p className="text-xs leading-5 text-zinc-500">
                      Tanpa jaminan (KUR s.d. Rp100 juta, KUM s.d. Rp25 juta, atau belum ada agunan utama), jadi kalimat foto sertifikat tidak ditulis.
                    </p>
                  ) : null}
                </div>

                <div className="min-w-0 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-zinc-800">Teks memo</p>
                    {diubah ? (
                      <button
                        type="button"
                        onClick={() => {
                          setDiubah(false);
                          setTeks(susunMemo(data, opsi));
                        }}
                        className="text-xs font-semibold text-emerald-700 underline"
                      >
                        Susun ulang otomatis
                      </button>
                    ) : (
                      <span className="text-[11px] text-zinc-400">Bisa diedit</span>
                    )}
                  </div>
                  <textarea
                    value={teks}
                    onChange={(e) => {
                      setTeks(e.target.value);
                      setDiubah(true);
                    }}
                    rows={16}
                    className="block min-h-[300px] w-full resize-y rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-3 text-sm leading-6 outline-none focus:border-zinc-400 focus:ring-2 focus:ring-zinc-100"
                  />
                </div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 border-t border-zinc-200 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 sm:flex sm:justify-end sm:px-5">
              <button
                type="button"
                onClick={salin}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-zinc-200 px-4 text-sm font-semibold sm:h-10"
              >
                {tersalin ? <Check size={16} /> : <Copy size={16} />}
                {tersalin ? "Tersalin" : "Salin"}
              </button>
              <button
                type="button"
                onClick={() => {
                  simpan(false);
                  window.open(`https://wa.me/?text=${encodeURIComponent(teks)}`, "_blank", "noopener,noreferrer");
                }}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#25D366] px-4 text-sm font-semibold text-white sm:h-10"
              >
                <MessageCircle size={16} />
                WhatsApp
              </button>
              <button
                type="button"
                onClick={() => simpan(true)}
                className="col-span-2 inline-flex h-11 items-center justify-center rounded-xl bg-zinc-900 px-5 text-sm font-semibold text-white sm:h-10"
              >
                Simpan memo
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/* ---------------- halaman ---------------- */

export default function MemoAktivasiPage() {
  const { activeUnit } = useUnit();
  const unitKode = activeUnit?.value || "";
  const [items, setItems] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [modal, setModal] = useState(null); // { awal } atau { awal: null }
  const [tersalin, setTersalin] = useState("");
  const [filter, setFilter] = useState(unitKode);
  const [memuatId, setMemuatId] = useState("");

  useEffect(() => {
    setFilter(unitKode);
  }, [unitKode]);

  const tampil = useMemo(() => (filter === "SEMUA" ? items : items.filter((m) => m.unit === filter)), [items, filter]);

  async function muatUlangKartu(m) {
    if (!m.data?.pkId) return;
    if (m.diubah && !await konfirmasi("Teks memo ini sudah diedit manual. Muat ulang akan menyusun ulang teks dari data terbaru. Lanjutkan?")) return;
    setMemuatId(m.id);
    try {
      const data = await ambilDataPk({ id: m.data.pkId });
      simpan({ ...m, data, teks: susunMemo(data, m.opsi || OPSI_AWAL), diubah: false, waktu: new Date().toISOString() });
    } catch (err) {
      alert(err?.message || "Data PK gagal dimuat ulang.");
    } finally {
      setMemuatId("");
    }
  }

  useEffect(() => {
    setItems(bacaMemo());
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (loaded) simpanMemo(items);
  }, [items, loaded]);

  const tanggal = useMemo(() => {
    const [y, m, d] = hariIni().split("-");
    return `${d}/${m}/${y}`;
  }, []);

  function simpan(memo) {
    setItems((cur) => (cur.some((x) => x.id === memo.id) ? cur.map((x) => (x.id === memo.id ? memo : x)) : [memo, ...cur]));
  }

  async function hapus(memo) {
    if (!await konfirmasi(`Hapus memo ${memo.data?.nama || ""}?`)) return;
    setItems((cur) => cur.filter((x) => x.id !== memo.id));
  }

  async function salin(memo) {
    try {
      await navigator.clipboard.writeText(memo.teks);
      setTersalin(memo.id);
      window.setTimeout(() => setTersalin(""), 1800);
    } catch {
      alert("Gagal menyalin teks.");
    }
  }

  return (
    <div className="mx-auto w-full max-w-5xl space-y-4 pb-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-lg font-bold tracking-tight text-zinc-900 sm:text-xl">Memo Aktivasi</h1>
          <p className="mt-0.5 text-xs text-zinc-500">
            {unitKode} · {tanggal}. Memo tersimpan di perangkat ini hanya untuk hari ini.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModal({ awal: null })}
          className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-zinc-900 px-4 text-sm font-semibold text-white sm:h-10 sm:w-auto"
        >
          <FilePlus2 size={16} />
          Buat Memo Aktivasi
        </button>
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1">
        {[...daftarUnit().map((u) => [u.value, u.label]), ["SEMUA", "Semua"]].map(([k, l]) => {
          const n = k === "SEMUA" ? items.length : items.filter((m) => m.unit === k).length;
          const aktif = filter === k;
          const g = UNIT_GAYA[k];
          return (
            <button
              key={k}
              type="button"
              onClick={() => setFilter(k)}
              className={`inline-flex h-10 shrink-0 items-center gap-2 rounded-xl border px-4 text-sm font-semibold transition ${
                aktif ? (g ? `${g.tone} border-transparent ring-1` : "border-zinc-900 bg-zinc-900 text-white") : "border-zinc-200 bg-white text-zinc-600"
              }`}
            >
              {l}
              <span className={`rounded-full px-1.5 text-[11px] ${aktif ? "bg-white/70 text-zinc-800" : "bg-zinc-100 text-zinc-500"}`}>{n}</span>
            </button>
          );
        })}
      </div>

      {!tampil.length ? (
        <div className="rounded-2xl border border-dashed border-zinc-300 bg-white px-6 py-14 text-center">
          <p className="text-sm font-semibold text-zinc-700">
            Belum ada memo hari ini{filter !== "SEMUA" ? ` untuk ${UNIT_GAYA[filter]?.label}` : ""}
          </p>
          <p className="mt-1 text-xs text-zinc-500">Pilih debitur dari Database PK, lalu memo tersusun otomatis.</p>
        </div>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {tampil.map((m) => (
            <li
              key={m.id}
              className={`flex min-w-0 flex-col rounded-2xl border border-l-4 border-zinc-200 bg-white ${UNIT_GAYA[m.unit]?.garis || "border-l-zinc-300"}`}
            >
              <div className="flex items-start justify-between gap-2 border-b border-zinc-100 px-4 py-3">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-1.5 break-words text-sm font-bold text-zinc-900">
                    <UnitBadge unit={m.unit} />
                    {m.data?.nama}
                  </p>
                  <p className="mt-0.5 text-xs text-zinc-500">
                    {m.data?.jenis} · {m.data?.limit ? limitJuta(m.data.limit) : "-"} · {m.data?.pengikatan}
                  </p>
                </div>
                <span className="shrink-0 text-[11px] text-zinc-400">
                  {new Date(m.waktu).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}
                </span>
              </div>
              <pre className="max-h-56 min-w-0 flex-1 overflow-auto whitespace-pre-wrap break-words px-4 py-3 font-sans text-xs leading-5 text-zinc-700">
                {m.teks}
              </pre>
              <div className="grid grid-cols-5 gap-2 border-t border-zinc-100 p-3">
                <button type="button" onClick={() => salin(m)} className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-zinc-200 text-xs font-semibold">
                  {tersalin === m.id ? <Check size={15} /> : <Copy size={15} />}
                  <span className="hidden sm:inline">{tersalin === m.id ? "Tersalin" : "Salin"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent(m.teks)}`, "_blank", "noopener,noreferrer")}
                  className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#25D366] text-xs font-semibold text-white"
                >
                  <MessageCircle size={15} />
                  <span className="hidden sm:inline">WA</span>
                </button>
                <button
                  type="button"
                  onClick={() => muatUlangKartu(m)}
                  disabled={memuatId === m.id}
                  aria-label={`Muat ulang ${m.data?.nama} dari Database PK`}
                  title="Muat ulang dari Database PK"
                  className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-zinc-200 text-xs font-semibold disabled:opacity-60"
                >
                  <RefreshCw size={15} className={memuatId === m.id ? "animate-spin" : ""} />
                  <span className="hidden lg:inline">Muat</span>
                </button>
                <button type="button" onClick={() => setModal({ awal: m })} className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-zinc-200 text-xs font-semibold">
                  <Pencil size={15} />
                  <span className="hidden sm:inline">Ubah</span>
                </button>
                <button
                  type="button"
                  onClick={() => hapus(m)}
                  aria-label={`Hapus memo ${m.data?.nama}`}
                  className="inline-flex h-10 items-center justify-center rounded-xl border border-zinc-200 text-zinc-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {modal ? <MemoModal unitKode={unitKode} awal={modal.awal} onClose={() => setModal(null)} onSave={simpan} /> : null}
    </div>
  );
}
