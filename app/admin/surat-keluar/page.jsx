"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  FileText,
  Link2,
  Loader2,
  Mail,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import { useUnit } from "@/components/UnitContext";
import { supabase } from "@/lib/supabase";
import { LapisKembali } from "@/lib/kembali";

/* ============================================================
 * SURAT KELUAR
 * Register nomor surat per unit. Nomor yang dibuat otomatis dari
 * halaman lain (misalnya Penyerahan Agunan Lunas) tampil di sini,
 * dan nomor manual dari halaman ini memakai counter yang sama.
 * Alamat: app/admin/surat-keluar/page.jsx
 * ============================================================ */

const PAGE_SIZE = 25;
const COLUMNS =
  "id, unit_id, tahun, nomor_urut, tanggal, hari, keterangan, tujuan, sumber, sumber_id, created_at";
const CACHE_TTL = 30 * 1000;

const BULAN = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];
const HARI = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];

const SUMBER_LABEL = {
  SERAH_TERIMA_AGUNAN_LUNAS: "Penyerahan agunan",
  PK: "Nomor PK",
  LMAP: "Underlying LMAP",
};

// Cache tingkat modul: bertahan selama pindah halaman tanpa reload
const unitCache = new Map(); // kunci unit -> { id, kode_unit, nama_unit }
const listCache = new Map(); // kunci filter -> { rows, total, ts }
const yearsCache = new Map(); // unitId -> [tahun]
const tujuanCache = new Map(); // unitId -> [tujuan]
let adminCache = null;

/* ------------------------------------------------------------
 * Util
 * ---------------------------------------------------------- */
function cx(...classes) {
  return classes.filter(Boolean).join(" ");
}

function pad(n) {
  return String(n).padStart(2, "0");
}

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function formatTanggal(value) {
  if (!value) return "-";
  const [y, m, d] = String(value).slice(0, 10).split("-");
  if (!y || !m || !d) return String(value);
  return `${d}/${m}/${y}`;
}

function hariDari(value) {
  if (!value) return "";
  const d = new Date(`${String(value).slice(0, 10)}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? "" : HARI[d.getUTCDay()];
}

function friendlyError(err, fallback) {
  const code = err?.code;
  const message = String(err?.message || "");
  if (code === "42501" || /row-level security|permission denied/i.test(message))
    return "Anda tidak punya izin untuk aksi ini. Hanya Admin yang dapat mengelola surat keluar.";
  if (/failed to fetch|networkerror|load failed/i.test(message))
    return "Koneksi terputus. Periksa internet Anda lalu coba lagi.";
  if (/Could not find the function|schema cache/i.test(message))
    return "Fungsi database belum tersedia. Hubungi administrator.";
  return message || fallback;
}

function unitCandidates(unit) {
  return [unit?.value, unit?.code, unit?.kode]
    .map((v) => String(v || "").trim())
    .filter(Boolean);
}

async function resolveUnit(unit) {
  const candidates = unitCandidates(unit);
  for (const c of candidates) if (unitCache.has(c)) return unitCache.get(c);
  if (!candidates.length) return null;
  const { data, error } = await supabase
    .from("unit")
    .select("id, kode_unit, nama_unit")
    .in("kode_unit", candidates)
    .limit(1);
  if (error) throw error;
  const row = data?.[0];
  if (!row) return null;
  candidates.forEach((c) => unitCache.set(c, row));
  return row;
}

function filterKey(unitId, f, page) {
  return [unitId, f.tahun, f.bulan, f.dari, f.sampai, f.q, page].join("|");
}

function applyFilters(request, f) {
  let r = request;
  if (f.tahun) r = r.eq("tahun", Number(f.tahun));
  if (f.tahun && f.bulan) {
    const month = Number(f.bulan);
    const start = `${f.tahun}-${pad(month)}-01`;
    const next =
      month === 12
        ? `${Number(f.tahun) + 1}-01-01`
        : `${f.tahun}-${pad(month + 1)}-01`;
    r = r.gte("tanggal", start).lt("tanggal", next);
  }
  if (f.dari) r = r.gte("tanggal", f.dari);
  if (f.sampai) r = r.lte("tanggal", f.sampai);

  const safe = String(f.q || "")
    .replace(/[%,()*\\]/g, " ")
    .trim();
  if (safe) {
    const parts = [`keterangan.ilike.%${safe}%`, `tujuan.ilike.%${safe}%`];
    const numeric = safe.match(/^(\d{1,7})(?:\s*\/\s*\d{4})?$/);
    if (numeric) parts.push(`nomor_urut.eq.${Number(numeric[1])}`);
    r = r.or(parts.join(","));
  }
  return r;
}

async function queryPage(unitId, f, page) {
  const from = (page - 1) * PAGE_SIZE;
  const request = supabase
    .from("surat_keluar")
    .select(COLUMNS, { count: "exact" })
    .eq("unit_id", unitId)
    .order("tahun", { ascending: false })
    .order("nomor_urut", { ascending: false })
    .range(from, from + PAGE_SIZE - 1);
  const { data, error, count } = await applyFilters(request, f);
  if (error) throw error;
  return { rows: data ?? [], total: count ?? 0 };
}

async function queryAll(unitId, f) {
  const all = [];
  for (let from = 0; ; from += 1000) {
    const request = supabase
      .from("surat_keluar")
      .select(COLUMNS)
      .eq("unit_id", unitId)
      .order("tahun", { ascending: true })
      .order("nomor_urut", { ascending: true })
      .range(from, from + 999);
    const { data, error } = await applyFilters(request, f);
    if (error) throw error;
    all.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return all;
}

function saveBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}

/* ------------------------------------------------------------
 * PDF daftar surat keluar (pdf-lib, A4 lanskap)
 * ---------------------------------------------------------- */
const pdfText = (value) =>
  String(value ?? "")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, "?")
    .trim();

function wrapText(font, text, size, maxWidth) {
  const words = pdfText(text).split(" ").filter(Boolean);
  const lines = [];
  let line = "";
  const push = () => {
    if (line) lines.push(line);
    line = "";
  };
  for (const word of words) {
    let chunk = word;
    // Kata yang lebih panjang dari kolom dipotong per karakter
    while (font.widthOfTextAtSize(chunk, size) > maxWidth) {
      let cut = chunk.length - 1;
      while (
        cut > 1 &&
        font.widthOfTextAtSize(chunk.slice(0, cut), size) > maxWidth
      )
        cut -= 1;
      push();
      lines.push(chunk.slice(0, cut));
      chunk = chunk.slice(cut);
    }
    const candidate = line ? `${line} ${chunk}` : chunk;
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) line = candidate;
    else {
      push();
      line = chunk;
    }
  }
  push();
  return lines.length ? lines : [""];
}

async function buildPdf(rows, meta) {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);

  const W = 841.89;
  const H = 595.28;
  const M = 36;
  const size = 9;
  const lead = 12;
  const pad = 4;
  const cols = [
    { key: "no", title: "No.", w: 52 },
    { key: "tanggal", title: "Tanggal", w: 66 },
    { key: "hari", title: "Hari", w: 54 },
    { key: "keterangan", title: "Keterangan", w: 0 },
    { key: "tujuan", title: "Tujuan", w: 150 },
  ];
  cols[3].w =
    W -
    M * 2 -
    cols.filter((c) => c.key !== "keterangan").reduce((a, c) => a + c.w, 0);

  const ink = rgb(0.1, 0.1, 0.1);
  const line = rgb(0.75, 0.75, 0.75);
  const head = rgb(0.9, 0.94, 0.92);

  let page;
  let y;

  const drawHeaderRow = () => {
    const h = lead + pad * 2;
    page.drawRectangle({
      x: M,
      y: y - h,
      width: W - M * 2,
      height: h,
      color: head,
      borderColor: line,
      borderWidth: 0.6,
    });
    let x = M;
    for (const col of cols) {
      page.drawText(col.title, {
        x: x + pad,
        y: y - pad - 9,
        size,
        font: bold,
        color: ink,
      });
      x += col.w;
    }
    y -= h;
  };

  const newPage = (first) => {
    page = pdf.addPage([W, H]);
    y = H - M;
    if (first) {
      page.drawText("DAFTAR SURAT KELUAR", {
        x: M,
        y: y - 14,
        size: 14,
        font: bold,
        color: ink,
      });
      y -= 20;
      page.drawText(pdfText(meta.unit), {
        x: M,
        y: y - 12,
        size: 10,
        font,
        color: ink,
      });
      y -= 15;
      page.drawText(pdfText(meta.period), {
        x: M,
        y: y - 11,
        size: 9,
        font,
        color: rgb(0.35, 0.35, 0.35),
      });
      y -= 22;
    }
    drawHeaderRow();
  };

  newPage(true);

  for (const r of rows) {
    const cells = {
      no: [String(r.nomor_urut)],
      tanggal: [formatTanggal(r.tanggal)],
      hari: [pdfText(r.hari)],
      keterangan: wrapText(font, r.keterangan, size, cols[3].w - pad * 2),
      tujuan: wrapText(font, r.tujuan, size, cols[4].w - pad * 2),
    };
    const lines = Math.max(...Object.values(cells).map((c) => c.length));
    const h = lines * lead + pad * 2;
    if (y - h < M + 18) newPage(false);

    page.drawRectangle({
      x: M,
      y: y - h,
      width: W - M * 2,
      height: h,
      borderColor: line,
      borderWidth: 0.5,
    });
    let x = M;
    for (const col of cols) {
      cells[col.key].forEach((text, i) => {
        page.drawText(text, {
          x: x + pad,
          y: y - pad - 9 - i * lead,
          size,
          font,
          color: ink,
        });
      });
      x += col.w;
    }
    y -= h;
  }

  const pages = pdf.getPages();
  pages.forEach((p, i) => {
    p.drawText(`Halaman ${i + 1} dari ${pages.length}`, {
      x: W - M - 90,
      y: M - 14,
      size: 8,
      font,
      color: rgb(0.4, 0.4, 0.4),
    });
    p.drawText(pdfText(`Dicetak ${meta.printed} - ${rows.length} surat`), {
      x: M,
      y: M - 14,
      size: 8,
      font,
      color: rgb(0.4, 0.4, 0.4),
    });
  });

  pdf.setTitle("Daftar Surat Keluar");
  pdf.setProducer("Siatomic");
  const bytes = await pdf.save({ useObjectStreams: true });
  return new Blob([bytes], { type: "application/pdf" });
}

/* ------------------------------------------------------------
 * Komponen kecil
 * ---------------------------------------------------------- */
function Toast({ toast, onClose }) {
  if (!toast) return null;
  const isError = toast.type === "error";
  return (
    <div className="pointer-events-none fixed inset-x-3 top-3 z-[300] flex justify-center sm:inset-x-auto sm:right-4 sm:justify-end">
      <style>{`@keyframes skToastIn{from{opacity:0;transform:translateY(-12px) scale(.98)}to{opacity:1;transform:none}}`}</style>
      <div
        key={toast.id}
        role={isError ? "alert" : "status"}
        style={{ animation: "skToastIn .22s ease-out" }}
        className={cx(
          "pointer-events-auto flex w-full max-w-md items-start gap-3 rounded-2xl border p-3.5 shadow-xl",
          isError
            ? "border-red-200 bg-red-50 text-red-900"
            : "border-emerald-200 bg-emerald-50 text-emerald-900",
        )}
      >
        <span
          className={cx(
            "mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full",
            isError
              ? "bg-red-100 text-red-600"
              : "bg-emerald-100 text-emerald-600",
          )}
        >
          {isError ? (
            <AlertCircle className="h-4 w-4" />
          ) : (
            <CheckCircle2 className="h-4 w-4" />
          )}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold">{isError ? "Gagal" : "Berhasil"}</p>
          <p className="mt-0.5 break-words text-xs leading-relaxed">
            {toast.message}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup"
          className="shrink-0 rounded-lg p-1 opacity-60 hover:opacity-100"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

function ModalShell({
  title,
  subtitle,
  onClose,
  children,
  footer,
  busy = false,
}) {
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose, busy]);

  return (
    <div
      className="fixed inset-0 z-[200] flex items-end justify-center bg-black/50 sm:items-center sm:p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <LapisKembali tutup={() => !busy && onClose()} />
      <div
        role="dialog"
        aria-modal="true"
        className="flex max-h-[94dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:max-w-lg sm:rounded-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-zinc-100 px-4 py-4 sm:px-5">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-zinc-900">{title}</h2>
            {subtitle && (
              <p className="mt-0.5 text-xs text-zinc-500">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label="Tutup"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-zinc-500 hover:bg-zinc-100 disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5">
          {children}
        </div>
        {footer && (
          <div className="border-t border-zinc-100 bg-zinc-50 px-4 py-3 sm:px-5">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

const inputClass =
  "min-h-11 w-full rounded-xl border border-zinc-300 bg-white px-3 text-sm text-zinc-900 outline-none transition placeholder:text-zinc-400 focus:border-[#174C40] focus:ring-4 focus:ring-[#174C40]/10 disabled:bg-zinc-100 disabled:text-zinc-500";

function SkeletonRows() {
  return (
    <div className="divide-y divide-zinc-100" aria-busy="true">
      {Array.from({ length: 7 }).map((_, i) => (
        <div key={i} className="flex items-center gap-4 px-4 py-4">
          <div className="h-5 w-12 animate-pulse rounded bg-zinc-200" />
          <div className="h-4 w-20 animate-pulse rounded bg-zinc-200" />
          <div className="h-4 flex-1 animate-pulse rounded bg-zinc-200" />
          <div className="hidden h-4 w-28 animate-pulse rounded bg-zinc-200 sm:block" />
        </div>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------
 * Baris / kartu surat (di-memo)
 * ---------------------------------------------------------- */
const SuratRow = memo(function SuratRow({ item, showYear, onEdit, onDelete }) {
  const linked = item.sumber && item.sumber !== "MANUAL";
  return (
    <tr className="transition-colors hover:bg-zinc-50/80">
      <td className="py-3.5 pl-5 pr-3 align-top">
        <span className="inline-block rounded-md bg-[#EEF4F1] px-2 py-1 text-sm font-semibold tabular-nums text-[#174C40]">
          {item.nomor_urut}
          {showYear ? (
            <span className="font-normal text-[#174C40]/60">/{item.tahun}</span>
          ) : null}
        </span>
      </td>
      <td className="whitespace-nowrap px-3 py-3.5 align-top tabular-nums text-zinc-700">
        {formatTanggal(item.tanggal)}
      </td>
      <td className="px-3 py-3.5 align-top text-zinc-600">{item.hari}</td>
      <td className="px-3 py-3.5 align-top">
        <p className="break-words font-medium text-zinc-900">
          {item.keterangan}
        </p>
        {linked && (
          <span className="mt-1 inline-flex items-center gap-1 rounded-md bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-800">
            <Link2 className="h-3 w-3" />
            {SUMBER_LABEL[item.sumber] || "Terhubung"}
          </span>
        )}
      </td>
      <td className="break-words px-3 py-3.5 align-top text-zinc-700">
        {item.tujuan}
      </td>
      <td className="py-3 pl-3 pr-5 align-top">
        <div className="flex justify-end gap-1">
          <IconBtn
            label={`Edit surat ${item.nomor_urut}`}
            onClick={() => onEdit(item)}
          >
            <Pencil className="h-4 w-4" />
          </IconBtn>
          <IconBtn
            label={`Hapus surat ${item.nomor_urut}`}
            onClick={() => onDelete(item)}
            className="text-red-700 hover:bg-red-50"
          >
            <Trash2 className="h-4 w-4" />
          </IconBtn>
        </div>
      </td>
    </tr>
  );
});

const SuratCard = memo(function SuratCard({
  item,
  showYear,
  onEdit,
  onDelete,
}) {
  const linked = item.sumber && item.sumber !== "MANUAL";
  return (
    <li className="px-4 py-4">
      <div className="flex items-start justify-between gap-3">
        <span className="shrink-0 rounded-md bg-[#EEF4F1] px-2.5 py-1 text-base font-bold tabular-nums text-[#174C40]">
          {item.nomor_urut}
          {showYear ? (
            <span className="text-xs font-normal text-[#174C40]/60">
              /{item.tahun}
            </span>
          ) : null}
        </span>
        <p className="flex min-w-0 flex-wrap items-center justify-end gap-x-1.5 pt-1 text-right text-xs text-zinc-500">
          <CalendarDays className="h-3.5 w-3.5 shrink-0" />
          {item.hari}, {formatTanggal(item.tanggal)}
        </p>
      </div>
      <p className="mt-2.5 break-words text-[15px] font-semibold leading-snug text-zinc-900">
        {item.keterangan}
      </p>
      <p className="mt-1.5 flex items-start gap-1.5 text-[13px] text-zinc-600">
        <Mail className="mt-0.5 h-3.5 w-3.5 shrink-0 text-zinc-400" />
        <span className="min-w-0 break-words">{item.tujuan}</span>
      </p>
      {linked && (
        <span className="mt-2 inline-flex items-center gap-1 rounded-md bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-800">
          <Link2 className="h-3 w-3" />
          {SUMBER_LABEL[item.sumber] || "Terhubung"}
        </span>
      )}
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => onEdit(item)}
          className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-zinc-200 bg-white text-[13px] font-semibold text-zinc-700 active:bg-zinc-100"
        >
          <Pencil className="h-4 w-4" />
          Edit
        </button>
        <button
          type="button"
          onClick={() => onDelete(item)}
          className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-white text-[13px] font-semibold text-red-700 active:bg-red-50"
        >
          <Trash2 className="h-4 w-4" />
          Hapus
        </button>
      </div>
    </li>
  );
});

function IconBtn({ label, onClick, className = "", children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      className={cx(
        "inline-flex h-9 w-9 items-center justify-center rounded-lg text-zinc-600 outline-none transition-colors hover:bg-zinc-100 focus-visible:ring-2 focus-visible:ring-[#174C40]/40",
        className,
      )}
    >
      {children}
    </button>
  );
}

/* ------------------------------------------------------------
 * Form tambah / ubah surat
 * ---------------------------------------------------------- */
function SuratForm({
  item,
  unit,
  nextNumber,
  onNeedNext,
  tujuanOptions,
  saving,
  onClose,
  onSubmit,
}) {
  const editing = Boolean(item);
  // PK dan LMAP diubah dari halamannya sendiri; penyerahan agunan lunas boleh diubah di sini
  const serahTerima = editing && item.sumber === "SERAH_TERIMA_AGUNAN_LUNAS";
  const linked = editing && item.sumber && item.sumber !== "MANUAL" && !serahTerima;
  const [tanggal, setTanggal] = useState(item?.tanggal || todayStr());
  const [keterangan, setKeterangan] = useState(item?.keterangan || "");
  const [tujuan, setTujuan] = useState(item?.tujuan || "");
  const [nomorManual, setNomorManual] = useState(false);
  const [nomor, setNomor] = useState(item ? String(item.nomor_urut) : "");
  const [formError, setFormError] = useState("");

  const year = Number(String(tanggal).slice(0, 4)) || new Date().getFullYear();
  const lockedYear = editing ? item.tahun : null;

  useEffect(() => {
    if (!editing && nextNumber?.[year] == null && onNeedNext)
      onNeedNext(String(year));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [year, editing]);

  function submit(event) {
    event.preventDefault();
    if (!tanggal) return setFormError("Tanggal surat wajib diisi.");
    if (!keterangan.trim()) return setFormError("Keterangan wajib diisi.");
    if (!tujuan.trim()) return setFormError("Tujuan wajib diisi.");
    let nomorValue = null;
    if (editing) {
      if (!linked && nomorManual) nomorValue = Number(nomor);
    } else if (nomorManual) {
      nomorValue = Number(nomor);
    }
    if (
      nomorManual &&
      !linked &&
      (!Number.isInteger(nomorValue) || nomorValue < 1)
    )
      return setFormError("Nomor surat harus berupa angka bulat minimal 1.");
    setFormError("");
    onSubmit({
      tanggal,
      keterangan: keterangan.trim(),
      tujuan: tujuan.trim(),
      nomor: nomorValue,
    });
  }

  return (
    <ModalShell
      busy={saving}
      title={
        editing ? `Edit surat nomor ${item.nomor_urut}` : "Tambah surat keluar"
      }
      subtitle={unit?.nama_unit}
      onClose={onClose}
      footer={
        <div className="flex gap-2 sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="min-h-11 flex-1 rounded-xl border border-zinc-300 bg-white px-4 text-sm font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 sm:flex-none"
          >
            Batal
          </button>
          <button
            type="submit"
            form="surat-form"
            disabled={saving}
            className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[#174C40] px-5 text-sm font-semibold text-white hover:bg-[#10382F] disabled:opacity-60 sm:flex-none"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            {saving
              ? "Menyimpan..."
              : editing
                ? "Simpan perubahan"
                : "Simpan surat"}
          </button>
        </div>
      }
    >
      <form id="surat-form" onSubmit={submit} className="space-y-4">
        {linked && (
          <div className="flex gap-2 rounded-xl bg-amber-50 p-3 text-xs leading-relaxed text-amber-900">
            <Link2 className="mt-0.5 h-4 w-4 shrink-0" />
            Nomor dan tanggal surat ini terhubung dengan {(SUMBER_LABEL[item.sumber] || "data lain").toLowerCase()},
            jadi ubah dari halaman asalnya. Keterangan dan tujuan tetap bisa diubah di sini.
          </div>
        )}
        {serahTerima && (
          <div className="flex gap-2 rounded-xl bg-emerald-50 p-3 text-xs leading-relaxed text-emerald-900">
            <Link2 className="mt-0.5 h-4 w-4 shrink-0" />
            Surat ini dipakai data serah terima agunan lunas. Bila nomor atau tanggal
            diubah, nomor BAST dan tanggal penyerahannya ikut berubah. Nomor lama
            langsung bisa dipakai lagi.
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-zinc-700">
              Tanggal <span className="text-red-500">*</span>
            </span>
            <input
              type="date"
              value={tanggal}
              disabled={saving || linked}
              min={lockedYear ? `${lockedYear}-01-01` : undefined}
              max={lockedYear ? `${lockedYear}-12-31` : undefined}
              onChange={(e) => setTanggal(e.target.value)}
              className={inputClass}
            />
          </label>
          <div>
            <span className="mb-1.5 block text-sm font-medium text-zinc-700">
              Hari
            </span>
            <div className="flex min-h-11 items-center rounded-xl bg-zinc-100 px-3 text-sm text-zinc-700">
              {hariDari(tanggal) || "-"}
            </div>
          </div>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <span className="text-sm font-medium text-zinc-700">
              Nomor surat
            </span>
            {!linked && (
              <label className="flex cursor-pointer items-center gap-2 text-xs text-zinc-600">
                <input
                  type="checkbox"
                  checked={nomorManual}
                  disabled={saving}
                  onChange={(e) => {
                    setNomorManual(e.target.checked);
                    if (e.target.checked && !nomor)
                      setNomor(String(nextNumber?.[year] ?? ""));
                  }}
                  className="h-4 w-4 accent-[#174C40]"
                />
                Isi nomor sendiri
              </label>
            )}
          </div>
          {nomorManual && !linked ? (
            <>
              <input
                inputMode="numeric"
                value={nomor}
                disabled={saving}
                onChange={(e) =>
                  setNomor(e.target.value.replace(/\D/g, "").slice(0, 7))
                }
                placeholder="Contoh: 546"
                className={inputClass}
              />
              {nextNumber?.[year] && Number(nomor) > nextNumber[year] ? (
                <p className="mt-1.5 text-xs text-amber-700">
                  Nomor berikutnya akan lanjut dari {Number(nomor) + 1}.
                </p>
              ) : null}
            </>
          ) : (
            <div className="flex min-h-11 items-center rounded-xl bg-zinc-100 px-3 text-sm text-zinc-700">
              {editing
                ? `${item.nomor_urut}/${item.tahun}`
                : nextNumber?.[year]
                  ? `${nextNumber[year]}/${year} (otomatis)`
                  : "Otomatis"}
            </div>
          )}
        </div>

        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-zinc-700">
            Keterangan <span className="text-red-500">*</span>
          </span>
          <textarea
            rows={3}
            value={keterangan}
            disabled={saving}
            maxLength={400}
            onChange={(e) => setKeterangan(e.target.value)}
            placeholder="Perihal atau isi singkat surat"
            className={cx(inputClass, "py-2.5 leading-relaxed")}
          />
        </label>

        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-zinc-700">
            Tujuan <span className="text-red-500">*</span>
          </span>
          <input
            value={tujuan}
            disabled={saving}
            maxLength={160}
            list="tujuan-surat"
            onChange={(e) => setTujuan(e.target.value)}
            placeholder="Kepada siapa surat ditujukan"
            className={inputClass}
          />
          <datalist id="tujuan-surat">
            {(tujuanOptions || []).map((t) => (
              <option key={t} value={t} />
            ))}
          </datalist>
        </label>

        {formError && (
          <p
            role="alert"
            className="flex items-start gap-2 text-sm text-red-700"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            {formError}
          </p>
        )}
      </form>
    </ModalShell>
  );
}

/* ------------------------------------------------------------
 * Halaman
 * ---------------------------------------------------------- */
const EMPTY_FILTER = { tahun: "", bulan: "", dari: "", sampai: "", q: "" };

export default function SuratKeluarPage() {
  const { activeUnit } = useUnit();
  const unitKey = unitCandidates(activeUnit)[0] || "";

  const [isAdmin, setIsAdmin] = useState(adminCache);
  const [unit, setUnit] = useState(null);
  const [years, setYears] = useState([]);
  const [nextNumber, setNextNumber] = useState({});
  const [tujuanOptions, setTujuanOptions] = useState([]);

  const [filters, setFilters] = useState({
    ...EMPTY_FILTER,
    tahun: String(new Date().getFullYear()),
  });
  const [searchInput, setSearchInput] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [page, setPage] = useState(1);

  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [formItem, setFormItem] = useState(undefined); // undefined = tutup, null = tambah
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState(null);
  const [exporting, setExporting] = useState(false);
  const [toast, setToast] = useState(null);

  const toastTimer = useRef(null);
  const reqRef = useRef(0);

  const showToast = useCallback((message, type = "success") => {
    window.clearTimeout(toastTimer.current);
    setToast({ message, type, id: Date.now() });
    toastTimer.current = window.setTimeout(
      () => setToast(null),
      type === "error" ? 6500 : 3800,
    );
  }, []);
  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  /* ----- hak akses ----- */
  useEffect(() => {
    if (adminCache !== null) return;
    let alive = true;
    supabase.rpc("is_active_admin").then(({ data, error: err }) => {
      adminCache = !err && data === true;
      if (alive) setIsAdmin(adminCache);
    });
    return () => {
      alive = false;
    };
  }, []);

  /* ----- unit, daftar tahun, saran tujuan ----- */
  useEffect(() => {
    if (!unitKey) return;
    let alive = true;
    setUnit(null);
    (async () => {
      try {
        const u = await resolveUnit(activeUnit);
        if (!alive) return;
        if (!u) {
          setError("Unit kerja tidak ditemukan.");
          setLoading(false);
          return;
        }
        setUnit(u);

        if (yearsCache.has(u.id)) setYears(yearsCache.get(u.id));
        if (tujuanCache.has(u.id)) setTujuanOptions(tujuanCache.get(u.id));

        const [yearRes, tujuanRes] = await Promise.all([
          supabase
            .from("surat_keluar")
            .select("tahun")
            .eq("unit_id", u.id)
            .limit(5000),
          supabase
            .from("surat_keluar")
            .select("tujuan")
            .eq("unit_id", u.id)
            .order("created_at", { ascending: false })
            .limit(300),
        ]);
        if (!alive) return;
        const thisYear = new Date().getFullYear();
        const ys = [
          ...new Set([thisYear, ...(yearRes.data || []).map((r) => r.tahun)]),
        ].sort((a, b) => b - a);
        yearsCache.set(u.id, ys);
        setYears(ys);

        const freq = new Map();
        (tujuanRes.data || []).forEach((r) => {
          const t = String(r.tujuan || "").trim();
          if (t) freq.set(t, (freq.get(t) || 0) + 1);
        });
        const top = [...freq.entries()]
          .sort((a, b) => b[1] - a[1])
          .slice(0, 20)
          .map(([t]) => t);
        tujuanCache.set(u.id, top);
        setTujuanOptions(top);
      } catch (err) {
        if (alive) setError(friendlyError(err, "Data unit gagal dimuat."));
      }
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unitKey]);

  /* ----- nomor berikutnya untuk tahun yang dipilih ----- */
  const refreshNextNumber = useCallback(
    async (year) => {
      if (!unit?.id || !year) return;
      const { data, error: err } = await supabase
        .from("surat_keluar_counter")
        .select("nomor_awal, nomor_terakhir")
        .eq("unit_id", unit.id)
        .eq("tahun", Number(year))
        .maybeSingle();
      if (err) return;
      let next = 1;
      if (data) {
        const awal = Number(data.nomor_awal) || 1;
        const akhir = Number(data.nomor_terakhir) || 0;
        next = akhir < awal ? awal : akhir + 1;
      }
      setNextNumber((current) => ({ ...current, [String(year)]: next }));
    },
    [unit?.id],
  );

  // nomor berikutnya milik unit lama tidak boleh terbawa saat pindah unit
  useEffect(() => {
    setNextNumber({});
  }, [unit?.id]);

  const activeYear = filters.tahun || String(new Date().getFullYear());
  useEffect(() => {
    if (isAdmin) refreshNextNumber(activeYear);
  }, [isAdmin, activeYear, refreshNextNumber]);

  const filtersRef = useRef(filters);
  filtersRef.current = filters;

  /* ----- pencarian dengan jeda ----- */
  useEffect(() => {
    const t = window.setTimeout(() => {
      const next = searchInput.trim();
      if (next === filtersRef.current.q) return;
      setPage(1);
      setFilters((current) => ({ ...current, q: next }));
    }, 250);
    return () => window.clearTimeout(t);
  }, [searchInput]);

  /* ----- muat data (tampilkan cache dulu, segarkan di latar) ----- */
  const load = useCallback(
    async (options) => {
      if (!unit?.id || isAdmin !== true) return;
      const force = options?.force === true;
      const ticket = ++reqRef.current;
      const key = filterKey(unit.id, filters, page);
      const cached = listCache.get(key);

      if (cached && !force) {
        setRows(cached.rows);
        setTotal(cached.total);
        setError("");
        setLoading(false);
        if (Date.now() - cached.ts < CACHE_TTL) return;
      } else {
        setLoading(true);
        setError("");
      }

      try {
        const result = await queryPage(unit.id, filters, page);
        if (ticket !== reqRef.current) return;
        listCache.set(key, { ...result, ts: Date.now() });
        setRows(result.rows);
        setTotal(result.total);

        if (page * PAGE_SIZE < result.total) {
          const nextKey = filterKey(unit.id, filters, page + 1);
          if (!listCache.has(nextKey)) {
            queryPage(unit.id, filters, page + 1)
              .then((next) =>
                listCache.set(nextKey, { ...next, ts: Date.now() }),
              )
              .catch(() => {});
          }
        }
      } catch (err) {
        if (ticket !== reqRef.current) return;
        if (!cached) {
          setRows([]);
          setTotal(0);
          setError(friendlyError(err, "Daftar surat gagal dimuat."));
        }
      } finally {
        if (ticket === reqRef.current) setLoading(false);
      }
    },
    [unit?.id, isAdmin, filters, page],
  );

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (isAdmin === false) setLoading(false);
  }, [isAdmin]);

  /* ----- filter ----- */
  function setFilter(key, value) {
    setPage(1);
    setFilters((current) => {
      const next = { ...current, [key]: value };
      if (key === "tahun" && !value) next.bulan = "";
      return next;
    });
  }

  function resetFilters() {
    setSearchInput("");
    setPage(1);
    setFilters({ ...EMPTY_FILTER, tahun: String(new Date().getFullYear()) });
  }

  const activeFilterCount = useMemo(() => {
    let n = 0;
    if (filters.bulan) n += 1;
    if (filters.dari) n += 1;
    if (filters.sampai) n += 1;
    if (filters.tahun && filters.tahun !== String(new Date().getFullYear()))
      n += 1;
    if (!filters.tahun) n += 1;
    return n;
  }, [filters]);

  const periodText = useMemo(() => {
    const parts = [];
    if (filters.tahun && filters.bulan)
      parts.push(`${BULAN[Number(filters.bulan) - 1]} ${filters.tahun}`);
    else if (filters.tahun) parts.push(`Tahun ${filters.tahun}`);
    else parts.push("Semua tahun");
    if (filters.dari || filters.sampai)
      parts.push(
        `Tanggal ${filters.dari ? formatTanggal(filters.dari) : "awal"} s/d ${filters.sampai ? formatTanggal(filters.sampai) : "sekarang"}`,
      );
    if (filters.q) parts.push(`Pencarian "${filters.q}"`);
    return parts.join(" | ");
  }, [filters]);

  /* ----- simpan / hapus ----- */
  function invalidate() {
    listCache.clear();
  }

  async function submitForm(values) {
    if (!unit?.id) return;
    setSaving(true);
    try {
      if (formItem) {
        const { data, error: err } = await supabase.rpc("ubah_surat_keluar", {
          p_id: formItem.id,
          p_tanggal: values.tanggal,
          p_keterangan: values.keterangan,
          p_tujuan: values.tujuan,
          p_nomor: values.nomor,
        });
        if (err) throw err;
        invalidate();
        setFormItem(undefined);
        showToast(
          `Surat nomor ${data?.nomor_urut ?? formItem.nomor_urut} berhasil diperbarui.`,
        );
        await load({ force: true });
        refreshNextNumber(String(formItem.tahun));
      } else {
        const { data, error: err } = await supabase.rpc("tambah_surat_keluar", {
          p_unit_id: unit.id,
          p_tanggal: values.tanggal,
          p_keterangan: values.keterangan,
          p_tujuan: values.tujuan,
          p_nomor: values.nomor,
        });
        if (err) throw err;
        invalidate();
        setFormItem(undefined);
        showToast(
          `Surat nomor ${data.nomor_urut}/${data.tahun} berhasil ditambahkan.`,
        );
        // Tampilkan surat baru: arahkan filter ke tahun suratnya
        setSearchInput("");
        setPage(1);
        setFilters({ ...EMPTY_FILTER, tahun: String(data.tahun) });
        yearsCache.delete(unit.id);
        setYears((current) =>
          current.includes(data.tahun)
            ? current
            : [data.tahun, ...current].sort((a, b) => b - a),
        );
        refreshNextNumber(String(data.tahun));
      }
    } catch (err) {
      showToast(friendlyError(err, "Surat gagal disimpan."), "error");
    } finally {
      setSaving(false);
    }
  }

  const askDelete = useCallback((item) => {
    setConfirm({ item, busy: false });
  }, []);

  async function doDelete() {
    if (!confirm?.item) return;
    const { item } = confirm;
    setConfirm({ item, busy: true });
    try {
      const { error: err } = await supabase.rpc("hapus_surat_keluar", {
        p_id: item.id,
      });
      if (err) throw err;
      invalidate();
      setConfirm(null);
      showToast(`Surat nomor ${item.nomor_urut}/${item.tahun} dihapus.`);
      if (rows.length === 1 && page > 1) setPage((p) => p - 1);
      else await load({ force: true });
    } catch (err) {
      setConfirm({ item, busy: false });
      showToast(friendlyError(err, "Surat gagal dihapus."), "error");
    }
  }

  const openAdd = useCallback(() => setFormItem(null), []);
  const openEdit = useCallback((item) => setFormItem(item), []);

  /* ----- unduh PDF ----- */
  async function downloadPdf() {
    if (!unit?.id || exporting) return;
    setExporting(true);
    try {
      const all = await queryAll(unit.id, filters);
      if (!all.length) {
        showToast("Tidak ada surat pada filter ini untuk diunduh.", "error");
        return;
      }
      const blob = await buildPdf(all, {
        unit: unit.nama_unit || unit.kode_unit,
        period: periodText,
        printed: new Date().toLocaleDateString("id-ID", {
          day: "numeric",
          month: "long",
          year: "numeric",
        }),
      });
      const slug = [
        unit.kode_unit,
        filters.tahun || "semua-tahun",
        filters.bulan ? pad(filters.bulan) : "",
      ]
        .filter(Boolean)
        .join("-");
      saveBlob(blob, `Surat-Keluar-${slug}.pdf`);
      showToast(`PDF ${all.length} surat berhasil dibuat.`);
    } catch (err) {
      showToast(friendlyError(err, "PDF gagal dibuat."), "error");
    } finally {
      setExporting(false);
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const showYear = !filters.tahun;
  const hasFilter = Boolean(
    filters.q ||
    filters.bulan ||
    filters.dari ||
    filters.sampai ||
    !filters.tahun,
  );
  const nextLabel = nextNumber[activeYear];

  /* ----- bukan admin ----- */
  if (isAdmin === false) {
    return (
      <main className="mx-auto max-w-2xl p-6">
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-amber-900">
          <p className="font-semibold">Halaman ini khusus Admin</p>
          <p className="mt-1 text-sm leading-relaxed">
            Register surat keluar hanya dapat dikelola oleh Admin aktif. Hubungi
            administrator jika Anda perlu akses.
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full min-w-0 max-w-7xl space-y-5 overflow-x-hidden p-3 pb-10 sm:p-6 lg:p-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900 sm:text-[28px]">
            Surat Keluar Unit
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-zinc-500">
            Register nomor surat{" "}
            {unit?.nama_unit ? `untuk ${unit.nama_unit}` : ""}. Nomor dari
            halaman lain, seperti Penyerahan Agunan, ikut tercatat di sini.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:flex">
          <a
            href="/admin/import-data?paket=surat-keluar"
            className="col-span-2 inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-zinc-300 bg-white px-4 text-sm font-semibold text-zinc-700 transition-colors hover:bg-zinc-50 sm:col-span-1"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Template Excel
          </a>
          <button
            type="button"
            onClick={downloadPdf}
            disabled={exporting || loading || !total}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-zinc-300 bg-white px-4 text-sm font-semibold text-zinc-700 outline-none transition-colors hover:bg-zinc-50 focus-visible:ring-2 focus-visible:ring-[#174C40]/40 disabled:opacity-50"
          >
            {exporting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            {exporting ? "Membuat..." : "Unduh PDF"}
          </button>
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#174C40] px-4 text-sm font-semibold text-white outline-none transition-colors hover:bg-[#10382F] focus-visible:ring-2 focus-visible:ring-[#174C40]/50"
          >
            <Plus className="h-4 w-4" />
            Tambah surat
          </button>
        </div>
      </header>

      <section className="grid grid-cols-2 gap-3 sm:max-w-md">
        <div className="rounded-2xl border border-zinc-200 bg-white px-4 py-3">
          <p className="text-xs text-zinc-500">Nomor berikutnya {activeYear}</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-[#174C40]">
            {nextLabel ?? "-"}
          </p>
        </div>
        <div className="rounded-2xl border border-zinc-200 bg-white px-4 py-3">
          <p className="text-xs text-zinc-500">Sesuai filter</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-zinc-900">
            {total}
          </p>
        </div>
      </section>

      <section className="rounded-2xl border border-zinc-200 bg-white p-3 shadow-sm sm:p-4">
        <div className="flex items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-zinc-400" />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Cari nomor, keterangan, atau tujuan"
              aria-label="Cari nomor, keterangan, atau tujuan"
              className="h-11 w-full rounded-xl bg-zinc-50 pl-10 pr-10 text-sm text-zinc-900 outline-none transition placeholder:text-zinc-400 focus:bg-white focus:ring-2 focus:ring-[#174C40]/25"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput("")}
                aria-label="Hapus pencarian"
                className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-200/70"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            aria-expanded={showFilters}
            className={cx(
              "relative flex h-11 shrink-0 items-center gap-2 rounded-xl border px-3.5 text-sm font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[#174C40]/40 md:hidden",
              showFilters
                ? "border-[#174C40] bg-[#EEF4F1] text-[#174C40]"
                : "border-zinc-200 text-zinc-700",
            )}
          >
            <SlidersHorizontal className="h-4 w-4" />
            Filter
            {activeFilterCount > 0 && (
              <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#174C40] px-1 text-[11px] text-white">
                {activeFilterCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => load({ force: true })}
            disabled={loading}
            title="Muat ulang"
            aria-label="Muat ulang data"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-zinc-200 text-zinc-600 outline-none hover:bg-zinc-50 focus-visible:ring-2 focus-visible:ring-[#174C40]/40 disabled:opacity-50"
          >
            <RefreshCw className={cx("h-4 w-4", loading && "animate-spin")} />
          </button>
        </div>

        <div
          className={cx(
            "mt-3 grid-cols-2 gap-3 md:grid md:grid-cols-5",
            showFilters ? "grid" : "hidden",
          )}
        >
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-zinc-500">
              Tahun
            </span>
            <select
              value={filters.tahun}
              onChange={(e) => setFilter("tahun", e.target.value)}
              className={inputClass}
            >
              <option value="">Semua tahun</option>
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-zinc-500">
              Bulan
            </span>
            <select
              value={filters.bulan}
              disabled={!filters.tahun}
              onChange={(e) => setFilter("bulan", e.target.value)}
              className={inputClass}
            >
              <option value="">Semua bulan</option>
              {BULAN.map((b, i) => (
                <option key={b} value={i + 1}>
                  {b}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-zinc-500">
              Dari tanggal
            </span>
            <input
              type="date"
              value={filters.dari}
              max={filters.sampai || undefined}
              onChange={(e) => setFilter("dari", e.target.value)}
              className={inputClass}
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-zinc-500">
              Sampai tanggal
            </span>
            <input
              type="date"
              value={filters.sampai}
              min={filters.dari || undefined}
              onChange={(e) => setFilter("sampai", e.target.value)}
              className={inputClass}
            />
          </label>
          <div className="col-span-2 flex items-end md:col-span-1">
            <button
              type="button"
              onClick={resetFilters}
              disabled={!hasFilter && !searchInput}
              className="h-11 w-full rounded-xl border border-zinc-200 text-sm font-semibold text-zinc-700 outline-none hover:bg-zinc-50 focus-visible:ring-2 focus-visible:ring-[#174C40]/40 disabled:opacity-40"
            >
              Atur ulang
            </button>
          </div>
        </div>
      </section>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="font-semibold">Daftar tidak dapat dimuat</p>
            <p className="mt-1 break-words">{error}</p>
            <button
              type="button"
              onClick={() => load({ force: true })}
              className="mt-2 font-semibold underline"
            >
              Coba lagi
            </button>
          </div>
        </div>
      )}

      <section className="min-w-0 overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm">
        <div className="px-4 py-3.5 sm:px-5">
          <h2 className="text-base font-semibold text-zinc-900">
            Daftar surat
          </h2>
          <p className="mt-0.5 text-xs text-zinc-500">{periodText}</p>
        </div>

        {loading && rows.length === 0 ? (
          <SkeletonRows />
        ) : rows.length === 0 ? (
          <div className="flex flex-col items-center border-t border-zinc-100 px-6 py-14 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-zinc-100 text-zinc-400">
              <FileText className="h-6 w-6" />
            </span>
            <p className="mt-4 font-semibold text-zinc-800">
              {hasFilter || searchInput
                ? "Surat tidak ditemukan"
                : "Belum ada surat"}
            </p>
            <p className="mt-1 max-w-sm text-sm leading-relaxed text-zinc-500">
              {hasFilter || searchInput
                ? "Ubah kata kunci atau filter, atau atur ulang untuk melihat tahun ini."
                : "Tambahkan surat pertama untuk mulai mencatat nomor surat keluar."}
            </p>
            <div className="mt-5 flex gap-2">
              {(hasFilter || searchInput) && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="h-10 rounded-xl border border-zinc-300 px-4 text-sm font-semibold text-zinc-700 hover:bg-zinc-50"
                >
                  Atur ulang filter
                </button>
              )}
              <button
                type="button"
                onClick={openAdd}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#174C40] px-4 text-sm font-semibold text-white hover:bg-[#10382F]"
              >
                <Plus className="h-4 w-4" />
                Tambah surat
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* HP: kartu */}
            <ul className="divide-y divide-zinc-100 border-t border-zinc-100 md:hidden">
              {rows.map((item) => (
                <SuratCard
                  key={item.id}
                  item={item}
                  showYear={showYear}
                  onEdit={openEdit}
                  onDelete={askDelete}
                />
              ))}
            </ul>

            {/* Desktop: tabel */}
            <div className="hidden border-t border-zinc-100 md:block">
              <table className="w-full table-fixed text-left text-sm">
                <colgroup>
                  <col className="w-[110px]" />
                  <col className="w-[116px]" />
                  <col className="w-[84px]" />
                  <col />
                  <col className="w-[200px]" />
                  <col className="w-[132px]" />
                </colgroup>
                <thead className="bg-zinc-50/70 text-xs font-medium text-zinc-500">
                  <tr>
                    <th className="py-3 pl-5 pr-3 font-medium">No.</th>
                    <th className="px-3 py-3 font-medium">Tanggal</th>
                    <th className="px-3 py-3 font-medium">Hari</th>
                    <th className="px-3 py-3 font-medium">Keterangan</th>
                    <th className="px-3 py-3 font-medium">Tujuan</th>
                    <th className="py-3 pl-3 pr-5 text-right font-medium">
                      Aksi
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {rows.map((item) => (
                    <SuratRow
                      key={item.id}
                      item={item}
                      showYear={showYear}
                      onEdit={openEdit}
                      onDelete={askDelete}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        <div className="flex items-center justify-between gap-3 border-t border-zinc-100 px-4 py-3 sm:px-5">
          <p className="text-xs text-zinc-500">
            {rows.length
              ? `${(page - 1) * PAGE_SIZE + 1}–${(page - 1) * PAGE_SIZE + rows.length} dari ${total}`
              : "Tidak ada data"}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              aria-label="Halaman sebelumnya"
              className="inline-flex h-10 items-center gap-1 rounded-xl border border-zinc-200 bg-white px-3 text-sm font-medium text-zinc-700 outline-none hover:bg-zinc-50 focus-visible:ring-2 focus-visible:ring-[#174C40]/40 disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
              <span className="hidden sm:inline">Sebelumnya</span>
            </button>
            <span className="min-w-[56px] text-center text-xs tabular-nums text-zinc-500">
              {page} / {totalPages}
            </span>
            <button
              type="button"
              disabled={loading || page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              aria-label="Halaman berikutnya"
              className="inline-flex h-10 items-center gap-1 rounded-xl border border-zinc-200 bg-white px-3 text-sm font-medium text-zinc-700 outline-none hover:bg-zinc-50 focus-visible:ring-2 focus-visible:ring-[#174C40]/40 disabled:opacity-40"
            >
              <span className="hidden sm:inline">Berikutnya</span>
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </section>

      {formItem !== undefined && (
        <SuratForm
          key={formItem?.id || "baru"}
          item={formItem}
          unit={unit}
          nextNumber={nextNumber}
          onNeedNext={refreshNextNumber}
          tujuanOptions={tujuanOptions}
          saving={saving}
          onClose={() => setFormItem(undefined)}
          onSubmit={submitForm}
        />
      )}

      {confirm && (
        <ModalShell
          busy={confirm.busy}
          title="Hapus surat ini?"
          subtitle={`Nomor ${confirm.item.nomor_urut}/${confirm.item.tahun}`}
          onClose={() => setConfirm(null)}
          footer={
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirm(null)}
                disabled={confirm.busy}
                className="min-h-11 rounded-xl border border-zinc-300 bg-white px-4 text-sm font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={doDelete}
                disabled={confirm.busy}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-red-600 px-4 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60"
              >
                {confirm.busy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Trash2 className="h-4 w-4" />
                )}
                Hapus
              </button>
            </div>
          }
        >
          <p className="break-words text-sm font-medium text-zinc-800">
            {confirm.item.keterangan}
          </p>
          <p className="mt-3 text-sm leading-relaxed text-zinc-600">
            Surat dihapus permanen. Nomornya langsung dipakai lagi untuk surat
            berikutnya yang dibuat otomatis. Surat yang masih terhubung dengan
            data penyerahan agunan tidak bisa dihapus dari sini.
          </p>
        </ModalShell>
      )}

      <Toast toast={toast} onClose={() => setToast(null)} />
    </main>
  );
}
