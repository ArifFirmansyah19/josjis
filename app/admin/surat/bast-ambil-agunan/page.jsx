"use client";

import { useEffect, useMemo, useState } from "react";
import { Download, Eraser, FileText, Hash, Loader2 } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useUnit } from "@/components/UnitContext";
import { btnGhost, btnPrimary, useToast } from "../../pk/components/ui";
import { Kertas } from "../../preview-migrasi/Previews";
import { cariUnit, labelUnit, warnaUnit } from "@/lib/unit";
import {
  KEPADA,
  KOP,
  PREFIX_DEFAULT,
  TEKS,
  bukanMbcm,
  buatDocxBastAmbil,
  buatPdfBastAmbil,
  isian,
  jabatanSurat,
  namaFile,
  titleName,
  unitKerja,
} from "./bastAmbilDocs";

/* BAST Pengambilan Agunan: Penyelia/Pengawas unit memberi kuasa ke pegawai untuk mengambil agunan di MBC.
   Isian tidak disimpan; nomor surat dicatat di Register Surat Keluar. */

function UnitBadge({ kode }) {
  const ada = cariUnit(kode);
  const tone = ada ? warnaUnit(kode) : "bg-zinc-100 text-zinc-600 ring-zinc-200";
  return <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ring-1 ${tone}`}>{ada ? labelUnit(kode) : kode || "-"}</span>;
}

const hariIni = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const inputCls =
  "h-11 w-full rounded-lg border border-zinc-300 bg-white px-3 text-base outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100 sm:h-10 sm:text-sm";

const PIHAK_KOSONG = (sumber) => ({ sumber, pegawaiId: "", nama: "", nip: "", jabatan: "", unit: "" });

const dariPegawai = (g, kode) => ({
  sumber: kode,
  pegawaiId: g.id,
  nama: titleName(g.nama),
  nip: g.nip || "",
  jabatan: jabatanSurat(g.jabatan),
  unit: g.cabang ? unitKerja(null) : unitKerja(kode),
});

const FORM_AWAL = () => ({
  tanggal: hariIni(),
  prefix: PREFIX_DEFAULT,
  nomor: "",
  nomorTercatat: false,
  p1: PIHAK_KOSONG("MANUAL"),
  p2: PIHAK_KOSONG("MANUAL"),
});

function Isian({ label, children, className = "" }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1 block text-xs font-semibold text-zinc-600">{label}</span>
      {children}
    </label>
  );
}

/* ---------------- isian pihak ---------------- */

function PihakForm({ judul, ket, p, daftarPer, units, onPilihUnit, onChange }) {
  const daftar = p.sumber === "MANUAL" ? [] : daftarPer[p.sumber] || [];
  const set = (k) => (e) => onChange({ ...p, pegawaiId: k === "nama" ? "" : p.pegawaiId, [k]: e.target.value });
  return (
    <div className="space-y-3 rounded-xl border border-zinc-200 bg-white p-3">
      <div>
        <p className="text-sm font-bold text-zinc-800">{judul}</p>
        {ket ? <p className="text-[11px] text-zinc-500">{ket}</p> : null}
      </div>
      <div className="flex flex-wrap gap-1 rounded-lg bg-zinc-100 p-1 text-xs font-semibold">
        {[...units.map((u) => [u.value, u.label]), ["MANUAL", "Manual"]].map(([k, l]) => (
          <button
            key={k}
            type="button"
            onClick={() => onPilihUnit(k)}
            className={`min-h-11 flex-1 rounded-md px-2 py-2 ${p.sumber === k ? "bg-white text-zinc-900 shadow-sm" : "text-zinc-500"}`}
          >
            {l}
          </button>
        ))}
      </div>
      {p.sumber !== "MANUAL" ? (
        <Isian label={`Pegawai ${labelUnit(p.sumber)}`}>
          <select
            value={p.pegawaiId}
            onChange={(e) => {
              const g = daftar.find((x) => x.id === e.target.value);
              onChange(g ? dariPegawai(g, p.sumber) : PIHAK_KOSONG(p.sumber));
            }}
            className={inputCls}
          >
            <option value="">Pilih pegawai...</option>
            {daftar.map((g) => (
              <option key={g.id} value={g.id}>
                {titleName(g.nama)} · {jabatanSurat(g.jabatan) || "-"}
              </option>
            ))}
          </select>
        </Isian>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <Isian label="Nama lengkap">
          <input value={p.nama} onChange={set("nama")} className={inputCls} />
        </Isian>
        <Isian label="Nomor pegawai">
          <input value={p.nip} onChange={set("nip")} inputMode="numeric" className={inputCls} />
        </Isian>
        <Isian label="Unit kerja">
          <input value={p.unit} onChange={set("unit")} placeholder="KCP Kuamang Kuning 2" className={inputCls} />
        </Isian>
        <Isian label="Pangkat / jabatan">
          <input value={p.jabatan} onChange={set("jabatan")} className={inputCls} />
        </Isian>
      </div>
    </div>
  );
}

/* ---------------- pratinjau ---------------- */

function BarisPihak({ p }) {
  return (
    <table>
      <tbody>
        {[
          ["Nama Lengkap", p.nama],
          ["Nomor Pegawai", p.nip],
          ["Unit Kerja", p.unit],
          ["Pangkat / Jabatan", p.jabatan],
        ].map(([k, v]) => (
          <tr key={k}>
            <td className="w-[140px] align-top">{k}</td>
            <td>: {v}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function SuratPreview({ f, mode }) {
  const x = isian(f);
  return (
    <Kertas width={794} height={1123} mode={mode}>
      <div style={{ padding: "48px 96px", fontFamily: "'Times New Roman', Times, serif" }} className="relative text-[14.5px] leading-[1.38] text-black">
        <div className="absolute right-[60px] top-[40px] w-[220px]" style={{ fontFamily: "Arial, sans-serif" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/mandiri-logo.png" alt="" className="h-auto w-[130px]" />
          <div className="mt-1 text-[9px] leading-[1.25]">
            {KOP.map((t) => (
              <p key={t}>{t}</p>
            ))}
          </div>
        </div>
        <table className="mt-[64px]">
          <tbody>
            {[
              ["Nomor", x.NOMOR],
              ["Tanggal", x.TANGGAL],
              ["Lampiran", "-"],
            ].map(([k, v]) => (
              <tr key={k}>
                <td className="w-[95px]">{k}</td>
                <td>: {v}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-5">
          {KEPADA.map((t) => (
            <p key={t}>{t}</p>
          ))}
        </div>
        <p className="mt-5">Dengan Hormat,</p>
        <p className="mt-5">{TEKS.pembuka}</p>
        <BarisPihak p={{ nama: x.P1_NAMA, nip: x.P1_NIP, unit: x.P1_UNIT, jabatan: x.P1_JABATAN }} />
        <p className="mt-5">{TEKS.kuasa}</p>
        <BarisPihak p={{ nama: x.P2_NAMA, nip: x.P2_NIP, unit: x.P2_UNIT, jabatan: x.P2_JABATAN }} />
        <p className="mt-5 text-justify">{TEKS.isi}</p>
        <p className="mt-5">{TEKS.demikian}</p>
        <p className="mt-5">
          {TEKS.tempat}, {x.TANGGAL}
        </p>
        <p className="mt-5">{TEKS.hormat}</p>
        <div className="mt-[88px] grid grid-cols-[360px_1fr]">
          {[
            [x.P1_NAMA, x.P1_JABATAN],
            [x.P2_NAMA, x.P2_JABATAN],
          ].map(([n, j], i) => (
            <div key={i}>
              <p className="font-bold underline">{n || "................................"}</p>
              <p>{j}</p>
            </div>
          ))}
        </div>
      </div>
    </Kertas>
  );
}

/* ---------------- halaman ---------------- */

export default function BastAmbilAgunanPage() {
  const { activeUnit, units: daftarUnit } = useUnit();
  const kode = activeUnit?.value || "";
  const [toastNode, toast] = useToast();
  const [unitDb, setUnitDb] = useState([]);
  const [pegawai, setPegawai] = useState([]);
  const [f, setF] = useState(FORM_AWAL);
  const [tab, setTab] = useState("isi");
  const [mode, setMode] = useState("pas");
  const [busy, setBusy] = useState("");

  useEffect(() => {
    let alive = true;
    (async () => {
      const [uRes, pRes] = await Promise.all([
        supabase.from("unit").select("id, kode_unit").in("kode_unit", daftarUnit.map((u) => u.value)),
        supabase.from("pegawai").select("id, nama, nip, jabatan, jenis_pegawai, unit_id, aktif").eq("aktif", true).order("nama"),
      ]);
      if (!alive) return;
      setUnitDb(uRes.data || []);
      setPegawai(pRes.data || []);
      if (pRes.error) toast("Data pegawai gagal dimuat. Isi manual.", "error");
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [daftarUnit]);

  const unit = unitDb.find((u) => u.kode_unit === kode) || null;

  // pemberi kuasa: pegawai unit itu; penerima: semua pegawai kecuali MBCM (Branch Manager ikut di tiap unit)
  const { pemberiPer, penerimaPer, pengawasPer } = useMemo(() => {
    const peta = Object.fromEntries(unitDb.map((u) => [u.id, u.kode_unit]));
    const cabang = pegawai.filter((p) => !p.unit_id).map((p) => ({ ...p, cabang: true }));
    const urut = (list) =>
      [...list].sort((a, b) => {
        const r = (p) => (p.jenis_pegawai === "PENGAWAS" ? 0 : p.cabang ? 1 : 2);
        return r(a) - r(b) || String(a.nama).localeCompare(String(b.nama));
      });
    const per = (kodeU) => pegawai.filter((p) => peta[p.unit_id] === kodeU);
    return {
      pemberiPer: Object.fromEntries(daftarUnit.map((u) => [u.value, urut([...per(u.value), ...cabang])])),
      penerimaPer: Object.fromEntries(daftarUnit.map((u) => [u.value, urut([...per(u.value), ...cabang].filter(bukanMbcm))])),
      pengawasPer: Object.fromEntries(daftarUnit.map((u) => [u.value, per(u.value).find((p) => p.jenis_pegawai === "PENGAWAS") || null])),
    };
  }, [pegawai, unitDb, daftarUnit]);

  // pemberi kuasa awal: Pengawas unit aktif (JKK 2 Novi Hendri, JKK 1 Simon)
  useEffect(() => {
    if (!kode || !pegawai.length) return;
    setF((c) => {
      if (c.p1.nama.trim()) return c;
      const g = pengawasPer[kode];
      return { ...c, p1: g ? dariPegawai(g, kode) : PIHAK_KOSONG(kode) };
    });
  }, [kode, pegawai.length, pengawasPer]);

  function pilihUnitPemberi(k) {
    setF((c) => {
      if (k === "MANUAL") return { ...c, p1: { ...c.p1, sumber: "MANUAL", pegawaiId: "" }, nomorTercatat: false };
      const g = pengawasPer[k];
      return { ...c, p1: g ? dariPegawai(g, k) : PIHAK_KOSONG(k), nomorTercatat: false };
    });
  }

  function pilihUnitPenerima(k) {
    setF((c) => ({
      ...c,
      p2: k === "MANUAL" ? { ...c.p2, sumber: "MANUAL", pegawaiId: "" } : PIHAK_KOSONG(k),
      nomorTercatat: false,
    }));
  }

  const lengkap = () => {
    if (!f.p1.nama.trim() || !f.p2.nama.trim()) {
      toast("Isi pemberi kuasa dan penerima kuasa dulu.", "error");
      return false;
    }
    return true;
  };

  async function catatNomor() {
    if (!unit || !lengkap()) return;
    const ketik = f.nomor.trim();
    setBusy("nomor");
    try {
      const { data, error } = await supabase.rpc("tambah_surat_keluar", {
        p_unit_id: unit.id,
        p_tanggal: f.tanggal,
        p_keterangan: `BAST Pengambilan Agunan (kuasa kepada ${f.p2.nama.trim()})`,
        p_tujuan: "Micro Business Cluster Jambi Bungo",
        p_nomor: ketik ? Number(ketik) : null,
      });
      if (error) throw error;
      setF((c) => ({ ...c, nomor: String(data.nomor_urut), nomorTercatat: true }));
      toast(`Nomor ${data.nomor_urut}/${data.tahun} tercatat di Register Surat Keluar.`);
    } catch (err) {
      toast(err?.message || "Nomor surat gagal dicatat.", "error");
    } finally {
      setBusy("");
    }
  }

  async function unduh(jenis) {
    if (!lengkap()) return;
    setBusy(jenis);
    try {
      const blob = jenis === "pdf" ? await buatPdfBastAmbil(f) : await buatDocxBastAmbil(f);
      const { saveAs } = await import("file-saver");
      saveAs(blob, namaFile(f, jenis === "pdf" ? "pdf" : "docx"));
    } catch (err) {
      toast(err?.message || "File gagal dibuat.", "error");
    } finally {
      setBusy("");
    }
  }

  const kosongkan = () => {
    const g = pengawasPer[kode];
    setF({ ...FORM_AWAL(), p1: g ? dariPegawai(g, kode) : PIHAK_KOSONG(kode || "MANUAL") });
  };

  const tombolWord = (cls = "") => (
    <button type="button" onClick={() => unduh("word")} disabled={Boolean(busy)} className={`${btnGhost} ${cls}`}>
      {busy === "word" ? <Loader2 size={15} className="animate-spin" /> : <FileText size={15} />}
      Word
    </button>
  );
  const tombolPdf = (cls = "") => (
    <button type="button" onClick={() => unduh("pdf")} disabled={Boolean(busy)} className={`${btnPrimary} ${cls}`}>
      {busy === "pdf" ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}
      Unduh PDF
    </button>
  );

  return (
    <div className="mx-auto w-full max-w-6xl space-y-4 pb-28 sm:pb-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="flex flex-wrap items-center gap-2 text-lg font-bold tracking-tight text-zinc-900 sm:text-xl">
            BAST Pengambilan Agunan
            <UnitBadge kode={kode} />
          </h1>
          <p className="mt-0.5 text-xs text-zinc-500">Surat kuasa mengambil agunan di MBC Jambi Bungo. Isian tidak disimpan.</p>
        </div>
        <div className="hidden gap-2 sm:flex">
          <button type="button" onClick={kosongkan} disabled={Boolean(busy)} className={btnGhost}>
            <Eraser size={15} />
            Kosongkan
          </button>
          {tombolWord()}
          {tombolPdf()}
        </div>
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

      <div className="grid gap-4 lg:grid-cols-[minmax(0,440px)_minmax(0,1fr)]">
        <div className={`space-y-3 ${tab === "isi" ? "" : "hidden lg:block"}`}>
          <div className="space-y-3 rounded-xl border border-zinc-200 bg-white p-3">
            <p className="text-sm font-bold text-zinc-800">Surat</p>
            <div className="grid grid-cols-2 gap-3">
              <Isian label="Tanggal surat" className="col-span-2 sm:col-span-1">
                <input type="date" value={f.tanggal} onChange={(e) => setF((c) => ({ ...c, tanggal: e.target.value, nomorTercatat: false }))} className={inputCls} />
              </Isian>
              <Isian label="Awalan nomor" className="col-span-2 sm:col-span-1">
                <input value={f.prefix} onChange={(e) => setF((c) => ({ ...c, prefix: e.target.value }))} className={inputCls} />
              </Isian>
              <div className="col-span-2 grid grid-cols-[1fr_auto] items-end gap-2">
                <Isian label="Nomor surat">
                  <input
                    value={f.nomor}
                    onChange={(e) => setF((c) => ({ ...c, nomor: e.target.value.replace(/\D/g, ""), nomorTercatat: false }))}
                    inputMode="numeric"
                    placeholder="Ketik nomor (kosong = berikutnya)"
                    className={inputCls}
                  />
                </Isian>
                <button
                  type="button"
                  onClick={catatNomor}
                  disabled={Boolean(busy) || f.nomorTercatat || !unit}
                  className={`${btnGhost} !h-11 !px-3 sm:!h-10`}
                >
                  {busy === "nomor" ? <Loader2 size={15} className="animate-spin" /> : <Hash size={15} />}
                  {f.nomorTercatat ? "Tercatat" : "Catat"}
                </button>
              </div>
            </div>
            <p className={`text-[11px] leading-5 ${f.nomorTercatat ? "font-semibold text-emerald-700" : "text-zinc-500"}`}>
              {f.nomorTercatat
                ? `Nomor ${f.nomor} tercatat di Register Surat Keluar ${labelUnit(kode)} (tujuan MBC Jambi Bungo).`
                : `Tombol Catat menyimpan nomor yang diketik ke Register Surat Keluar ${labelUnit(kode) || "unit aktif"}. Bila kosong, diambil nomor berikutnya.`}
            </p>
          </div>

          <PihakForm
            judul="Pemberi kuasa"
            ket="Pilih unit: Penyelia / Pengawas unit itu terisi otomatis."
            p={f.p1}
            daftarPer={pemberiPer}
            units={daftarUnit}
            onPilihUnit={pilihUnitPemberi}
            onChange={(p) => setF((c) => ({ ...c, p1: p, nomorTercatat: false }))}
          />
          <PihakForm
            judul="Penerima kuasa"
            ket="Semua pegawai (kecuali MBCM). MKS ditulis SGP. Bisa juga diisi manual."
            p={f.p2}
            daftarPer={penerimaPer}
            units={daftarUnit}
            onPilihUnit={pilihUnitPenerima}
            onChange={(p) => setF((c) => ({ ...c, p2: p, nomorTercatat: false }))}
          />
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
            <SuratPreview f={f} mode={mode} />
          </div>
        </div>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-[120] grid grid-cols-[auto_auto_1fr] gap-2 border-t border-zinc-200 bg-white/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 shadow-[0_-4px_16px_rgba(0,0,0,0.06)] backdrop-blur sm:hidden">
        <button type="button" onClick={kosongkan} disabled={Boolean(busy)} aria-label="Kosongkan isian" className={`${btnGhost} !h-11 !px-3`}>
          <Eraser size={16} />
        </button>
        {tombolWord("!h-11 !px-3")}
        {tombolPdf("!h-11")}
      </div>

      {toastNode}
    </div>
  );
}
