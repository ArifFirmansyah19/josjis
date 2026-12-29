"use client";

import { useEffect, useState } from "react";
import { Download, Eraser, FileText, Hash, Loader2, Plus, Trash2 } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useUnit } from "@/components/UnitContext";
import { btnGhost, btnPrimary, useToast } from "../../pk/components/ui";
import { Kertas } from "../../preview-migrasi/Previews";
import {
  JENIS_USER,
  PREFIX_DEFAULT,
  TEKS,
  daftarUser,
  UNIT_KERJA,
  buatDocxBastUser,
  buatPdfBastUser,
  isian,
  namaFile,
  poinDua,
  poinSatu,
  titleName,
} from "./bastUserDocs";
import { cariUnit, labelUnit, warnaUnit } from "@/lib/unit";
import { konfirmasiHapus } from "@/lib/konfirmasi";

/* BAST User ID dan Password: pihak dari data pegawai tiap unit (Master Data > Unit) atau manual. Isian tidak disimpan. */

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

const PIHAK_KOSONG = (sumber) => ({ sumber, pegawaiId: "", nama: "", nip: "", jabatan: "", unit: "" });

const USER_BARU = (jenis = "BDS") => ({
  key: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  jenis,
  jenisLain: "",
  userId: "",
  akses: "",
  password: "",
});

const FORM_AWAL = (unitKode) => ({
  tanggal: hariIni(),
  tmt: "",
  prefix: PREFIX_DEFAULT,
  nomor: "",
  nomorTercatat: false,
  p1: PIHAK_KOSONG(unitKode || "MANUAL"),
  p2: PIHAK_KOSONG(unitKode || "MANUAL"),
  users: [USER_BARU("BDS")],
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

function PihakForm({ judul, p, pegawai, units, onChange }) {
  const daftar = p.sumber === "MANUAL" ? [] : pegawai[p.sumber] || [];
  const set = (k) => (e) => onChange({ ...p, [k]: e.target.value });
  return (
    <div className="space-y-3 rounded-xl border border-zinc-200 bg-white p-3">
      <p className="text-sm font-bold text-zinc-800">{judul}</p>
      <div className="flex flex-wrap gap-1 rounded-lg bg-zinc-100 p-1 text-xs font-semibold">
        {[...units.map((u) => [u.value, u.label]), ["MANUAL", "Manual"]].map(([k, l]) => (
          <button
            key={k}
            type="button"
            onClick={() => onChange({ ...PIHAK_KOSONG(k), ...(k === "MANUAL" ? { nama: p.nama, nip: p.nip, jabatan: p.jabatan, unit: p.unit } : {}) })}
            className={`min-h-9 flex-1 rounded-md px-2 py-2 ${p.sumber === k ? "bg-white text-zinc-900 shadow-sm" : "text-zinc-500"}`}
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
              if (!g) {
                onChange(PIHAK_KOSONG(p.sumber));
                return;
              }
              onChange({
                ...p,
                pegawaiId: g.id,
                nama: titleName(g.nama),
                nip: g.nip || "",
                jabatan: g.jabatan || "",
                unit: g.cabang ? UNIT_KERJA.CABANG : UNIT_KERJA[p.sumber],
              });
            }}
            className={inputCls}
          >
            <option value="">Pilih pegawai...</option>
            {daftar.map((g) => (
              <option key={g.id} value={g.id}>
                {titleName(g.nama)} · {g.jabatan || "-"}
              </option>
            ))}
          </select>
        </Isian>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <Isian label="Nama">
          <input value={p.nama} onChange={set("nama")} className={inputCls} />
        </Isian>
        <Isian label="NIP">
          <input value={p.nip} onChange={set("nip")} inputMode="numeric" className={inputCls} />
        </Isian>
        <Isian label="Jabatan">
          <input value={p.jabatan} onChange={set("jabatan")} className={inputCls} />
        </Isian>
        <Isian label="Unit kerja">
          <input value={p.unit} onChange={set("unit")} placeholder="KCP Kuamang Kuning Unit 2" className={inputCls} />
        </Isian>
      </div>
    </div>
  );
}

/* ---------------- pratinjau ---------------- */

function PihakPreview({ no, p, sebutan }) {
  return (
    <div className="mt-3 flex pl-6">
      <span className="w-6">{no}.</span>
      <table>
        <tbody>
          {[
            ["Nama", p.nama, true],
            ["NIP", p.nip],
            ["Jabatan", p.jabatan],
            ["Unit Kerja", p.unit],
          ].map(([k, v, b]) => (
            <tr key={k}>
              <td className="w-[98px]">{k}</td>
              <td>
                : <span className={b ? "font-bold" : ""}>{v}</span>
              </td>
            </tr>
          ))}
          <tr>
            <td colSpan={2}>selanjutnya disebut {sebutan};</td>
          </tr>
        </tbody>
      </table>
    </div>
  )
}


function SuratPreview({ f, mode }) {
  const x = isian(f);
  return (
    <Kertas width={794} height={1123} mode={mode}>
      <div style={{ padding: "64px 75px", fontFamily: "'Times New Roman', Times, serif" }} className="text-[14px] leading-[1.32] text-black">
        <p className="text-center text-[16.5px] font-bold underline">{TEKS.judul}</p>
        <p className="text-center font-bold">{x.NOMOR}</p>
        <p className="mt-5 text-justify">
          Pada hari ini, hari {x.HARI || "...."} tanggal {x.TANGGAL || "...."}, {TEKS.tempat}
        </p>
        <PihakPreview no={1} p={f.p1} sebutan="PIHAK PERTAMA" />
        <PihakPreview no={2} p={f.p2} sebutan="PIHAK KEDUA" />
        <p className="mt-4 text-justify">{TEKS.para}</p>
        <ol className="list-decimal pl-12 text-justify">
          <li>{poinSatu(x)}</li>
          <li>{poinDua(x)}</li>
        </ol>
        <p>{TEKS.sehubungan}</p>
        {daftarUser(f).length ? (
          <table
            className="mx-auto mt-2 table-fixed border-collapse border border-black"
            style={{ width: daftarUser(f).length === 1 ? 265 : daftarUser(f).length === 2 ? 490 : "100%", fontSize: daftarUser(f).length >= 4 ? 11.5 : 13 }}
          >
            <thead>
              <tr>
                {daftarUser(f).map((u, i) => (
                  <th key={i} className="border border-black px-1 py-1 font-normal">
                    {u.judul}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr>
                {daftarUser(f).map((u, i) => (
                  <td key={i} className="border border-black px-2 py-1 align-top">
                    {[
                      ["User Id", u.id],
                      ["Akses Level", u.akses],
                      ["Password awal", u.pass],
                    ].map(([k, v]) => (
                      <p key={k} className="flex">
                        <span className="w-[42%] shrink-0">{k}</span>
                        <span className="min-w-0 break-all">
                          : <b>{v}</b>
                        </span>
                      </p>
                    ))}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        ) : null}
        <p className="mt-3 text-justify">{TEKS.beserta}</p>
        <p className="text-justify">{TEKS.selain}</p>
        <ol className="list-decimal pl-12 text-justify">
          {TEKS.kewajiban.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ol>
        <p className="mt-4 text-justify">{TEKS.demikian}</p>
        <div className="mt-12 flex justify-between px-8">
          {[
            ["Yang menyerahkan,", "PIHAK PERTAMA", f.p1],
            ["Yang menerima,", "PIHAK KEDUA", f.p2],
          ].map(([a, b, p]) => (
            <div key={b} className="w-[220px]">
              <p>{a}</p>
              <p>{b}</p>
              <p className="mt-20 font-bold underline">{p.nama || "................"}</p>
              <p>{p.jabatan}</p>
            </div>
          ))}
        </div>
      </div>
    </Kertas>
  );
}

/* ---------------- halaman ---------------- */

export default function BastUserPage() {
  const { activeUnit, units: daftarUnit } = useUnit();
  const kode = activeUnit?.value || "";
  const [toastNode, toast] = useToast();
  const [unit, setUnit] = useState(null);
  const [pegawai, setPegawai] = useState({});
  const [f, setF] = useState(() => FORM_AWAL(kode));
  const [tab, setTab] = useState("isi");
  const [mode, setMode] = useState("pas");
  const [busy, setBusy] = useState("");

  // pegawai tiap unit, Branch Manager ikut di kedua daftar
  useEffect(() => {
    let alive = true;
    (async () => {
      const [uRes, pRes] = await Promise.all([
        supabase.from("unit").select("id, kode_unit").in("kode_unit", daftarUnit.map((u) => u.value)),
        supabase.from("pegawai").select("id, nama, nip, jabatan, jenis_pegawai, unit_id, aktif").eq("aktif", true).order("nama"),
      ]);
      if (!alive) return;
      const units = uRes.data || [];
      const peta = Object.fromEntries(units.map((u) => [u.id, u.kode_unit]));
      const semua = pRes.data || [];
      const cabang = semua.filter((p) => !p.unit_id).map((p) => ({ ...p, cabang: true }));
      const urut = (list) =>
        list.sort((a, b) => {
          const r = (p) => (p.cabang ? 0 : p.jenis_pegawai === "PENGAWAS" ? 1 : 2);
          return r(a) - r(b) || String(a.nama).localeCompare(String(b.nama));
        });
      setPegawai(
        Object.fromEntries(
          daftarUnit.map((u) => [u.value, urut([...cabang, ...semua.filter((p) => peta[p.unit_id] === u.value)])]),
        ),
      );
      setUnit(units.find((u) => u.kode_unit === kode) || null);
      if (pRes.error) toast("Data pegawai gagal dimuat. Isi manual.", "error");
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kode, daftarUnit]);

  const set = (k) => (e) => setF((c) => ({ ...c, [k]: e.target.value }));

  function ubahP1(p) {
    setF((c) => ({
      ...c,
      p1: p,
      nomorTercatat: false,
    }));
  }

  async function ambilNomor() {
    if (!unit) return;
    if (!f.p1.nama.trim() || !f.p2.nama.trim()) {
      toast("Isi Pihak Pertama dan Pihak Kedua dulu.", "error");
      return;
    }
    setBusy("nomor");
    try {
      const { data, error } = await supabase.rpc("tambah_surat_keluar", {
        p_unit_id: unit.id,
        p_tanggal: f.tanggal,
        p_keterangan: `BAST User ID dan Password (${f.p1.nama.trim()})`,
        p_tujuan: f.p2.nama.trim(),
        p_nomor: null,
      });
      if (error) throw error;
      setF((c) => ({ ...c, nomor: String(data.nomor_urut), nomorTercatat: true }));
      toast(`Nomor ${data.nomor_urut}/${data.tahun} tercatat di Register Surat Keluar.`);
    } catch (err) {
      toast(err?.message || "Nomor surat gagal dibuat.", "error");
    } finally {
      setBusy("");
    }
  }

  async function unduh(jenis) {
    if (!f.p1.nama.trim() || !f.p2.nama.trim()) {
      toast("Isi Pihak Pertama dan Pihak Kedua dulu.", "error");
      return;
    }
    setBusy(jenis);
    try {
      const blob = jenis === "pdf" ? await buatPdfBastUser(f) : await buatDocxBastUser(f);
      const { saveAs } = await import("file-saver");
      saveAs(blob, namaFile(f, jenis === "pdf" ? "pdf" : "docx"));
    } catch (err) {
      toast(err?.message || "File gagal dibuat.", "error");
    } finally {
      setBusy("");
    }
  }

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
            BAST User ID
            <UnitBadge kode={kode} />
          </h1>
          <p className="mt-0.5 text-xs text-zinc-500">Isian tidak disimpan.</p>
        </div>
        <div className="hidden gap-2 sm:flex">
          <button type="button" onClick={() => setF(FORM_AWAL(kode))} disabled={Boolean(busy)} className={btnGhost}>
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
              <Isian label="Tanggal BAST">
                <input type="date" value={f.tanggal} onChange={(e) => setF((c) => ({ ...c, tanggal: e.target.value, nomorTercatat: false }))} className={inputCls} />
              </Isian>
              <Isian label="Terhitung mulai tanggal">
                <input type="date" value={f.tmt} onChange={set("tmt")} className={inputCls} />
              </Isian>
              <Isian label="Awalan nomor" className="col-span-2 sm:col-span-1">
                <input value={f.prefix} onChange={set("prefix")} className={inputCls} />
              </Isian>
              <div className="col-span-2 grid grid-cols-[1fr_auto] items-end gap-2 sm:col-span-1">
                <Isian label="Nomor surat">
                  <input
                    value={f.nomor}
                    onChange={(e) => setF((c) => ({ ...c, nomor: e.target.value.replace(/\D/g, ""), nomorTercatat: false }))}
                    inputMode="numeric"
                    placeholder="Ketik / ambil"
                    className={inputCls}
                  />
                </Isian>
                <button type="button" onClick={ambilNomor} disabled={Boolean(busy) || f.nomorTercatat} aria-label="Ambil nomor dari Surat Keluar" className={`${btnGhost} !h-11 !px-3 sm:!h-10`}>
                  {busy === "nomor" ? <Loader2 size={15} className="animate-spin" /> : <Hash size={15} />}
                </button>
              </div>
            </div>
            <p className="text-[11px] leading-5 text-zinc-500">
              {f.nomorTercatat
                ? "Nomor tercatat di Register Surat Keluar (BAST User ID dan Password, tujuan Pihak Kedua)."
                : "Tombol # mencatat satu nomor baru di Register Surat Keluar unit aktif. Bila nomor sudah ada, cukup ketik."}
            </p>
          </div>

          <PihakForm judul="Pihak Pertama (yang menyerahkan)" p={f.p1} pegawai={pegawai} units={daftarUnit} onChange={ubahP1} />
          <PihakForm judul="Pihak Kedua (yang menerima)" p={f.p2} pegawai={pegawai} units={daftarUnit} onChange={(p) => setF((c) => ({ ...c, p2: p, nomorTercatat: false }))} />

          <div className="space-y-3 rounded-xl border border-zinc-200 bg-white p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-bold text-zinc-800">User ID yang diserahkan</p>
              <button type="button" onClick={() => setF((c) => ({ ...c, users: [...c.users, USER_BARU("LOS")] }))} className={`${btnGhost} !h-9 !px-3 !text-xs`}>
                <Plus size={14} />
                Tambah user
              </button>
            </div>
            {!f.users.length ? <p className="py-3 text-center text-xs text-zinc-400">Belum ada user. Tambahkan minimal satu.</p> : null}
            {f.users.map((u, i) => {
              const ubah = (k) => (e) => setF((c) => ({ ...c, users: c.users.map((x) => (x.key === u.key ? { ...x, [k]: e.target.value } : x)) }));
              return (
                <div key={u.key} className="space-y-2 rounded-lg bg-zinc-50 p-2.5">
                  <div className="flex items-end gap-2">
                    <Isian label={`User ${i + 1}`} className="min-w-0 flex-1">
                      <select value={u.jenis} onChange={ubah("jenis")} className={inputCls}>
                        {JENIS_USER.map((j) => (
                          <option key={j.value} value={j.value}>
                            {j.label}
                          </option>
                        ))}
                      </select>
                    </Isian>
                    <button
                      type="button"
                      onClick={async (klik) => { if (!(await konfirmasiHapus("user ini"))) return; (() => setF((c) => ({ ...c, users: c.users.filter((x) => x.key !== u.key) })))(klik); }}
                      aria-label={`Hapus user ${i + 1}`}
                      className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600 sm:h-10 sm:w-10"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                  {u.jenis === "LAINNYA" ? (
                    <Isian label="Nama sistem / aplikasi">
                      <input value={u.jenisLain} onChange={ubah("jenisLain")} placeholder="mis. Mandiri Kopra" className={inputCls} />
                    </Isian>
                  ) : null}
                  <div className="grid gap-2 sm:grid-cols-3">
                    <Isian label="User Id">
                      <input value={u.userId} onChange={ubah("userId")} autoComplete="off" className={inputCls} />
                    </Isian>
                    <Isian label="Akses level">
                      <input value={u.akses} onChange={ubah("akses")} autoComplete="off" className={inputCls} />
                    </Isian>
                    <Isian label="Password awal">
                      <input type="password" value={u.password} onChange={ubah("password")} autoComplete="new-password" className={inputCls} />
                    </Isian>
                  </div>
                </div>
              );
            })}
            <p className="text-[11px] leading-5 text-zinc-500">Jumlah kolom tabel di surat mengikuti jumlah user. Password ditulis sebagai bintang.</p>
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
            <SuratPreview f={f} mode={mode} />
          </div>
        </div>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-[120] grid grid-cols-[auto_auto_1fr] gap-2 border-t border-zinc-200 bg-white/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 shadow-[0_-4px_16px_rgba(0,0,0,0.06)] backdrop-blur sm:hidden">
        <button type="button" onClick={() => setF(FORM_AWAL(kode))} disabled={Boolean(busy)} aria-label="Kosongkan isian" className={`${btnGhost} !h-11 !px-3`}>
          <Eraser size={16} />
        </button>
        {tombolWord("!h-11 !px-3")}
        {tombolPdf("!h-11")}
      </div>

      {toastNode}
    </div>
  );
}
