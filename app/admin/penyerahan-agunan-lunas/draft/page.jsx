"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  FileText,
  Image as ImageIcon,
  Loader2,
  Pencil,
  Search,
  Send,
  Trash2,
  Upload,
  X,
  Eye,
  FolderOpen,
  Clock,
} from "lucide-react";
import { useUnit } from "@/components/UnitContext";
import { supabase } from "@/lib/supabase";
import { LapisKembali } from "@/lib/kembali";
import { konfirmasi } from "@/lib/konfirmasi";
import { konfirmasiHapus } from "@/lib/konfirmasi";

/* ============================================================
 * DRAFT PENYERAHAN AGUNAN LUNAS
 * Alamat halaman ini: app/admin/penyerahan-agunan-lunas/draft/page.jsx
 * ============================================================ */

const BAST_PAGE_PATH = "/admin/bast-agunan-lunas";
const SERAH_TERIMA_PATH = "/admin/penyerahan-agunan-lunas";
const BUCKET = "dokumen-penyerahan-agunan-lunas";
const PAGE_SIZE = 20;

const DRAFT_COLUMNS =
  "id, unit_id, nama_debitur, nomor_rekening_pinjaman, nomor_pk, nomor_bast, tanggal_bast, created_at, updated_at, jenis:payload->>jenis, ringkasan:payload->ringkasan, agunan_lunas:agunan_lunas_id(nama_mks)";

// MKS penanggung jawab dari data Agunan Lunas; kosong bila memang tidak diisi
const namaMks = (item) => {
  const a = Array.isArray(item?.agunan_lunas) ? item.agunan_lunas[0] : item?.agunan_lunas;
  return String(a?.nama_mks || "").trim();
};

// Agunan yang dipakai lagi di pinjaman lain: tanpa BAST penyerahan, cukup foto bukti.
const isPindah = (item) => item?.jenis === "PINDAH_PINJAMAN";
const BUKTI_PINDAH = [
  { id: "pk-lama", label: "Halaman awal PK pinjaman lama" },
  { id: "sertifikat", label: "Sertifikat" },
  { id: "pk-baru", label: "Halaman awal PK pinjaman baru / BAST-nya" },
];
const namaDraft = (item) =>
  isPindah(item) ? "Pindah ke pinjaman lain" : item.nomor_bast;

// Pengaturan kompresi foto (ukuran PDF akhir dijaga tetap kecil)
const MAX_PHOTOS = 12;
const MAX_SIDE = 1400;
const START_QUALITY = 0.72;
const MIN_QUALITY = 0.45;
const TARGET_PHOTO_BYTES = 180 * 1024;
const MIN_SIDE = 900;

function cx(...classes) {
  return classes.filter(Boolean).join(" ");
}

function titleCase(value) {
  return String(value || "")
    .toLocaleLowerCase("id-ID")
    .replace(
      /(^|[\s'-])([a-zà-ÿ])/g,
      (_, b, l) => b + l.toLocaleUpperCase("id-ID"),
    );
}

function formatDate(value) {
  if (!value) return "-";
  const d = new Date(`${String(value).slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function formatDateTime(value) {
  if (!value) return "-";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatBytes(bytes) {
  if (!bytes && bytes !== 0) return "-";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

function friendlyError(err, fallback) {
  const code = err?.code;
  const message = String(err?.message || "");
  if (code === "42501" || /row-level security|permission denied/i.test(message))
    return "Anda tidak punya izin untuk aksi ini. Hanya Admin yang dapat memproses atau menghapus draft.";
  if (code === "23505") return message || "Nomor surat sudah dipakai.";
  if (/failed to fetch|networkerror|load failed/i.test(message))
    return "Koneksi terputus. Periksa internet Anda lalu coba lagi.";
  return message || fallback;
}

/* ------------------------------------------------------------
 * Kompresi gambar di browser
 * ---------------------------------------------------------- */
function canvasToBlob(canvas, quality) {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob ? resolve(blob) : reject(new Error("Gagal memproses gambar.")),
      "image/jpeg",
      quality,
    ),
  );
}

async function loadBitmap(file) {
  if (typeof createImageBitmap === "function") {
    try {
      return await createImageBitmap(file, { imageOrientation: "from-image" });
    } catch {
      /* lanjut ke fallback */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new window.Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("bukan gambar yang valid"));
      el.src = url;
    });
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function compressImage(file) {
  if (
    !/^image\//i.test(file.type || "") &&
    !/\.(jpe?g|png|webp|heic|heif)$/i.test(file.name)
  )
    throw new Error(`"${file.name}" bukan gambar yang valid.`);

  let bitmap;
  try {
    bitmap = await loadBitmap(file);
  } catch {
    throw new Error(
      `"${file.name}" bukan gambar yang valid atau formatnya tidak didukung browser.`,
    );
  }
  const srcW = bitmap.width || bitmap.naturalWidth;
  const srcH = bitmap.height || bitmap.naturalHeight;
  if (!srcW || !srcH) throw new Error(`"${file.name}" tidak dapat dibaca.`);

  let side = MAX_SIDE;
  let quality = START_QUALITY;
  let best = null;

  for (let attempt = 0; attempt < 12; attempt += 1) {
    const ratio = Math.min(1, side / Math.max(srcW, srcH));
    const w = Math.max(1, Math.round(srcW * ratio));
    const h = Math.max(1, Math.round(srcH * ratio));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(bitmap, 0, 0, w, h);
    const blob = await canvasToBlob(canvas, quality);
    best = { blob, width: w, height: h };
    canvas.width = 1;
    canvas.height = 1;
    if (blob.size <= TARGET_PHOTO_BYTES) break;
    if (quality > MIN_QUALITY + 0.001) {
      quality = Math.max(MIN_QUALITY, quality - 0.08);
    } else if (side > MIN_SIDE) {
      side = Math.max(MIN_SIDE, Math.round(side * 0.85));
    } else {
      break;
    }
  }
  if (bitmap.close) bitmap.close();
  return best;
}

/* ------------------------------------------------------------
 * Gabungkan foto menjadi satu PDF (pdf-lib)
 * ---------------------------------------------------------- */
const asciiOnly = (text) =>
  String(text || "")
    .normalize("NFKD")
    .replace(/[^\x20-\x7E]/g, "")
    .trim();

async function buildPdf(photos, caption) {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const margin = 28;
  const captionH = 26;

  for (let i = 0; i < photos.length; i += 1) {
    const photo = photos[i];
    const bytes = new Uint8Array(await photo.blob.arrayBuffer());
    const image = await pdf.embedJpg(bytes);
    const landscape = photo.width > photo.height;
    const pageW = landscape ? 841.89 : 595.28;
    const pageH = landscape ? 595.28 : 841.89;
    const page = pdf.addPage([pageW, pageH]);

    const boxW = pageW - margin * 2;
    const boxH = pageH - margin * 2 - captionH;
    const scale = Math.min(boxW / photo.width, boxH / photo.height);
    const drawW = photo.width * scale;
    const drawH = photo.height * scale;
    const x = (pageW - drawW) / 2;
    const y = margin + (boxH - drawH) / 2;
    page.drawImage(image, { x, y, width: drawW, height: drawH });

    const text = asciiOnly(
      `${caption} - ${photo.label || "Foto"} ${i + 1}/${photos.length}`,
    );
    page.drawText(text.slice(0, 110), {
      x: margin,
      y: pageH - margin - 12,
      size: 10,
      font,
      color: rgb(0.1, 0.1, 0.1),
    });
  }

  pdf.setTitle(asciiOnly(caption) || "Bukti Penyerahan Agunan");
  pdf.setProducer("Siatomic");
  const out = await pdf.save({ useObjectStreams: true });
  return new Blob([out], { type: "application/pdf" });
}

/* ------------------------------------------------------------
 * Komponen UI kecil
 * ---------------------------------------------------------- */
function Toast({ toast, onClose }) {
  if (!toast) return null;
  const isError = toast.type === "error";
  return (
    <div className="pointer-events-none fixed inset-x-3 top-3 z-[400] flex justify-center sm:inset-x-auto sm:right-4 sm:top-4 sm:justify-end">
      <style>{`@keyframes draftToastIn{from{opacity:0;transform:translateY(-12px) scale(.98)}to{opacity:1;transform:none}}`}</style>
      <div
        key={toast.id}
        role={isError ? "alert" : "status"}
        style={{ animation: "draftToastIn .22s ease-out" }}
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
          {isError ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}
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
          <X size={15} />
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
  wide = false,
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
      className="fixed inset-0 z-[200] flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <LapisKembali tutup={() => !busy && onClose()} />
      <div
        role="dialog"
        aria-modal="true"
        className={cx(
          "flex max-h-[94dvh] w-full flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl",
          wide ? "sm:max-w-3xl" : "sm:max-w-lg",
        )}
      >
        <div className="flex items-start justify-between gap-3 border-b border-zinc-100 px-4 py-3.5 sm:px-5">
          <div className="min-w-0">
            <h2 className="truncate text-base font-bold text-zinc-900">
              {title}
            </h2>
            {subtitle && (
              <p className="mt-0.5 truncate text-xs text-zinc-500">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label="Tutup"
            className="shrink-0 rounded-lg p-2 text-zinc-500 hover:bg-zinc-100 disabled:opacity-40"
          >
            <X size={18} />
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

function InfoRow({ label, value }) {
  return (
    <div className="grid grid-cols-[110px_minmax(0,1fr)] gap-2 py-1.5 text-sm sm:grid-cols-[150px_minmax(0,1fr)]">
      <dt className="text-zinc-500">{label}</dt>
      <dd className="min-w-0 break-words font-medium text-zinc-900">
        {value || "-"}
      </dd>
    </div>
  );
}

/* ------------------------------------------------------------
 * Kartu draft (di-memo supaya daftar tetap ringan)
 * ---------------------------------------------------------- */
const DraftCard = memo(function DraftCard({
  item,
  isAdmin,
  onDetail,
  onProcess,
  onDelete,
}) {
  const ring = item.ringkasan || {};
  const agunanCount = Array.isArray(ring.agunan) ? ring.agunan.length : 0;
  return (
    <article className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-bold text-zinc-900 sm:text-base">
            {titleCase(item.nama_debitur)}
          </h3>
          <p className="mt-0.5 break-all text-xs text-zinc-500">
            {namaDraft(item)}
          </p>
          <p className="mt-1 text-xs text-zinc-600">
            MKS:{" "}
            <span className="font-semibold text-zinc-800">
              {namaMks(item) ? titleCase(namaMks(item)) : "-"}
            </span>
          </p>
        </div>
        <span
          className={cx(
            "shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold",
            isPindah(item)
              ? "bg-blue-100 text-blue-800"
              : "bg-amber-100 text-amber-800",
          )}
        >
          {isPindah(item) ? "Pindah pinjaman" : "Draft"}
        </span>
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-xs sm:grid-cols-4">
        <div className="min-w-0">
          <dt className="text-zinc-500">No. Rekening</dt>
          <dd className="truncate font-semibold text-zinc-800">
            {item.nomor_rekening_pinjaman || "-"}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-zinc-500">Nomor PK</dt>
          <dd className="truncate font-semibold text-zinc-800">
            {item.nomor_pk || "-"}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-zinc-500">
            {isPindah(item) ? "Tanggal" : "Tanggal BAST"}
          </dt>
          <dd className="truncate font-semibold text-zinc-800">
            {formatDate(item.tanggal_bast)}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-zinc-500">Agunan</dt>
          <dd className="truncate font-semibold text-zinc-800">
            {agunanCount} dokumen
          </dd>
        </div>
      </dl>

      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => onDetail(item)}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
        >
          <Eye size={15} />
          Detail
        </button>
        {isAdmin && (
          <>
            {!isPindah(item) && (
              <Link
                href={`${BAST_PAGE_PATH}?draft=${item.id}`}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-800 hover:bg-blue-100"
              >
                <Pencil size={15} />
                Edit di BAST
              </Link>
            )}
            <button
              type="button"
              onClick={() => onProcess(item)}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
            >
              <Send size={15} />
              {isPindah(item) ? "Unggah Foto Bukti" : "Proses Bukti Penyerahan"}
            </button>
            <button
              type="button"
              onClick={() => onProcess(item, true)}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100"
            >
              <Clock size={15} />
              Bukti Menyusul
            </button>
            <button
              type="button"
              onClick={() => onDelete(item)}
              aria-label="Hapus draft"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50"
            >
              <Trash2 size={15} />
              <span className="hidden sm:inline">Hapus</span>
            </button>
          </>
        )}
      </div>
    </article>
  );
});

/* ------------------------------------------------------------
 * Modal detail (data lengkap dari draft)
 * ---------------------------------------------------------- */
function DetailModal({ item, onClose }) {
  const r = item.ringkasan || {};
  const deb = r.debitur || {};
  const pp = r.pihak_pertama || {};
  const pk = Array.isArray(r.pihak_kedua) ? r.pihak_kedua : [];
  const ag = Array.isArray(r.agunan) ? r.agunan : [];
  return (
    <ModalShell
      wide
      title={titleCase(item.nama_debitur)}
      subtitle={namaDraft(item)}
      onClose={onClose}
    >
      <div className="space-y-5">
        <section>
          <h3 className="mb-1 text-xs font-bold uppercase tracking-wide text-blue-700">
            {isPindah(item) ? "Pindah ke pinjaman lain" : "Berita Acara"}
          </h3>
          <dl className="divide-y divide-zinc-100">
            {!isPindah(item) && (
              <InfoRow label="Nomor BAST" value={item.nomor_bast} />
            )}
            <InfoRow
              label={isPindah(item) ? "Tanggal" : "Tanggal BAST"}
              value={formatDate(item.tanggal_bast)}
            />
            <InfoRow label="Unit kerja" value={r.unit_kerja} />
            <InfoRow
              label="Pihak pertama"
              value={
                pp.nama
                  ? `${pp.nama}${pp.jabatan ? ` — ${pp.jabatan}` : ""}`
                  : ""
              }
            />
            <InfoRow
              label="Disimpan"
              value={formatDateTime(item.updated_at || item.created_at)}
            />
          </dl>
        </section>

        <section>
          <h3 className="mb-1 text-xs font-bold uppercase tracking-wide text-blue-700">
            Debitur
          </h3>
          <dl className="divide-y divide-zinc-100">
            <InfoRow
              label="Nama"
              value={titleCase(deb.nama || item.nama_debitur)}
            />
            <InfoRow label="NIK" value={deb.nik} />
            <InfoRow label="Alamat" value={deb.alamat} />
            <InfoRow
              label="No. Rekening"
              value={
                deb.nomor_rekening_pinjaman || item.nomor_rekening_pinjaman
              }
            />
            <InfoRow label="Nomor PK" value={deb.nomor_pk || item.nomor_pk} />
            <InfoRow
              label="MKS penanggung jawab"
              value={namaMks(item) ? titleCase(namaMks(item)) : ""}
            />
          </dl>
        </section>

        <section>
          <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-blue-700">
            Pihak Kedua / Terkait ({pk.length})
          </h3>
          {pk.length === 0 ? (
            <p className="text-sm text-zinc-500">Tidak ada pihak terkait.</p>
          ) : (
            <ul className="space-y-2">
              {pk.map((p, i) => (
                <li key={i} className="rounded-xl bg-zinc-50 p-3 text-sm">
                  <p className="font-semibold text-zinc-900">
                    {p.nama || "-"}
                    {p.hubungan ? (
                      <span className="ml-1 font-normal text-zinc-500">
                        ({p.hubungan})
                      </span>
                    ) : null}
                  </p>
                  {p.nik ? (
                    <p className="text-xs text-zinc-600">NIK: {p.nik}</p>
                  ) : null}
                  {p.alamat ? (
                    <p className="text-xs text-zinc-600">{p.alamat}</p>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section>
          <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-blue-700">
            Agunan ({ag.length})
          </h3>
          {ag.length === 0 ? (
            <p className="text-sm text-zinc-500">Tidak ada data agunan.</p>
          ) : (
            <ol className="space-y-1.5">
              {ag.map((text, i) => (
                <li
                  key={i}
                  className="flex gap-2 rounded-xl bg-zinc-50 p-3 text-sm"
                >
                  <span className="shrink-0 font-bold text-zinc-700">
                    {i + 1}.
                  </span>
                  <span className="min-w-0 break-words">{text}</span>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </ModalShell>
  );
}

function PhotoTile({ photo, nomor, disabled, onRemove, onLeft, onRight }) {
  return (
    <li className="overflow-hidden rounded-xl border border-zinc-200 bg-white">
      <div className="relative aspect-[4/3] bg-zinc-100">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={photo.url}
          alt={`Foto ${nomor}`}
          loading="lazy"
          decoding="async"
          className="h-full w-full object-cover"
        />
        <span className="absolute left-1.5 top-1.5 rounded-md bg-black/60 px-1.5 py-0.5 text-[11px] font-semibold text-white">
          {nomor}
        </span>
        <button
          type="button"
          onClick={async (klik) => { if (!(await konfirmasiHapus("foto ini"))) return; (() => onRemove(photo.id))(klik); }}
          disabled={disabled}
          aria-label="Hapus foto"
          className="absolute right-1.5 top-1.5 rounded-lg bg-white/90 p-1.5 text-red-600 shadow hover:bg-white disabled:opacity-50"
        >
          <Trash2 size={14} />
        </button>
      </div>
      <div className="flex items-center justify-between gap-1 px-2 py-1.5">
        <span className="truncate text-[11px] text-zinc-500">
          {formatBytes(photo.blob.size)}
          <span className="text-zinc-300"> • </span>
          <span className="line-through">{formatBytes(photo.originalSize)}</span>
        </span>
        <span className="flex shrink-0 gap-0.5">
          <button
            type="button"
            onClick={onLeft}
            disabled={disabled || !onLeft}
            aria-label="Geser ke kiri"
            className="rounded px-1.5 py-0.5 text-xs text-zinc-600 hover:bg-zinc-100 disabled:opacity-30"
          >
            ◀
          </button>
          <button
            type="button"
            onClick={onRight}
            disabled={disabled || !onRight}
            aria-label="Geser ke kanan"
            className="rounded px-1.5 py-0.5 text-xs text-zinc-600 hover:bg-zinc-100 disabled:opacity-30"
          >
            ▶
          </button>
        </span>
      </div>
    </li>
  );
}

function TombolFoto({ disabled, onKamera, onGaleri }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      <button
        type="button"
        onClick={onKamera}
        disabled={disabled}
        className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-3 text-sm font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
      >
        <Camera size={18} />
        Kamera
      </button>
      <button
        type="button"
        onClick={onGaleri}
        disabled={disabled}
        className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-blue-300 bg-blue-50 px-3 py-3 text-sm font-semibold text-blue-800 hover:bg-blue-100 disabled:opacity-50"
      >
        <Upload size={18} />
        Galeri / File
      </button>
    </div>
  );
}

/* ------------------------------------------------------------
 * Modal proses bukti penyerahan
 * ---------------------------------------------------------- */
function ProcessModal({ item, unitId, menyusul = false, onClose, onDone, notifyErr }) {
  const pindah = isPindah(item);
  const [photos, setPhotos] = useState([]);
  const [compressing, setCompressing] = useState(0);
  const [saving, setSaving] = useState(false);
  const [stage, setStage] = useState("");
  const [tanggal, setTanggal] = useState(
    String(item.tanggal_bast || "").slice(0, 10) ||
      new Date().toISOString().slice(0, 10),
  );
  const [rekening, setRekening] = useState(item.nomor_rekening_pinjaman || "");
  const galleryRef = useRef(null);
  const cameraRef = useRef(null);
  const kategoriRef = useRef(null);
  const urlsRef = useRef(new Set());

  useEffect(() => {
    const urls = urlsRef.current;
    return () => {
      urls.forEach((u) => URL.revokeObjectURL(u));
      urls.clear();
    };
  }, []);

  const busy = saving || compressing > 0;
  const totalBytes = useMemo(
    () => photos.reduce((sum, p) => sum + p.blob.size, 0),
    [photos],
  );

  function pilihFoto(inputRef, kategori) {
    kategoriRef.current = kategori;
    inputRef.current?.click();
  }

  async function addFiles(fileList) {
    const kategori = kategoriRef.current;
    const files = Array.from(fileList || []);
    if (!files.length) return;
    const room = MAX_PHOTOS - photos.length;
    if (room <= 0)
      return notifyErr(`Maksimal ${MAX_PHOTOS} foto per penyerahan.`);
    const accepted = files.slice(0, room);
    if (files.length > room)
      notifyErr(
        `Hanya ${room} foto yang ditambahkan. Maksimal ${MAX_PHOTOS} foto.`,
      );

    setCompressing((n) => n + accepted.length);
    for (const file of accepted) {
      try {
        const result = await compressImage(file);
        const url = URL.createObjectURL(result.blob);
        urlsRef.current.add(url);
        setPhotos((current) => [
          ...current,
          {
            id: `${Date.now()}-${Math.random()}`,
            kategori,
            label: BUKTI_PINDAH.find((b) => b.id === kategori)?.label,
            name: file.name,
            originalSize: file.size,
            blob: result.blob,
            width: result.width,
            height: result.height,
            url,
          },
        ]);
      } catch (error) {
        notifyErr(error.message || `Gagal memproses "${file.name}".`);
      } finally {
        setCompressing((n) => n - 1);
      }
    }
  }

  function removePhoto(id) {
    setPhotos((current) => {
      const target = current.find((p) => p.id === id);
      if (target) {
        URL.revokeObjectURL(target.url);
        urlsRef.current.delete(target.url);
      }
      return current.filter((p) => p.id !== id);
    });
  }

  function movePhoto(id, dir) {
    setPhotos((current) => {
      const index = current.findIndex((p) => p.id === id);
      const next = index + dir;
      if (index < 0 || next < 0 || next >= current.length) return current;
      const copy = current.slice();
      [copy[index], copy[next]] = [copy[next], copy[index]];
      return copy;
    });
  }

  function tukarFoto(idA, idB) {
    setPhotos((current) => {
      const a = current.findIndex((p) => p.id === idA);
      const b = current.findIndex((p) => p.id === idB);
      if (a < 0 || b < 0) return current;
      const copy = current.slice();
      [copy[a], copy[b]] = [copy[b], copy[a]];
      return copy;
    });
  }

  async function save() {
    if (busy) return;
    if (!photos.length)
      return notifyErr("Unggah minimal satu foto bukti.");
    if (pindah) {
      const kurang = BUKTI_PINDAH.filter(
        (b) => !photos.some((p) => p.kategori === b.id),
      );
      if (
        kurang.length &&
        !await konfirmasi(
          `Belum ada foto:\n${kurang.map((b) => `- ${b.label}`).join("\n")}\n\nTetap simpan? Data di Agunan Lunas akan dihapus.`,
        )
      )
        return;
    } else {
      if (!rekening.trim())
        return notifyErr("Nomor rekening pinjaman wajib diisi.");
      if (!tanggal) return notifyErr("Tanggal penyerahan wajib diisi.");
    }
    // PDF mengikuti urutan jenis bukti
    const urut = pindah
      ? BUKTI_PINDAH.flatMap((b) => photos.filter((p) => p.kategori === b.id))
      : photos;

    setSaving(true);
    let uploadedPath = null;
    try {
      setStage("Menyusun PDF...");
      const pdfBlob = await buildPdf(
        urut,
        `${titleCase(item.nama_debitur)} - ${namaDraft(item) || ""}`,
      );

      setStage("Mengunggah PDF...");
      const path = `${unitId}/${
        typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2)}`
      }.pdf`;
      const { error: uploadError } = await supabase.storage
        .from(BUCKET)
        .upload(path, pdfBlob, {
          contentType: "application/pdf",
          upsert: false,
        });
      if (uploadError) throw uploadError;
      uploadedPath = path;

      setStage("Menyimpan data...");
      const bukti = {
        p_draft_id: item.id,
        p_dokumen_path: path,
        p_nama_file_asli: urut
          .map((p) => p.name)
          .join(", ")
          .slice(0, 1000),
        p_ukuran_file_bytes: pdfBlob.size,
        p_jumlah_foto: urut.length,
      };
      const { data, error } = pindah
        ? await supabase.rpc("proses_pindah_pinjaman_agunan_lunas", bukti)
        : await supabase.rpc("proses_draft_penyerahan_agunan_lunas", {
            ...bukti,
            p_tanggal_penyerahan: tanggal,
            p_nomor_rekening_pinjaman: rekening.trim(),
          });
      if (error) throw error;
      onDone(item, data, pdfBlob.size);
    } catch (error) {
      if (uploadedPath) {
        // Batalkan unggahan agar tidak ada file yatim di storage
        await supabase.storage
          .from(BUCKET)
          .remove([uploadedPath])
          .catch(() => {});
      }
      notifyErr(friendlyError(error, "Bukti penyerahan gagal disimpan."));
    } finally {
      setSaving(false);
      setStage("");
    }
  }

  async function saveMenyusul() {
    if (busy) return;
    if (!pindah) {
      if (!rekening.trim())
        return notifyErr("Nomor rekening pinjaman wajib diisi.");
      if (!tanggal) return notifyErr("Tanggal penyerahan wajib diisi.");
    }
    if (
      !await konfirmasi(
        `Proses ${titleCase(item.nama_debitur)} tanpa bukti dulu?\n\n- Data debitur dihapus dari Agunan Lunas.\n- Data masuk ke Serah Terima Agunan Lunas dengan tanda "Bukti belum diunggah".\n- Foto bukti bisa diunggah nanti lewat tombol "Unggah bukti" di Serah Terima Agunan Lunas.`,
      )
    )
      return;
    setSaving(true);
    setStage("Menyimpan data...");
    try {
      const dasar = {
        p_draft_id: item.id,
        p_dokumen_path: null,
        p_bukti_menyusul: true,
      };
      const { data, error } = pindah
        ? await supabase.rpc("proses_pindah_pinjaman_agunan_lunas", dasar)
        : await supabase.rpc("proses_draft_penyerahan_agunan_lunas", {
            ...dasar,
            p_tanggal_penyerahan: tanggal,
            p_nomor_rekening_pinjaman: rekening.trim(),
          });
      if (error) throw error;
      onDone(item, data, 0);
    } catch (error) {
      notifyErr(friendlyError(error, "Data gagal diproses."));
    } finally {
      setSaving(false);
      setStage("");
    }
  }

  return (
    <ModalShell
      wide
      busy={busy}
      title={
        menyusul
          ? "Proses, Bukti Menyusul"
          : pindah
            ? "Pindah ke Pinjaman Lain"
            : "Proses Bukti Penyerahan"
      }
      subtitle={`${titleCase(item.nama_debitur)} • ${pindah ? item.nomor_rekening_pinjaman || "-" : item.nomor_bast}`}
      onClose={onClose}
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-zinc-500">
            {menyusul
              ? "Foto bukti diunggah nanti"
              : photos.length > 0
              ? `${photos.length} foto • perkiraan ukuran ${formatBytes(totalBytes)}`
              : "Belum ada foto"}
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              className="min-h-11 flex-1 rounded-xl border border-zinc-300 bg-white px-4 py-2.5 text-sm font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 sm:flex-none"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={saveMenyusul}
              disabled={busy}
              className={
                menyusul
                  ? "inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-amber-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-50 sm:flex-none"
                  : "inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-50 sm:flex-none"
              }
            >
              {saving && menyusul ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <Clock size={16} />
              )}
              {saving && menyusul ? stage || "Menyimpan..." : menyusul ? "Proses tanpa bukti" : "Bukti menyusul"}
            </button>
            {!menyusul && (
            <button
              type="button"
              onClick={save}
              disabled={busy || !photos.length}
              className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50 sm:flex-none"
            >
              {saving ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <CheckCircle2 size={16} />
              )}
              {saving ? stage || "Menyimpan..." : "Simpan Bukti"}
            </button>
            )}
          </div>
        </div>
      }
    >
      <div className="space-y-5">
        {menyusul ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-900">
          Data langsung dipindah ke Serah Terima Agunan Lunas{pindah ? "" : " dan nomor surat dicatat"}, tetapi diberi tanda{" "}
          <strong>Bukti belum diunggah</strong>. <strong>Data debitur ini juga dihapus dari Agunan Lunas</strong>.
          Setelah foto bukti diunggah di Serah Terima Agunan Lunas, tanda itu hilang.
        </div>
        ) : (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-900">
          Setelah disimpan, data pindah ke halaman Penyerahan Agunan Lunas dan
          hilang dari draft.{" "}
          <strong>Data debitur ini juga dihapus dari Agunan Lunas</strong> dan
          tidak dapat dikembalikan. Foto dikompres otomatis dan digabung menjadi
          satu PDF. Belum punya foto? Pilih <strong>Bukti menyusul</strong>,
          fotonya diunggah nanti di Serah Terima Agunan Lunas.
        </div>
        )}

        {!pindah && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-zinc-700">
                Tanggal penyerahan <span className="text-red-500">*</span>
              </span>
              <input
                type="date"
                value={tanggal}
                onChange={(e) => setTanggal(e.target.value)}
                disabled={saving}
                className="min-h-11 w-full rounded-xl border border-zinc-300 bg-white px-3 text-sm outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-500/10"
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-zinc-700">
                Nomor rekening pinjaman <span className="text-red-500">*</span>
              </span>
              <input
                value={rekening}
                onChange={(e) => setRekening(e.target.value)}
                disabled={saving}
                inputMode="numeric"
                className="min-h-11 w-full rounded-xl border border-zinc-300 bg-white px-3 text-sm outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-500/10"
              />
            </label>
          </div>
        )}

        {!menyusul && (
        <div>
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-zinc-800">
              Foto bukti ({photos.length}/{MAX_PHOTOS})
            </h3>
          </div>

          {pindah ? (
            <div className="space-y-4">
              {BUKTI_PINDAH.map((bukti, nomor) => {
                const isi = photos.filter((p) => p.kategori === bukti.id);
                return (
                  <section
                    key={bukti.id}
                    className="rounded-xl border border-zinc-200 p-3"
                  >
                    <div className="mb-2 flex items-start justify-between gap-2">
                      <p className="text-sm font-semibold text-zinc-800">
                        {nomor + 1}. {bukti.label}
                      </p>
                      <span
                        className={cx(
                          "shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold",
                          isi.length
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-zinc-100 text-zinc-600",
                        )}
                      >
                        {isi.length ? `${isi.length} foto` : "Belum ada"}
                      </span>
                    </div>
                    <TombolFoto
                      disabled={busy}
                      onKamera={() => pilihFoto(cameraRef, bukti.id)}
                      onGaleri={() => pilihFoto(galleryRef, bukti.id)}
                    />
                    {isi.length > 0 && (
                      <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                        {isi.map((photo, index) => (
                          <PhotoTile
                            key={photo.id}
                            photo={photo}
                            nomor={index + 1}
                            disabled={saving}
                            onRemove={removePhoto}
                            onLeft={
                              index > 0
                                ? () => tukarFoto(photo.id, isi[index - 1].id)
                                : null
                            }
                            onRight={
                              index < isi.length - 1
                                ? () => tukarFoto(photo.id, isi[index + 1].id)
                                : null
                            }
                          />
                        ))}
                      </ul>
                    )}
                  </section>
                );
              })}
            </div>
          ) : (
            <TombolFoto
              disabled={busy}
              onKamera={() => pilihFoto(cameraRef, null)}
              onGaleri={() => pilihFoto(galleryRef, null)}
            />
          )}
          <input
            ref={cameraRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => {
              addFiles(e.target.files);
              e.target.value = "";
            }}
          />
          <input
            ref={galleryRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => {
              addFiles(e.target.files);
              e.target.value = "";
            }}
          />

          {compressing > 0 && (
            <p className="mt-3 flex items-center gap-2 text-xs text-zinc-500">
              <Loader2 size={14} className="animate-spin" />
              Mengompres {compressing} foto...
            </p>
          )}

          {pindah ? null : photos.length === 0 && compressing === 0 ? (
            <div className="mt-3 flex flex-col items-center rounded-xl border border-dashed border-zinc-300 bg-zinc-50 px-4 py-8 text-center">
              <ImageIcon size={28} className="text-zinc-400" />
              <p className="mt-2 text-sm font-medium text-zinc-600">
                Belum ada foto
              </p>
            </div>
          ) : (
            <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {photos.map((photo, index) => (
                <PhotoTile
                  key={photo.id}
                  photo={photo}
                  nomor={index + 1}
                  disabled={saving}
                  onRemove={removePhoto}
                  onLeft={index > 0 ? () => movePhoto(photo.id, -1) : null}
                  onRight={
                    index < photos.length - 1
                      ? () => movePhoto(photo.id, 1)
                      : null
                  }
                />
              ))}
            </ul>
          )}
        </div>
        )}
      </div>
    </ModalShell>
  );
}

function ConfirmDelete({ item, deleting, onCancel, onConfirm }) {
  return (
    <ModalShell
      busy={deleting}
      title="Hapus draft?"
      subtitle={titleCase(item.nama_debitur)}
      onClose={onCancel}
      footer={
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={deleting}
            className="min-h-11 rounded-xl border border-zinc-300 bg-white px-4 py-2.5 text-sm font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-50"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={deleting}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60"
          >
            {deleting ? (
              <Loader2 size={16} className="animate-spin" />
            ) : (
              <Trash2 size={16} />
            )}
            Hapus
          </button>
        </div>
      }
    >
      <p className="text-sm leading-relaxed text-zinc-600">
        Draft <strong>{namaDraft(item)}</strong> akan dihapus permanen. Data
        debitur di Agunan Lunas tidak ikut terhapus, dan draft dapat dibuat
        ulang{isPindah(item) ? " dari Agunan Lunas" : " dari halaman BAST"}. (Data di Agunan Lunas baru terhapus saat bukti
        penyerahan berhasil disimpan.)
      </p>
    </ModalShell>
  );
}

/* ------------------------------------------------------------
 * Halaman
 * ---------------------------------------------------------- */
export default function DraftPenyerahanAgunanLunasPage() {
  const { activeUnit } = useUnit();
  const unitCode = activeUnit?.value || "";

  const [unitId, setUnitId] = useState(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [detail, setDetail] = useState(null);
  const [processing, setProcessing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [toast, setToast] = useState(null);
  const toastTimer = useRef(null);
  const requestRef = useRef(0);

  const showToast = useCallback((message, type = "success") => {
    window.clearTimeout(toastTimer.current);
    setToast({ message, type, id: Date.now() });
    toastTimer.current = window.setTimeout(
      () => setToast(null),
      type === "error" ? 6500 : 3800,
    );
  }, []);
  const notifyErr = useCallback(
    (message) => showToast(message, "error"),
    [showToast],
  );
  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  // Debounce pencarian
  useEffect(() => {
    const t = window.setTimeout(() => setQuery(search.trim()), 250);
    return () => window.clearTimeout(t);
  }, [search]);

  // Hak akses dan unit
  useEffect(() => {
    let alive = true;
    supabase.rpc("is_active_admin").then(({ data, error: err }) => {
      if (alive) setIsAdmin(!err && data === true);
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    let alive = true;
    setUnitId(null);
    supabase
      .from("unit")
      .select("id")
      .eq("kode_unit", unitCode)
      .maybeSingle()
      .then(({ data, error: err }) => {
        if (!alive) return;
        if (err || !data) {
          setError("Unit kerja tidak ditemukan.");
          setLoading(false);
          return;
        }
        setUnitId(data.id);
      });
    return () => {
      alive = false;
    };
  }, [unitCode]);

  const fetchPage = useCallback(
    async (from) => {
      let q = supabase
        .from("draft_penyerahan_agunan_lunas")
        .select(
          DRAFT_COLUMNS,
          { count: "exact" },
        )
        .eq("unit_id", unitId)
        .order("created_at", { ascending: false })
        .range(from, from + PAGE_SIZE - 1);
      if (query) {
        const safe = query.replace(/[%,()*\\]/g, " ").trim();
        if (safe)
          q = q.or(
            `nama_debitur.ilike.%${safe}%,nomor_bast.ilike.%${safe}%,nomor_rekening_pinjaman.ilike.%${safe}%,nomor_pk.ilike.%${safe}%`,
          );
      }
      const { data, error: err, count } = await q;
      if (err) throw err;
      return { rows: data || [], count: count ?? 0 };
    },
    [unitId, query],
  );

  const load = useCallback(async () => {
    if (!unitId) return;
    const ticket = ++requestRef.current;
    setLoading(true);
    setError("");
    try {
      const { rows, count } = await fetchPage(0);
      if (ticket !== requestRef.current) return;
      setItems(rows);
      setTotal(count);
    } catch (err) {
      if (ticket !== requestRef.current) return;
      setItems([]);
      setTotal(0);
      setError(friendlyError(err, "Draft gagal dimuat."));
    } finally {
      if (ticket === requestRef.current) setLoading(false);
    }
  }, [unitId, fetchPage]);

  useEffect(() => {
    load();
  }, [load]);

  // Datang dari tombol "Pindahkan ke Pinjaman Lain": langsung buka unggah foto
  useEffect(() => {
    if (!unitId || !isAdmin) return;
    const url = new URL(window.location.href);
    const id = url.searchParams.get("proses");
    if (!id) return;
    url.searchParams.delete("proses");
    window.history.replaceState(window.history.state, "", url);
    supabase
      .from("draft_penyerahan_agunan_lunas")
      .select(DRAFT_COLUMNS)
      .eq("id", id)
      .eq("unit_id", unitId)
      .maybeSingle()
      .then(({ data, error: err }) => {
        if (err || !data)
          notifyErr("Draft tidak ditemukan. Pilih dari daftar di bawah.");
        else setProcessing(data);
      });
  }, [unitId, isAdmin, notifyErr]);

  async function loadMore() {
    if (loadingMore) return;
    setLoadingMore(true);
    try {
      const { rows, count } = await fetchPage(items.length);
      setItems((current) => {
        const seen = new Set(current.map((i) => i.id));
        return [...current, ...rows.filter((r) => !seen.has(r.id))];
      });
      setTotal(count);
    } catch (err) {
      notifyErr(friendlyError(err, "Draft berikutnya gagal dimuat."));
    } finally {
      setLoadingMore(false);
    }
  }

  const handleDetail = useCallback((item) => setDetail(item), []);
  const handleProcess = useCallback(
    (item, menyusul = false) => setProcessing({ item, menyusul }),
    [],
  );
  const handleDelete = useCallback((item) => setDeleting(item), []);

  function handleDone(item, result, size) {
    setProcessing(null);
    setItems((current) => current.filter((i) => i.id !== item.id));
    setTotal((n) => Math.max(0, n - 1));
    const nomor = result?.nomor_urut_surat
      ? ` (surat ${result.nomor_urut_surat}/${result.tahun_surat})`
      : "";
    if (result?.bukti_menyusul) {
      showToast(
        `${titleCase(item.nama_debitur)} diproses${nomor}. Bukti belum diunggah — unggah nanti di Serah Terima Agunan Lunas.`,
      );
      return;
    }
    showToast(
      `Bukti ${isPindah(item) ? "pindah pinjaman" : "penyerahan"} ${titleCase(item.nama_debitur)} tersimpan${nomor}, PDF ${formatBytes(size)}. Data pindah ke Penyerahan Agunan Lunas${result?.agunan_lunas_dihapus ? " dan dihapus dari Agunan Lunas" : ""}.`,
    );
  }

  async function confirmDelete() {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      const { data, error: err } = await supabase
        .from("draft_penyerahan_agunan_lunas")
        .delete()
        .eq("id", deleting.id)
        .select("id");
      if (err) throw err;
      if (!data?.length)
        throw new Error(
          "Draft tidak ditemukan atau Anda tidak punya izin menghapus.",
        );
      setItems((current) => current.filter((i) => i.id !== deleting.id));
      setTotal((n) => Math.max(0, n - 1));
      showToast(`Draft ${titleCase(deleting.nama_debitur)} dihapus.`);
      setDeleting(null);
    } catch (err) {
      notifyErr(friendlyError(err, "Draft gagal dihapus."));
    } finally {
      setDeleteBusy(false);
    }
  }

  return (
    <main className="w-full min-w-0 text-zinc-900">
      <div className="mx-auto max-w-5xl space-y-5">
        <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
              <FolderOpen size={22} />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight sm:text-2xl">
                Draft Penyerahan Agunan
              </h1>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href={SERAH_TERIMA_PATH}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm font-semibold text-zinc-700 hover:bg-zinc-50"
            >
              <ArrowLeft size={16} />
              Penyerahan
            </Link>
            {isAdmin && (
              <Link
                href={BAST_PAGE_PATH}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-blue-700 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-800"
              >
                <FileText size={16} />
                Buat BAST
              </Link>
            )}
          </div>
        </header>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-sm">
            <Search
              size={17}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400"
            />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama, nomor BAST, atau rekening..."
              className="min-h-11 w-full rounded-xl border border-zinc-300 bg-white py-2.5 pl-10 pr-9 text-sm outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-500/10"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label="Hapus pencarian"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-zinc-400 hover:bg-zinc-100"
              >
                <X size={15} />
              </button>
            )}
          </div>
          <p className="text-xs text-zinc-500">
            Unit <strong>{unitCode}</strong> • {total} draft
          </p>
        </div>

        {loading ? (
          <div className="space-y-3">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="h-36 animate-pulse rounded-2xl border border-zinc-200 bg-white"
              />
            ))}
          </div>
        ) : error ? (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-700">
            <p className="font-semibold">Draft tidak dapat dimuat</p>
            <p className="mt-1">{error}</p>
            <button
              type="button"
              onClick={load}
              className="mt-3 rounded-lg bg-red-600 px-3 py-2 text-xs font-semibold text-white hover:bg-red-700"
            >
              Coba lagi
            </button>
          </div>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center rounded-2xl border border-dashed border-zinc-300 bg-white px-4 py-14 text-center">
            <FolderOpen size={34} className="text-zinc-300" />
            <p className="mt-3 text-sm font-semibold text-zinc-700">
              {query ? "Draft tidak ditemukan" : "Belum ada draft"}
            </p>
            <p className="mt-1 max-w-sm text-xs text-zinc-500">
              {query
                ? "Coba kata kunci lain."
                : "Isi BAST di halaman BAST Agunan Lunas lalu tekan Simpan ke Draft."}
            </p>
          </div>
        ) : (
          <>
            <div className="space-y-3">
              {items.map((item) => (
                <DraftCard
                  key={item.id}
                  item={item}
                  isAdmin={isAdmin}
                  onDetail={handleDetail}
                  onProcess={handleProcess}
                  onDelete={handleDelete}
                />
              ))}
            </div>
            {items.length < total && (
              <div className="flex justify-center pt-1">
                <button
                  type="button"
                  onClick={loadMore}
                  disabled={loadingMore}
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-zinc-300 bg-white px-5 py-2.5 text-sm font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-60"
                >
                  {loadingMore && (
                    <Loader2 size={15} className="animate-spin" />
                  )}
                  Tampilkan lagi ({total - items.length})
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {detail && <DetailModal item={detail} onClose={() => setDetail(null)} />}
      {processing && unitId && (
        <ProcessModal
          item={processing.item}
          menyusul={processing.menyusul}
          unitId={unitId}
          onClose={() => setProcessing(null)}
          onDone={handleDone}
          notifyErr={notifyErr}
        />
      )}
      {deleting && (
        <ConfirmDelete
          item={deleting}
          deleting={deleteBusy}
          onCancel={() => setDeleting(null)}
          onConfirm={confirmDelete}
        />
      )}
      <Toast toast={toast} onClose={() => setToast(null)} />
    </main>
  );
}
