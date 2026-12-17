"use client";

import { useEffect, useMemo, useState } from "react";
import { Calculator, Download, Eraser, Files, Loader2, Percent, Search } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useUnit } from "@/components/UnitContext";
import { btnGhost, btnPrimary, useToast } from "../../pk/components/ui";
import { Kertas } from "../../preview-migrasi/Previews";
import { JENIS_KREDIT } from "./amfsHitung";
import {
  CATATAN,
  DATA_KOSONG,
  JUDUL,
  KET_MEDIS,
  LOGO_URL,
  MANDATORY,
  VERSI,
  angka,
  buatPdfAmfs,
  dataDariPk,
  modelAmfs,
  namaFile,
  tanggalPanjang,
  tanggalStrip,
  waktuDibuat,
} from "./amfsDocs";

/* Kalkulator AMFS (AXA Mandiri CLP Micro Plus, Plan 1): data dari Database PK unit aktif, hasil PDF. */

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

const KUNCI_KANTOR = (kode) => `amfs-kantor-${kode}`;

// kanwil & cabang terakhir per unit
const kantorTersimpan = (k) => {
  try {
    return JSON.parse(window.localStorage.getItem(KUNCI_KANTOR(k)) || "{}");
  } catch {
    return {};
  }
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

const NAVY = "#003366";

/* ---------------- pratinjau ---------------- */

function Kotak({ children, navy, w, align = "left", bold }) {
  return (
    <span
      style={{ width: w, background: navy ? NAVY : "#fff", color: navy ? "#fff" : "#000", textAlign: align }}
      className={`inline-block h-[24px] overflow-hidden whitespace-nowrap border border-black px-1.5 leading-[22px] ${bold ? "font-bold" : ""}`}
    >
      {children}
    </span>
  );
}

function Baris({ label, children, catatan, kanan }) {
  return (
    <div className="relative" style={{ paddingLeft: 8 }}>
      <div className="flex items-center">
        <span style={{ width: 196, color: NAVY }}>{label}</span>
        <div className="flex items-center gap-2">{children}</div>
      </div>
      {catatan ? (
        <p style={{ marginLeft: 196, color: "#c00000", fontFamily: "Times New Roman, serif" }} className="mt-0.5 text-[12px] font-bold italic">
          {catatan}
        </p>
      ) : null}
      {kanan ? <div className="absolute right-0 top-0">{kanan}</div> : null}
    </div>
  );
}

function PanelKanan({ judul, isi }) {
  const panjang = String(isi || "").length > 14;
  return (
    <span style={{ background: NAVY }} className="flex h-[24px] w-[204px] items-center gap-2 px-2 text-white">
      <span className="w-[76px] text-[12px]">{judul}</span>
      <span className={`font-bold ${panjang ? "text-[9px] leading-[10px]" : "text-[13px]"}`}>{isi}</span>
    </span>
  );
}

function PreviewKalkulator({ d, m, mode, dibuat }) {
  const alamat = [d.alamat1, d.alamat2].filter(Boolean).join(", ") || "-";
  return (
    <Kertas width={794} height={1123} mode={mode}>
      <div style={{ padding: "45px 45px", fontFamily: "Arial, Helvetica, sans-serif" }} className="h-full">
        <div className="flex h-full flex-col border border-black px-[23px] pt-[26px] text-[13px] text-black">
          <div className="flex items-start justify-between">
            <p className="pt-2 text-[14px] font-bold">{JUDUL}</p>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={LOGO_URL} alt="AXA Mandiri" className="h-[38px] w-[151px]" />
          </div>

          <div style={{ background: NAVY }} className="mt-4 px-2 py-1 text-[12.5px] font-bold text-white">
            DATA DEBITUR
          </div>
          <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 px-2 pt-2 text-[12px]">
            {[
              ["Nama Debitur *)", d.nama || "-"],
              ["Jenis Kelamin", d.jenisKelamin === "L" ? "L (Laki-laki)" : d.jenisKelamin === "P" ? "P (Perempuan)" : "-"],
              ["No. Rekening", d.rekening || "-"],
              ["No. Telpon / HP", d.telepon || "-"],
              ["Kanwil", d.kanwil || "-"],
              ["Cabang/CLBO", d.cabang || "-"],
            ].map(([k, v]) => (
              <p key={k} className="flex">
                <span className="w-[120px] shrink-0">{k}</span>
                <span className="truncate font-bold">: {v}</span>
              </p>
            ))}
            <p className="col-span-2 flex">
              <span className="w-[120px] shrink-0">Alamat</span>
              <span className="font-bold">: {alamat}</span>
            </p>
          </div>

          <div className="mt-5 space-y-[14px]">
            <Baris label="Tanggal Lahir *)" catatan="di-isi dengan Tanggal Lahir Nasabah">
              <Kotak w={174}>{tanggalPanjang(d.tanggalLahir)}</Kotak>
            </Baris>
            <Baris label="" kanan={<PanelKanan judul="Usia" isi={m.usiaTeks} />}>
              <span className="h-[10px]" />
            </Baris>
            <Baris label="Tanggal Mulai Kredit *)" catatan="di-isi dengan Tanggal Pencairan Kredit Nasabah">
              <Kotak w={174}>{tanggalPanjang(d.tanggalMulai)}</Kotak>
            </Baris>
            <Baris label="Masa Kredit *)" catatan="di-isi dengan Jumlah Masa Kredit Nasabah" kanan={<PanelKanan judul="Rate (‰)" isi={m.rateTeks} />}>
              <Kotak w={53} align="center">
                {d.masaKredit}
              </Kotak>
              <span style={{ color: NAVY }}>Bulan</span>
            </Baris>
            <Baris label="Masa Asuransi">
              <Kotak w={53} navy align="center">
                {d.masaKredit ? m.masaTahun : ""}
              </Kotak>
              <span style={{ color: NAVY }}>Tahun</span>
              <Kotak w={53} navy align="center">
                {d.masaKredit ? m.masaBulan : ""}
              </Kotak>
              <span style={{ color: NAVY }}>Bulan</span>
            </Baris>
            <Baris label="Masa Akhir Asuransi">
              <Kotak w={113} navy>
                {tanggalStrip(m.akhirAsuransi)}
              </Kotak>
            </Baris>
            <Baris label="Uang Pertanggungan *)" catatan="di-isi dengan Jumlah Plafon Kredit Nasabah">
              <span className="flex">
                <Kotak w={38} navy>
                  Rp.
                </Kotak>
                <Kotak w={189} align="right">
                  {angka(d.uangPertanggungan)}
                </Kotak>
              </span>
            </Baris>
            <Baris label="Jenis Kredit *)" catatan="di-isi dengan Jenis Kredit Nasabah">
              <Kotak w={174}>{d.jenisKredit}</Kotak>
            </Baris>
            <Baris
              label="Premi Sekaligus"
              kanan={
                <span className="flex gap-1">
                  <Kotak w={84} navy>
                    Keterangan
                  </Kotak>
                  <Kotak w={117} navy align="center" bold>
                    {d.keterangan || "NM"}
                  </Kotak>
                </span>
              }
            >
              <span className="flex">
                <Kotak w={38} navy>
                  Rp.
                </Kotak>
                <Kotak w={189} navy align="center" bold>
                  {m.premiTeks}
                </Kotak>
              </span>
            </Baris>
          </div>

          <p style={{ background: "#c5d9f1", color: NAVY }} className="mt-5 py-1 text-center text-[10.5px] font-bold">
            {MANDATORY}
          </p>
          <p className="mt-5 pl-2">Keterangan Medis :</p>
          <div style={{ background: NAVY }} className="-mx-[23px] mt-2 px-[90px] py-3 text-[18px] text-white">
            {KET_MEDIS}
          </div>
          <p className="mt-6 text-[11px]">{CATATAN}</p>
          <p className="mt-6 text-[12px]">
            <span style={{ color: NAVY }}>Tanggal Dibuat</span>
            <span className="ml-8 inline-block w-[210px] border-b border-black">{dibuat}</span>
          </p>
          <p className="mt-auto pb-3 text-right text-[10px] text-zinc-500">Versi Aplikasi {VERSI}</p>
        </div>
      </div>
    </Kertas>
  );
}

function PreviewDiskon({ d, m, mode, dibuat }) {
  const baris = [
    ["Nama Debitur", d.nama || "-"],
    ["Usia", m.usiaTeks || "-"],
    ["Nomor Rekening", d.rekening || "-"],
    ["Jenis Kredit", d.jenisKredit || "-"],
  ];
  return (
    <Kertas width={794} height={1123} mode={mode}>
      <div style={{ padding: "60px 83px", fontFamily: "Arial, Helvetica, sans-serif" }} className="text-[15px] text-black">
        <div className="flex items-end justify-between border-b-2 border-black pb-3">
          <p className="text-[17px] font-bold">DISCOUNT PREMI ASURANSI JIWA KREDIT (AMFS)</p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={LOGO_URL} alt="AXA Mandiri" className="h-[38px] w-[151px]" />
        </div>
        <div className="mt-7 w-[400px] space-y-[9px]">
          {baris.map(([k, v]) => (
            <p key={k} className="flex">
              <span className="w-[159px] shrink-0">{k}</span>
              <span className="w-4">:</span>
              <span>{v}</span>
            </p>
          ))}
          <div className="h-3" />
          {[
            ["Premi Dasar", m.premiTeks],
            ["Discount Premi", m.diskonTeks],
          ].map(([k, v]) => (
            <p key={k} className="flex">
              <span className="w-[159px] shrink-0">{k}</span>
              <span className="w-4">:</span>
              <span className="flex-1 text-right">{v}</span>
            </p>
          ))}
          <div className="h-3" />
          <p className="-mx-2 flex border-2 border-black bg-[#ddebf7] px-2 py-1 font-bold">
            <span className="w-[159px] shrink-0">Premi Final</span>
            <span className="w-4">:</span>
            <span className="flex-1 text-right">{m.premiFinalTeks}</span>
          </p>
        </div>
        <p className="mt-9 text-[12px] text-zinc-600">
          {d.diskon === null || d.diskon === "" ? "Discount 18% berlaku otomatis untuk usia masuk di atas 40 tahun." : "Discount diisi manual."}
        </p>
        <p className="text-[12px] text-zinc-600">Tanggal Dibuat {dibuat}</p>
      </div>
    </Kertas>
  );
}

/* ---------------- pemilih PK ---------------- */

function PilihPk({ unit, terpilih, onPilih }) {
  const [q, setQ] = useState("");
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    const t = window.setTimeout(async () => {
      setLoading(true);
      setError("");
      let query = supabase
        .from("pk")
        .select(
          "id, nama_debitur, jenis_kelamin, tanggal_lahir, alamat_jalan, rt, rw, alamat_desa_kelurahan, alamat_kecamatan, alamat_kabupaten, nomor_handphone, rekening_kredit, rekening_tabungan, nomor_pk, tanggal_pk, jangka_waktu, limit_kredit, jenis_pengajuan_kredit",
        )
        .eq("unit_id", unit.id)
        .order("tanggal_pk", { ascending: false, nullsFirst: false })
        .limit(40);
      const s = q.trim().replace(/[,()%*\\]/g, " ");
      if (s) query = query.or(`nama_debitur.ilike.%${s}%,nomor_pk.ilike.%${s}%,nomor_ktp.ilike.%${s}%,rekening_kredit.ilike.%${s}%`);
      const { data, error: e } = await query;
      if (!alive) return;
      if (e) setError(pesan(e, "Database PK gagal dimuat."));
      else setRows(data || []);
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
      <div className="max-h-56 space-y-1.5 overflow-y-auto lg:max-h-[16rem]">
        {loading && !rows.length ? (
          <p className="flex items-center gap-2 py-4 text-sm text-zinc-500">
            <Loader2 size={15} className="animate-spin" /> Memuat...
          </p>
        ) : !rows.length ? (
          <p className="py-4 text-center text-xs text-zinc-400">Tidak ada PK yang cocok di unit ini.</p>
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
                {p.jenis_pengajuan_kredit || "-"} · Plafon {angka(p.limit_kredit, 0) || "-"} · {p.jangka_waktu || "-"} bln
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

export default function KalkulatorAmfsPage() {
  const { activeUnit } = useUnit();
  const kode = activeUnit?.value || "";
  const [toastNode, toast] = useToast();
  const [unit, setUnit] = useState(null);
  const [error, setError] = useState("");
  const [d, setD] = useState({ ...DATA_KOSONG });
  const [halaman, setHalaman] = useState("input"); // input | diskon
  const [tab, setTab] = useState("isi");
  const [mode, setMode] = useState("pas");
  const [busy, setBusy] = useState("");
  const [dibuat, setDibuat] = useState("");

  const m = useMemo(() => modelAmfs(d), [d]);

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
      const k = kantorTersimpan(u.kode_unit);
      setD({ ...DATA_KOSONG, kanwil: k.kanwil || DATA_KOSONG.kanwil, cabang: k.cabang || DATA_KOSONG.cabang });
    })();
    return () => {
      alive = false;
    };
  }, [kode]);

  const set = (k, ubah = (v) => v) => (e) => setD((c) => ({ ...c, [k]: ubah(e.target.value) }));

  function setKantor(k) {
    return (e) => {
      const v = e.target.value;
      setD((c) => {
        const n = { ...c, [k]: v };
        try {
          if (unit) window.localStorage.setItem(KUNCI_KANTOR(unit.kode_unit), JSON.stringify({ kanwil: n.kanwil, cabang: n.cabang }));
        } catch {
          /* abaikan */
        }
        return n;
      });
    };
  }

  function pilih(p) {
    const data = dataDariPk(p, d);
    setD(data);
    const kurang = [
      !data.tanggalLahir && "tanggal lahir",
      !data.tanggalMulai && "tanggal PK",
      !data.masaKredit && "jangka waktu",
      !data.uangPertanggungan && "plafon",
      !data.jenisKelamin && "jenis kelamin",
    ].filter(Boolean);
    if (kurang.length) toast(`Data PK belum lengkap: ${kurang.join(", ")}. Lengkapi di isian.`);
  }

  function kosongkan() {
    setD((c) => ({ ...DATA_KOSONG, kanwil: c.kanwil, cabang: c.cabang }));
  }

  async function unduh(jenis) {
    const kurang = [
      !String(d.nama).trim() && "nama debitur",
      !d.tanggalLahir && "tanggal lahir",
      !d.tanggalMulai && "tanggal mulai kredit",
      !d.masaKredit && "masa kredit",
      !d.uangPertanggungan && "uang pertanggungan",
    ].filter(Boolean);
    if (kurang.length) {
      toast(`Lengkapi dulu: ${kurang.join(", ")}.`, "error");
      return;
    }
    if (!m.valid) toast(`Perhatian: ${m.pesan}. Premi tertulis N/A.`);
    setBusy(jenis);
    try {
      const blob = await buatPdfAmfs(d, jenis);
      const { saveAs } = await import("file-saver");
      saveAs(blob, namaFile(d, jenis));
    } catch (err) {
      toast(err?.message || "PDF gagal dibuat.", "error");
    } finally {
      setBusy("");
    }
  }

  const jenisAktif = halaman === "input" ? "kalkulator" : "diskon";
  const tombolPdf = (cls = "") => (
    <button type="button" onClick={() => unduh(jenisAktif)} disabled={Boolean(busy) || !unit} className={`${btnPrimary} ${cls}`}>
      {busy === jenisAktif ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}
      {halaman === "input" ? "PDF Kalkulator" : "PDF Discount"}
    </button>
  );
  const tombolSemua = (cls = "") => (
    <button type="button" onClick={() => unduh("semua")} disabled={Boolean(busy) || !unit} className={`${btnGhost} ${cls}`} title="Kalkulator + Discount dalam satu PDF">
      {busy === "semua" ? <Loader2 size={15} className="animate-spin" /> : <Files size={15} />}
      <span className="hidden sm:inline">2 Halaman</span>
      <span className="sm:hidden">2 Hal</span>
    </button>
  );

  const ringkas = (
    <div className="grid grid-cols-3 gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-center">
      <div>
        <p className="text-[11px] text-emerald-700">Usia</p>
        <p className="text-sm font-bold text-emerald-900">{m.usiaTeks || "-"}</p>
      </div>
      <div>
        <p className="text-[11px] text-emerald-700">Rate (‰)</p>
        <p className="text-sm font-bold text-emerald-900">{m.valid ? angka(m.rate) : "-"}</p>
      </div>
      <div>
        <p className="text-[11px] text-emerald-700">{halaman === "input" ? "Premi" : "Premi Final"}</p>
        <p className="text-sm font-bold text-emerald-900">{m.valid ? angka(halaman === "input" ? m.premi : m.premiFinal, 0) : "-"}</p>
      </div>
      {!m.valid && d.tanggalLahir && d.tanggalMulai && d.masaKredit && d.uangPertanggungan ? (
        <p className="col-span-3 rounded-lg bg-red-50 px-2 py-1.5 text-xs font-semibold text-red-700">{m.pesan}</p>
      ) : null}
    </div>
  );

  return (
    <div className="mx-auto w-full max-w-6xl space-y-4 pb-28 sm:pb-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="flex flex-wrap items-center gap-2 text-lg font-bold tracking-tight text-zinc-900 sm:text-xl">
            Kalkulator AMFS
            {unit ? <UnitBadge kode={unit.kode_unit} /> : null}
          </h1>
          <p className="mt-0.5 text-xs text-zinc-500">AXA Mandiri CLP Micro Plus, Plan 1. Data dari Database PK unit aktif, tidak disimpan.</p>
        </div>
        <div className="hidden gap-2 sm:flex">
          <button type="button" onClick={kosongkan} disabled={Boolean(busy)} className={btnGhost}>
            <Eraser size={15} />
            Kosongkan
          </button>
          {tombolSemua()}
          {tombolPdf()}
        </div>
      </div>

      {error ? <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700">{error}</div> : null}

      {/* pindah halaman: Input BMRI / Discount */}
      <div className="grid grid-cols-2 rounded-xl bg-zinc-100 p-1 text-sm font-semibold sm:inline-grid sm:w-auto">
        {[
          ["input", "Input BMRI", Calculator],
          ["diskon", "Discount", Percent],
        ].map(([k, l, Ikon]) => (
          <button
            key={k}
            type="button"
            onClick={() => setHalaman(k)}
            className={`flex items-center justify-center gap-1.5 rounded-lg px-5 py-2 ${halaman === k ? "bg-white text-emerald-800 shadow-sm" : "text-zinc-500"}`}
          >
            <Ikon size={15} />
            {l}
          </button>
        ))}
      </div>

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
          {ringkas}
          {halaman === "input" ? (
            <>
              {unit ? <PilihPk unit={unit} terpilih={d.pkId} onPilih={pilih} /> : null}
              <div className="space-y-3 rounded-xl border border-zinc-200 bg-white p-3">
                <p className="text-sm font-bold text-zinc-800">Data debitur</p>
                <Isian label="Nama debitur" wajib>
                  <input value={d.nama} onChange={set("nama", (v) => v.toUpperCase())} className={inputCls} />
                </Isian>
                <div className="grid grid-cols-2 gap-3">
                  <Isian label="Jenis kelamin">
                    <select value={d.jenisKelamin} onChange={set("jenisKelamin")} className={inputCls}>
                      <option value="">Pilih...</option>
                      <option value="L">L (Laki-laki)</option>
                      <option value="P">P (Perempuan)</option>
                    </select>
                  </Isian>
                  <Isian label="No. rekening">
                    <input value={d.rekening} onChange={set("rekening")} inputMode="numeric" className={inputCls} />
                  </Isian>
                </div>
                <Isian label="Alamat (baris 1)">
                  <input value={d.alamat1} onChange={set("alamat1")} className={inputCls} />
                </Isian>
                <Isian label="Alamat (baris 2)">
                  <input value={d.alamat2} onChange={set("alamat2")} className={inputCls} />
                </Isian>
                <Isian label="No. telpon / HP">
                  <input value={d.telepon} onChange={set("telepon")} inputMode="tel" className={inputCls} />
                </Isian>
                <div className="grid grid-cols-2 gap-3">
                  <Isian label="Kanwil">
                    <input value={d.kanwil} onChange={setKantor("kanwil")} placeholder="II/Sumatera 2" className={inputCls} />
                  </Isian>
                  <Isian label="Cabang/CLBO">
                    <input value={d.cabang} onChange={setKantor("cabang")} className={inputCls} />
                  </Isian>
                </div>
                <p className="text-[11px] text-zinc-500">Kanwil dan cabang diingat untuk unit ini.</p>
              </div>
              <div className="space-y-3 rounded-xl border border-zinc-200 bg-white p-3">
                <p className="text-sm font-bold text-zinc-800">Data kredit</p>
                <div className="grid grid-cols-2 gap-3">
                  <Isian label="Tanggal lahir" wajib>
                    <input type="date" value={d.tanggalLahir || ""} onChange={set("tanggalLahir")} className={inputCls} />
                  </Isian>
                  <Isian label="Tanggal mulai kredit" wajib>
                    <input type="date" value={d.tanggalMulai || ""} onChange={set("tanggalMulai")} className={inputCls} />
                  </Isian>
                  <Isian label="Masa kredit (bulan)" wajib>
                    <input value={d.masaKredit} onChange={set("masaKredit", (v) => v.replace(/\D/g, "").slice(0, 3))} inputMode="numeric" className={inputCls} />
                  </Isian>
                  <Isian label="Uang pertanggungan" wajib>
                    <input
                      value={d.uangPertanggungan ? Number(d.uangPertanggungan).toLocaleString("id-ID") : ""}
                      onChange={set("uangPertanggungan", (v) => v.replace(/\D/g, "").slice(0, 13))}
                      inputMode="numeric"
                      className={inputCls}
                    />
                  </Isian>
                </div>
                <Isian label="Jenis kredit" wajib>
                  <select value={d.jenisKredit} onChange={set("jenisKredit")} className={inputCls}>
                    {JENIS_KREDIT.map((j) => (
                      <option key={j} value={j}>
                        {j}
                      </option>
                    ))}
                  </select>
                </Isian>
                <Isian label="Keterangan">
                  <input value={d.keterangan} onChange={set("keterangan", (v) => v.toUpperCase())} className={inputCls} />
                </Isian>
                <p className="text-[11px] text-zinc-500">Tanggal mulai kredit diisi dari tanggal PK, ubah bila tanggal pencairan berbeda.</p>
              </div>
            </>
          ) : (
            <div className="space-y-3 rounded-xl border border-zinc-200 bg-white p-3">
              <p className="text-sm font-bold text-zinc-800">Discount premi</p>
              <div className="grid grid-cols-2 gap-x-3 gap-y-2 rounded-lg bg-zinc-50 p-3 text-xs">
                <span className="text-zinc-500">Nama debitur</span>
                <span className="font-semibold">{d.nama || "-"}</span>
                <span className="text-zinc-500">Usia</span>
                <span className="font-semibold">{m.usiaTeks || "-"}</span>
                <span className="text-zinc-500">Nomor rekening</span>
                <span className="font-semibold">{d.rekening || "-"}</span>
                <span className="text-zinc-500">Jenis kredit</span>
                <span className="font-semibold">{d.jenisKredit}</span>
                <span className="text-zinc-500">Premi dasar</span>
                <span className="font-semibold">{m.premiTeks}</span>
              </div>
              <Isian label="Discount premi (%)">
                <div className="flex gap-2">
                  <input
                    value={d.diskon === null ? String(m.diskonPersen) : d.diskon}
                    onChange={set("diskon", (v) => v.replace(/[^\d.]/g, "").slice(0, 5))}
                    inputMode="decimal"
                    className={inputCls}
                  />
                  <button type="button" onClick={() => setD((c) => ({ ...c, diskon: null }))} className={`${btnGhost} shrink-0`} disabled={d.diskon === null}>
                    Ikut aturan
                  </button>
                </div>
              </Isian>
              <p className="text-[11px] text-zinc-500">
                Aturan Excel: discount 18% untuk usia masuk di atas 40 tahun, selain itu 0%. Bisa diubah manual. Nama, rekening, dan premi diambil dari halaman Input BMRI.
              </p>
              <button type="button" onClick={() => setHalaman("input")} className={`${btnGhost} w-full`}>
                <Calculator size={15} />
                Ubah data di Input BMRI
              </button>
            </div>
          )}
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
            {halaman === "input" ? <PreviewKalkulator d={d} m={m} mode={mode} dibuat={dibuat} /> : <PreviewDiskon d={d} m={m} mode={mode} dibuat={dibuat} />}
          </div>
        </div>
      </div>

      {/* tombol di bawah layar untuk HP */}
      <div className="fixed inset-x-0 bottom-0 z-[120] grid grid-cols-[auto_auto_1fr] gap-2 border-t border-zinc-200 bg-white/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 shadow-[0_-4px_16px_rgba(0,0,0,0.06)] backdrop-blur sm:hidden">
        <button type="button" onClick={kosongkan} disabled={Boolean(busy)} aria-label="Kosongkan isian" className={`${btnGhost} !h-11 !px-3`}>
          <Eraser size={16} />
        </button>
        {tombolSemua("!h-11 !px-3")}
        {tombolPdf("!h-11")}
      </div>

      {toastNode}
    </div>
  );
}
