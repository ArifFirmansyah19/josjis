"use client";

import { useEffect, useState } from "react";
import { Download, Eraser, Loader2, Search } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useUnit } from "@/components/UnitContext";
import { btnGhost, btnPrimary, useToast } from "../../pk/components/ui";
import { Kertas } from "../../preview-migrasi/Previews";
import {
  BARIS_ORANG,
  DATA_KOSONG,
  JUDUL,
  ORANG_KOSONG,
  PENUTUP,
  agunanSurat,
  buatPdfPemilikAgunan,
  butirAgunan,
  butirLain,
  dataDariPk,
  namaFile,
  pembukaPasangan,
  tanggalPanjang,
} from "./pemilikAgunanDocs";
import { cariUnit, labelUnit, warnaUnit } from "@/lib/unit";

/* Surat Pernyataan Pemilik Agunan: data dari Database PK unit aktif, tidak disimpan. */

// label & warna lencana unit dari Master Data > Unit
const UNIT_GAYA = new Proxy(
  {},
  { get: (_, kode) => (cariUnit(kode) ? { label: labelUnit(kode), tone: warnaUnit(kode) } : undefined) },
);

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

const KOLOM_PK =
  "id, nama_debitur, tempat_lahir, tanggal_lahir, nomor_ktp, jenis_kelamin, status_debitur, status_pasangan, nama_pasangan, nik_pasangan, alamat_jalan, rt, rw, alamat_desa_kelurahan, alamat_kecamatan, alamat_kabupaten, alamat_pasangan_sama_debitur, alamat_pasangan_jalan, alamat_pasangan_rt, alamat_pasangan_rw, alamat_pasangan_desa_kelurahan, alamat_pasangan_kecamatan, alamat_pasangan_kabupaten, tempat_lahir_pasangan, tanggal_lahir_pasangan, nomor_pk, tanggal_pk, jenis_pengajuan_kredit";

const KOLOM_AGUNAN =
  "id, jenis_agunan, peran_agunan, nama_pemilik, nomor_ktp_pemilik, alamat_pemilik, hubungan_dengan_debitur, pemilik_sumber, pemilik_alamat_jalan, pemilik_alamat_rt, pemilik_alamat_rw, pemilik_alamat_desa, pemilik_alamat_kecamatan, pemilik_alamat_kabupaten, nomor_sertifikat, luas_tanah, desa_kelurahan, kabupaten, nomor_bpkb, nomor_polisi, merk_kendaraan, tipe_kendaraan, tahun_kendaraan, nomor_rangka, nomor_mesin, tempat_lahir_pemilik, tanggal_lahir_pemilik, nama_pasangan_pemilik, nik_pasangan_pemilik, tempat_lahir_pasangan_pemilik, tanggal_lahir_pasangan_pemilik, alamat_pasangan_pemilik";

const KOLOM_PIHAK =
  "id, nama, nik, hubungan, tempat_lahir, tanggal_lahir, alamat_sama_debitur, alamat_jalan, alamat_rt, alamat_rw, alamat_desa_kelurahan, alamat_kecamatan, alamat_kabupaten, street, rt, rw, village, district, regency";

function Isian({ label, children, className = "" }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1 block text-xs font-semibold text-zinc-600">{label}</span>
      {children}
    </label>
  );
}

function Rich({ segmen }) {
  return segmen.map((s, i) => (s.b ? <b key={i}>{s.t}</b> : <span key={i}>{s.t}</span>));
}

/* ---------------- pratinjau ---------------- */

function BlokOrang({ o }) {
  return (
    <table className="w-full">
      <tbody>
        {BARIS_ORANG.map(([k, key]) => (
          <tr key={k}>
            <td className="w-[181px] align-top">{k}</td>
            <td className="w-[12px] align-top">:</td>
            <td className="align-top">{o[key]}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const GAYA_KERTAS = { padding: "98px 94px 60px 94px", fontFamily: "Arial, Helvetica, sans-serif" };

function Halaman1({ d, mode }) {
  const butir = [butirAgunan(d), ...butirLain(d)];
  return (
    <Kertas width={794} height={1123} mode={mode}>
      <div style={GAYA_KERTAS} className="text-[14px] leading-[24px] text-black">
        <p className="mb-5 text-center text-[17px] font-bold">{JUDUL}</p>
        <p>Yang bertandatangan di bawah ini:</p>
        <BlokOrang o={d.pemilik} />
        {d.adaPasangan ? (
          <>
            <p>
              <Rich segmen={pembukaPasangan(d)} />
            </p>
            <BlokOrang o={d.pasangan} />
          </>
        ) : null}
        <p>Dengan ini kami menyatakan sebagai berikut:</p>
        <ol className="space-y-0">
          {butir.map((seg, i) => (
            <li key={i} className="flex">
              <b className="w-[26px] shrink-0">{i + 1}.</b>
              <p className="text-justify">
                <Rich segmen={seg} />
              </p>
            </li>
          ))}
        </ol>
      </div>
    </Kertas>
  );
}

function Halaman2({ d, ttd, mode }) {
  const kolom = [
    { nama: d.pemilik.nama || "Pemilik Agunan", ket: "", materai: true },
    d.adaPasangan ? { nama: d.pasangan.nama || "Pasangan Pemilik Agunan", ket: "" } : null,
    { nama: ttd?.nama || "", ket: ttd?.jabatan || "MBM/Penyelia", bank: true },
  ];
  return (
    <Kertas width={794} height={1123} mode={mode}>
      <div style={{ ...GAYA_KERTAS, paddingTop: 90 }} className="text-[14px] leading-[24px] text-black">
        <p className="text-justify">{PENUTUP}</p>
        <p className="mt-9">Kuamang Kuning, {tanggalPanjang(d.tanggalSurat) || "........................"}</p>
        <div className="mt-1 grid grid-cols-3 gap-[19px]">
          {kolom.map((k, i) =>
            k ? (
              <div key={i} className="flex flex-col">
                <div className="h-[98px] text-[13px]">
                  {k.bank ? (
                    <p className="font-bold leading-[19px]">
                      PT Bank Mandiri Persero Tbk
                      <br />
                      MBU Kuamang Kuning
                    </p>
                  ) : null}
                  {k.materai ? <p className="mt-[42px] pl-4 text-[9px] text-zinc-500">Materai 10.000</p> : null}
                </div>
                <div className="border-t border-black pt-0.5 text-[13px] leading-[17px]">
                  <p className="font-bold">{k.nama}</p>
                  {k.ket ? <p>{k.ket}</p> : null}
                </div>
              </div>
            ) : (
              <div key={i} />
            ),
          )}
        </div>
      </div>
    </Kertas>
  );
}

/* ---------------- pemilih PK + agunan ---------------- */

function PilihPk({ unit, mksId, terpilih, onPilih }) {
  const [q, setQ] = useState("");
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [buka, setBuka] = useState(null); // { pk, agunan: [] }

  useEffect(() => {
    let alive = true;
    const t = window.setTimeout(async () => {
      setLoading(true);
      setError("");
      let query = supabase
        .from("pk")
        .select(`${KOLOM_PK}, pk_agunan!inner(${KOLOM_AGUNAN}, created_at), pk_related_party(${KOLOM_PIHAK})`)
        .eq("unit_id", unit.id)
        .eq("pk_agunan.peran_agunan", "UTAMA")
        .order("tanggal_pk", { ascending: false, nullsFirst: false })
        .limit(100);
      if (mksId) query = query.eq("mks_id", mksId);
      const s = q.trim().replace(/[,()%*\\]/g, " ");
      if (s) query = query.or(`nama_debitur.ilike.%${s}%,nomor_pk.ilike.%${s}%,nomor_ktp.ilike.%${s}%,rekening_kredit.ilike.%${s}%`);
      const { data, error: e } = await query;
      if (!alive) return;
      if (e) setError(pesan(e, "Database PK gagal dimuat."));
      else {
        // hanya PK yang agunan utamanya bukan atas nama debitur sendiri
        const hasil = (data || [])
          .map((p) => ({ ...p, agunan: (p.pk_agunan || []).filter(agunanSurat) }))
          .filter((p) => p.agunan.length);
        setRows(hasil);
      }
      setLoading(false);
    }, 250);
    return () => {
      alive = false;
      window.clearTimeout(t);
    };
  }, [q, unit.id, mksId]);

  function klikPk(p) {
    const agunan = [...p.agunan].sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
    if (agunan.length === 1) {
      setBuka(null);
      onPilih(p, agunan[0]);
    } else setBuka({ pk: p, agunan });
  }

  return (
    <div className="space-y-2 rounded-xl border border-zinc-200 bg-white p-3">
      <p className="text-sm font-bold text-zinc-800">Pilih dari Database PK</p>
      <p className="text-[11px] text-zinc-500">Hanya PK yang agunan utamanya bukan atas nama debitur sendiri (misalnya orang tua).</p>
      <div className="relative">
        <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari nama, nomor PK, KTP, rekening" className={`${inputCls} pl-9`} />
      </div>
      {error ? <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p> : null}
      <div className="max-h-64 space-y-1.5 overflow-y-auto lg:max-h-[20rem]">
        {loading && !rows.length ? (
          <p className="flex items-center gap-2 py-4 text-sm text-zinc-500">
            <Loader2 size={15} className="animate-spin" /> Memuat...
          </p>
        ) : !rows.length ? (
          <p className="py-4 text-center text-xs text-zinc-400">
            Tidak ada PK dengan agunan utama atas nama orang lain (bukan debitur) di unit ini.
          </p>
        ) : (
          rows.map((p) => (
            <div key={p.id} className="space-y-1.5">
              <button
                type="button"
                onClick={() => klikPk(p)}
                className={`w-full rounded-lg border px-3 py-2 text-left transition ${
                  terpilih === p.id ? "border-emerald-400 bg-emerald-50" : "border-zinc-200 hover:border-emerald-300 hover:bg-emerald-50"
                }`}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-zinc-900">{p.nama_debitur}</span>
                </span>
                <span className="block break-all font-mono text-[11px] text-zinc-500">{p.nomor_pk || "Nomor PK belum ada"}</span>
                <span className="block text-[11px] text-zinc-500">
                  {p.jenis_pengajuan_kredit || "-"} · Tgl PK {tanggalPanjang(p.tanggal_pk) || "-"}
                </span>
                <span className="block text-[11px] text-emerald-700">
                  Agunan a.n. {[...new Set(p.agunan.map((a) => a.nama_pemilik || "-"))].join(", ")}
                </span>
              </button>
              {buka?.pk.id === p.id ? (
                <div className="ml-3 space-y-1.5 border-l-2 border-emerald-200 pl-3">
                  {
                    <>
                      <p className="text-[11px] font-semibold text-zinc-600">Pilih agunan:</p>
                      {buka.agunan.map((a) => (
                        <button
                          key={a.id}
                          type="button"
                          onClick={() => {
                            setBuka(null);
                            onPilih(p, a);
                          }}
                          className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-left text-xs hover:border-emerald-300 hover:bg-emerald-50"
                        >
                          <b>{a.jenis_agunan === "BPKB" ? `BPKB ${a.nomor_bpkb || "-"}` : `SHM ${a.nomor_sertifikat || "-"}`}</b>
                          <span className="text-zinc-500">
                            {" "}
                            · {a.peran_agunan === "MORAL_OBLIGATION" ? "Moral" : "Utama"} · a.n. {a.nama_pemilik || "-"}
                          </span>
                        </button>
                      ))}
                    </>
                  }
                </div>
              ) : null}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

/* ---------------- isian orang ---------------- */

function FormOrang({ judul, o, onChange, catatan }) {
  const set = (k, ubah = (v) => v) => (e) => onChange({ ...o, [k]: ubah(e.target.value) });
  return (
    <div className="space-y-3">
      <p className="text-xs font-bold uppercase tracking-wide text-zinc-500">{judul}</p>
      <Isian label="Nama lengkap">
        <input value={o.nama} onChange={set("nama", (v) => v.toUpperCase())} className={inputCls} />
      </Isian>
      <div className="grid gap-3 sm:grid-cols-2">
        <Isian label="Tempat dan tanggal lahir">
          <input value={o.ttl} onChange={set("ttl")} placeholder="MUARA BUNGO, 13-03-1994" className={inputCls} />
        </Isian>
        <Isian label="Nomor KTP">
          <input value={o.ktp} onChange={set("ktp", (v) => v.replace(/\D/g, "").slice(0, 16))} inputMode="numeric" className={inputCls} />
        </Isian>
      </div>
      <Isian label="Alamat">
        <textarea value={o.alamat} onChange={set("alamat")} rows={2} className={`${inputCls} h-auto py-2`} />
      </Isian>
      {catatan ? <p className="text-[11px] text-amber-700">{catatan}</p> : null}
    </div>
  );
}

/* ---------------- halaman ---------------- */

// Dipakai juga di Assesoir PK. mksId: diisi untuk akun MKS agar hanya debitur miliknya yang muncul.
export default function PemilikAgunan({ mksId = null }) {
  const { activeUnit } = useUnit();
  const kode = activeUnit?.value || "";
  const [toastNode, toast] = useToast();
  const [unit, setUnit] = useState(null);
  const [ttd, setTtd] = useState(null);
  const [error, setError] = useState("");
  const [d, setD] = useState({ ...DATA_KOSONG });
  const [tab, setTab] = useState("isi");
  const [mode, setMode] = useState("pas");
  const [busy, setBusy] = useState(false);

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
      const { data: p } = await supabase
        .from("pegawai")
        .select("nama, jabatan")
        .eq("unit_id", u.id)
        .eq("jenis_pegawai", "PENGAWAS")
        .eq("aktif", true)
        .limit(1);
      if (!alive) return;
      setTtd(p?.[0] ? { nama: String(p[0].nama || "").toUpperCase(), jabatan: p[0].jabatan || "" } : null);
    })();
    return () => {
      alive = false;
    };
  }, [kode]);

  const set = (k, ubah = (v) => v) => (e) => setD((c) => ({ ...c, [k]: ubah(e.target.value) }));
  const up = (v) => v.toUpperCase();

  function pilih(pk, a) {
    const data = dataDariPk(pk, a);
    setD(data);
    const kurang = [
      !data.pemilik.ttl && "TTL pemilik (isi di Database PK > Agunan)",
      data.adaPasangan && !data.pasangan.ttl && "TTL pasangan",
      data.jenis === "BPKB" && "jenis & warna kendaraan",
    ].filter(Boolean);
    if (kurang.length) toast(`Lengkapi manual: ${kurang.join(", ")}.`);
  }

  async function unduh() {
    if (!String(d.pemilik.nama).trim()) {
      toast("Pilih debitur atau isi nama pemilik dulu.", "error");
      return;
    }
    setBusy(true);
    try {
      const blob = await buatPdfPemilikAgunan(d, ttd);
      const { saveAs } = await import("file-saver");
      saveAs(blob, namaFile(d));
    } catch (err) {
      toast(err?.message || "PDF gagal dibuat.", "error");
    } finally {
      setBusy(false);
    }
  }

  const kosongkan = () => setD({ ...DATA_KOSONG });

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
            Surat Keterangan Pemilik Agunan
            {unit ? <UnitBadge kode={unit.kode_unit} /> : null}
          </h1>
          <p className="mt-0.5 text-xs text-zinc-500">Isian tidak disimpan.</p>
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

      <div className="grid gap-4 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
        <div className={`space-y-3 ${tab === "isi" ? "" : "hidden lg:block"}`}>
          {unit ? <PilihPk unit={unit} mksId={mksId} terpilih={d.pkId} onPilih={pilih} /> : null}

          <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-3">
            <FormOrang
              judul="Pemilik agunan"
              o={d.pemilik}
              onChange={(o) => setD((c) => ({ ...c, pemilik: o }))}
              catatan={d.pkId && !d.pemilik.ttl ? "Tempat/tanggal lahir pemilik belum diisi di Database PK > Agunan. Isi di sana atau di sini." : ""}
            />
            <label className="flex items-center gap-2 border-t border-zinc-100 pt-3 text-sm font-semibold text-zinc-700">
              <input
                type="checkbox"
                checked={d.adaPasangan}
                onChange={(e) => setD((c) => ({ ...c, adaPasangan: e.target.checked, pasangan: e.target.checked ? c.pasangan : { ...ORANG_KOSONG } }))}
                className="h-4 w-4 accent-emerald-700"
              />
              Dengan persetujuan pasangan
            </label>
            {d.adaPasangan ? (
              <>
                <Isian label="Pasangan adalah">
                  <select value={d.sebutanPasangan} onChange={set("sebutanPasangan")} className={inputCls}>
                    <option value="istri">Istri</option>
                    <option value="suami">Suami</option>
                  </select>
                </Isian>
                <FormOrang
                  judul="Pasangan pemilik agunan"
                  o={d.pasangan}
                  onChange={(o) => setD((c) => ({ ...c, pasangan: o }))}
                  catatan={d.pkId && !d.pasangan.ttl ? "Tempat/tanggal lahir pasangan belum diisi di Database PK. Isi di sana atau di sini." : ""}
                />
              </>
            ) : null}
          </div>

          <div className="space-y-3 rounded-xl border border-zinc-200 bg-white p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-bold text-zinc-800">Agunan</p>
              <div className="grid grid-cols-2 rounded-lg bg-zinc-100 p-1 text-xs font-semibold">
                {["SHM", "BPKB"].map((j) => (
                  <button key={j} type="button" onClick={() => setD((c) => ({ ...c, jenis: j }))} className={`rounded-md px-3 py-1 ${d.jenis === j ? "bg-white shadow-sm" : "text-zinc-500"}`}>
                    {j}
                  </button>
                ))}
              </div>
            </div>
            {d.jenis === "SHM" ? (
              <>
                <Isian label="Objek">
                  <input value={d.objekTanah} onChange={set("objekTanah")} className={inputCls} />
                </Isian>
                <div className="grid grid-cols-2 gap-3">
                  <Isian label="Nomor SHM">
                    <input value={d.noShm} onChange={set("noShm")} className={inputCls} />
                  </Isian>
                  <Isian label="Luas (m2)">
                    <input value={d.luas} onChange={set("luas")} inputMode="decimal" className={inputCls} />
                  </Isian>
                  <Isian label="Desa/Kelurahan">
                    <input value={d.desa} onChange={set("desa")} className={inputCls} />
                  </Isian>
                  <Isian label="Kabupaten">
                    <input value={d.kabupaten} onChange={set("kabupaten")} className={inputCls} />
                  </Isian>
                </div>
                <Isian label="Tercatat atas nama">
                  <input value={d.atasNama} onChange={set("atasNama", up)} className={inputCls} />
                </Isian>
              </>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <Isian label="Kendaraan roda">
                    <select value={d.roda} onChange={set("roda")} className={inputCls}>
                      <option value="2 (dua)">2 (dua)</option>
                      <option value="4 (empat)">4 (empat)</option>
                    </select>
                  </Isian>
                  <Isian label="Nomor BPKB">
                    <input value={d.noBpkb} onChange={set("noBpkb", up)} className={inputCls} />
                  </Isian>
                </div>
                <Isian label="Tercatat atas nama">
                  <input value={d.atasNama} onChange={set("atasNama", up)} className={inputCls} />
                </Isian>
                <div className="grid grid-cols-2 gap-3">
                  <Isian label="No. registrasi (polisi)">
                    <input value={d.noReg} onChange={set("noReg", up)} className={inputCls} />
                  </Isian>
                  <Isian label="Merk">
                    <input value={d.merk} onChange={set("merk", up)} className={inputCls} />
                  </Isian>
                  <Isian label="Type">
                    <input value={d.tipe} onChange={set("tipe", up)} className={inputCls} />
                  </Isian>
                  <Isian label="Jenis">
                    <input value={d.jenisKendaraan} onChange={set("jenisKendaraan", up)} placeholder="MINIBUS" className={inputCls} />
                  </Isian>
                  <Isian label="Tahun">
                    <input value={d.tahun} onChange={set("tahun", (v) => v.replace(/\D/g, "").slice(0, 4))} inputMode="numeric" className={inputCls} />
                  </Isian>
                  <Isian label="Warna">
                    <input value={d.warna} onChange={set("warna", up)} className={inputCls} />
                  </Isian>
                  <Isian label="No. rangka">
                    <input value={d.noRangka} onChange={set("noRangka", up)} className={inputCls} />
                  </Isian>
                  <Isian label="No. mesin">
                    <input value={d.noMesin} onChange={set("noMesin", up)} className={inputCls} />
                  </Isian>
                </div>
                <p className="text-[11px] text-zinc-500">Jenis dan warna kendaraan tidak ada di database, isi manual.</p>
              </>
            )}
          </div>

          <div className="space-y-3 rounded-xl border border-zinc-200 bg-white p-3">
            <p className="text-sm font-bold text-zinc-800">Kredit & tanda tangan</p>
            <Isian label="Debitur atas nama">
              <input value={d.debitur} onChange={set("debitur", up)} className={inputCls} />
            </Isian>
            <div className="grid grid-cols-2 gap-3">
              <Isian label="Nomor PK">
                <input value={d.nomorPk} onChange={set("nomorPk")} className={inputCls} />
              </Isian>
              <Isian label="Tanggal PK">
                <input type="date" value={d.tanggalPk || ""} onChange={set("tanggalPk")} className={inputCls} />
              </Isian>
            </div>
            <Isian label="Tanggal surat (Kuamang Kuning, …)">
              <input type="date" value={d.tanggalSurat || ""} onChange={set("tanggalSurat")} className={inputCls} />
            </Isian>
            <p className="rounded-lg bg-zinc-50 px-3 py-2 text-xs text-zinc-600">
              Penanda tangan bank: <b>{ttd?.nama || "-"}</b> {ttd?.jabatan ? `(${ttd.jabatan})` : ""}
            </p>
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
          <div className="space-y-3 rounded-xl bg-zinc-100 p-1.5 sm:p-4">
            <Halaman1 d={d} mode={mode} />
            <Halaman2 d={d} ttd={ttd} mode={mode} />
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
