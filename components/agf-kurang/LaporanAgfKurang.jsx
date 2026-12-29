"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import PilihKelompok from "@/components/PilihKelompok";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCheck, CheckCircle2, ChevronLeft, ChevronRight, Download, FileSpreadsheet, FileText, Loader2, MessageCircle, Save, Search, Upload, X } from "lucide-react";
import ProsesTerpilih from "@/components/admin/ProsesTerpilih";
import { BukaBlokirProvider, TombolBukaBlokir } from "@/components/admin/BukaBlokir";
import { KIRIM_LMAP, simpanKiriman } from "@/lib/agunan-teks";
import { CATEGORY_GROUPS, CATEGORY_LABEL } from "@/lib/upgrade-kategori";
import { kategoriBaris, simpanUpgradeTerpadu } from "@/lib/upgrade-terpadu";
import { supabase } from "@/lib/supabase";
import { useUnit } from "@/components/UnitContext";
import { JUDUL, STATUS, bacaFile, buatExcel, posisi, tampilan, teksJumlahPerUnit } from "./agfKurang";
import { konfirmasi } from "@/lib/konfirmasi";

const isian =
  "h-11 w-full min-w-0 rounded-lg border border-zinc-300 bg-white px-3 text-base text-zinc-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100 sm:text-sm";
const hariIni = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
const tanggalPanjang = (iso) =>
  new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));
const WARNA_STATUS = { "UPGRADE KOL 1": "bg-emerald-100 text-emerald-900", "STAY KOL 2A": "bg-amber-100 text-amber-900" };
const TABEL = "agf_kurang";
const KOLOM_SINKRON = "id, status, keterangan, kategori_upgrade";
const SERVER = (b) => ({ status: b.status, keterangan: b.keterangan || "", kategori: b.kategori_upgrade || "" });

function Data({ label, isi, merah, lebar }) {
  return (
    <div className={`min-w-0 ${lebar ? "col-span-2" : ""}`}>
      <dt className="text-xs text-zinc-500">{label}</dt>
      <dd className={`break-words text-sm font-medium tabular-nums ${merah ? "font-bold text-red-700" : "text-zinc-900"}`}>{isi || "-"}</dd>
    </div>
  );
}

const labelStatus = (isi) =>
  isi.status
    ? `${isi.status}${isi.status === "UPGRADE KOL 1" && isi.kategori ? ` · ${CATEGORY_LABEL[isi.kategori] || isi.kategori}` : ""}`
    : "Belum diisi";

/** Satu debitur di daftar: ringkas, ketuk untuk membuka detail. */
function BarisDebitur({ b, isi, dipilih, onPilih, onBuka }) {
  const t = b.t;
  return (
    <li
      className={`flex min-w-0 items-stretch rounded-xl border bg-white ${
        dipilih ? "border-emerald-500 ring-2 ring-emerald-200" : isi.ubah ? "border-amber-300 ring-1 ring-amber-200" : "border-zinc-200"
      }`}
    >
      {onPilih ? (
        <label className="flex w-11 shrink-0 cursor-pointer items-center justify-center pl-1" title="Pilih untuk advis / LMAP">
          <input
            type="checkbox"
            checked={Boolean(dipilih)}
            onChange={onPilih}
            aria-label={`Pilih ${t.nama} untuk advis atau LMAP`}
            className="h-5 w-5 accent-emerald-700"
          />
        </label>
      ) : null}
      <button
        type="button"
        onClick={onBuka}
        className={`flex min-w-0 flex-1 items-center gap-3 py-2.5 pr-3 text-left hover:bg-zinc-50 ${onPilih ? "pl-1" : "pl-3.5"} rounded-r-xl`}
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-bold text-zinc-900">{t.nama || "-"}</span>
          <span className="mt-0.5 block truncate text-xs text-zinc-500">
            <span className="font-mono">{t.rekening}</span> · {t.jenis} · Kol {t.kol || "-"}
          </span>
          <span className="mt-1 flex flex-wrap items-center gap-1.5">
            <span
              className={`inline-flex max-w-full truncate rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                WARNA_STATUS[isi.status] || "bg-red-50 text-red-700"
              }`}
            >
              {labelStatus(isi)}
            </span>
            {isi.ubah ? <span className="text-[11px] font-semibold text-amber-700">belum disimpan</span> : null}
          </span>
        </span>
        <span className="shrink-0 text-right">
          <span className="block text-[11px] text-zinc-500">Tunggakan</span>
          <span className={`block text-sm font-bold tabular-nums ${t.adaTunggakan ? "text-red-700" : "text-zinc-900"}`}>
            {t.tunggakan || "-"}
          </span>
        </span>
        <ChevronRight size={16} className="shrink-0 text-zinc-400" aria-hidden />
      </button>
    </li>
  );
}

/** Isi detail satu debitur: data dari file dan isian AX (status) serta AY (keterangan). */
function RincianDebitur({ b, isi, onUbah, lihatSaja, blokir }) {
  const t = b.t;
  return (
    <>
      <dl className="grid grid-cols-2 gap-x-3 gap-y-2.5 px-4 py-3 sm:grid-cols-3">
        <Data label="Tunggakan" isi={t.tunggakan} merah={t.adaTunggakan} />
        <Data label="Angsuran" isi={t.angsuran} />
        <Data label="Saldo AGF" isi={t.saldo} />
        <Data label="Bade" isi={t.bade} />
        <Data label="Tgl JT" isi={t.tglJt} />
        <Data label="Memo post daily" isi={t.memo} />
        <Data label="CIF" isi={t.cif} />
        <Data label="Rek AGF" isi={t.rekeningAgf} />
        <Data label="Ket AGF" isi={t.ketAgf} />
        <Data label="List blokiran" isi={t.blokir} />
        <Data label="Nominal blokiran" isi={t.nominalBlokir} />
        <Data label="Nomor HP" isi={t.hp} />
        <Data label="MKS" isi={t.mks} lebar />
      </dl>
      {blokir ? (
        <div className="px-4 pb-3">
          <TombolBukaBlokir data={blokir} className="!h-11 w-full !text-sm" />
        </div>
      ) : null}
      {lihatSaja ? (
        <div className="space-y-1.5 border-t border-zinc-100 bg-zinc-50/70 px-4 py-3">
          <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${WARNA_STATUS[isi.status] || "bg-red-50 text-red-700"}`}>
            {isi.status || "Belum diisi"}
            {isi.status === "UPGRADE KOL 1" && isi.kategori ? ` · ${CATEGORY_LABEL[isi.kategori] || isi.kategori}` : ""}
          </span>
          {isi.keterangan ? <p className="break-words text-sm text-zinc-700">{isi.keterangan}</p> : null}
        </div>
      ) : (
      <div className="grid gap-2 border-t border-zinc-100 bg-zinc-50/70 px-4 py-3">
        <label className="block">
          <span className="mb-1 block text-xs font-semibold text-zinc-700">Upgrade / Stay</span>
          <select
            value={isi.status || ""}
            onChange={(e) => onUbah(e.target.value === "UPGRADE KOL 1" ? { status: e.target.value } : { status: e.target.value || null, kategori: "" })}
            className={isian}
          >
            <option value="">Belum diisi</option>
            {STATUS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
        {isi.status !== "STAY KOL 2A" ? (
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-zinc-700">
              Keterangan upgrade <span className="font-normal text-zinc-500">(ikut ke Laporan Upgrade)</span>
            </span>
            <select
              value={isi.kategori || ""}
              onChange={(e) =>
                onUbah(e.target.value ? { kategori: e.target.value, status: "UPGRADE KOL 1" } : { kategori: "" })
              }
              className={isian}
            >
              <option value="">Belum ada keterangan upgrade</option>
              {CATEGORY_GROUPS.map((g) => (
                <optgroup key={g.label} label={g.label}>
                  {g.options.map((o) => (
                    <option key={`${g.label}-${o.value}`} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
        ) : null}
        <label className="block">
          <span className="mb-1 block text-xs font-semibold text-zinc-700">Keterangan</span>
          <textarea
            value={isi.keterangan || ""}
            maxLength={500}
            rows={2}
            onChange={(e) => onUbah({ keterangan: e.target.value })}
            placeholder="Misalnya: janji bayar tanggal 22, sudah ditagih"
            className="min-h-11 w-full resize-y rounded-lg border border-zinc-300 bg-white px-3 py-2 text-base text-zinc-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100 sm:text-sm"
          />
        </label>
      </div>
      )}
    </>
  );
}

/** Detail debitur dalam modal; geser kiri/kanan atau tombol untuk pindah debitur. */
function ModalDebitur({ daftar, indeks, setIndeks, isi, onUbah, lihatSaja, dataBlokir, jumlahUbah, onSimpan, menyimpan }) {
  const b = daftar[indeks];
  const sentuh = useRef(null);
  const isiRef = useRef(null);
  const tutup = () => setIndeks(null);
  const pindah = (arah) => {
    const ke = indeks + arah;
    if (ke >= 0 && ke < daftar.length) setIndeks(ke);
  };

  useEffect(() => {
    isiRef.current?.scrollTo?.({ top: 0 });
  }, [indeks]);

  useEffect(() => {
    const tombol = (e) => {
      if (e.key === "Escape") setIndeks(null);
      const tag = e.target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "ArrowLeft") setIndeks((i) => (i > 0 ? i - 1 : i));
      if (e.key === "ArrowRight") setIndeks((i) => (i < daftar.length - 1 ? i + 1 : i));
    };
    window.addEventListener("keydown", tombol);
    const lama = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", tombol);
      document.body.style.overflow = lama;
    };
  }, [daftar.length, setIndeks]);

  if (!b) return null;
  const t = b.t;
  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/40 sm:items-center sm:p-4" onClick={tutup}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Detail ${t.nama}`}
        onClick={(e) => e.stopPropagation()}
        onTouchStart={(e) => {
          const p = e.touches[0];
          sentuh.current = { x: p.clientX, y: p.clientY };
        }}
        onTouchEnd={(e) => {
          const awal = sentuh.current;
          sentuh.current = null;
          if (!awal) return;
          const tag = e.target?.tagName;
          if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
          const p = e.changedTouches[0];
          const dx = p.clientX - awal.x;
          const dy = p.clientY - awal.y;
          if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.5) pindah(dx < 0 ? 1 : -1);
        }}
        className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-xl sm:rounded-2xl"
      >
        <div className="flex items-start gap-2 border-b border-zinc-200 px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium text-zinc-500">
              Debitur {indeks + 1} dari {daftar.length}
            </p>
            <h2 className="break-words text-base font-bold text-zinc-900">{t.nama || "-"}</h2>
            <p className="mt-0.5 text-xs text-zinc-600">
              <span className="font-mono">{t.rekening}</span> · {t.jenis} · Kol {t.kol || "-"}
            </p>
          </div>
          <button type="button" onClick={tutup} aria-label="Tutup" className="-mr-1 flex h-11 w-11 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100">
            <X size={20} />
          </button>
        </div>
        <div ref={isiRef} className="min-h-0 flex-1 overflow-y-auto">
          <RincianDebitur
            b={b}
            isi={isi[b.id]}
            onUbah={(patch) => onUbah(b.id, patch)}
            lihatSaja={lihatSaja}
            blokir={dataBlokir ? dataBlokir(b) : null}
          />
        </div>
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 border-t border-zinc-200 px-3 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))]">
          <button
            type="button"
            onClick={() => pindah(-1)}
            disabled={indeks === 0}
            className="inline-flex h-11 min-w-0 items-center justify-center gap-1 whitespace-nowrap rounded-lg border border-zinc-300 bg-white px-2 text-sm font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-40"
          >
            <ChevronLeft size={16} /> Sebelumnya
          </button>
          {!lihatSaja && jumlahUbah ? (
            <button
              type="button"
              onClick={onSimpan}
              disabled={menyimpan}
              className="inline-flex h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-emerald-700 px-3 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
            >
              {menyimpan ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />} Simpan ({jumlahUbah})
            </button>
          ) : (
            <span />
          )}
          <button
            type="button"
            onClick={() => pindah(1)}
            disabled={indeks >= daftar.length - 1}
            className="inline-flex h-11 min-w-0 items-center justify-center gap-1 whitespace-nowrap rounded-lg border border-zinc-300 bg-white px-2 text-sm font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-40"
          >
            Berikutnya <ChevronRight size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}

/** Gambar daftar debitur satu MKS, dikirim ke WhatsApp seperti tagihan Kol > 1. */
function KirimWaMks({ baris, isi, daftarMks, unitNama, tanggal }) {
  const [mks, setMks] = useState(daftarMks[0] || "");
  const [proses, setProses] = useState(false);
  const [galat, setGalat] = useState("");
  const ref = useRef(null);
  useEffect(() => {
    if (!daftarMks.includes(mks)) setMks(daftarMks[0] || "");
  }, [daftarMks, mks]);
  const daftar = baris.filter((b) => b.t.mks === mks);

  async function kirim() {
    if (!ref.current || !daftar.length) return;
    setProses(true);
    setGalat("");
    try {
      const { kirimGambarWa, namaFileSgp, TANPA_GAMBAR } = await import("@/app/admin/raportmu/components/kirimGambar");
      const ok = await kirimGambarWa({
        elemen: ref.current,
        namaFile: `AGF-Kurang-${namaFileSgp(mks)}.png`,
        judul: `AGF Kurang - ${mks}`,
        teks: `${unitNama} • ${mks}`,
        pesan: [`*AGF KURANG BELUM POSTING*`, "", `*Unit:* ${unitNama}`, `*MKS:* ${mks}`, `*Jumlah:* ${daftar.length} debitur`].join("\n"),
      });
      if (!ok) setGalat(TANPA_GAMBAR);
    } catch (err) {
      if (err?.name !== "AbortError") setGalat(err?.message || "Gambar gagal dibuat atau dikirim ke WhatsApp.");
    } finally {
      setProses(false);
    }
  }

  const KEPALA = ["No", "Nama", "Rek pinjaman", "CIF", "Rek AGF", "Produk/Kol", "Bade", "Tunggakan", "Saldo AGF", "Status", "Keterangan"];
  return (
    <section aria-label="Kirim ke WhatsApp per MKS" className="space-y-3 rounded-xl border border-zinc-200 bg-white p-3">
      <div className="flex flex-col gap-2 sm:flex-row">
        <select value={mks} onChange={(e) => setMks(e.target.value)} aria-label="Pilih MKS" className={`${isian} sm:w-72`}>
          {daftarMks.map((n) => (
            <option key={n} value={n}>
              {n} ({baris.filter((b) => b.t.mks === n).length})
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={kirim}
          disabled={proses || !daftar.length}
          className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-[#174C40] px-4 text-sm font-semibold text-white hover:bg-[#123d33] disabled:opacity-50"
        >
          {proses ? <Loader2 size={16} className="animate-spin" /> : <MessageCircle size={16} />}
          {proses ? "Membuat gambar..." : "Kirim WhatsApp"}
        </button>
      </div>
      {galat ? (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {galat}
        </p>
      ) : null}
      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Gambar yang dikirim, geser ke samping">
        <div ref={ref} className="inline-block min-w-full bg-white p-3">
          <div className="mb-3 flex items-end justify-between gap-4 border-b border-zinc-200 pb-2">
            <div>
              <p className="text-sm font-bold text-zinc-900">AGF Kurang Belum Posting</p>
              <p className="text-xs text-zinc-600">
                {unitNama} • {mks} • {tanggal}
              </p>
            </div>
            <p className="text-xs text-zinc-600">{daftar.length} debitur</p>
          </div>
          <table className="w-full border-collapse text-xs tabular-nums text-zinc-900">
            <thead>
              <tr>
                {KEPALA.map((k) => (
                  <th key={k} className="whitespace-nowrap border border-zinc-300 bg-zinc-100 px-2 py-1.5 text-left font-semibold">
                    {k}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {daftar.map((b, n) => {
                const s = isi[b.id] || {};
                return (
                  <tr key={b.id}>
                    <td className="border border-zinc-300 px-2 py-1.5 text-center">{n + 1}</td>
                    <td className="whitespace-nowrap border border-zinc-300 px-2 py-1.5">{b.t.nama}</td>
                    <td className="whitespace-nowrap border border-zinc-300 px-2 py-1.5">{b.t.rekening}</td>
                    <td className="whitespace-nowrap border border-zinc-300 px-2 py-1.5">{b.t.cif}</td>
                    <td className="whitespace-nowrap border border-zinc-300 px-2 py-1.5">{b.t.rekeningAgf}</td>
                    <td className="whitespace-nowrap border border-zinc-300 px-2 py-1.5">
                      {b.t.jenis} · {b.t.kol}
                    </td>
                    <td className="whitespace-nowrap border border-zinc-300 px-2 py-1.5 text-right">{b.t.bade}</td>
                    <td className="whitespace-nowrap border border-zinc-300 px-2 py-1.5 text-right font-semibold">{b.t.tunggakan}</td>
                    <td className="whitespace-nowrap border border-zinc-300 px-2 py-1.5 text-right">{b.t.saldo}</td>
                    <td className="whitespace-nowrap border border-zinc-300 px-2 py-1.5">{labelStatus(s)}</td>
                    <td className="min-w-[10rem] border border-zinc-300 px-2 py-1.5">{s.keterangan || ""}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

/** Pratinjau isi Excel yang akan diunduh. */
function Pratinjau({ daftar, isian: isi }) {
  const KEPALA = ["No", "acctno", "lnacn1", "CARCD_DAILY", "produk_2", "total_tunggakan", "OFFCR_name", "UPGRADE / STAY", "KET"];
  return (
    <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Pratinjau Excel, geser ke samping">
      <table className="w-full min-w-[960px] border-collapse text-[13px] tabular-nums text-zinc-900">
        <thead>
          <tr>
            {KEPALA.map((k) => (
              <th key={k} className="border border-zinc-400 bg-zinc-100 px-2 py-1.5 text-left font-semibold">
                {k}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {daftar.map((b, n) => {
            const s = isi[b.id];
            return (
              <tr key={b.id}>
                <td className="border border-zinc-300 px-2 py-1.5 text-center">{n + 1}</td>
                <td className="border border-zinc-300 px-2 py-1.5">{b.t.rekening}</td>
                <td className="border border-zinc-300 px-2 py-1.5">{b.t.nama}</td>
                <td className="border border-zinc-300 px-2 py-1.5 text-center">{b.t.kol}</td>
                <td className="border border-zinc-300 px-2 py-1.5 text-center">{b.t.jenis}</td>
                <td className={`border border-zinc-300 px-2 py-1.5 text-right ${b.t.adaTunggakan ? "font-bold text-red-700" : ""}`}>{b.t.tunggakan}</td>
                <td className="border border-zinc-300 px-2 py-1.5">{b.t.mks}</td>
                <td className={`border border-zinc-300 px-2 py-1.5 font-semibold ${s.status ? "" : "bg-amber-50 text-amber-800"}`}>{s.status || "belum diisi"}</td>
                <td className="border border-zinc-300 px-2 py-1.5">{s.keterangan || ""}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/**
 * peran ADMIN: unggah, isi, unduh. PENGAWAS: isi dan unduh unitnya. MKS: hanya melihat debitur miliknya.
 * Pembatasan data ditegakkan RLS di database.
 */
// tombol buka blokir hanya untuk Admin, sama seperti di AGF Cukup
export default function LaporanAgfKurang({ peran = "ADMIN" }) {
  if (peran !== "ADMIN") return <IsiLaporanAgfKurang peran={peran} />;
  return (
    <BukaBlokirProvider>
      <IsiLaporanAgfKurang peran={peran} />
    </BukaBlokirProvider>
  );
}

function IsiLaporanAgfKurang({ peran }) {
  const router = useRouter();
  const bisaImpor = peran === "ADMIN";
  const bisaProses = peran === "ADMIN";
  const [dipilih, setDipilih] = useState(() => new Set());
  const bisaUbah = peran !== "MKS";
  const { activeUnit, units } = useUnit();
  const unit = activeUnit.value;
  const input = useRef(null);
  const [data, setData] = useState(null); // { unit, baris }
  const [isi, setIsi] = useState({}); // id -> { status, keterangan, ubah }
  const [galat, setGalat] = useState("");
  const [pesan, setPesan] = useState(null); // { teks, galat }
  const [proses, setProses] = useState(""); // "impor" | "simpan" | "unduh"
  const [tab, setTab] = useState("isi");
  const [cari, setCari] = useState("");
  const [mks, setMks] = useState("");
  const [saring, setSaring] = useState("");
  const [kelompok, setKelompok] = useState("SEMUA");
  // detail yang terbuka: daftar dibekukan saat dibuka, supaya urutan tidak bergeser ketika status diubah
  const [buka, setBuka] = useState(null); // { daftar, i }
  const setIndeksBuka = useCallback(
    (v) => setBuka((cur) => (v === null || !cur ? null : { ...cur, i: typeof v === "function" ? v(cur.i) : v })),
    [],
  );

  const muat = useCallback(async () => {
    setGalat("");
    const { data: baris, error } = await supabase
      .from("agf_kurang")
      .select("id, urut, rekening, data, status, keterangan, kategori_upgrade, nama_file, updated_at")
      .eq("unit_kode", unit)
      .order("urut");
    if (error) {
      console.error("AGF Kurang:", error);
      setGalat("Data gagal dimuat. Periksa koneksi internet, lalu coba lagi.");
      return;
    }
    setData({ unit, baris: baris.map((b) => ({ ...b, t: tampilan(b.data) })) });
    setIsi(
      Object.fromEntries(
        baris.map((b) => [
          b.id,
          { status: b.status, keterangan: b.keterangan || "", kategori: b.kategori_upgrade || "", kategoriAwal: b.kategori_upgrade || "", ubah: false },
        ]),
      ),
    );
  }, [unit]);

  useEffect(() => {
    setData(null);
    setDipilih(new Set());
    setPesan(null);
    setMks("");
    muat();
  }, [muat]);


  // perubahan dari Admin atau Pengawas lain ikut tampil: diperiksa tiap 30 detik dan saat halaman dibuka lagi
  const isiRef = useRef(isi);
  isiRef.current = isi;
  useEffect(() => {
    const periksa = async () => {
      if (document.visibilityState !== "visible") return;
      const { data: kini, error } = await supabase.from(TABEL).select(KOLOM_SINKRON).eq("unit_kode", unit);
      if (error) return;
      const lama = isiRef.current;
      const adaUbah = Object.values(lama).some((s) => s.ubah);
      const idSama = kini.length === Object.keys(lama).length && kini.every((b) => lama[b.id]);
      if (!idSama) {
        if (!adaUbah) muat(); // Admin mengunggah file baru
        return;
      }
      setIsi((cur) => {
        let beda = false;
        const baru = { ...cur };
        kini.forEach((b) => {
          const s = cur[b.id];
          if (s.ubah) return;
          const server = SERVER(b);
          if (Object.keys(server).some((k) => (server[k] || "") !== (s[k] || ""))) {
            baru[b.id] = { ...s, ...server, kategoriAwal: server.kategori };
            beda = true;
          }
        });
        return beda ? baru : cur;
      });
    };
    const jam = window.setInterval(periksa, 30000);
    document.addEventListener("visibilitychange", periksa);
    window.addEventListener("focus", periksa);
    return () => {
      window.clearInterval(jam);
      document.removeEventListener("visibilitychange", periksa);
      window.removeEventListener("focus", periksa);
    };
  }, [unit, muat]);

  const baris = data?.unit === unit ? data.baris : null;
  const jumlahUbah = Object.values(isi).filter((s) => s.ubah).length;

  // peringatan sebelum menutup halaman bila ada isian belum disimpan
  useEffect(() => {
    if (!jumlahUbah) return undefined;
    const tahan = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", tahan);
    return () => window.removeEventListener("beforeunload", tahan);
  }, [jumlahUbah]);

  const daftarMks = useMemo(() => [...new Set((baris || []).map((b) => b.t.mks))].filter(Boolean).sort((a, b) => a.localeCompare(b, "id")), [baris]);
  const tampil = useMemo(() => {
    const kata = cari.trim().toLowerCase();
    return (baris || []).filter((b) => {
      const s = isi[b.id]?.status || "";
      return (
        (!mks || b.t.mks === mks) &&
        (!saring || (saring === "BELUM" ? !s : s === saring)) &&
        (kelompok === "SEMUA" ||
          (kelompok === "SUDAH" && s === "UPGRADE KOL 1") ||
          (kelompok === "BELUM" && s !== "UPGRADE KOL 1") ||
          (kelompok === "DICENTANG" && dipilih.has(b.id))) &&
        (!kata || [b.t.nama, b.t.rekening, b.t.cif, b.t.rekeningAgf].some((v) => v.toLowerCase().includes(kata)))
      );
    });
  }, [baris, isi, mks, saring, cari, kelompok, dipilih]);
  const hitung = (s) => (baris || []).filter((b) => (isi[b.id]?.status || "") === s).length;
  const terpilih = (baris || []).filter((b) => dipilih.has(b.id));
  const iTunggakanBlokir = JUDUL.indexOf("total_tunggakan");
  const dataBlokir = (b) => {
    const v = Array.isArray(b.data) ? b.data[iTunggakanBlokir] : 0;
    const n = (typeof v === "number" ? v : Number(String(v ?? "").replace(",", "."))) || 0;
    return {
      nama: b.t.nama,
      norekPinjaman: b.t.rekening,
      norekTabungan: b.t.rekeningAgf,
      tunggakan: n > 0 ? Math.ceil(n / 1000) * 1000 : 0,
      mks: b.t.mks,
      unit: activeUnit?.value,
      sumber: "AGF kurang belum posting",
    };
  };
  const angkaBaris = (b, judul) => {
    const v = Array.isArray(b.data) ? b.data[JUDUL.indexOf(judul)] : 0;
    const n = typeof v === "number" ? v : Number(String(v ?? "").replace(",", "."));
    return Number.isFinite(n) ? n : 0;
  };
  // bade_daily (rupiah) dari baris asli file cluster
  const iBade = JUDUL.indexOf("bade_daily");
  const badeBaris = (b) => {
    const v = Array.isArray(b.data) ? b.data[iBade] : 0;
    const n = typeof v === "number" ? v : Number(String(v ?? "").replace(",", "."));
    return Number.isFinite(n) ? n : 0;
  };
  const totalBade = (s) =>
    (baris || []).filter((b) => s === null || (isi[b.id]?.status || "") === s).reduce((n, b) => n + badeBaris(b), 0);
  const teksJuta = (n) => `Rp ${Math.round(n).toLocaleString("id-ID")}`;

  // keterangan upgrade disimpan hanya bila statusnya UPGRADE KOL 1; Pendebetan AGF / Easy Call menyesuaikan kol & produk
  function kategoriSimpan(id, s) {
    if (s.status !== "UPGRADE KOL 1" || !s.kategori) return null;
    const t = (baris || []).find((b) => b.id === id)?.t;
    return kategoriBaris(s.kategori, t?.kol, t?.jenis) || null;
  }

  function ubah(id, patch) {
    setIsi((cur) => ({ ...cur, [id]: { ...cur[id], ...patch, ubah: true } }));
  }

  async function simpan({ diam = false, peta = isi } = {}) {
    const ubahan = Object.entries(peta).filter(([, s]) => s.ubah);
    if (!ubahan.length) return true;
    setProses("simpan");
    setPesan(null);
    try {
      for (let i = 0; i < ubahan.length; i += 10) {
        const hasil = await Promise.all(
          ubahan.slice(i, i + 10).map(([id, s]) =>
            supabase
              .from("agf_kurang")
              .update({ status: s.status || null, keterangan: s.keterangan?.trim() || null, kategori_upgrade: kategoriSimpan(id, s) })
              .eq("id", id)
              .select("id"),
          ),
        );
        const gagal = hasil.find((h) => h.error || !h.data?.length);
        if (gagal) throw gagal.error || new Error("kosong");
        setIsi((cur) => {
          const baru = { ...cur };
          ubahan.slice(i, i + 10).forEach(([id]) => (baru[id] = { ...baru[id], ubah: false }));
          return baru;
        });
      }
      // keterangan upgrade yang berubah ikut ke AGF Cukup dan Laporan Upgrade (debitur yang sama)
      const perKategori = new Map();
      ubahan.forEach(([id, s]) => {
        const baru = kategoriSimpan(id, s) || "";
        if (baru === (s.kategoriAwal || "")) return;
        const rek = (baris || []).find((b) => b.id === id)?.t.rekening;
        if (!rek) return;
        if (!perKategori.has(baru)) perKategori.set(baru, []);
        perKategori.get(baru).push(rek);
      });
      let gagalSebar = false;
      for (const [kategori, rekening] of perKategori) {
        try {
          await simpanUpgradeTerpadu({ unitId: activeUnit.id, rekening, kategori: kategori || null, sumber: "AGF_KURANG" });
        } catch (err) {
          console.error("Upgrade terpadu AGF Kurang:", err);
          gagalSebar = true;
        }
      }
      setIsi((cur) => {
        const baru = { ...cur };
        ubahan.forEach(([id, s]) => (baru[id] = { ...baru[id], kategoriAwal: kategoriSimpan(id, s) || "" }));
        return baru;
      });
      if (gagalSebar)
        setPesan({ teks: "Isian tersimpan, tetapi keterangan upgrade belum ikut ke Laporan Upgrade. Coba simpan lagi.", galat: true });
      else if (!diam) setPesan({ teks: `${ubahan.length} isian tersimpan.` });
      return true;
    } catch (err) {
      console.error("Simpan AGF Kurang:", err);
      setPesan({ teks: "Sebagian isian gagal disimpan. Bila sudah lewat pukul 00.00, data kemarin sudah dikosongkan; impor file hari ini. Bila belum, coba simpan lagi.", galat: true });
      return false;
    } finally {
      setProses("");
    }
  }

  async function isiSemua() {
    if (!await konfirmasi(`Ubah status semua ${baris.length} debitur ${activeUnit.name} menjadi UPGRADE KOL 1? Keterangan tidak berubah.`)) return;
    const peta = { ...isi };
    baris.forEach((b) => (peta[b.id] = { ...peta[b.id], status: "UPGRADE KOL 1", ubah: peta[b.id].ubah || peta[b.id].status !== "UPGRADE KOL 1" }));
    setIsi(peta);
    if (await simpan({ diam: true, peta })) setPesan({ teks: `Semua ${baris.length} debitur berstatus UPGRADE KOL 1 dan sudah disimpan.` });
  }

  async function impor(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (jumlahUbah && !await konfirmasi("Ada isian yang belum disimpan. Simpan dulu sebelum impor?")) return;
    if (jumlahUbah && !(await simpan({ diam: true }))) return;
    setProses("impor");
    setPesan(null);
    try {
      const hasil = await bacaFile(file);
      const { error } = await supabase.rpc("agf_kurang_impor", { p_nama_file: file.name, p_baris: hasil.baris });
      if (error) throw Object.assign(new Error("Data gagal disimpan ke database."), { asal: error });
      await muat();
      setPesan({ teks: `File terbaca: ${teksJumlahPerUnit(hasil.jumlah)}. Isian yang sudah ada tetap dipakai.` });
    } catch (err) {
      console.error("Impor AGF Kurang:", err?.asal || err);
      setPesan({ teks: err.message || "File gagal dibaca.", galat: true });
    } finally {
      setProses("");
    }
  }

  async function unduh() {
    if (!(await simpan({ diam: true }))) return;
    setProses("unduh");
    try {
      const [{ saveAs }, blob] = await Promise.all([
        import("file-saver"),
        buatExcel(baris.map((b) => ({ data: b.data, status: isi[b.id].status, keterangan: isi[b.id].keterangan?.trim() || null }))),
      ]);
      saveAs(blob, `AGF Kurang ${activeUnit.name} ${hariIni().split("-").reverse().join("-")}.xlsx`);
    } catch (err) {
      console.error("Unduh AGF Kurang:", err);
      setPesan({ teks: "File Excel gagal dibuat. Periksa koneksi internet, lalu coba lagi.", galat: true });
    } finally {
      setProses("");
    }
  }

  const tombol = (
    <button
      type="button"
      onClick={() => input.current?.click()}
      disabled={!!proses}
      className={`inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold disabled:opacity-60 sm:flex-none ${
        baris?.length ? "border border-zinc-300 bg-white text-zinc-800 hover:bg-zinc-50" : "bg-[#174C40] text-white hover:bg-[#123d33]"
      }`}
    >
      {proses === "impor" ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />}
      {proses === "impor" ? "Membaca file..." : "Impor Excel"}
    </button>
  );

  return (
    <div className={`mx-auto w-full max-w-6xl space-y-4 ${jumlahUbah ? "pb-24" : ""}`}>
      <input ref={input} type="file" accept=".xlsx,.xls,.xlsb" className="hidden" onChange={impor} aria-label="File AGF Kurang" />

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-lg font-bold tracking-tight text-zinc-900 sm:text-xl">Laporan AGF Kurang</h1>
          <p className="mt-0.5 text-sm text-zinc-600">
            {activeUnit.name}, {tanggalPanjang(hariIni())}
            {baris?.[0] ? `. Data posisi ${posisi(baris[0].data)}` : ""}
          </p>
        </div>
        {baris?.length ? (
          <div className="flex w-full flex-wrap gap-2 sm:w-auto">
            {bisaUbah ? (
              <button
                type="button"
                onClick={isiSemua}
                disabled={!!proses}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-emerald-300 bg-emerald-50 px-4 text-sm font-semibold text-emerald-900 hover:bg-emerald-100 disabled:opacity-60 sm:w-auto"
              >
                <CheckCheck size={16} /> Semua UPGRADE KOL 1
              </button>
            ) : null}
            {bisaImpor ? tombol : null}
            {bisaUbah ? (
            <button
              type="button"
              onClick={unduh}
              disabled={!!proses}
              className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-[#174C40] px-4 text-sm font-semibold text-white hover:bg-[#123d33] disabled:opacity-60 sm:flex-none"
            >
              {proses === "unduh" ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />} Unduh Excel
            </button>
            ) : null}
          </div>
        ) : null}
      </div>

      {pesan ? (
        <p
          role={pesan.galat ? "alert" : "status"}
          className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm ${
            pesan.galat ? "border-red-200 bg-red-50 text-red-700" : "border-emerald-200 bg-emerald-50 text-emerald-900"
          }`}
        >
          {pesan.galat ? <AlertTriangle size={18} className="mt-0.5 shrink-0" /> : <CheckCircle2 size={18} className="mt-0.5 shrink-0" />}
          <span className="min-w-0 break-words">{pesan.teks}</span>
        </p>
      ) : null}

      {galat ? (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <p>{galat}</p>
          <button type="button" onClick={muat} className="mt-3 h-11 rounded-lg border border-red-300 bg-white px-4 font-semibold">
            Coba lagi
          </button>
        </div>
      ) : !baris ? (
        <p className="flex items-center justify-center gap-2 py-16 text-sm text-zinc-600">
          <Loader2 size={18} className="animate-spin" /> Memuat data...
        </p>
      ) : !baris.length ? (
        <div className="flex flex-col items-center rounded-2xl border-2 border-dashed border-zinc-300 bg-white px-6 py-10 text-center">
          <FileSpreadsheet size={28} className="text-zinc-400" />
          <p className="mt-2 text-sm font-bold text-zinc-900">Belum ada data AGF Kurang hari ini</p>
          <p className="mb-4 mt-1 max-w-md text-sm text-zinc-600">
            {bisaImpor
              ? `Impor file AGF Kurang dari cluster. Sheet2 disaring otomatis ke unit ${units.map((u) => u.shortName).join(" / ")}. Data dikosongkan setiap pukul 00.00.`
              : peran === "MKS"
                ? "Belum ada debitur Anda di laporan hari ini. Data muncul setelah Admin mengunggah file AGF Kurang."
                : "Data muncul setelah Admin mengunggah file AGF Kurang hari ini. Data dikosongkan setiap pukul 00.00."}
          </p>
          {bisaImpor ? tombol : null}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {[
              ["Debitur", baris.length, "", totalBade(null)],
              ["Upgrade Kol 1", hitung("UPGRADE KOL 1"), "text-emerald-800", totalBade("UPGRADE KOL 1")],
              ["Stay Kol 2A", hitung("STAY KOL 2A"), "text-amber-800", totalBade("STAY KOL 2A")],
              ["Belum diisi", hitung(""), hitung("") ? "text-red-700" : "", totalBade("")],
            ].map(([label, n, warna, bd]) => (
              <div key={label} className="rounded-xl border border-zinc-200 bg-white px-3.5 py-3">
                <p className="text-sm text-zinc-600">{label}</p>
                <p className={`text-xl font-bold tabular-nums ${warna || "text-zinc-900"}`}>{n}</p>
                <p className="mt-0.5 text-xs text-zinc-500">
                  Bade <b className="tabular-nums text-zinc-800">{teksJuta(bd)}</b>
                </p>
              </div>
            ))}
          </div>

          <div role="group" aria-label="Tampilan" className={`grid ${bisaUbah ? "grid-cols-3" : "grid-cols-2"} gap-1 rounded-xl bg-zinc-200/70 p-1 sm:inline-grid`}>
            {[
              ["isi", "Isi data"],
              ["pratinjau", "Pratinjau hasil"],
              ...(bisaUbah ? [["wa", "Kirim WA per MKS"]] : []),
            ].map(([id, teks]) => (
              <button
                key={id}
                type="button"
                aria-pressed={tab === id}
                onClick={() => setTab(id)}
                className={`min-h-11 rounded-lg px-2 text-sm font-semibold leading-tight sm:px-5 ${tab === id ? "bg-white text-zinc-900 shadow-sm" : "text-zinc-600"}`}
              >
                {teks}
              </button>
            ))}
          </div>

          {tab === "wa" && bisaUbah ? (
            <KirimWaMks
              baris={baris}
              isi={isi}
              daftarMks={daftarMks}
              unitNama={activeUnit.name}
              tanggal={tanggalPanjang(hariIni())}
            />
          ) : tab === "pratinjau" ? (
            <section aria-label="Pratinjau hasil" className="rounded-xl border border-zinc-200 bg-white p-3">
              <p className="mb-2 px-1 text-sm text-zinc-600">
                Sebagian kolom saja yang ditampilkan. File Excel berisi semua kolom A sampai AY seperti file cluster, dengan isian di kolom AX dan AY.
              </p>
              <Pratinjau daftar={baris} isian={isi} />
            </section>
          ) : (
            <>
              <PilihKelompok
                nilai={kelompok}
                onUbah={setKelompok}
                opsi={[
                  ["SEMUA", "Semua", baris.length],
                  ["SUDAH", "Sudah update", hitung("UPGRADE KOL 1")],
                  ["BELUM", "Belum update", baris.length - hitung("UPGRADE KOL 1")],
                  ...(bisaProses ? [["DICENTANG", "Dicentang", terpilih.length]] : []),
                ]}
              />
              <div className="flex flex-col gap-2 sm:flex-row">
                <select value={saring} onChange={(e) => setSaring(e.target.value)} aria-label="Saring isian" className={`${isian} sm:w-48`}>
                  <option value="">Semua isian</option>
                  <option value="BELUM">Belum diisi</option>
                  {STATUS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
                {peran === "MKS" ? null : (
                <select value={mks} onChange={(e) => setMks(e.target.value)} aria-label="Saring MKS" className={`${isian} sm:w-60`}>
                  <option value="">Semua MKS</option>
                  {daftarMks.map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
                )}
                <div className="relative min-w-0 flex-1">
                  <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
                  <input type="search" value={cari} onChange={(e) => setCari(e.target.value)} placeholder="Cari nama, rekening, CIF" aria-label="Cari debitur" className={`${isian} pl-9`} />
                </div>
              </div>
              {tampil.length ? (
                <>
                {bisaProses ? (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setDipilih((cur) => {
                          const semua = tampil.every((b) => cur.has(b.id));
                          const baru = new Set(cur);
                          tampil.forEach((b) => (semua ? baru.delete(b.id) : baru.add(b.id)));
                          return baru;
                        })
                      }
                      className="h-11 rounded-lg border border-zinc-300 bg-white px-4 text-sm font-semibold text-zinc-700 hover:bg-zinc-50"
                    >
                      {tampil.every((b) => dipilih.has(b.id)) ? "Batal pilih semua" : `Pilih semua (${tampil.length})`}
                    </button>
                    <p className="text-xs text-zinc-500">Centang debitur untuk dibuatkan advis atau dimasukkan ke Underlying LMAP.</p>
                  </div>
                ) : null}
                <ul className="grid gap-2 lg:grid-cols-2">
                  {tampil.map((b, n) => (
                    <BarisDebitur
                      key={b.id}
                      b={b}
                      isi={isi[b.id]}
                      dipilih={dipilih.has(b.id)}
                      onBuka={() => setBuka({ daftar: tampil, i: n })}
                      onPilih={
                        bisaProses
                          ? () =>
                              setDipilih((cur) => {
                                const baru = new Set(cur);
                                if (!baru.delete(b.id)) baru.add(b.id);
                                return baru;
                              })
                          : null
                      }
                    />
                  ))}
                </ul>
                {buka ? (
                  <ModalDebitur
                    daftar={buka.daftar}
                    indeks={buka.i}
                    setIndeks={setIndeksBuka}
                    isi={isi}
                    onUbah={ubah}
                    lihatSaja={!bisaUbah}
                    dataBlokir={bisaProses ? dataBlokir : null}
                    jumlahUbah={jumlahUbah}
                    onSimpan={() => simpan()}
                    menyimpan={proses === "simpan"}
                  />
                ) : null}
                </>
              ) : (
                <p className="rounded-xl border border-dashed border-zinc-300 bg-white px-6 py-12 text-center text-sm text-zinc-600">Tidak ada debitur yang cocok.</p>
              )}
            </>
          )}
        </>
      )}

      {bisaProses && terpilih.length ? (
        <div className={jumlahUbah ? "mb-20" : ""}>
          <ProsesTerpilih
            items={terpilih.map((b) => ({
              key: b.id,
              nama: b.t.nama,
              norekPinjaman: b.t.rekening,
              norekTabungan: b.t.rekeningAgf,
              tunggakan: angkaBaris(b, "total_tunggakan"),
              bade: angkaBaris(b, "bade_daily"),
              mbu: activeUnit.name,
            }))}
            labelTombol="Buat advis"
            teksHapus=""
            onKosongkan={() => setDipilih(new Set())}
            aksiLain={{
              label: (
                <span className="inline-flex items-center gap-1.5">
                  <FileText size={15} /> LMAP
                </span>
              ),
              judul: "Masukkan debitur yang diceklis ke template Underlying LMAP",
              onClick: () => {
                const kirim = terpilih.map((b) => ({
                  id: b.id,
                  rekening_pinjaman: b.t.rekening,
                  nama_debitur: b.t.nama,
                  cif: b.t.cif,
                  rek_agf: b.t.rekeningAgf,
                  total_tunggakan: angkaBaris(b, "total_tunggakan"),
                }));
                if (!simpanKiriman(KIRIM_LMAP, { unit_kode: unit, sumber: "AGF_KURANG", rows: kirim })) {
                  setPesan({ teks: "Browser menolak menyimpan data sementara. Coba lagi.", galat: true });
                  return;
                }
                router.push("/admin/surat/underlying-lmap");
              },
            }}
          />
        </div>
      ) : null}

      {jumlahUbah && bisaUbah ? (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-zinc-200 bg-white/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 shadow-lg backdrop-blur lg:left-[var(--lebar-menu,260px)]">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
            <p className="min-w-0 text-sm font-semibold text-amber-900">{jumlahUbah} isian belum disimpan</p>
            <button
              type="button"
              onClick={() => simpan()}
              disabled={!!proses}
              className="inline-flex h-11 shrink-0 items-center gap-2 rounded-lg bg-[#174C40] px-5 text-sm font-bold text-white hover:bg-[#123d33] disabled:opacity-60"
            >
              {proses === "simpan" ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} Simpan data
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
