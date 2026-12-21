"use client";

import { useEffect, useState } from "react";
import { Download, Eraser, Hash, Loader2, Pencil, Search } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useUnit } from "@/components/UnitContext";
import { btnGhost, btnPrimary, useToast } from "../../pk/components/ui";
import { Kertas } from "../../preview-migrasi/Previews";
import { titleCaseLive } from "../../pk/components/pkData";
import { RASIO_LOGO } from "@/lib/logo-mandiri";
import {
  ALAMAT_KOSONG,
  KOP,
  PREFIX_DEFAULT,
  TEKS,
  alamatDariPk,
  alamatGabung,
  alamatTerisi,
  buatPdfSuratLunas,
  formatRekening,
  namaFile,
  nomorSurat,
  tanggalPanjang,
} from "./suratLunasDocs";
import { cariUnit, labelUnit, warnaUnit } from "@/lib/unit";

/* Surat Lunas Kredit Normal: data dari Agunan Lunas, dilengkapi manual, tidak disimpan. */

// label & warna lencana unit dari Master Data > Unit
const UNIT_GAYA = new Proxy(
  {},
  { get: (_, kode) => (cariUnit(kode) ? { label: labelUnit(kode), tone: warnaUnit(kode) } : undefined) },
);

function UnitBadge({ kode }) {
  const g = UNIT_GAYA[kode] || { label: kode || "-", tone: "bg-zinc-100 text-zinc-600 ring-zinc-200" };
  return <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ring-1 ${g.tone}`}>{g.label}</span>;
}

const hariIni = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const inputCls =
  "h-11 w-full rounded-lg border border-zinc-300 bg-white px-3 text-base outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100 sm:h-10 sm:text-sm";

const pesan = (err, cadangan) => {
  const m = String(err?.message || "");
  if (/row-level security|permission denied|42501/i.test(m + String(err?.code || ""))) return "Akses ditolak. Hanya Admin yang dapat membuat surat ini.";
  return m || cadangan;
};

const FORM_KOSONG = (ttd) => ({
  sumberId: null,
  nama: "",
  alamat: { ...ALAMAT_KOSONG },
  formAlamat: true,
  rekening: "",
  nomor_pk: "",
  tanggal: hariIni(),
  prefix: PREFIX_DEFAULT,
  nomor: "",
  nomorTercatat: false,
  ttd_nama: ttd?.nama || "",
  ttd_jabatan: ttd?.jabatan || "",
});

// bentuk yang dipakai pembuat dokumen
const keSurat = (f) => ({
  ...f,
  alamat: alamatGabung(f.alamat),
  nomor_urut: String(f.nomor || "").trim() || null,
  tahun: String(f.tanggal || "").slice(0, 4),
});

function Isian({ label, children, className = "" }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1 block text-xs font-semibold text-zinc-600">{label}</span>
      {children}
    </label>
  );
}

/* ---------------- pratinjau ---------------- */

// file logo punya ruang transparan di atas dan bawah; tampilkan bagian yang berisi saja
function LogoMandiri({ lebar, className = "" }) {
  return (
    <div className={`overflow-hidden ${className}`} style={{ width: lebar, height: lebar * RASIO_LOGO }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/images/mandiri-logo.png"
        alt="Logo Bank Mandiri"
        style={{ width: (lebar * 800) / 770, maxWidth: "none", marginLeft: (-lebar * 15) / 770, marginTop: (-lebar * 188) / 770 }}
      />
    </div>
  );
}

function SuratPreview({ s, mode }) {
  return (
    <Kertas width={794} height={1123} mode={mode}>
      <div style={{ padding: "64px 72px 64px 104px", fontFamily: "Arial, Helvetica, sans-serif" }} className="relative text-[13px] leading-[1.45] text-black">
        <div className="absolute right-[72px] top-[40px] w-[170px] text-right text-[7.5px] font-bold leading-[1.35]" style={{ fontFamily: "'Times New Roman', serif" }}>
          <LogoMandiri lebar={150} className="mb-1.5 ml-auto" />
          {KOP.map((t) => (
            <p key={t}>{t}</p>
          ))}
        </div>
        <table className="mt-6">
          <tbody>
            {[
              ["No.", nomorSurat(s)],
              ["Tanggal", tanggalPanjang(s.tanggal)],
              ["Lampiran", "-"],
            ].map(([k, v]) => (
              <tr key={k}>
                <td className="w-[92px]">{k}</td>
                <td className="whitespace-pre">: {v}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-8 font-bold">
          <p>Kepada Yth.</p>
          <p className="text-[15px]">{String(s.nama || "").toUpperCase() || "................"}</p>
          <p className="text-[14px]">{s.alamat || "................"}</p>
        </div>
        <p className="mt-6 font-bold">{TEKS.perihal}</p>
        <p className="mt-5 text-justify">{TEKS.pembuka}</p>
        <table className="mt-4">
          <tbody>
            <tr>
              <td className="w-[140px]">Nama debitur</td>
              <td>: {String(s.nama || "").toUpperCase()}</td>
            </tr>
            <tr>
              <td>No. rekening</td>
              <td>: {formatRekening(s.rekening)}</td>
            </tr>
            {String(s.nomor_pk || "").trim() ? (
              <tr>
                <td>Nomor PK</td>
                <td>: {s.nomor_pk}</td>
              </tr>
            ) : null}
          </tbody>
        </table>
        <p className="mt-4">
          <span className="text-[17px]">K</span>ami nyatakan telah <b>LUNAS</b>
        </p>
        <p className="text-justify">{TEKS.akhir1}</p>
        <p className="text-justify">{TEKS.akhir2}</p>
        <p>{TEKS.akhir3}</p>
        <div className="mt-10 font-bold">
          <p>PT BANK MANDIRI (Persero) Tbk.</p>
          <p>Branch Kuamang Kuning</p>
          <p className="mt-20 underline">{String(s.ttd_nama || "").toUpperCase()}</p>
          <p>{s.ttd_jabatan}</p>
        </div>
      </div>
    </Kertas>
  );
}

/* ---------------- pemilih Agunan Lunas ---------------- */

function PilihAgunanLunas({ unit, terpilih, onPilih }) {
  const [q, setQ] = useState("");
  const [hanyaLunas, setHanyaLunas] = useState(true);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    const t = window.setTimeout(async () => {
      setLoading(true);
      setError("");
      let query = supabase
        .from("agunan_lunas_data")
        .select("id, nama_debitur, nomor_rekening_pinjaman, nomor_pk, status_pinjaman, jenis_pinjaman")
        .eq("unit_id", unit.id)
        .order("nama_debitur")
        .limit(50);
      if (hanyaLunas) query = query.eq("status_pinjaman", "PAID_OFF");
      const s = q.trim().replace(/[,()%*\\]/g, " ");
      if (s) query = query.or(`nama_debitur.ilike.%${s}%,nomor_rekening_pinjaman.ilike.%${s}%,nomor_pk.ilike.%${s}%`);
      const { data, error: e } = await query;
      if (!alive) return;
      if (e) setError(pesan(e, "Data Agunan Lunas gagal dimuat."));
      else setRows(data || []);
      setLoading(false);
    }, 250);
    return () => {
      alive = false;
      window.clearTimeout(t);
    };
  }, [q, hanyaLunas, unit.id]);

  return (
    <div className="space-y-2 rounded-xl border border-zinc-200 bg-white p-3">
      <p className="text-sm font-bold text-zinc-800">Pilih dari Agunan Lunas</p>
      <div className="relative">
        <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari nama, rekening, nomor PK" className={`${inputCls} pl-9`} />
      </div>
      <label className="flex items-center gap-2 text-xs text-zinc-600">
        <input type="checkbox" checked={hanyaLunas} onChange={(e) => setHanyaLunas(e.target.checked)} className="h-4 w-4 accent-emerald-700" />
        Hanya yang sudah lunas (Paid Off)
      </label>
      {error ? <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p> : null}
      <div className="max-h-64 space-y-1.5 overflow-y-auto lg:max-h-[22rem]">
        {loading && !rows.length ? (
          <p className="flex items-center gap-2 py-4 text-sm text-zinc-500">
            <Loader2 size={15} className="animate-spin" /> Memuat...
          </p>
        ) : !rows.length ? (
          <p className="py-4 text-center text-xs text-zinc-400">Tidak ada data Agunan Lunas yang cocok di unit ini.</p>
        ) : (
          rows.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => onPilih(r)}
              className={`w-full rounded-lg border px-3 py-2 text-left transition ${
                terpilih === r.id ? "border-emerald-400 bg-emerald-50" : "border-zinc-200 hover:border-emerald-300 hover:bg-emerald-50"
              }`}
            >
              <span className="flex flex-wrap items-center gap-2 text-sm font-semibold text-zinc-900">
                {r.nama_debitur}
                <span className={`rounded px-1.5 text-[10px] font-semibold ${r.status_pinjaman === "PAID_OFF" ? "bg-emerald-100 text-emerald-800" : "bg-zinc-100 text-zinc-600"}`}>
                  {r.status_pinjaman === "PAID_OFF" ? "Lunas" : r.status_pinjaman || "-"}
                </span>
              </span>
              <span className="block break-all font-mono text-[11px] text-zinc-500">{formatRekening(r.nomor_rekening_pinjaman) || "Rekening belum ada"}</span>
            </button>
          ))
        )}
      </div>
    </div>
  );
}

/* ---------------- halaman ---------------- */

export default function SuratLunasPage() {
  const { activeUnit } = useUnit();
  const kode = activeUnit?.value || "";
  const [toastNode, toast] = useToast();
  const [unit, setUnit] = useState(null);
  const [ttd, setTtd] = useState(null);
  const [error, setError] = useState("");
  const [f, setF] = useState(() => FORM_KOSONG(null));
  const [tab, setTab] = useState("isi");
  const [mode, setMode] = useState("pas");
  const [busy, setBusy] = useState("");

  // unit aktif dan penanda tangan (pengawas unit)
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
      const { data: p } = await supabase
        .from("pegawai")
        .select("nama, jabatan")
        .eq("unit_id", u.id)
        .eq("jenis_pegawai", "PENGAWAS")
        .eq("aktif", true)
        .limit(1);
      if (!alive) return;
      const t = p?.[0] ? { nama: String(p[0].nama || "").toUpperCase(), jabatan: p[0].jabatan || "" } : null;
      setTtd(t);
      setF(FORM_KOSONG(t));
    })();
    return () => {
      alive = false;
    };
  }, [kode]);

  const set = (k) => (e) => setF((c) => ({ ...c, [k]: e.target.value }));

  async function pilih(r) {
    setF((c) => ({
      ...c,
      sumberId: r.id,
      nama: String(r.nama_debitur || "").toUpperCase(),
      rekening: r.nomor_rekening_pinjaman || "",
      nomor_pk: String(r.nomor_pk || "").trim(),
      alamat: { ...ALAMAT_KOSONG },
      formAlamat: false,
      nomor: c.nomorTercatat ? "" : c.nomor,
      nomorTercatat: false,
    }));
    // alamat debitur dari Database PK bila ada; selebihnya dilengkapi manual
    const rek = String(r.nomor_rekening_pinjaman || "").trim();
    let pk = null;
    if (rek) {
      const { data } = await supabase
        .from("pk")
        .select("alamat_jalan, rt, rw, alamat_desa_kelurahan, alamat_kecamatan, alamat_kabupaten")
        .eq("rekening_kredit", rek)
        .limit(1);
      pk = data?.[0] || null;
    }
    if (!pk && r.nomor_pk) {
      const { data } = await supabase
        .from("pk")
        .select("alamat_jalan, rt, rw, alamat_desa_kelurahan, alamat_kecamatan, alamat_kabupaten")
        .eq("nomor_pk", r.nomor_pk)
        .limit(1);
      pk = data?.[0] || null;
    }
    const alamat = pk ? alamatDariPk(pk) : { ...ALAMAT_KOSONG };
    const ada = alamatTerisi(alamat);
    // alamat sudah ada -> form disembunyikan; kosong -> form diisi manual
    setF((c) => (c.sumberId === r.id ? { ...c, alamat, formAlamat: !ada } : c));
    if (!ada) toast("Alamat debitur belum ada. Silakan isi manual.");
  }

  async function ambilNomor() {
    if (!unit) return;
    if (!String(f.nama).trim()) {
      toast("Isi nama debitur dulu.", "error");
      return;
    }
    setBusy("nomor");
    try {
      const { data, error: e } = await supabase.rpc("tambah_surat_keluar", {
        p_unit_id: unit.id,
        p_tanggal: f.tanggal,
        p_keterangan: "Surat Keterangan Lunas Kredit",
        p_tujuan: String(f.nama).trim().toUpperCase(),
        p_nomor: null,
      });
      if (e) throw e;
      setF((c) => ({ ...c, nomor: String(data.nomor_urut), nomorTercatat: true }));
      toast(`Nomor ${data.nomor_urut}/${data.tahun} tercatat di Register Surat Keluar.`);
    } catch (err) {
      toast(pesan(err, "Nomor surat gagal dibuat."), "error");
    } finally {
      setBusy("");
    }
  }

  async function unduh() {
    if (!String(f.nama).trim()) {
      toast("Nama debitur wajib diisi.", "error");
      return;
    }
    setBusy("word");
    try {
      const s = keSurat(f);
      const blob = await buatPdfSuratLunas(s);
      const { saveAs } = await import("file-saver");
      saveAs(blob, namaFile(s));
    } catch (err) {
      toast(err?.message || "PDF gagal dibuat.", "error");
    } finally {
      setBusy("");
    }
  }

  const surat = keSurat(f);

  return (
    <div className="mx-auto w-full max-w-6xl space-y-4 pb-28 sm:pb-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="flex flex-wrap items-center gap-2 text-lg font-bold tracking-tight text-zinc-900 sm:text-xl">
            Surat Lunas Kredit Normal
            {unit ? <UnitBadge kode={unit.kode_unit} /> : null}
          </h1>
          <p className="mt-0.5 text-xs text-zinc-500">Isian tidak disimpan.</p>
        </div>
        <div className="hidden gap-2 sm:flex">
          <button type="button" onClick={() => setF(FORM_KOSONG(ttd))} disabled={Boolean(busy)} className={btnGhost}>
            <Eraser size={15} />
            Kosongkan
          </button>
          <button type="button" onClick={unduh} disabled={Boolean(busy) || !unit} className={btnPrimary}>
            {busy === "word" ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}
            Unduh PDF
          </button>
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

      <div className="grid gap-4 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
        <div className={`space-y-3 ${tab === "isi" ? "" : "hidden lg:block"}`}>
          {unit ? <PilihAgunanLunas unit={unit} terpilih={f.sumberId} onPilih={pilih} /> : null}

          <div className="space-y-3 rounded-xl border border-zinc-200 bg-white p-3">
            <p className="text-sm font-bold text-zinc-800">Isi surat</p>
            <Isian label="Nama debitur">
              <input value={f.nama} onChange={(e) => setF((c) => ({ ...c, nama: e.target.value.toUpperCase() }))} className={inputCls} />
            </Isian>
            {f.formAlamat ? (
              <div className="space-y-2 rounded-lg bg-zinc-50 p-2.5">
                <p className="text-xs font-semibold text-zinc-600">Alamat debitur</p>
                <div className="grid grid-cols-6 gap-2">
                  {[
                    ["jalan", "Jalan", "col-span-6", "Jl. Asahan"],
                    ["rt", "RT", "col-span-3", "040"],
                    ["rw", "RW", "col-span-3", "001"],
                    ["desa", "Desa / Kelurahan", "col-span-6 sm:col-span-2", "Purwosari"],
                    ["kec", "Kecamatan", "col-span-3 sm:col-span-2", "Pelepat Ilir"],
                    ["kab", "Kabupaten", "col-span-3 sm:col-span-2", "Bungo"],
                  ].map(([k, label, span, ph]) => (
                    <Isian key={k} label={label} className={span}>
                      <input
                        value={f.alamat[k]}
                        placeholder={ph}
                        inputMode={k === "rt" || k === "rw" ? "numeric" : undefined}
                        onChange={(e) => {
                          const v = k === "rt" || k === "rw" ? e.target.value.replace(/[^\d]/g, "") : titleCaseLive(e.target.value);
                          setF((c) => ({ ...c, alamat: { ...c.alamat, [k]: v } }));
                        }}
                        className={inputCls}
                      />
                    </Isian>
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex items-start justify-between gap-2 rounded-lg bg-zinc-50 px-3 py-2">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-zinc-600">Alamat debitur</p>
                  <p className="mt-0.5 break-words text-sm text-zinc-800">{alamatGabung(f.alamat) || "-"}</p>
                </div>
                <button type="button" onClick={() => setF((c) => ({ ...c, formAlamat: true }))} className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-emerald-700">
                  <Pencil size={13} /> Ubah
                </button>
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <Isian label={`No. rekening ${f.rekening ? `(${formatRekening(f.rekening)})` : ""}`}>
                <input value={f.rekening} onChange={set("rekening")} inputMode="numeric" className={inputCls} />
              </Isian>
              <Isian label="Nomor PK (kosong bila tidak ada)">
                <input value={f.nomor_pk} onChange={set("nomor_pk")} placeholder="mis. KSM tanpa PK" className={inputCls} />
              </Isian>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Isian label="Tanggal surat">
                <input type="date" value={f.tanggal} onChange={set("tanggal")} className={inputCls} />
              </Isian>
              <Isian label="Awalan nomor">
                <input value={f.prefix} onChange={set("prefix")} className={inputCls} />
              </Isian>
            </div>
            <div className="grid grid-cols-[1fr_auto] items-end gap-2">
              <Isian label="Nomor surat">
                <input
                  value={f.nomor}
                  onChange={(e) => setF((c) => ({ ...c, nomor: e.target.value.replace(/\D/g, ""), nomorTercatat: false }))}
                  inputMode="numeric"
                  placeholder="Ketik atau ambil dari Surat Keluar"
                  className={inputCls}
                />
              </Isian>
              <button type="button" onClick={ambilNomor} disabled={Boolean(busy) || f.nomorTercatat} className={`${btnGhost} !h-11 sm:!h-10`}>
                {busy === "nomor" ? <Loader2 size={15} className="animate-spin" /> : <Hash size={15} />}
                <span className="hidden sm:inline">{f.nomorTercatat ? "Tercatat" : "Ambil nomor"}</span>
              </button>
            </div>
            <p className="text-[11px] leading-5 text-zinc-500">
              {f.nomorTercatat
                ? "Nomor ini sudah tercatat di Register Surat Keluar (Surat Keterangan Lunas Kredit, tujuan nama debitur)."
                : "Ambil nomor mencatat satu nomor baru di Register Surat Keluar. Bila nomor sudah ada, cukup ketik."}
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Isian label="Penanda tangan">
                <input value={f.ttd_nama} onChange={set("ttd_nama")} className={inputCls} />
              </Isian>
              <Isian label="Jabatan">
                <input value={f.ttd_jabatan} onChange={set("ttd_jabatan")} className={inputCls} />
              </Isian>
            </div>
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
            <SuratPreview s={surat} mode={mode} />
          </div>
        </div>
      </div>

      {/* tombol di bawah layar untuk HP */}
      <div className="fixed inset-x-0 bottom-0 z-[120] grid grid-cols-[auto_1fr] gap-2 border-t border-zinc-200 bg-white/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 shadow-[0_-4px_16px_rgba(0,0,0,0.06)] backdrop-blur sm:hidden">
        <button type="button" onClick={() => setF(FORM_KOSONG(ttd))} disabled={Boolean(busy)} aria-label="Kosongkan isian" className={`${btnGhost} !h-11 !px-3`}>
          <Eraser size={16} />
        </button>
        <button type="button" onClick={unduh} disabled={Boolean(busy) || !unit} className={`${btnPrimary} !h-11`}>
          {busy === "word" ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
          Unduh PDF
        </button>
      </div>

      {toastNode}
    </div>
  );
}
