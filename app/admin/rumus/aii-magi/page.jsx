"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Download, Eraser, Loader2, Pencil, RotateCcw, Search } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useUnit } from "@/components/UnitContext";
import { btnGhost, btnPrimary, useToast } from "../../pk/components/ui";
import { Kertas } from "../../preview-migrasi/Previews";
import { hitungUsia } from "./magiHitung";
import {
  CATATAN,
  DATA_KOSONG,
  JUDUL,
  LOGO_URL,
  SUBJUDUL,
  buatPdfMagi,
  dataDariPk,
  modelMagi,
  namaFile,
  ribuan,
  tanggalExcel,
  waktuDibuat,
} from "./magiDocs";

/* Kalkulator AII MAGI (Proteksi Kecelakaan Diri Plus): data dari Database PK unit aktif, hasil PDF. */

const UNIT_GAYA = {
  JKK1: { label: "JKK 1", tone: "bg-sky-100 text-sky-800 ring-sky-200" },
  JKK2: { label: "JKK 2", tone: "bg-amber-100 text-amber-800 ring-amber-200" },
};

function UnitBadge({ kode }) {
  const g = UNIT_GAYA[kode] || { label: kode || "-", tone: "bg-zinc-100 text-zinc-600 ring-zinc-200" };
  return <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ring-1 ${g.tone}`}>{g.label}</span>;
}

const inputCls =
  "h-11 w-full rounded-lg border border-zinc-300 bg-white px-3 text-base outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100 sm:h-10 sm:text-sm";

const pesan = (err, cadangan) => {
  const m = String(err?.message || "");
  if (/row-level security|permission denied|42501/i.test(m + String(err?.code || ""))) return "Akses ditolak.";
  return m || cadangan;
};

function Isian({ label, children, className = "", wajib = false }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1 block text-xs font-semibold text-zinc-600">
        {label}
        {wajib ? <span className="text-red-600"> *</span> : null}
      </span>
      {children}
    </label>
  );
}

/* ---------------- pratinjau ---------------- */

function Baris({ label, nilai, hijau, tengah, bold, merah, jarak = 6 }) {
  return (
    <div style={{ marginBottom: jarak }}>
      <div className="flex items-center text-[15px]">
        <span className="flex-1">{label}</span>
        <span className="w-[18px]">:</span>
        <span
          className={`h-[24px] w-[190px] px-1.5 leading-[24px] ${tengah ? "text-center" : "text-right"} ${bold ? "font-bold" : ""}`}
          style={{ background: hijau ? "#daf2d0" : "transparent" }}
        >
          {nilai}
        </span>
      </div>
      {merah ? <p className="text-right text-[10px] text-red-600">{merah}</p> : null}
    </div>
  );
}

function PreviewMagi({ d, m, mode, dibuat, unitLabel }) {
  return (
    <Kertas width={794} height={1123} mode={mode}>
      <div style={{ padding: "53px 45px", fontFamily: "Arial, Helvetica, sans-serif" }} className="text-black">
        <div className="flex h-[756px] flex-col border-2 border-black px-[30px] pt-[15px]">
          <div className="flex items-start gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={LOGO_URL} alt="AXA" className="h-[42px] w-[42px]" />
            <div className="flex-1 py-1.5 text-center" style={{ background: "#fce4d6" }}>
              <p className="text-[16px] font-bold underline">{JUDUL}</p>
              <p className="text-[11px] font-bold">{SUBJUDUL}</p>
            </div>
          </div>

          <div className="ml-[54px] mt-5 space-y-1 border-b border-zinc-300 pb-3 text-[13px]">
            {[
              ["Nama Tertanggung", d.nama || "-"],
              ["No. Rekening", d.rekening || "-"],
              ["Nomor PK", d.nomorPk || "-"],
              ["Unit", unitLabel || "-"],
            ].map(([k, v]) => (
              <p key={k} className="flex">
                <span className="w-[144px] shrink-0">{k}</span>
                <span className="truncate font-bold">: {v}</span>
              </p>
            ))}
          </div>

          <div className="ml-[54px] mt-6">
            <Baris label="Nilai Pertanggungan (Rupiah)" nilai={ribuan(d.nilaiPertanggungan)} hijau />
            <Baris label="Tanggal Lahir Tertanggung" nilai={tanggalExcel(d.tanggalLahir)} hijau />
            <Baris label="Jangka Waktu Pertanggungan (Bulan)" nilai={d.jangkaWaktu} hijau />
            <Baris label="Tanggal Mulai Asuransi" nilai={tanggalExcel(d.tanggalMulai)} hijau />
            <Baris label="Tanggal Akhir Asuransi" nilai={tanggalExcel(m.akhir)} jarak={38} />
            <Baris label="Usia Tertanggung Pada Saat Mulai Asuransi (Tahun)" nilai={m.usia ?? ""} tengah merah={m.peringatanUsia} jarak={38} />
            <Baris label="Tarif Premi (%)" nilai={m.tarifTeks} tengah />
            <Baris label="Premi" nilai={m.premiTeks} bold jarak={16} />
            <p className="text-[10px]">Catatan:</p>
            {CATATAN.map((c) => (
              <p key={c} className="text-[10px]">
                {c}
              </p>
            ))}
            <div className="mt-0.5 h-[3px] w-[430px] bg-black" />

            <div className="mt-7 bg-zinc-100 px-3 py-2.5 text-[12px]">
              <p className="font-bold">Keterangan Premi</p>
              <p className="mt-1">{m.ketDefault}</p>
              <p className={`font-bold ${m.manual ? "text-red-700" : ""}`}>{m.ketStatus}</p>
            </div>
          </div>

          <div className="mt-auto flex justify-between pb-3 text-[10.5px] text-zinc-500">
            <span>Tanggal Dibuat {dibuat}</span>
            <span>Versi kalkulator 2.1</span>
          </div>
        </div>
      </div>
    </Kertas>
  );
}

/* ---------------- pemilih PK ---------------- */

function PilihPk({ unit, terpilih, onPilih }) {
  const [q, setQ] = useState("");
  const [rows, setRows] = useState([]);
  const [disembunyikan, setDisembunyikan] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    const t = window.setTimeout(async () => {
      setLoading(true);
      setError("");
      let query = supabase
        .from("pk")
        .select("id, nama_debitur, tanggal_lahir, rekening_kredit, rekening_tabungan, nomor_pk, tanggal_pk, jangka_waktu, limit_kredit, jenis_pengajuan_kredit")
        .eq("unit_id", unit.id)
        .order("tanggal_pk", { ascending: false, nullsFirst: false })
        .limit(40);
      const s = q.trim().replace(/[,()%*\\]/g, " ");
      if (s) query = query.or(`nama_debitur.ilike.%${s}%,nomor_pk.ilike.%${s}%,nomor_ktp.ilike.%${s}%,rekening_kredit.ilike.%${s}%`);
      const { data, error: e } = await query;
      if (!alive) return;
      if (e) setError(pesan(e, "Database PK gagal dimuat."));
      else {
        // PK dengan usia di luar tabel tarif (18-51 tahun pada tanggal PK) tidak ditampilkan
        const semua = data || [];
        const boleh = semua.filter((p) => {
          const u = hitungUsia(p.tanggal_lahir, p.tanggal_pk);
          return u === null || (u >= 18 && u <= 51);
        });
        setRows(boleh);
        setDisembunyikan(semua.length - boleh.length);
      }
      setLoading(false);
    }, 250);
    return () => {
      alive = false;
      window.clearTimeout(t);
    };
  }, [q, unit.id]);

  return (
    <div className="space-y-2 rounded-xl border border-zinc-200 bg-white p-3">
      <p className="text-sm font-bold text-zinc-800">Pilih dari Database PK</p>
      <div className="relative">
        <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari nama, nomor PK, KTP, rekening" className={`${inputCls} pl-9`} />
      </div>
      {error ? <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p> : null}
      {disembunyikan > 0 ? (
        <p className="text-[11px] text-zinc-500">{disembunyikan} PK tidak ditampilkan karena usia debitur di luar 18-51 tahun.</p>
      ) : null}
      <div className="max-h-56 space-y-1.5 overflow-y-auto lg:max-h-[16rem]">
        {loading && !rows.length ? (
          <p className="flex items-center gap-2 py-4 text-sm text-zinc-500">
            <Loader2 size={15} className="animate-spin" /> Memuat...
          </p>
        ) : !rows.length ? (
          <p className="py-4 text-center text-xs text-zinc-400">Tidak ada PK yang cocok (usia 18-51 tahun) di unit ini.</p>
        ) : (
          rows.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => onPilih(p)}
              className={`w-full rounded-lg border px-3 py-2 text-left transition ${
                terpilih === p.id ? "border-emerald-400 bg-emerald-50" : "border-zinc-200 hover:border-emerald-300 hover:bg-emerald-50"
              }`}
            >
              <span className="block text-sm font-semibold text-zinc-900">{p.nama_debitur}</span>
              <span className="block text-[11px] text-zinc-500">
                {p.jenis_pengajuan_kredit || "-"} · Plafon {ribuan(p.limit_kredit) || "-"} · {p.jangka_waktu || "-"} bln · Tgl PK {tanggalExcel(p.tanggal_pk) || "-"}
              </span>
              <span className="block break-all font-mono text-[11px] text-zinc-500">{p.nomor_pk || "Nomor PK belum ada"}</span>
            </button>
          ))
        )}
      </div>
    </div>
  );
}

/* ---------------- halaman ---------------- */

export default function KalkulatorMagiPage() {
  const { activeUnit } = useUnit();
  const kode = activeUnit?.value || "";
  const [toastNode, toast] = useToast();
  const [unit, setUnit] = useState(null);
  const [error, setError] = useState("");
  const [d, setD] = useState({ ...DATA_KOSONG });
  const [ubahTarif, setUbahTarif] = useState(false);
  const [draftTarif, setDraftTarif] = useState("");
  const [tab, setTab] = useState("isi");
  const [mode, setMode] = useState("pas");
  const [busy, setBusy] = useState(false);
  const [dibuat, setDibuat] = useState("");

  const m = useMemo(() => modelMagi(d), [d]);
  // nama unit di dokumen: "Jambi Kuamang Kuning 1" / "Jambi Kuamang Kuning 2"
  const unitLabel = unit ? (/^JKK\d$/.test(unit.kode_unit) ? `Jambi Kuamang Kuning ${unit.kode_unit.slice(-1)}` : unit.nama_unit || unit.kode_unit) : "";

  useEffect(() => {
    setDibuat(waktuDibuat());
    const id = window.setInterval(() => setDibuat(waktuDibuat()), 30000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      const { data: u, error: e } = await supabase.from("unit").select("id, kode_unit, nama_unit").eq("kode_unit", kode).maybeSingle();
      if (!alive) return;
      if (e || !u) {
        setError(e ? pesan(e, "Unit gagal dimuat.") : "Unit kerja tidak ditemukan.");
        return;
      }
      setError("");
      setUnit(u);
      setD({ ...DATA_KOSONG });
      setUbahTarif(false);
    })();
    return () => {
      alive = false;
    };
  }, [kode]);

  const set = (k, ubah = (v) => v) => (e) => setD((c) => ({ ...c, [k]: ubah(e.target.value) }));

  function pilih(p) {
    const data = dataDariPk(p);
    setD(data);
    setUbahTarif(false);
    const kurang = [
      !data.tanggalLahir && "tanggal lahir",
      !data.tanggalMulai && "tanggal PK",
      !data.jangkaWaktu && "jangka waktu",
      !data.nilaiPertanggungan && "plafon",
    ].filter(Boolean);
    if (kurang.length) toast(`Data PK belum lengkap: ${kurang.join(", ")}. Lengkapi di isian.`);
  }

  function kosongkan() {
    setD({ ...DATA_KOSONG });
    setUbahTarif(false);
  }

  function mulaiUbah() {
    const f = m.tarif ?? m.tarifDefault;
    setDraftTarif(f === null || f === undefined ? "" : String(Number((f * 100).toFixed(6))));
    setUbahTarif(true);
  }

  function simpanTarif() {
    const v = String(draftTarif).replace(",", ".").trim();
    if (!v || !Number.isFinite(Number(v)) || Number(v) < 0) {
      toast("Isi tarif premi dalam persen, contoh 1.346", "error");
      return;
    }
    setD((c) => ({ ...c, tarifManual: v }));
    setUbahTarif(false);
  }

  function pakaiDefault() {
    setD((c) => ({ ...c, tarifManual: null }));
    setUbahTarif(false);
  }

  async function unduh() {
    const kurang = [
      !String(d.nama).trim() && "nama tertanggung",
      !d.nilaiPertanggungan && "nilai pertanggungan",
      !d.tanggalLahir && "tanggal lahir",
      !d.jangkaWaktu && "jangka waktu",
      !d.tanggalMulai && "tanggal mulai asuransi",
    ].filter(Boolean);
    if (kurang.length) {
      toast(`Lengkapi dulu: ${kurang.join(", ")}.`, "error");
      return;
    }
    if (m.premi === null) toast(`Perhatian: ${m.pesan}. Premi tertulis Error.`);
    setBusy(true);
    try {
      const blob = await buatPdfMagi(d, unitLabel);
      const { saveAs } = await import("file-saver");
      saveAs(blob, namaFile(d));
    } catch (err) {
      toast(err?.message || "PDF gagal dibuat.", "error");
    } finally {
      setBusy(false);
    }
  }

  const tombolPdf = (cls = "") => (
    <button type="button" onClick={unduh} disabled={busy || !unit} className={`${btnPrimary} ${cls}`}>
      {busy ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}
      Unduh PDF
    </button>
  );

  return (
    <div className="mx-auto w-full max-w-6xl space-y-4 pb-28 sm:pb-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="flex flex-wrap items-center gap-2 text-lg font-bold tracking-tight text-zinc-900 sm:text-xl">
            Kalkulator AII MAGI
            {unit ? <UnitBadge kode={unit.kode_unit} /> : null}
          </h1>
          <p className="mt-0.5 text-xs text-zinc-500">Proteksi Kecelakaan Diri Plus (meninggal dunia). Data dari Database PK unit aktif, tidak disimpan.</p>
        </div>
        <div className="hidden gap-2 sm:flex">
          <button type="button" onClick={kosongkan} disabled={busy} className={btnGhost}>
            <Eraser size={15} />
            Kosongkan
          </button>
          {tombolPdf()}
        </div>
      </div>

      {error ? <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700">{error}</div> : null}

      <div className="flex border-b border-zinc-200 lg:hidden">
        {[
          ["isi", "Isian"],
          ["pratinjau", "Pratinjau"],
        ].map(([k, l]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={`flex-1 border-b-2 py-2.5 text-sm font-semibold ${tab === k ? "border-emerald-700 text-emerald-800" : "border-transparent text-zinc-500"}`}
          >
            {l}
          </button>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,400px)_minmax(0,1fr)]">
        <div className={`space-y-3 ${tab === "isi" ? "" : "hidden lg:block"}`}>
          {/* ringkasan + tarif */}
          <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div>
                <p className="text-[11px] text-emerald-700">Usia</p>
                <p className="text-sm font-bold text-emerald-900">{m.usia ?? "-"}</p>
              </div>
              <div>
                <p className="text-[11px] text-emerald-700">Tarif (%)</p>
                <p className="text-sm font-bold text-emerald-900">{m.tarifTeks || "-"}</p>
              </div>
              <div>
                <p className="text-[11px] text-emerald-700">Premi</p>
                <p className="text-sm font-bold text-emerald-900">{m.premiTeks || "-"}</p>
              </div>
            </div>
            {m.peringatanUsia ? <p className="rounded-lg bg-red-50 px-2 py-1.5 text-xs font-semibold text-red-700">{m.peringatanUsia}</p> : null}
            {m.pesan && d.tanggalLahir && d.tanggalMulai && d.jangkaWaktu ? (
              <p className="rounded-lg bg-red-50 px-2 py-1.5 text-xs font-semibold text-red-700">{m.pesan}</p>
            ) : null}
          </div>

          {unit ? <PilihPk unit={unit} terpilih={d.pkId} onPilih={pilih} /> : null}

          <div className="space-y-3 rounded-xl border border-zinc-200 bg-white p-3">
            <p className="text-sm font-bold text-zinc-800">Data tertanggung</p>
            <Isian label="Nama tertanggung" wajib>
              <input value={d.nama} onChange={set("nama", (v) => v.toUpperCase())} className={inputCls} />
            </Isian>
            <div className="grid grid-cols-2 gap-3">
              <Isian label="No. rekening">
                <input value={d.rekening} onChange={set("rekening")} inputMode="numeric" className={inputCls} />
              </Isian>
              <Isian label="Nomor PK">
                <input value={d.nomorPk} onChange={set("nomorPk")} className={inputCls} />
              </Isian>
              <Isian label="Nilai pertanggungan" wajib>
                <input
                  value={d.nilaiPertanggungan ? Number(d.nilaiPertanggungan).toLocaleString("id-ID") : ""}
                  onChange={set("nilaiPertanggungan", (v) => v.replace(/\D/g, "").slice(0, 13))}
                  inputMode="numeric"
                  className={inputCls}
                />
              </Isian>
              <Isian label="Tanggal lahir" wajib>
                <input type="date" value={d.tanggalLahir || ""} onChange={set("tanggalLahir")} className={inputCls} />
              </Isian>
              <Isian label="Jangka waktu (bulan)" wajib>
                <input value={d.jangkaWaktu} onChange={set("jangkaWaktu", (v) => v.replace(/\D/g, "").slice(0, 3))} inputMode="numeric" className={inputCls} />
              </Isian>
              <Isian label="Tanggal mulai asuransi" wajib>
                <input type="date" value={d.tanggalMulai || ""} onChange={set("tanggalMulai")} className={inputCls} />
              </Isian>
            </div>
            <p className="text-[11px] text-zinc-500">Tanggal mulai asuransi otomatis dari tanggal PK.</p>
          </div>

          <div className="space-y-2 rounded-xl border border-zinc-200 bg-white p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-bold text-zinc-800">Tarif premi</p>
              {!ubahTarif ? (
                <button type="button" onClick={mulaiUbah} className={`${btnGhost} !h-9`}>
                  <Pencil size={14} />
                  Ubah
                </button>
              ) : null}
            </div>
            {ubahTarif ? (
              <div className="space-y-2">
                <Isian label="Tarif premi (%)">
                  <input value={draftTarif} onChange={(e) => setDraftTarif(e.target.value.replace(/[^\d.,]/g, ""))} inputMode="decimal" className={inputCls} autoFocus />
                </Isian>
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" onClick={() => setUbahTarif(false)} className={btnGhost}>
                    Batal
                  </button>
                  <button type="button" onClick={simpanTarif} className={btnPrimary}>
                    <Check size={15} />
                    Simpan
                  </button>
                </div>
              </div>
            ) : (
              <p className="text-sm">
                <span className="font-bold">{m.tarifTeks || "-"}</span>{" "}
                <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${m.manual ? "bg-red-100 text-red-700" : "bg-emerald-100 text-emerald-800"}`}>
                  {m.manual ? "Manual" : "Default template"}
                </span>
              </p>
            )}
            <div className="rounded-lg bg-zinc-50 px-3 py-2 text-xs text-zinc-600">
              <p className="font-semibold text-zinc-700">Keterangan premi default</p>
              <p className="mt-0.5">{m.ketDefault}</p>
            </div>
            {m.manual ? (
              <button type="button" onClick={pakaiDefault} className={`${btnGhost} w-full`}>
                <RotateCcw size={15} />
                Kembali ke tarif default
              </button>
            ) : null}
          </div>
        </div>

        <div className={`min-w-0 space-y-3 ${tab === "pratinjau" ? "" : "hidden lg:block"}`}>
          <div className="flex justify-end">
            <div className="grid grid-cols-2 rounded-lg bg-zinc-100 p-1 text-xs font-semibold">
              {[
                ["pas", "Sesuai layar"],
                ["asli", "Ukuran asli"],
              ].map(([k, l]) => (
                <button key={k} type="button" onClick={() => setMode(k)} className={`rounded-md px-3 py-1.5 ${mode === k ? "bg-white shadow-sm" : "text-zinc-500"}`}>
                  {l}
                </button>
              ))}
            </div>
          </div>
          <div className="rounded-xl bg-zinc-100 p-1.5 sm:p-4">
            <PreviewMagi d={d} m={m} mode={mode} dibuat={dibuat} unitLabel={unitLabel} />
          </div>
        </div>
      </div>

      {/* tombol di bawah layar untuk HP */}
      <div className="fixed inset-x-0 bottom-0 z-[120] grid grid-cols-[auto_1fr] gap-2 border-t border-zinc-200 bg-white/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 shadow-[0_-4px_16px_rgba(0,0,0,0.06)] backdrop-blur sm:hidden">
        <button type="button" onClick={kosongkan} disabled={busy} aria-label="Kosongkan isian" className={`${btnGhost} !h-11 !px-3`}>
          <Eraser size={16} />
        </button>
        {tombolPdf("!h-11")}
      </div>

      {toastNode}
    </div>
  );
}
