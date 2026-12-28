"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Download, FileText, Hash, Loader2, Plus, RefreshCw, Save, Search, Trash2 } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useUnit } from "@/components/UnitContext";
import { ConfirmDialog, Dialog, btnGhost, btnPrimary, useToast } from "../../pk/components/ui";
import { Kertas } from "../../preview-migrasi/Previews";
import { RASIO_LOGO } from "@/lib/logo-mandiri";
import {
  ALAMAT_KCP,
  KEPADA,
  PEMBUKA,
  PENUTUP,
  PERIHAL,
  bacaAngka,
  bulatkanNaik,
  buatPdfLmap,
  itemDipakai,
  namaFilePdf,
  nominalSurat,
  nomorSurat,
  rupiahId,
  tanggalPanjang,
} from "./lmapDocs";
import { cariUnit, labelUnit, warnaUnit } from "@/lib/unit";
import { KIRIM_LMAP, ambilKiriman } from "@/lib/agunan-teks";
import { tampilan as tampilanAgfKurang, JUDUL as JUDUL_AGF_KURANG } from "@/components/agf-kurang/agfKurang";
import { muatPinjamanAktif } from "@/lib/raportmu-aktif";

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

const uid = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

const titleName = (v) =>
  String(v || "")
    .toLowerCase()
    .replace(/(^|[\s.'-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase())
    .trim();

const inputCls =
  "h-10 w-full rounded-lg border border-zinc-300 bg-white px-2.5 text-sm outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100";

const pesan = (err, cadangan) => {
  const m = String(err?.message || "");
  if (/row-level security|permission denied|42501/i.test(m + String(err?.code || ""))) return "Akses ditolak. Hanya Admin yang dapat mengelola surat ini.";
  return m || cadangan;
};

/* ---------------- pratinjau surat ---------------- */

function SuratPreview({ draft, mode }) {
  const items = itemDipakai(draft);
  const tinggi = Math.max(1123, 760 + items.length * 26);
  const serif = { fontFamily: "'Times New Roman', Times, serif" };
  return (
    <Kertas width={794} height={tinggi} mode={mode}>
      <div style={{ padding: "56px 68px 56px 113px", ...serif }} className="relative text-[15px] leading-[1.35] text-black">
        <div className="absolute right-[45px] top-[52px] w-[170px] text-[11px] font-bold leading-[1.3]">
          <div className="mb-2 overflow-hidden" style={{ width: 166, height: 166 * RASIO_LOGO }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/mandiri-logo.png"
              alt="Logo Bank Mandiri"
              style={{ width: (166 * 800) / 770, maxWidth: "none", marginLeft: (-166 * 15) / 770, marginTop: (-166 * 188) / 770 }}
            />
          </div>
          {ALAMAT_KCP.map((t) => (
            <p key={t}>{t}</p>
          ))}
        </div>
        <table className="mt-8">
          <tbody>
            {[
              ["Nomor", nomorSurat(draft)],
              ["Tanggal", tanggalPanjang(draft.tanggal)],
              ["Lampiran", "-"],
            ].map(([k, v]) => (
              <tr key={k}>
                <td className="w-[90px] pr-2">{k}</td>
                <td className="whitespace-pre">: {v}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-5 font-bold">
          {KEPADA.map((t) => (
            <p key={t}>{t}</p>
          ))}
        </div>
        <p className="mt-7 flex font-bold">
          <span className="w-[90px] shrink-0">Perihal</span>
          <span>: {PERIHAL}</span>
        </p>
        <p className="mt-4 text-justify">{PEMBUKA}</p>
        <table className="mt-3 w-[calc(100%+113px-68px)] -translate-x-[45px] border-collapse text-[13.5px]" style={{ fontFamily: "Calibri, Carlito, Arial, sans-serif" }}>
          <thead>
            <tr>
              {["No.", "CIF", "Re. Pinjaman", "Nama", "Rek. Tabungan", "Nominal", "Keterangan"].map((h) => (
                <th key={h} className="border border-black px-1 py-0.5 text-center font-normal">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {items.map((x, i) => (
              <tr key={x.key}>
                <td className="border border-black px-1 text-center">{i + 1}</td>
                <td className="border border-black px-1 text-right">{x.cif}</td>
                <td className="border border-black px-1 text-center">{x.rekening}</td>
                <td className="border border-black px-1">{String(x.nama || "").toUpperCase()}</td>
                <td className="border border-black px-1 text-center">{x.rek_tabungan}</td>
                <td className="border border-black px-1 text-right">{nominalSurat(x.nominal)}</td>
                <td className="border border-black px-1">{x.keterangan || "Angsuran"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-6">{PENUTUP}</p>
        <div className="mt-6 font-bold">
          <p>Mengetahui,</p>
          <p>PT Bank Mandiri (Persero) Tbk</p>
          <p>KCP Kuamang Kuning</p>
          <p className="mt-20 underline">{draft.ttd_nama}</p>
          <p>{draft.ttd_jabatan}</p>
        </div>
      </div>
    </Kertas>
  );
}

/* ---------------- pemilih data AGF ---------------- */

// baris Excel 2A RaportMU: F acctno, G nama, Y total_tgg, Z AGF1
const DUA_A = { rekening: 5, nama: 6, tunggakan: 24, agf: 25 };

const teksNomor = (v) => String(v ?? "").replace(/\.0+$/, "").replace(/\s+/g, "").trim();

function angkaSel(v) {
  if (typeof v === "number") return v;
  const s = String(v ?? "").trim();
  if (!s) return 0;
  if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);
  return Number(s.replace(/\./g, "").replace(",", ".").replace(/[^\d.-]/g, "")) || 0;
}

async function muatAgf(unitId) {
  const out = [];
  for (let dari = 0; ; dari += 1000) {
    const { data, error: e } = await supabase
      .from("laporan_agf")
      .select("id, rekening_pinjaman, cif, nama_debitur, total_tunggakan, tunggakan_bulat, kol, rek_agf, produk, status")
      .eq("unit_id", unitId)
      .order("nama_debitur")
      .range(dari, dari + 999);
    if (e) throw e;
    out.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return { rows: out.map((r) => ({ ...r, sumber: "AGF" })), info: "" };
}

async function muat2A(unitId) {
  const { data, error: e } = await supabase
    .from("raportmu_hasil")
    .select("id, tanggal_data, data, updated_at")
    .eq("unit_id", unitId)
    .eq("jenis_data", "DUA_A")
    .order("updated_at", { ascending: false });
  if (e) throw e;
  const peta = new Map();
  let tanggal = "";
  (data || []).forEach((rec) => {
    if (rec.tanggal_data && rec.tanggal_data > tanggal) tanggal = rec.tanggal_data;
    (Array.isArray(rec.data) ? rec.data : []).forEach((row, i) => {
      const rekening = teksNomor(row?.[DUA_A.rekening]);
      if (!rekening || !/^\d{6,}$/.test(rekening) || peta.has(rekening)) return;
      peta.set(rekening, {
        id: `${rec.id}-${i}`,
        rekening_pinjaman: rekening,
        nama_debitur: String(row?.[DUA_A.nama] ?? "").trim(),
        total_tunggakan: angkaSel(row?.[DUA_A.tunggakan]),
        rek_agf: teksNomor(row?.[DUA_A.agf]),
        kol: "2A",
        sumber: "DUA_A",
      });
    });
  });
  const rows = [...peta.values()].sort((a, b) => a.nama_debitur.localeCompare(b.nama_debitur));
  return { rows, info: tanggal ? `Data Kol > 1 RaportMU tanggal ${tanggalPanjang(tanggal)}` : "" };
}

// AGF Kurang (Sheet2 file cluster) dari menu Laporan AGF Kurang
async function muatAgfKurang(unit) {
  const out = [];
  for (let dari = 0; ; dari += 1000) {
    const { data, error: e } = await supabase
      .from("agf_kurang")
      .select("id, rekening, data, tanggal")
      .eq("unit_kode", unit.kode_unit)
      .order("urut")
      .range(dari, dari + 999);
    if (e) throw e;
    out.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  const iTunggakan = JUDUL_AGF_KURANG.indexOf("total_tunggakan");
  const tanggal = out.reduce((m, b) => (b.tanggal && b.tanggal > m ? b.tanggal : m), "");
  return {
    rows: out
      .map((b) => {
        const t = tampilanAgfKurang(b.data || []);
        return {
          id: `AK-${b.id}`,
          rekening_pinjaman: t.rekening || teksNomor(b.rekening),
          nama_debitur: t.nama,
          cif: t.cif,
          total_tunggakan: angkaSel(Array.isArray(b.data) ? b.data[iTunggakan] : 0),
          rek_agf: t.rekeningAgf,
          kol: t.kol,
          sumber: "AGF_KURANG",
        };
      })
      .filter((r) => r.rekening_pinjaman)
      .sort((a, b) => a.nama_debitur.localeCompare(b.nama_debitur)),
    info: tanggal ? `Data AGF Kurang tanggal ${tanggalPanjang(tanggal)}` : "",
  };
}

// Pinjaman aktif dari RaportMU terbaru (tunggakan; bila tidak menunggak dipakai angsuran)
async function muatAktif(unit) {
  const { info, pinjaman } = await muatPinjamanAktif();
  const rows = pinjaman
    .filter((p) => p.unit === unit.kode_unit)
    .map((p) => ({
      id: `PA-${p.rekening}`,
      rekening_pinjaman: teksNomor(p.rekening),
      nama_debitur: p.nama,
      cif: teksNomor(p.cif),
      total_tunggakan: p.tunggakan > 0 ? p.tunggakan : p.angsuran,
      dariAngsuran: !(p.tunggakan > 0),
      rek_agf: teksNomor(p.rekeningAgf),
      kol: p.kol,
      sumber: "PINJAMAN_AKTIF",
    }));
  return { rows, info: info?.posisi ? `Pinjaman aktif RaportMU posisi ${tanggalPanjang(String(info.posisi).slice(0, 10))}` : "" };
}

const SUMBER_LMAP = [
  ["AGF", "AGF Cukup"],
  ["AGF_KURANG", "AGF Kurang"],
  ["DUA_A", "Kol > 1"],
  ["PINJAMAN_AKTIF", "Pinjaman Aktif"],
];
const KOSONG_LMAP = {
  AGF: "Data AGF Cukup Belum Posting unit ini masih kosong. Import dulu di menu Laporan AGF.",
  AGF_KURANG: "Data AGF Kurang unit ini masih kosong. Import dulu di menu Laporan AGF Kurang.",
  DUA_A: "Data Kol > 1 unit ini belum ada. Proses dan simpan dulu di RaportMU (Kol > 1 / Tagihan).",
  PINJAMAN_AKTIF: "Pinjaman aktif belum ada. Unggah RaportMU terbaru dulu.",
};

function AgfPicker({ unit, sudahAda, onClose, onPick }) {
  const [sumber, setSumber] = useState("AGF");
  const [info, setInfo] = useState("");
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [kol, setKol] = useState("SEMUA");
  const [pilih, setPilih] = useState(() => new Set());

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError("");
    setRows([]);
    setPilih(new Set());
    setKol("SEMUA");
    (async () => {
      try {
        const hasil =
          sumber === "AGF"
            ? await muatAgf(unit.id)
            : sumber === "AGF_KURANG"
              ? await muatAgfKurang(unit)
              : sumber === "PINJAMAN_AKTIF"
                ? await muatAktif(unit)
                : await muat2A(unit.id);
        const out = hasil.rows;
        if (alive) setInfo(hasil.info);
        // CIF dan rekening tabungan dari Database PK bila ada
        const rek = [...new Set(out.map((r) => r.rekening_pinjaman).filter(Boolean))];
        const pk = [];
        for (let i = 0; i < rek.length; i += 200) {
          const { data } = await supabase.from("pk").select("rekening_kredit, cif, rekening_tabungan").in("rekening_kredit", rek.slice(i, i + 200));
          pk.push(...(data || []));
        }
        if (!alive) return;
        setRows(
          out.map((r) => {
            const p = pk.find((x) => x.rekening_kredit === r.rekening_pinjaman);
            // CIF: dari AGF (kolom C cifno), cadangan dari Database PK
            return { ...r, cif: r.cif || p?.cif || "", rek_tabungan: r.rek_agf || p?.rekening_tabungan || "" };
          }),
        );
      } catch (err) {
        if (alive) setError(pesan(err, "Data debitur gagal dimuat."));
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [unit.id, sumber]);

  const daftarKol = useMemo(() => [...new Set(rows.map((r) => String(r.kol || "").toUpperCase()).filter(Boolean))].sort(), [rows]);

  const tampil = useMemo(() => {
    const s = q.trim().toLowerCase();
    return rows.filter((r) => {
      if (kol !== "SEMUA" && String(r.kol || "").toUpperCase() !== kol) return false;
      if (!s) return true;
      return [r.nama_debitur, r.rekening_pinjaman, r.cif].some((v) => String(v || "").toLowerCase().includes(s));
    });
  }, [rows, q, kol]);

  const bisa = tampil.filter((r) => !sudahAda(r.rekening_pinjaman));
  const semua = bisa.length > 0 && bisa.every((r) => pilih.has(r.id));

  function ambil() {
    const dipilih = rows
      .filter((r) => pilih.has(r.id))
      .map((r) => {
        const asli = Number(r.total_tunggakan) || 0;
        return {
          key: uid(),
          sumber: r.sumber,
          agf_id: r.sumber === "AGF" ? r.id : null,
          cif: r.cif || "",
          rekening: r.rekening_pinjaman || "",
          nama: String(r.nama_debitur || "").toUpperCase(),
          rek_tabungan: r.rek_tabungan || "",
          tunggakan_asli: asli,
          nominal: bulatkanNaik(asli) || Number(r.tunggakan_bulat) || 0,
          keterangan: "Angsuran",
          dipilih: true,
        };
      });
    onPick(dipilih);
  }

  return (
    <Dialog
      title="Ambil data debitur"
      subtitle={`Unit ${unit.kode_unit} · tunggakan otomatis dibulatkan ke atas per ribuan`}
      onClose={onClose}
      width="sm:max-w-3xl"
      footer={
        <>
          <button type="button" onClick={onClose} className={btnGhost}>
            Batal
          </button>
          <button type="button" onClick={ambil} disabled={!pilih.size} className={btnPrimary}>
            Tambahkan ({pilih.size})
          </button>
        </>
      }
    >
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-1 rounded-lg bg-zinc-100 p-1 text-xs font-semibold sm:grid-cols-4">
          {SUMBER_LMAP.map(([k, l]) => (
            <button
              key={k}
              type="button"
              onClick={() => setSumber(k)}
              className={`rounded-md px-2 py-2 ${sumber === k ? "bg-white text-zinc-900 shadow-sm" : "text-zinc-500"}`}
            >
              {l}
            </button>
          ))}
        </div>
        {info ? <p className="text-[11px] text-zinc-500">{info}</p> : null}
        <div className="relative">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari nama, rekening, CIF" className={`${inputCls} pl-9`} />
        </div>
        {sumber !== "DUA_A" && daftarKol.length > 1 ? (
          <div className="flex gap-2 overflow-x-auto pb-1">
            {["SEMUA", ...daftarKol].map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setKol(k)}
                className={`h-8 shrink-0 rounded-lg border px-3 text-xs font-semibold ${kol === k ? "border-zinc-900 bg-zinc-900 text-white" : "border-zinc-200 text-zinc-600"}`}
              >
                {k === "SEMUA" ? "Semua kol" : `Kol ${k}`}
              </button>
            ))}
          </div>
        ) : null}
        {error ? <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p> : null}
        {loading ? (
          <p className="flex items-center justify-center gap-2 py-10 text-sm text-zinc-500">
            <Loader2 size={16} className="animate-spin" /> Memuat data...
          </p>
        ) : !tampil.length ? (
          <p className="rounded-xl border border-dashed border-zinc-200 py-10 text-center text-sm text-zinc-400">
            {rows.length ? "Tidak ada data yang cocok." : KOSONG_LMAP[sumber]}
          </p>
        ) : (
          <div className="space-y-2">
            <label className="flex items-center gap-2 px-1 text-xs font-semibold text-zinc-500">
              <input
                type="checkbox"
                checked={semua}
                onChange={() =>
                  setPilih((cur) => {
                    const n = new Set(cur);
                    bisa.forEach((r) => (semua ? n.delete(r.id) : n.add(r.id)));
                    return n;
                  })
                }
                className="h-4 w-4 accent-emerald-700"
              />
              Pilih semua ({bisa.length})
            </label>
            {tampil.map((r) => {
              const ada = sudahAda(r.rekening_pinjaman);
              return (
                <label
                  key={r.id}
                  className={`flex items-start gap-3 rounded-xl border px-3 py-2.5 ${
                    ada ? "border-zinc-100 bg-zinc-50 opacity-60" : pilih.has(r.id) ? "border-emerald-300 bg-emerald-50" : "border-zinc-200"
                  }`}
                >
                  <input
                    type="checkbox"
                    disabled={ada}
                    checked={pilih.has(r.id)}
                    onChange={() =>
                      setPilih((cur) => {
                        const n = new Set(cur);
                        if (n.has(r.id)) n.delete(r.id);
                        else n.add(r.id);
                        return n;
                      })
                    }
                    className="mt-1 h-4 w-4 accent-emerald-700"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2 text-sm font-semibold text-zinc-900">
                      {r.nama_debitur}
                      {r.kol ? <span className="rounded bg-zinc-100 px-1.5 text-[10px] font-semibold text-zinc-600">Kol {r.kol}</span> : null}
                      {ada ? <span className="rounded bg-zinc-200 px-1.5 text-[10px] font-semibold text-zinc-600">Sudah ada</span> : null}
                    </span>
                    <span className="mt-0.5 block break-all font-mono text-[11px] text-zinc-500">
                      {r.rekening_pinjaman} · CIF {r.cif || "-"} · Tab {r.rek_tabungan || "-"}
                    </span>
                    <span className="mt-0.5 block text-xs text-zinc-600">
                      {r.dariAngsuran ? "Angsuran" : "Tunggakan"} {rupiahId(r.total_tunggakan)} → <b>{rupiahId(bulatkanNaik(r.total_tunggakan))}</b>
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
        )}
      </div>
    </Dialog>
  );
}

/* ---------------- editor surat ---------------- */

function BarisItem({ item, no, onUbah, onHapus }) {
  const [teksNominal, setTeksNominal] = useState(rupiahId(item.nominal));
  useEffect(() => setTeksNominal(rupiahId(item.nominal)), [item.nominal]);
  const set = (k) => (e) => onUbah({ ...item, [k]: e.target.value });
  return (
    <div className={`rounded-xl border p-3 ${item.dipilih === false ? "border-zinc-100 bg-zinc-50 opacity-70" : "border-zinc-200"}`}>
      <div className="flex items-center justify-between gap-2">
        <label className="flex items-center gap-2 text-sm font-semibold text-zinc-800">
          <input type="checkbox" checked={item.dipilih !== false} onChange={(e) => onUbah({ ...item, dipilih: e.target.checked })} className="h-5 w-5 accent-emerald-700" />
          <span className="text-zinc-400">{no}.</span>
          <span className="rounded bg-zinc-100 px-1.5 text-[10px] font-semibold text-zinc-600">
            {item.sumber === "AGF" ? "AGF" : item.sumber === "DUA_A" ? "2A" : "Manual"}
          </span>
        </label>
        <button type="button" onClick={onHapus} aria-label="Hapus baris" className="rounded-lg p-2 text-zinc-400 hover:bg-red-50 hover:text-red-600">
          <Trash2 size={15} />
        </button>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2 md:grid-cols-6">
        <label className="col-span-2 md:col-span-2">
          <span className="text-[11px] text-zinc-500">Nama</span>
          <input value={item.nama} onChange={(e) => onUbah({ ...item, nama: e.target.value.toUpperCase() })} className={inputCls} />
        </label>
        <label>
          <span className="text-[11px] text-zinc-500">CIF</span>
          <input value={item.cif} onChange={set("cif")} inputMode="numeric" className={inputCls} />
        </label>
        <label>
          <span className="text-[11px] text-zinc-500">Rek. pinjaman</span>
          <input value={item.rekening} onChange={set("rekening")} inputMode="numeric" className={inputCls} />
        </label>
        <label>
          <span className="text-[11px] text-zinc-500">Rek. tabungan</span>
          <input value={item.rek_tabungan} onChange={set("rek_tabungan")} inputMode="numeric" className={inputCls} />
        </label>
        <label>
          <span className="text-[11px] text-zinc-500">Nominal (dibulatkan)</span>
          <input
            value={teksNominal}
            onChange={(e) => setTeksNominal(e.target.value)}
            onBlur={() => {
              const asli = bacaAngka(teksNominal);
              const bulat = bulatkanNaik(asli);
              onUbah({ ...item, nominal: bulat, tunggakan_asli: asli || item.tunggakan_asli });
              setTeksNominal(rupiahId(bulat));
            }}
            inputMode="decimal"
            className={`${inputCls} text-right`}
          />
        </label>
        <label className="col-span-2 md:col-span-2">
          <span className="text-[11px] text-zinc-500">Keterangan</span>
          <input value={item.keterangan} onChange={set("keterangan")} className={inputCls} />
        </label>
        {item.tunggakan_asli && Number(item.tunggakan_asli) !== Number(item.nominal) ? (
          <p className="col-span-2 self-end pb-2 text-[11px] text-zinc-500 md:col-span-4">
            Tunggakan asli {new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 }).format(item.tunggakan_asli)} dibulatkan ke atas.
          </p>
        ) : null}
      </div>
    </div>
  );
}

function Editor({ unit, awal, pengawas, onClose, onSaved, toast }) {
  const [draft, setDraft] = useState(
    () =>
      awal || {
        id: null,
        unit_id: unit.id,
        tanggal: hariIni(),
        nomor_urut: null,
        tahun: null,
        ttd_nama: pengawas?.nama || "",
        ttd_jabatan: pengawas?.jabatan || "",
        items: [],
      },
  );
  const [tab, setTab] = useState("data");
  const [mode, setMode] = useState("pas");
  const [picker, setPicker] = useState(false);
  const [busy, setBusy] = useState("");
  const [nomorManual, setNomorManual] = useState("");

  const items = draft.items || [];
  const dipakai = itemDipakai(draft);
  const total = dipakai.reduce((s, x) => s + (Number(x.nominal) || 0), 0);
  const sudahAda = (rek) => items.some((x) => x.rekening && x.rekening === rek);

  const ubahItem = (key, baru) => setDraft((d) => ({ ...d, items: d.items.map((x) => (x.key === key ? baru : x)) }));

  async function simpan(diam = false) {
    setBusy("simpan");
    try {
      const row = {
        unit_id: unit.id,
        tanggal: draft.tanggal,
        ttd_nama: draft.ttd_nama || null,
        ttd_jabatan: draft.ttd_jabatan || null,
        items: draft.items,
        updated_at: new Date().toISOString(),
      };
      const q = draft.id
        ? supabase.from("underlying_lmap").update(row).eq("id", draft.id).select("*").single()
        : supabase.from("underlying_lmap").insert(row).select("*").single();
      const { data, error } = await q;
      if (error) throw error;
      setDraft((d) => ({ ...d, ...data }));
      onSaved(data);
      if (!diam) toast("Draft Underlying LMAP tersimpan.");
      return data;
    } catch (err) {
      toast(pesan(err, "Draft gagal disimpan."), "error");
      return null;
    } finally {
      setBusy("");
    }
  }

  async function ambilNomor() {
    const saved = await simpan(true);
    if (!saved) return;
    setBusy("nomor");
    try {
      const angka = parseInt(String(nomorManual).replace(/\D/g, ""), 10);
      const { data, error } = await supabase.rpc("alokasi_nomor_lmap", {
        p_id: saved.id,
        p_tanggal: draft.tanggal,
        p_nomor: Number.isInteger(angka) && angka > 0 ? angka : null,
      });
      if (error) throw error;
      const baru = { ...saved, nomor_urut: data.nomor_urut, tahun: data.tahun };
      setDraft((d) => ({ ...d, nomor_urut: data.nomor_urut, tahun: data.tahun }));
      onSaved(baru);
      setNomorManual("");
      toast(`Nomor surat ${data.nomor_urut}/${data.tahun} tercatat di Register Surat Keluar.`);
    } catch (err) {
      toast(pesan(err, "Nomor surat gagal dibuat."), "error");
    } finally {
      setBusy("");
    }
  }

  async function unduh() {
    if (!dipakai.length) {
      toast("Belum ada data yang diceklis.", "error");
      return;
    }
    setBusy("pdf");
    try {
      await simpan(true);
      const blob = await buatPdfLmap(draft);
      const { saveAs } = await import("file-saver");
      saveAs(blob, namaFilePdf(draft, unit.kode_unit));
    } catch (err) {
      toast(err?.message || "PDF gagal dibuat.", "error");
    } finally {
      setBusy("");
    }
  }

  return (
    <Dialog
      title={
        <span className="flex flex-wrap items-center gap-2">
          {draft.nomor_urut ? `Underlying LMAP ${draft.nomor_urut}/${draft.tahun}` : "Draft Underlying LMAP"}
          <UnitBadge kode={unit.kode_unit} />
        </span>
      }
      subtitle={`${dipakai.length} dari ${items.length} debitur diceklis · total ${rupiahId(total)}`}
      onClose={onClose}
      busy={Boolean(busy)}
      width="sm:max-w-5xl"
      footer={
        <>
          <button type="button" onClick={() => simpan(false)} disabled={Boolean(busy)} className={btnGhost}>
            {busy === "simpan" ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
            Simpan draft
          </button>
          <button type="button" onClick={unduh} disabled={Boolean(busy)} className={btnPrimary}>
            {busy === "pdf" ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}
            Unduh PDF
          </button>
        </>
      }
    >
      <div className="sticky -top-4 z-10 -mx-4 mb-3 flex border-b border-zinc-200 bg-white px-4 sm:-mx-5 sm:px-5">
        {[
          ["data", "Data & nomor"],
          ["pratinjau", "Pratinjau surat"],
        ].map(([k, l]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={`flex-1 border-b-2 py-2.5 text-sm font-semibold sm:flex-none sm:px-4 ${tab === k ? "border-emerald-700 text-emerald-800" : "border-transparent text-zinc-500"}`}
          >
            {l}
          </button>
        ))}
      </div>

      {tab === "data" ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 rounded-xl border border-zinc-200 p-3 sm:grid-cols-2 lg:grid-cols-4">
            <label>
              <span className="mb-1 block text-xs font-semibold text-zinc-600">Tanggal surat</span>
              <input type="date" value={draft.tanggal || ""} onChange={(e) => setDraft((d) => ({ ...d, tanggal: e.target.value }))} className={inputCls} />
            </label>
            <div className="lg:col-span-1">
              <span className="mb-1 block text-xs font-semibold text-zinc-600">Nomor surat</span>
              <p className="flex min-h-11 items-center break-all rounded-lg bg-zinc-50 px-2.5 py-1 font-mono text-sm text-zinc-800">
                {draft.nomor_urut ? nomorSurat(draft) : "Belum ada nomor"}
              </p>
            </div>
            <label>
              <span className="mb-1 block text-xs font-semibold text-zinc-600">Penanda tangan</span>
              <input value={draft.ttd_nama || ""} onChange={(e) => setDraft((d) => ({ ...d, ttd_nama: e.target.value }))} className={inputCls} />
            </label>
            <label>
              <span className="mb-1 block text-xs font-semibold text-zinc-600">Jabatan</span>
              <input value={draft.ttd_jabatan || ""} onChange={(e) => setDraft((d) => ({ ...d, ttd_jabatan: e.target.value }))} className={inputCls} />
            </label>
            <div className="flex flex-col gap-2 sm:col-span-2 sm:flex-row sm:items-end lg:col-span-4">
              <label className="sm:w-48">
                <span className="mb-1 block text-xs font-semibold text-zinc-600">Pakai nomor tertentu (opsional)</span>
                <input value={nomorManual} onChange={(e) => setNomorManual(e.target.value)} inputMode="numeric" placeholder="Otomatis" className={inputCls} />
              </label>
              <button type="button" onClick={ambilNomor} disabled={Boolean(busy)} className={`${btnGhost} sm:w-auto`}>
                {busy === "nomor" ? <Loader2 size={15} className="animate-spin" /> : <Hash size={15} />}
                {draft.nomor_urut ? "Perbarui di Surat Keluar" : "Ambil nomor dari Surat Keluar"}
              </button>
              <p className="text-[11px] leading-5 text-zinc-500 sm:flex-1">
                Tercatat di Register Surat Keluar: &quot;Permohonan Underlying LMAP {UNIT_GAYA[unit.kode_unit]?.label || unit.kode_unit}&quot;, tujuan Cluster Jambi Bungo.
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <h4 className="text-sm font-bold text-zinc-800">Data debitur</h4>
            <div className="grid grid-cols-2 gap-2 sm:flex">
              <button type="button" onClick={() => setPicker(true)} className={`${btnGhost} !h-9 !px-3 !text-xs`}>
                <Plus size={14} />
                Ambil data debitur
              </button>
              <button
                type="button"
                onClick={() =>
                  setDraft((d) => ({
                    ...d,
                    items: [
                      ...d.items,
                      { key: uid(), sumber: "MANUAL", cif: "", rekening: "", nama: "", rek_tabungan: "", nominal: 0, keterangan: "Angsuran", dipilih: true },
                    ],
                  }))
                }
                className={`${btnGhost} !h-9 !px-3 !text-xs`}
              >
                <Plus size={14} />
                Manual
              </button>
            </div>
          </div>

          {!items.length ? (
            <p className="rounded-xl border border-dashed border-zinc-200 py-10 text-center text-sm text-zinc-400">
              Tambahkan debitur dari AGF Cukup Belum Posting atau isi manual.
            </p>
          ) : (
            <div className="space-y-2">
              {items.map((x, i) => (
                <BarisItem
                  key={x.key}
                  item={x}
                  no={i + 1}
                  onUbah={(baru) => ubahItem(x.key, baru)}
                  onHapus={() => setDraft((d) => ({ ...d, items: d.items.filter((y) => y.key !== x.key) }))}
                />
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3">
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
          <div className="-mx-2 rounded-xl bg-zinc-100 p-1.5 sm:mx-0 sm:p-4">
            <SuratPreview draft={draft} mode={mode} />
          </div>
        </div>
      )}

      {picker ? (
        <AgfPicker
          unit={unit}
          sudahAda={sudahAda}
          onClose={() => setPicker(false)}
          onPick={(baru) => {
            setDraft((d) => ({ ...d, items: [...d.items, ...baru] }));
            setPicker(false);
          }}
        />
      ) : null}
    </Dialog>
  );
}

/* ---------------- halaman ---------------- */

export default function UnderlyingLmapPage() {
  const { activeUnit } = useUnit();
  const kode = activeUnit?.value || "";
  const [toastNode, toast] = useToast();
  const [unit, setUnit] = useState(null);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [pengawas, setPengawas] = useState(null);
  const [edit, setEdit] = useState(null); // { draft } | { draft: null }
  const [hapus, setHapus] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const kirimanSudah = useRef(false);

  const muat = useCallback(async (u) => {
    if (!u) return;
    setLoading(true);
    const [lRes, pRes] = await Promise.all([
      supabase.from("underlying_lmap").select("*").eq("unit_id", u.id).order("tanggal", { ascending: false }).order("created_at", { ascending: false }),
      supabase.from("pegawai").select("nama, jabatan").eq("unit_id", u.id).eq("jenis_pegawai", "PENGAWAS").eq("aktif", true).limit(1),
    ]);
    if (lRes.error) setError(pesan(lRes.error, "Data gagal dimuat."));
    else {
      setError("");
      setRows(lRes.data || []);
    }
    const p = pRes.data?.[0];
    setPengawas(p ? { nama: titleName(p.nama), jabatan: p.jabatan || "" } : null);
    setLoading(false);
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      setRows([]);
      const { data, error: e } = await supabase.from("unit").select("id, kode_unit, nama_unit").eq("kode_unit", kode).maybeSingle();
      if (!alive) return;
      if (e || !data) {
        setError(e ? pesan(e, "Unit gagal dimuat.") : "Unit kerja tidak ditemukan.");
        setLoading(false);
        return;
      }
      setUnit(data);
      await muat(data);
    })();
    return () => {
      alive = false;
    };
  }, [kode, muat]);

  // debitur yang dikirim dari AGF Cukup Belum Posting: buka surat baru berisi debitur itu
  useEffect(() => {
    if (!unit || loading || kirimanSudah.current) return;
    kirimanSudah.current = true; // dibaca sekali saja
    const kiriman = ambilKiriman(KIRIM_LMAP);
    if (!kiriman?.rows?.length) return;
    if ((kiriman.unit_id && kiriman.unit_id !== unit.id) || (kiriman.unit_kode && kiriman.unit_kode !== unit.kode_unit)) {
      toast("Debitur yang dikirim berasal dari unit lain. Pilih unit yang sama lalu kirim ulang.", "error");
      return;
    }
    const sumberKiriman = kiriman.sumber || "AGF";
    (async () => {
      // rekening tabungan cadangan dari Database PK
      const rek = [...new Set(kiriman.rows.map((r) => r.rekening_pinjaman).filter(Boolean))];
      const pk = [];
      for (let i = 0; i < rek.length; i += 200) {
        const { data } = await supabase.from("pk").select("rekening_kredit, cif, rekening_tabungan").in("rekening_kredit", rek.slice(i, i + 200));
        pk.push(...(data || []));
      }
      const items = kiriman.rows.map((r) => {
        const p = pk.find((x) => x.rekening_kredit === r.rekening_pinjaman);
        const asli = Number(r.total_tunggakan) || 0;
        return {
          key: uid(),
          sumber: sumberKiriman,
          agf_id: sumberKiriman === "AGF" ? r.id || null : null,
          cif: r.cif || p?.cif || "",
          rekening: r.rekening_pinjaman || "",
          nama: String(r.nama_debitur || "").toUpperCase(),
          rek_tabungan: r.rek_agf || p?.rekening_tabungan || "",
          tunggakan_asli: asli,
          nominal: bulatkanNaik(asli) || Number(r.tunggakan_bulat) || 0,
          keterangan: "Angsuran",
          dipilih: true,
        };
      });
      setEdit({
        draft: {
          id: null,
          unit_id: unit.id,
          tanggal: hariIni(),
          nomor_urut: null,
          tahun: null,
          ttd_nama: pengawas?.nama || "",
          ttd_jabatan: pengawas?.jabatan || "",
          items,
        },
      });
      toast(`${items.length} debitur dari AGF Cukup dimasukkan ke surat baru. Periksa lalu simpan.`);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unit, loading]);

  function onSaved(row) {
    setRows((cur) => (cur.some((x) => x.id === row.id) ? cur.map((x) => (x.id === row.id ? { ...x, ...row } : x)) : [row, ...cur]));
  }

  async function konfirmasiHapus() {
    setDeleting(true);
    const { error: e } = await supabase.from("underlying_lmap").delete().eq("id", hapus.id);
    setDeleting(false);
    if (e) {
      toast(pesan(e, "Surat gagal dihapus."), "error");
      return;
    }
    setRows((cur) => cur.filter((x) => x.id !== hapus.id));
    toast("Surat dihapus. Nomor surat keluarnya ikut dilepas.");
    setHapus(null);
  }

  return (
    <div className="mx-auto w-full max-w-5xl space-y-4 pb-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="flex flex-wrap items-center gap-2 text-lg font-bold tracking-tight text-zinc-900 sm:text-xl">
            Underlying LMAP
            {unit ? <UnitBadge kode={unit.kode_unit} /> : null}
          </h1>
          <p className="mt-0.5 text-xs text-zinc-500">
            Permohonan posting pembayaran angsuran ke Cluster. Satu surat hanya untuk satu unit, mengikuti unit aktif.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex">
          <button type="button" onClick={() => muat(unit)} disabled={!unit || loading} className={btnGhost}>
            <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
            Muat ulang
          </button>
          <button type="button" onClick={() => setEdit({ draft: null })} disabled={!unit} className={btnPrimary}>
            <Plus size={15} />
            Surat baru
          </button>
        </div>
      </div>

      {error ? <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700">{error}</div> : null}

      {loading && !rows.length ? (
        <p className="flex items-center justify-center gap-2 py-12 text-sm text-zinc-500">
          <Loader2 size={16} className="animate-spin" /> Memuat...
        </p>
      ) : !rows.length ? (
        <div className="rounded-2xl border border-dashed border-zinc-300 bg-white px-6 py-14 text-center">
          <FileText className="mx-auto h-8 w-8 text-zinc-300" />
          <p className="mt-3 text-sm font-semibold text-zinc-700">Belum ada surat Underlying LMAP untuk unit ini</p>
          <p className="mt-1 text-xs text-zinc-500">Buat surat baru, lalu ambil data dari AGF Cukup Belum Posting atau isi manual.</p>
        </div>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {rows.map((r) => {
            const dipakai = itemDipakai(r);
            const total = dipakai.reduce((s, x) => s + (Number(x.nominal) || 0), 0);
            return (
              <li key={r.id} className="rounded-2xl border border-zinc-200 bg-white p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="break-all font-mono text-sm font-semibold text-zinc-900">{r.nomor_urut ? nomorSurat(r) : "Draft (belum bernomor)"}</p>
                    <p className="mt-0.5 text-xs text-zinc-500">{tanggalPanjang(r.tanggal)}</p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      r.nomor_urut ? "bg-emerald-100 text-emerald-800" : "bg-zinc-100 text-zinc-600"
                    }`}
                  >
                    {r.nomor_urut ? "Bernomor" : "Draft"}
                  </span>
                </div>
                <p className="mt-2 text-sm text-zinc-700">
                  {dipakai.length} debitur · <b>{rupiahId(total)}</b>
                </p>
                <div className="mt-3 grid grid-cols-[1fr_auto] gap-2">
                  <button type="button" onClick={() => setEdit({ draft: r })} className={`${btnGhost} !h-10`}>
                    Buka
                  </button>
                  <button
                    type="button"
                    onClick={() => setHapus(r)}
                    aria-label="Hapus surat"
                    className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-zinc-200 text-zinc-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {edit && unit ? (
        <Editor
          key={edit.draft?.id || "baru"}
          unit={unit}
          awal={edit.draft}
          pengawas={pengawas}
          onClose={() => setEdit(null)}
          onSaved={onSaved}
          toast={toast}
        />
      ) : null}

      {hapus ? (
        <ConfirmDialog
          title="Hapus surat Underlying LMAP"
          text={`Surat ${hapus.nomor_urut ? nomorSurat(hapus) : "draft"} akan dihapus permanen.${
            hapus.nomor_urut ? " Nomornya di Register Surat Keluar ikut dilepas." : ""
          }`}
          busy={deleting}
          onCancel={() => !deleting && setHapus(null)}
          onConfirm={konfirmasiHapus}
        />
      ) : null}

      {toastNode}
    </div>
  );
}

