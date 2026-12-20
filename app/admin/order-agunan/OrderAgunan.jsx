"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Upload,
  Tag,
  TriangleAlert,
  Plus,
  Search,
  Lock,
  Unlock,
  CheckCircle2,
  FileSpreadsheet,
  UserCheck,
  Shield,
  X,
  Check,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  FileText,
  Download,
  ImagePlus,
  Send,
  RotateCcw,
  Pencil,
  Camera,
  Eye,
  Trash2,
  RefreshCw,
  Loader2,
} from "lucide-react";

import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { ambilIdentitas } from "@/lib/identitas";
import { useUnit } from "@/components/UnitContext";
import { useCariUrl } from "@/lib/cari-url";
import { LapisKembali } from "@/lib/kembali";
import IsiNomor, { IsianNomor, keKolomNomor, nomorLengkap } from "./IsiNomor";

// pustaka Excel baru dimuat saat ekspor/impor dipakai
let XLSX;
async function muatXlsx() {
  XLSX ??= await import("xlsx");
}

const PAGE_SIZE = 20;

const JKK_TABS = ["JKK 1", "JKK 2"];

const normalizeText = (value) =>
  String(value ?? "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();

const normalizeKey = (value) => normalizeText(value).toUpperCase();

const normalizeUnitCode = (value) =>
  String(value ?? "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "");

const detectJkkCategory = (value) => {
  const text = normalizeText(value)
    .replace(/[._-]+/g, " ")
    .replace(/\s+/g, " ");

  const jkk1 =
    /\bkuamang kuning\s*(1|i)\b/.test(text) ||
    /\bjkk\s*1\b/.test(text) ||
    /\b11081a\b/.test(text);

  const jkk2 =
    /\bkuamang kuning\s*(2|ii)\b/.test(text) ||
    /\bjkk\s*2\b/.test(text) ||
    /\b11081b\b/.test(text);

  if (jkk1 === jkk2) return null;

  return jkk1 ? "JKK 1" : "JKK 2";
};

const resolveJkkFromUnitRow = (unitRow) => {
  const code = normalizeUnitCode(unitRow?.kode_unit);
  const nama = normalizeText(unitRow?.nama_unit);

  if (["11081A", "JKK1", "JKK_1"].includes(code)) return "JKK 1";
  if (["11081B", "JKK2", "JKK_2"].includes(code)) return "JKK 2";

  return detectJkkCategory(nama) || detectJkkCategory(code);
};

const formatDate = (value) => {
  if (!value) return "-";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "-";

  return date.toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const mapRow = (row, unitName = "") => ({
  id: row.id,
  noUrut: row.no_urut,
  sumber: row.sumber || "-",
  unitId: row.unit_id,
  jkk: unitName,
  debitur: row.debitur || "",
  rekeningPinjaman: row.rekening_pinjaman || "",
  label: row.label || "-",
  statusDokumen: row.status_dokumen || "-",
  agunanUtama: row.agunan_utama || "-",
  moralObligation: row.moral_obligation || "-",
  mbu: row.mbu || "-",
  status: row.status || "AVAILABLE",
  lockedByUserId: row.locked_by_user_id || null,
  lockedByPegawaiId: row.locked_by_pegawai_id || null,
  lockedByName: row.locked_by_name || null,
  lockedByRole: row.locked_by_role || null,
  lockedAt: row.locked_at || null,
  nomorFolder: row.nomor_folder || "",
  nomorRak: row.nomor_rak || "",
  belumBernomor: ["", "-"].includes(String(row.label ?? "").trim()),
  belumLengkap: row.kelengkapan === "BELUM_LENGKAP",
  dariMigrasi: Boolean(row.preview_id),
  tanggalMigrasi: row.tanggal_migrasi || "",
  // order dari MKS (portal MKS): alasan, catatan, foto SS BDS
  ...(() => {
    const o = Array.isArray(row.siatomic_order) ? row.siatomic_order[0] : row.siatomic_order;
    const aktif = o && row.status === "LOCKED" && (!row.locked_by_user_id || o.dibuat_oleh === row.locked_by_user_id);
    return {
      orderKeterangan: aktif ? o.keterangan || "" : "",
      orderCatatan: aktif ? o.catatan || "" : "",
      orderOleh: aktif ? o.dibuat_oleh_nama || "" : "",
      orderBukti: row.status === "LOCKED" ? row.siatomic_order_bukti || [] : [],
    };
  })(),
});

/** Keterangan status: data hasil migrasi sudah tersimpan di CO. */
const teksTersedia = (item) =>
  item.belumBernomor ? "Belum bisa diorder" : item.tanggalMigrasi ? "Di CO, bisa diorder" : "Tersedia";

function TandaBelumLengkap({ item }) {
  if (!item.belumLengkap) return null;
  return (
    <Link
      href={`/admin/daftar-migrasi-legal?${new URLSearchParams({ cari: item.rekeningPinjaman })}`}
      title="Lihat agunan yang belum dimigrasi"
      className="mt-1 inline-flex items-center gap-1 rounded-md bg-amber-100 px-2 py-1 text-[11px] font-semibold text-amber-900 hover:bg-amber-200"
    >
      <TriangleAlert className="h-3 w-3 shrink-0" /> Belum lengkap
    </Link>
  );
}

/* ============================================================
 * SURAT PENGAMBILAN AGUNAN — konstanta & helper
 * ============================================================ */

const UNIT_LABELS = {
  "JKK 1": "Kuamang Kuning 1",
  "JKK 2": "Kuamang Kuning 2",
};

const KETERANGAN_OPTIONS = [
  "TOP UP",
  "LUNAS",
  "MIGRASI ULANG",
  "PENDINGAN NOTARIS SELESAI",
  "MIGRASI ULANG SAPU BERSIH",
];

// {NO} dan {TAHUN} diganti otomatis. Template boleh diubah lewat form.
const DEFAULT_NOMOR_TEMPLATE = "NRF.R02.JBI.Um.JKK/ {NO} /{TAHUN}";

const BULAN_ID = [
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

const todayISO = () => {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
};

// "2026-10-20" -> "20 Oktober 2026"
const formatTanggalSurat = (iso) => {
  const [y, m, d] = String(iso || "")
    .split("-")
    .map(Number);
  if (!y || !m || !d) return "";
  return `${d} ${BULAN_ID[m - 1]} ${y}`;
};

// "2026-10-20" -> "20102026" (untuk nama file)
const formatTanggalFile = (iso) => {
  const [y, m, d] = String(iso || "").split("-");
  if (!y || !m || !d) return "";
  return `${d}${m}${y}`;
};

const buildNomorSurat = (template, nomorUrut, iso) => {
  const year =
    String(iso || "").split("-")[0] || String(new Date().getFullYear());
  const no = String(nomorUrut ?? "").trim() || "....";
  return String(template || DEFAULT_NOMOR_TEMPLATE)
    .replace(/\{NO\}/gi, no)
    .replace(/\{TAHUN\}/gi, year);
};

// "SHM NO 1 AN A; SHM NO 2 AN B" / baris baru -> ["SHM NO 1 AN A", "SHM NO 2 AN B"]
const parseAgunanLines = (value) => {
  const text = String(value ?? "").trim();
  if (!text || text === "-") return [];

  return text
    .split(/\r?\n|;|\|/)
    .map((line) => line.replace(/^\s*[-•*]\s*/, "").trim())
    .filter(Boolean);
};

const sanitizePdfText = (value) =>
  String(value ?? "")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^\x20-\x7E]/g, "")
    .trim();

const downloadBlob = (blob, filename) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
};

const wait = (ms) => new Promise((resolve) => window.setTimeout(resolve, ms));

const formatFileSize = (bytes) => {
  if (!bytes && bytes !== 0) return "";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

// Baca lebar/tinggi PNG dari header (supaya logo tidak gepeng di Word).
const readPngSize = (bytes) => {
  try {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    return { width: view.getUint32(16), height: view.getUint32(20) };
  } catch {
    return { width: 150, height: 48 };
  }
};

const fetchLogoBytes = async () => {
  try {
    const res = await fetch("/mandiri-logo.png");
    if (!res.ok) return null;
    return new Uint8Array(await res.arrayBuffer());
  } catch {
    return null;
  }
};

// Batas ukuran per gambar bukti paid off (maks. 2 MB, dibuat sedikit di bawahnya).
const MAX_IMAGE_BYTES = 1.9 * 1024 * 1024;

const canvasToJpegBlob = (canvas, quality) =>
  new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob ? resolve(blob) : reject(new Error("Gagal memproses gambar.")),
      "image/jpeg",
      quality,
    ),
  );

const loadImageFromFile = (file) =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("File bukan gambar yang valid."));
    };
    img.src = url;
  });

// Gambar apa pun (png/jpg/webp/dll) -> JPEG. Dikompres bertahap (kualitas dan
// dimensi turun sedikit demi sedikit) sampai <= 2 MB, tetap tajam untuk dibaca.
const imageFileToJpeg = async (file) => {
  const img = await loadImageFromFile(file);

  const attempts = [
    [2200, 0.9],
    [2000, 0.85],
    [1800, 0.8],
    [1600, 0.75],
    [1400, 0.7],
    [1200, 0.65],
    [1000, 0.6],
  ];

  let last = null;

  for (const [maxSide, quality] of attempts) {
    const scale = Math.min(
      1,
      maxSide / Math.max(img.naturalWidth, img.naturalHeight),
    );
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const blob = await canvasToJpegBlob(canvas, quality);
    last = { blob, width, height };

    if (blob.size <= MAX_IMAGE_BYTES) break;
  }

  return last;
};

// Gabungkan beberapa file menjadi satu ZIP. files = [{ name, blob }]
const buildZipBlob = async (files) => {
  const JSZip = (await import("jszip")).default;
  const zip = new JSZip();
  for (const file of files) {
    zip.file(file.name, await file.blob.arrayBuffer());
  }
  return zip.generateAsync({ type: "blob", compression: "DEFLATE" });
};

/* ------------------------------------------------------------
 * Excel: template, ekspor, dan pembacaan kolom saat import
 * ---------------------------------------------------------- */
const IMPORT_FIELDS = [
  "debitur",
  "rekening",
  "label",
  "status",
  "agunan",
  "moral",
  "mbu",
];

// Posisi kolom pada file SIATOMIC asli (A, B, C, D, U, X, AC)
const LEGACY_COLUMNS = {
  debitur: 0,
  rekening: 1,
  label: 2,
  status: 3,
  agunan: 20,
  moral: 23,
  mbu: 28,
};

const HEADER_ALIASES = {
  debitur: ["debitur", "namadebitur", "nama"],
  rekening: ["rekeningpinjaman", "rekening", "norekening", "nomorrekening"],
  label: ["label"],
  status: ["statusdokumen", "status"],
  agunan: ["agunanutama", "agunan", "jenisagunan"],
  moral: ["moralobligation", "moral"],
  mbu: ["mbu", "unit"],
};

const normalizeHeader = (value) =>
  String(value ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

// Template baru dibaca lewat nama header; file SIATOMIC lama lewat posisi kolom.
const resolveImportColumns = (headerRow = []) => {
  const named = {};

  headerRow.forEach((value, index) => {
    const key = normalizeHeader(value);
    if (!key) return;

    for (const field of IMPORT_FIELDS) {
      if (named[field] === undefined && HEADER_ALIASES[field].includes(key)) {
        named[field] = index;
      }
    }
  });

  const hasNamedHeader =
    named.debitur !== undefined && named.rekening !== undefined;
  const isWide = headerRow.length > 28;

  if (!hasNamedHeader) return { ...LEGACY_COLUMNS, hasHeader: false };

  const result = { hasHeader: true };
  IMPORT_FIELDS.forEach((field) => {
    result[field] =
      named[field] !== undefined
        ? named[field]
        : isWide
          ? LEGACY_COLUMNS[field]
          : -1;
  });
  return result;
};

const EXPORT_HEADERS = [
  "No",
  "Debitur",
  "Rekening Pinjaman",
  "Label",
  "Status Dokumen",
  "Agunan Utama",
  "Moral Obligation",
  "MBU",
  "Status Order",
  "Dikunci Oleh",
  "Waktu Dikunci",
  "Sumber",
];

const EXPORT_WIDTHS = [6, 30, 20, 10, 18, 50, 22, 28, 14, 24, 20, 16];

const TEMPLATE_HEADERS = [
  "Debitur",
  "Rekening Pinjaman",
  "Label",
  "Status Dokumen",
  "Agunan Utama",
  "Moral Obligation",
  "MBU",
];

/* ------------------------------------------------------------
 * DOCX — mengikuti template AGUNAN_CO_BUNGO
 * `lib` = hasil `await import("docx")`
 * ---------------------------------------------------------- */
const buildLetterDoc = (lib, data) => {
  const {
    Document,
    Paragraph,
    TextRun,
    Table,
    TableRow,
    TableCell,
    WidthType,
    AlignmentType,
    BorderStyle,
    VerticalAlign,
    ShadingType,
    ImageRun,
    Tab,
    TabStopType,
    TableLayoutType,
  } = lib;

  const { nomor, tanggalText, rows, unitLabel, penyelia, logoBytes } = data;

  const FONT = "Arial Narrow";
  const SIZE = 22; // 11pt
  const CONTENT_WIDTH = 9638;

  const run = (text, options = {}) =>
    new TextRun({ text, font: FONT, size: SIZE, ...options });

  const para = (children, options = {}) =>
    new Paragraph({
      children: Array.isArray(children) ? children : [run(children)],
      spacing: { before: 0, after: 0, line: 252 },
      ...options,
    });

  const blank = (count = 1) =>
    Array.from({ length: count }, () => para([run("")]));

  const none = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
  const noBorders = {
    top: none,
    bottom: none,
    left: none,
    right: none,
    insideHorizontal: none,
    insideVertical: none,
  };

  const labelLine = (label, value) =>
    para(
      [
        new TextRun({
          children: [label, new Tab(), ": ", value],
          font: FONT,
          size: SIZE,
        }),
      ],
      { tabStops: [{ type: TabStopType.LEFT, position: 1300 }] },
    );

  /* ---------- Kop: nomor/tanggal (kiri) + logo & alamat (kanan) ---------- */
  const rightChildren = [];

  if (logoBytes) {
    const size = readPngSize(logoBytes);
    const width = 118;
    const height = Math.round((width * size.height) / size.width);

    rightChildren.push(
      new Paragraph({
        alignment: AlignmentType.RIGHT,
        spacing: { after: 60 },
        children: [
          new ImageRun({
            type: "png",
            data: logoBytes,
            transformation: { width, height },
          }),
        ],
      }),
    );
  }

  [
    "PT BANK MANDIRI (Persero) Tbk.",
    "Kantor Cabang Mikro / Mandiri Mitra Usaha",
    "Jambi Kuamang Kuning",
    "Jl. Batanghari RT.06/02",
    "Ds. Purwasari Kec. Pelepat Ilir",
    "Bungo - Jambi",
    "Telp.: 07477326156 / Fax.: 07477326157",
  ].forEach((line) =>
    rightChildren.push(
      new Paragraph({
        alignment: AlignmentType.RIGHT,
        spacing: { after: 0, line: 200 },
        children: [run(line, { bold: true, size: 13 })],
      }),
    ),
  );

  const headerTable = new Table({
    width: { size: CONTENT_WIDTH, type: WidthType.DXA },
    columnWidths: [5000, 4638],
    layout: TableLayoutType.FIXED,
    borders: noBorders,
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 5000, type: WidthType.DXA },
            borders: noBorders,
            children: [
              labelLine("Nomor", nomor),
              labelLine("Tanggal", tanggalText),
              labelLine("Lampiran", "-"),
            ],
          }),
          new TableCell({
            width: { size: 4638, type: WidthType.DXA },
            borders: noBorders,
            children: rightChildren,
          }),
        ],
      }),
    ],
  });

  /* ---------- Tabel utama ---------- */
  const COLS = [500, 800, 1900, 1900, 2900, 1638];

  const cell = (children, index, options = {}) =>
    new TableCell({
      width: { size: COLS[index], type: WidthType.DXA },
      verticalAlign: VerticalAlign.CENTER,
      margins: { top: 50, bottom: 50, left: 80, right: 80 },
      shading: options.shade
        ? { type: ShadingType.CLEAR, fill: options.shade, color: "auto" }
        : undefined,
      children,
    });

  const center = (text, options = {}) =>
    para([run(text, options)], { alignment: AlignmentType.CENTER });

  const headerLabels = [
    "NO",
    ["NO", "URUT"],
    "NAMA DEBITUR",
    "NO REKENING",
    "JENIS AGUNAN *)",
    "KETERANGAN **)",
  ];

  const headerRow = new TableRow({
    tableHeader: true,
    cantSplit: true,
    children: headerLabels.map((label, index) =>
      cell(
        Array.isArray(label)
          ? label.map((line) => center(line, { bold: true }))
          : [center(label, { bold: true })],
        index,
        { shade: "D9D9D9" },
      ),
    ),
  });

  const bodyRows = rows.map(
    (row, index) =>
      new TableRow({
        cantSplit: true,
        children: [
          cell([center(String(index + 1))], 0),
          cell([center(String(row.noUrut ?? ""))], 1),
          cell([para([run(String(row.debitur ?? ""))])], 2),
          cell([para([run(String(row.rekening ?? ""))])], 3),
          cell(
            row.agunanLines.length
              ? row.agunanLines.map(
                  (line) =>
                    new Paragraph({
                      spacing: { after: 0, line: 252 },
                      tabStops: [{ type: TabStopType.LEFT, position: 284 }],
                      indent: { left: 284, hanging: 284 },
                      children: [
                        new TextRun({
                          children: ["-", new Tab(), line],
                          font: FONT,
                          size: SIZE,
                        }),
                      ],
                    }),
                )
              : [para([run("")])],
            4,
          ),
          cell([center(String(row.keterangan || "").toUpperCase())], 5),
        ],
      }),
  );

  const mainTable = new Table({
    width: { size: CONTENT_WIDTH, type: WidthType.DXA },
    columnWidths: COLS,
    layout: TableLayoutType.FIXED,
    rows: [headerRow, ...bodyRows],
  });

  /* ---------- Isi surat ---------- */
  const children = [
    headerTable,
    ...blank(1),
    para("Kepada,"),
    para("PT.Bank Mandiri (Persero) Tbk"),
    para("Micro Business Cluster Jambi Bungo"),
    para("Jln Sudirman No.58"),
    para("Muara Bungo"),
    ...blank(1),
    para(
      [
        new TextRun({
          children: [
            "Perihal",
            new Tab(),
            ": Pengambilan Agunan Kredit Mikro CO Muara Bungo.",
          ],
          font: FONT,
          size: SIZE,
        }),
      ],
      { tabStops: [{ type: TabStopType.LEFT, position: 800 }] },
    ),
    ...blank(1),
    para(
      "Menunjuk perihal tersebut diatas, dengan ini mohon bantuannya untuk menyerahkan agunan kredit mikro Branch Kuamang Kuning kepada kami, selanjutnya agunan dimaksud akan kami tindak lanjuti sebagaimana mestinya, dengan rician sebagai berikut :",
      { alignment: AlignmentType.JUSTIFIED },
    ),
    para([run("")], { spacing: { after: 60 } }),
    mainTable,
    ...blank(2),
    para(
      "Demikian permohonan kami atas bantuan dan kerjasamanya kami ucapkan terima kasih.",
    ),
    ...blank(1),
    para("PT.Bank Mandiri (Persero) Tbk"),
    para("KCP Jambi Kuamang Kuning"),
    ...blank(4),
    para([run(penyelia || "", { underline: {} })]),
    para(`Penyelia Unit ${unitLabel}`),
    ...blank(1),
    para("Keterangan :"),
    para(
      "*)  Jenis agunan cukup diisi SHM No,BPKB No.SK, an.dll tanpa alamat.",
    ),
    para(
      "**) Kolom keterangan diisi posisi agunan (Bundel,MAP,No.BAST, & No.Urut atau abjat)",
    ),
  ];

  return new Document({
    creator: "Order Agunan",
    title: "Pengambilan Agunan Kredit Mikro CO Muara Bungo",
    styles: { default: { document: { run: { font: FONT, size: SIZE } } } },
    sections: [
      {
        properties: {
          page: {
            size: { width: 11906, height: 16838 },
            margin: { top: 850, bottom: 850, left: 1417, right: 851 },
          },
        },
        children,
      },
    ],
  });
};

/* ------------------------------------------------------------
 * PDF paid off — 1 halaman per gambar, nama debitur di atas gambar
 * `lib` = hasil `await import("pdf-lib")`
 * entries = [{ name, images: [{ blob, width, height }] }]
 * ---------------------------------------------------------- */
const buildPaidOffPdf = async (lib, entries) => {
  const { PDFDocument, StandardFonts, rgb } = lib;

  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.HelveticaBold);

  const PAGE_W = 595.28;
  const PAGE_H = 841.89;
  const MARGIN = 36;
  const TITLE_AREA = 34;
  const availW = PAGE_W - MARGIN * 2;
  const availH = PAGE_H - MARGIN * 2 - TITLE_AREA;

  for (const entry of entries) {
    const baseName = sanitizePdfText(entry.name).toUpperCase() || "-";

    for (let i = 0; i < entry.images.length; i++) {
      const image = entry.images[i];
      const page = pdf.addPage([PAGE_W, PAGE_H]);

      const title =
        entry.images.length > 1
          ? `${baseName} (${i + 1}/${entry.images.length})`
          : baseName;

      let titleSize = 14;
      while (
        titleSize > 8 &&
        font.widthOfTextAtSize(title, titleSize) > availW
      ) {
        titleSize -= 0.5;
      }

      page.drawText(title, {
        x: MARGIN,
        y: PAGE_H - MARGIN - titleSize,
        size: titleSize,
        font,
        color: rgb(0, 0, 0),
      });

      const embedded = await pdf.embedJpg(await image.blob.arrayBuffer());
      const scale = Math.min(availW / image.width, availH / image.height);
      const w = image.width * scale;
      const h = image.height * scale;
      const x = MARGIN + (availW - w) / 2;
      const y = PAGE_H - MARGIN - TITLE_AREA - h;

      page.drawImage(embedded, { x, y, width: w, height: h });
      page.drawRectangle({
        x,
        y,
        width: w,
        height: h,
        borderColor: rgb(0.75, 0.75, 0.75),
        borderWidth: 0.5,
      });
    }
  }

  return new Blob([await pdf.save()], { type: "application/pdf" });
};

/* ============================================================
 * MODAL PREVIEW (gambar / PDF) — tanpa membuka tab baru
 * ============================================================ */
function PreviewModal({ preview, onClose, onDownload }) {
  useEffect(() => {
    if (!preview) return undefined;

    const onKey = (event) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [preview, onClose]);

  if (!preview) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end md:items-center justify-center bg-black/70 p-0 md:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <LapisKembali tutup={onClose} />
      <div
        className="bg-white w-full md:max-w-4xl h-[92vh] md:h-[88vh] rounded-t-2xl md:rounded-2xl flex flex-col shadow-2xl overflow-hidden"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2">
          <h3 className="font-bold text-slate-800 text-sm break-words min-w-0">
            {preview.title}
          </h3>
          <div className="flex items-center gap-1.5 shrink-0">
            {onDownload && (
              <button
                type="button"
                onClick={onDownload}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#003d79] hover:bg-[#002b57] text-white text-xs font-bold"
              >
                <Download className="w-3.5 h-3.5" /> Unduh
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup"
              className="p-2 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 bg-slate-200">
          {preview.type === "image" ? (
            <div className="w-full h-full overflow-auto flex items-center justify-center p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={preview.url}
                alt={preview.title}
                className="max-w-full max-h-full object-contain"
              />
            </div>
          ) : (
            <iframe
              src={preview.url}
              title={preview.title}
              className="w-full h-full bg-white"
            />
          )}
        </div>

        {preview.type === "pdf" && (
          <div className="px-4 py-2 border-t border-slate-200 text-[10.5px] text-slate-500">
            Jika PDF tidak tampil penuh di HP, gunakan tombol Unduh.
          </div>
        )}
      </div>
    </div>
  );
}

/* ============================================================
 * PREVIEW SURAT (tampilan seperti Word / A4)
 * ============================================================ */
function LetterPreview({ nomor, tanggalText, rows, unitLabel, penyelia }) {
  const wrapRef = useRef(null);
  const [fitZoom, setFitZoom] = useState(1);
  const [actualSize, setActualSize] = useState(false);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el || typeof ResizeObserver === "undefined") return undefined;

    const update = () => {
      const width = el.clientWidth - 16;
      setFitZoom(Math.min(1, Math.max(0.3, width / 794)));
    };
    update();

    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const zoom = actualSize ? 1 : fitZoom;

  const cellStyle = {
    border: "1px solid #000",
    padding: "3px 5px",
    verticalAlign: "middle",
  };

  return (
    <div className="space-y-1.5">
      <div className="flex justify-end sm:hidden">
        <button
          type="button"
          onClick={() => setActualSize((v) => !v)}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 text-[11px] font-bold text-slate-700 bg-white"
        >
          {actualSize ? "Pas layar" : "Ukuran asli (geser)"}
        </button>
      </div>

      <div
        ref={wrapRef}
        className={`w-full bg-slate-300 rounded-xl p-2 ${
          actualSize ? "overflow-x-auto" : "overflow-hidden"
        }`}
      >
        <div style={{ zoom }}>
          <div
            style={{
              width: 794,
              minHeight: 1123,
              margin: "0 auto",
              background: "#fff",
              color: "#000",
              boxShadow: "0 2px 12px rgba(0,0,0,.25)",
              padding: "57px 57px 57px 94px",
              fontFamily:
                '"Arial Narrow","Liberation Sans Narrow","Nimbus Sans Narrow",Arial,sans-serif',
              fontSize: 14.6,
              lineHeight: 1.25,
              boxSizing: "border-box",
            }}
          >
            {/* Kop */}
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <div>
                <div>
                  <span style={{ display: "inline-block", width: 86 }}>
                    Nomor
                  </span>
                  : {nomor}
                </div>
                <div>
                  <span style={{ display: "inline-block", width: 86 }}>
                    Tanggal
                  </span>
                  : {tanggalText}
                </div>
                <div>
                  <span style={{ display: "inline-block", width: 86 }}>
                    Lampiran
                  </span>
                  : -
                </div>
              </div>

              <div
                style={{ textAlign: "right", fontSize: 8.5, fontWeight: 700 }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/mandiri-logo.png"
                  alt="Bank Mandiri"
                  style={{ width: 118, height: "auto", marginLeft: "auto" }}
                />
                <div>PT BANK MANDIRI (Persero) Tbk.</div>
                <div>Kantor Cabang Mikro / Mandiri Mitra Usaha</div>
                <div>Jambi Kuamang Kuning</div>
                <div>Jl. Batanghari RT.06/02</div>
                <div>Ds. Purwasari Kec. Pelepat Ilir</div>
                <div>Bungo - Jambi</div>
                <div>Telp.: 07477326156 / Fax.: 07477326157</div>
              </div>
            </div>

            <div style={{ marginTop: 18 }}>
              <div>Kepada,</div>
              <div>PT.Bank Mandiri (Persero) Tbk</div>
              <div>Micro Business Cluster Jambi Bungo</div>
              <div>Jln Sudirman No.58</div>
              <div>Muara Bungo</div>
            </div>

            <div style={{ marginTop: 18 }}>
              <span style={{ display: "inline-block", width: 52 }}>
                Perihal
              </span>
              : Pengambilan Agunan Kredit Mikro CO Muara Bungo.
            </div>

            <p style={{ marginTop: 18, textAlign: "justify" }}>
              Menunjuk perihal tersebut diatas, dengan ini mohon bantuannya
              untuk menyerahkan agunan kredit mikro Branch Kuamang Kuning kepada
              kami, selanjutnya agunan dimaksud akan kami tindak lanjuti
              sebagaimana mestinya, dengan rician sebagai berikut :
            </p>

            <table
              style={{
                width: "100%",
                borderCollapse: "collapse",
                tableLayout: "fixed",
                marginTop: 6,
                fontSize: 13,
              }}
            >
              <colgroup>
                <col style={{ width: 30 }} />
                <col style={{ width: 55 }} />
                <col style={{ width: 108 }} />
                <col style={{ width: 108 }} />
                <col />
                <col style={{ width: 105 }} />
              </colgroup>
              <thead>
                <tr style={{ background: "#d9d9d9", fontWeight: 700 }}>
                  <th style={{ ...cellStyle, textAlign: "center" }}>NO</th>
                  <th style={{ ...cellStyle, textAlign: "center" }}>
                    NO
                    <br />
                    URUT
                  </th>
                  <th style={{ ...cellStyle, textAlign: "center" }}>
                    NAMA DEBITUR
                  </th>
                  <th style={{ ...cellStyle, textAlign: "center" }}>
                    NO REKENING
                  </th>
                  <th style={{ ...cellStyle, textAlign: "center" }}>
                    JENIS AGUNAN *)
                  </th>
                  <th style={{ ...cellStyle, textAlign: "center" }}>
                    KETERANGAN **)
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, index) => {
                  const lines = parseAgunanLines(row.agunanText);

                  return (
                    <tr key={row.id}>
                      <td style={{ ...cellStyle, textAlign: "center" }}>
                        {index + 1}
                      </td>
                      <td style={{ ...cellStyle, textAlign: "center" }}>
                        {row.noUrut}
                      </td>
                      <td style={{ ...cellStyle, wordBreak: "break-word" }}>
                        {row.debitur}
                      </td>
                      <td style={cellStyle}>{row.rekening}</td>
                      <td style={cellStyle}>
                        {lines.map((line, i) => (
                          <div key={i} style={{ display: "flex", gap: 8 }}>
                            <span>-</span>
                            <span style={{ wordBreak: "break-word" }}>
                              {line}
                            </span>
                          </div>
                        ))}
                      </td>
                      <td style={{ ...cellStyle, textAlign: "center" }}>
                        {String(row.keterangan || "").toUpperCase() || (
                          <span style={{ color: "#c00" }}>(pilih)</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            <p style={{ marginTop: 28 }}>
              Demikian permohonan kami atas bantuan dan kerjasamanya kami
              ucapkan terima kasih.
            </p>

            <div style={{ marginTop: 18 }}>
              <div>PT.Bank Mandiri (Persero) Tbk</div>
              <div>KCP Jambi Kuamang Kuning</div>
            </div>

            <div style={{ height: 64 }} />

            <div>
              <div style={{ textDecoration: "underline", minHeight: 18 }}>
                {penyelia || (
                  <span style={{ color: "#c00" }}>(nama penyelia unit)</span>
                )}
              </div>
              <div>Penyelia Unit {unitLabel}</div>
            </div>

            <div style={{ marginTop: 18 }}>
              <div>Keterangan :</div>
              <div>
                *) Jenis agunan cukup diisi SHM No,BPKB No.SK, an.dll tanpa
                alamat.
              </div>
              <div>
                **) Kolom keterangan diisi posisi agunan (Bundel,MAP,No.BAST,
                &amp; No.Urut atau abjat)
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============================================================
 * BUILDER: edit agunan -> preview -> submit -> 4 file -> email
 * ============================================================ */
const DEFAULT_EMAIL_TO = "sumara.yanti@bankmandiri.co.id";

function AgunanLetterBuilder({
  items,
  effectiveJkk,
  unitList,
  isAdmin,
  canManage,
  paidOff,
  openPaidOffPicker,
  removePaidOffImage,
  showToast,
  userName,
  onMoved,
}) {
  const [unit, setUnit] = useState(effectiveJkk);
  const [moving, setMoving] = useState(false);
  const [preview, setPreview] = useState(null);

  // bebaskan object URL PDF saat modal ditutup / diganti / komponen dilepas
  useEffect(
    () => () => {
      if (preview?.revoke) URL.revokeObjectURL(preview.url);
    },
    [preview],
  );

  const openPdfPreview = (blob, title, filename) =>
    setPreview({
      type: "pdf",
      url: URL.createObjectURL(blob),
      title,
      revoke: true,
      blob,
      filename,
    });

  const openImagePreview = (img, title) =>
    setPreview({
      type: "image",
      url: img.url,
      title,
      revoke: false,
      blob: img.blob,
      filename: img.name || "bukti.jpg",
    });
  const [nomorTemplate, setNomorTemplate] = useState(DEFAULT_NOMOR_TEMPLATE);
  const [nomorUrut, setNomorUrut] = useState("");
  const [tanggal, setTanggal] = useState(todayISO);
  const [penyelia, setPenyelia] = useState("");
  const [penyeliaOptions, setPenyeliaOptions] = useState([]);
  const [drafts, setDrafts] = useState({});
  const [applyAll, setApplyAll] = useState("");

  const [building, setBuilding] = useState(false);
  const [docxBlob, setDocxBlob] = useState(null);
  const [signedPdf, setSignedPdf] = useState(null);
  const [built, setBuilt] = useState({
    busy: false,
    paidOff: null,
    zip: null,
  });

  const [emailTo, setEmailTo] = useState(DEFAULT_EMAIL_TO);
  const [subjectEdit, setSubjectEdit] = useState(null);
  const [bodyEdit, setBodyEdit] = useState(null);
  const [attach, setAttach] = useState({
    zip: true,
    docx: false,
    signed: false,
    paidOff: false,
  });

  const penyeliaEditedRef = useRef(false);
  const signedInputRef = useRef(null);

  const submitted = Boolean(docxBlob);
  const unitLabel = UNIT_LABELS[unit] || unit;

  useEffect(() => {
    setUnit(effectiveJkk);
  }, [effectiveJkk]);

  /* ---------- Nama Penyelia Unit sesuai unit ---------- */
  useEffect(() => {
    let cancelled = false;
    penyeliaEditedRef.current = false;
    setPenyelia("");
    setPenyeliaOptions([]);

    const unitId = unitList.find((u) => u.nama === unit && !u.isFallback)?.id;
    if (!unitId) return undefined;

    (async () => {
      const names = [];
      const addName = (name) => {
        const clean = String(name || "").trim();
        if (clean && !names.includes(clean)) names.push(clean);
      };

      try {
        // 1) RPC (bisa dipakai MKS). SQL ada di supabase_get_penyelia_unit.sql
        const rpc = await supabase.rpc("get_penyelia_unit", {
          p_unit_id: unitId,
        });
        if (!rpc.error) (rpc.data || []).forEach((row) => addName(row.nama));
      } catch {
        /* lanjut ke cara berikutnya */
      }

      if (!names.length) {
        try {
          // 2) Langsung dari tabel (berhasil untuk Admin): role PENGAWAS di unit tsb.
          const { data: penggunaRows } = await supabase
            .from("pengguna")
            .select("pegawai_id")
            .eq("unit_id", unitId)
            .eq("role", "PENGAWAS")
            .eq("aktif", true);

          const ids = (penggunaRows || [])
            .map((row) => row.pegawai_id)
            .filter(Boolean);

          if (ids.length) {
            const { data } = await supabase
              .from("pegawai")
              .select("nama")
              .in("id", ids);
            (data || []).forEach((row) => addName(row.nama));
          }

          // 3) Jabatan mengandung "Penyelia"
          const { data: byJabatan } = await supabase
            .from("pegawai")
            .select("nama")
            .eq("unit_id", unitId)
            .ilike("jabatan", "%penyelia%");
          (byJabatan || []).forEach((row) => addName(row.nama));
        } catch {
          /* nama bisa diketik manual */
        }
      }

      if (cancelled) return;
      setPenyeliaOptions(names);
      if (names.length && !penyeliaEditedRef.current) setPenyelia(names[0]);
    })();

    return () => {
      cancelled = true;
    };
  }, [unit, unitList]);

  /* ---------- Baris surat: hanya agunan & keterangan yang bisa diubah ---------- */
  const rows = useMemo(
    () =>
      items.map((item) => {
        const d = drafts[item.id] || {};
        // DMS: nomor foldernya saja, tanpa kata "Folder" dan nomor rak
        const noUrut =
          item.nomorFolder || (item.label && item.label !== "-" ? item.label : (item.noUrut ?? ""));

        return {
          id: item.id,
          noUrut: String(noUrut),
          debitur: item.debitur,
          rekening: item.rekeningPinjaman,
          agunanText:
            d.agunanText ?? parseAgunanLines(item.agunanUtama).join("\n"),
          keterangan:
            d.keterangan ??
            (KETERANGAN_OPTIONS.includes(item.orderKeterangan) ? item.orderKeterangan : ""),
          dariMks: Boolean(item.orderKeterangan),
        };
      }),
    [items, drafts],
  );

  const setField = (id, field, value) =>
    setDrafts((prev) => ({ ...prev, [id]: { ...prev[id], [field]: value } }));

  const handleApplyAll = (value) => {
    setApplyAll(value);
    if (!value) return;
    setDrafts((prev) => {
      const next = { ...prev };
      items.forEach((item) => {
        next[item.id] = { ...next[item.id], keterangan: value };
      });
      return next;
    });
  };

  const nomor = buildNomorSurat(nomorTemplate, nomorUrut, tanggal);
  const tanggalText = formatTanggalSurat(tanggal);
  const fileDate = formatTanggalFile(tanggal);

  const fileNames = {
    docx: `AGUNAN_CO_BUNGO_${fileDate}.docx`,
    signed: `AGUNAN_CO_BUNGO_${fileDate}_TTD.pdf`,
    paidOff: `paid_off_${fileDate}.pdf`,
    zip: `ORDER ${unit} ${fileDate}.zip`,
  };

  const paidOffCount = rows.filter((r) => paidOff[r.id]?.length).length;
  const missingPaidOff = rows.filter((r) => !paidOff[r.id]?.length);

  /* ---------- Submit -> Word ---------- */
  const validate = () => {
    if (!items.length) return "Belum ada data terkunci.";
    if (!String(nomorUrut).trim()) return "Isi nomor surat terlebih dahulu.";
    if (!tanggalText) return "Tanggal surat tidak valid.";
    if (!penyelia.trim()) return "Nama Penyelia Unit belum diisi.";

    for (let i = 0; i < rows.length; i++) {
      if (!rows[i].keterangan) {
        return `Baris ${i + 1} (${rows[i].debitur}): pilih keterangan.`;
      }
    }
    return null;
  };

  const handleSubmit = async () => {
    const error = validate();
    if (error) {
      showToast(error, "error");
      return;
    }

    setBuilding(true);
    try {
      const lib = await import("docx");
      const logoBytes = await fetchLogoBytes();

      const doc = buildLetterDoc(lib, {
        nomor,
        tanggalText,
        unitLabel,
        penyelia: penyelia.trim(),
        logoBytes,
        rows: rows.map((r) => ({
          noUrut: r.noUrut,
          debitur: r.debitur.trim(),
          rekening: r.rekening.trim(),
          agunanLines: parseAgunanLines(r.agunanText),
          keterangan: r.keterangan,
        })),
      });

      const blob = await lib.Packer.toBlob(doc);
      setDocxBlob(blob);
      downloadBlob(blob, fileNames.docx);
      showToast(
        "File Word berhasil dibuat. Lanjut upload PDF bertanda tangan.",
      );
    } catch (err) {
      showToast(
        /docx|Cannot find module/i.test(err?.message || "")
          ? "Paket belum terpasang. Jalankan: npm install docx pdf-lib jszip"
          : err?.message || "Gagal membuat file Word.",
        "error",
      );
    } finally {
      setBuilding(false);
    }
  };

  const handleSignedPdf = (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    const isPdf =
      file.type === "application/pdf" || /\.pdf$/i.test(file.name || "");
    if (!isPdf) {
      showToast("File harus berformat PDF.", "error");
      return;
    }
    setSignedPdf(file);
    showToast("PDF bertanda tangan siap.");
  };

  /* ---------- Siapkan PDF paid off + ZIP otomatis ---------- */
  const paidOffSignature = rows
    .map((r) => `${r.id}:${(paidOff[r.id] || []).map((i) => i.uid).join(",")}`)
    .join("|");

  useEffect(() => {
    if (!docxBlob) return undefined;

    let cancelled = false;
    setBuilt((prev) => ({ ...prev, busy: true }));

    (async () => {
      try {
        const entries = rows
          .filter((r) => paidOff[r.id]?.length)
          .map((r) => ({ name: r.debitur, images: paidOff[r.id] }));

        let paidOffBlob = null;
        if (entries.length) {
          const lib = await import("pdf-lib");
          paidOffBlob = await buildPaidOffPdf(lib, entries);
        }

        const zipFiles = [{ name: fileNames.docx, blob: docxBlob }];
        if (signedPdf)
          zipFiles.push({ name: fileNames.signed, blob: signedPdf });
        if (paidOffBlob)
          zipFiles.push({ name: fileNames.paidOff, blob: paidOffBlob });

        const zipBlob = await buildZipBlob(zipFiles);

        if (!cancelled) {
          setBuilt({ busy: false, paidOff: paidOffBlob, zip: zipBlob });
        }
      } catch (err) {
        if (!cancelled) {
          setBuilt({ busy: false, paidOff: null, zip: null });
          showToast(
            /jszip|pdf-lib|Cannot find module/i.test(err?.message || "")
              ? "Paket belum terpasang. Jalankan: npm install docx pdf-lib jszip"
              : err?.message || "Gagal menyiapkan file.",
            "error",
          );
        }
      }
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docxBlob, signedPdf, paidOffSignature, fileDate, unit]);

  const handleMergePaidOff = () => {
    if (!built.paidOff) return;

    if (
      missingPaidOff.length &&
      !window.confirm(
        `${missingPaidOff.length} debitur belum punya bukti paid off:\n${missingPaidOff
          .map((r) => `- ${r.debitur}`)
          .join("\n")}\n\nTetap unduh yang sudah ada?`,
      )
    ) {
      return;
    }
    downloadBlob(built.paidOff, fileNames.paidOff);
  };

  const availableFiles = () => {
    const list = [];
    if (docxBlob)
      list.push({ key: "docx", name: fileNames.docx, blob: docxBlob });
    if (signedPdf)
      list.push({ key: "signed", name: fileNames.signed, blob: signedPdf });
    if (built.paidOff)
      list.push({
        key: "paidOff",
        name: fileNames.paidOff,
        blob: built.paidOff,
      });
    if (built.zip)
      list.push({ key: "zip", name: fileNames.zip, blob: built.zip });
    return list;
  };

  const handleDownloadAll = async () => {
    const files = availableFiles();
    if (!files.length) return;

    for (let i = 0; i < files.length; i++) {
      downloadBlob(files[i].blob, files[i].name);
      if (i < files.length - 1) await wait(700);
    }
    showToast(`${files.length} file diunduh.`);
  };

  /* ---------- Email ---------- */
  const defaultSubject = `ORDER AGUNAN ${unit} (${fileDate})`;
  const defaultBody = `Assalamualaikum mbak, izin order agunan ${unit} tanggal ${fileDate}`;
  const emailSubject = subjectEdit ?? defaultSubject;
  const emailBody = bodyEdit ?? defaultBody;

  const emailComplete =
    submitted &&
    Boolean(signedPdf) &&
    missingPaidOff.length === 0 &&
    rows.length > 0 &&
    Boolean(built.zip) &&
    !built.busy;

  const selectedAttachments = () =>
    availableFiles().filter((f) => attach[f.key]);

  const validateEmail = () => {
    if (!/^\S+@\S+\.\S+$/.test(emailTo.trim().split(/[;,]/)[0] || "")) {
      showToast("Alamat email penerima tidak valid.", "error");
      return null;
    }
    const files = selectedAttachments();
    if (!files.length) {
      showToast("Pilih minimal satu lampiran.", "error");
      return null;
    }
    return files;
  };

  const downloadAttachments = async (files) => {
    for (let i = 0; i < files.length; i++) {
      downloadBlob(files[i].blob, files[i].name);
      if (i < files.length - 1) await wait(700);
    }
  };

  const handleOpenMailApp = async () => {
    const files = validateEmail();
    if (!files) return;

    await downloadAttachments(files);

    const url = `mailto:${encodeURIComponent(emailTo.trim())}?subject=${encodeURIComponent(
      emailSubject,
    )}&body=${encodeURIComponent(emailBody)}`;
    window.location.href = url;

    showToast(
      `Aplikasi email dibuka. Lampirkan file yang baru terunduh: ${files
        .map((f) => f.name)
        .join(", ")}`,
    );
  };

  const handleOpenGmail = async () => {
    const files = validateEmail();
    if (!files) return;

    // Buka tab dulu (dalam klik pengguna) agar tidak diblokir popup blocker.
    const tab = window.open("about:blank", "_blank");

    await downloadAttachments(files);

    const url = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(
      emailTo.trim(),
    )}&su=${encodeURIComponent(emailSubject)}&body=${encodeURIComponent(emailBody)}`;

    if (tab) tab.location.href = url;
    else window.open(url, "_blank");

    showToast(
      `Gmail dibuka. Lampirkan file yang baru terunduh: ${files
        .map((f) => f.name)
        .join(", ")}`,
    );
  };

  const canShareFiles = () => {
    try {
      const files = selectedAttachments().map(
        (f) =>
          new File([f.blob], f.name, {
            type: f.blob.type || "application/octet-stream",
          }),
      );
      return (
        typeof navigator !== "undefined" &&
        typeof navigator.canShare === "function" &&
        files.length > 0 &&
        navigator.canShare({ files })
      );
    } catch {
      return false;
    }
  };

  const handleShare = async () => {
    const files = validateEmail();
    if (!files) return;

    const fileObjects = files.map(
      (f) =>
        new File([f.blob], f.name, {
          type: f.blob.type || "application/octet-stream",
        }),
    );

    try {
      await navigator.share({
        files: fileObjects,
        title: emailSubject,
        text: `${emailBody}\n\nKepada: ${emailTo.trim()}`,
      });
    } catch (err) {
      if (err?.name !== "AbortError") {
        showToast("Perangkat ini tidak mendukung berbagi file.", "error");
      }
    }
  };

  const inputCls =
    "w-full px-2.5 py-2 rounded-lg border border-slate-300 text-base sm:text-xs focus:ring-2 focus:ring-[#003d79] focus:outline-none bg-white";

  /* ---------- Pindahkan ke History ---------- */
  const handleMoveToHistory = async () => {
    if (!emailComplete || moving) return;

    const unitId = items[0]?.unitId;
    if (!unitId || String(unitId).startsWith("fallback-")) {
      showToast("Unit data belum terdaftar di database.", "error");
      return;
    }

    const confirmed = window.confirm(
      `Pindahkan ${rows.length} data ke History Order Agunan?\n\n` +
        "• Data akan hilang dari daftar SIATOMIC dan daftar yang bisa di-order\n" +
        "• PDF bertanda tangan ikut disimpan di folder History (tanggal hari ini)\n" +
        "• Pastikan email order sudah terkirim\n" +
        "• Jika orderan tidak datang, data bisa dikembalikan lewat tombol Rollback",
    );
    if (!confirmed) return;

    setMoving(true);
    try {
      // 1) folder tahun > bulan > tanggal (dibuat otomatis bila belum ada)
      const { data: folderId, error: folderError } = await supabase.rpc(
        "ensure_history_folder",
        {
          p_unit_id: unitId,
          p_tanggal: todayISO(),
          p_user_name: userName || null,
        },
      );
      if (folderError) throw folderError;

      // 2) simpan PDF bertanda tangan
      const pdfPath = `${unitId}/${folderId}/${Date.now()}-${fileNames.signed}`;
      const { error: uploadError } = await supabase.storage
        .from("history-order-agunan")
        .upload(pdfPath, signedPdf, {
          contentType: "application/pdf",
          upsert: false,
        });
      if (uploadError) {
        throw new Error(
          /size|exceed|too large/i.test(uploadError.message || "")
            ? "PDF bertanda tangan melebihi 10 MB."
            : uploadError.message,
        );
      }

      // 3) pindahkan data (atomik: semua berhasil atau tidak sama sekali)
      const { data: moved, error: moveError } = await supabase.rpc(
        "pindahkan_ke_history",
        {
          p_unit_id: unitId,
          p_folder_id: folderId,
          p_items: rows.map((r) => ({
            id: r.id,
            keterangan: r.keterangan,
            agunan_surat: parseAgunanLines(r.agunanText).join("\n"),
          })),
          p_pdf_path: pdfPath,
          p_pdf_name: fileNames.signed,
          p_pdf_size: signedPdf.size,
          p_user_name: userName || null,
        },
      );
      if (moveError) {
        await supabase.storage
          .from("history-order-agunan")
          .remove([pdfPath])
          .catch(() => {});
        throw moveError;
      }

      const movedIds = rows.map((r) => r.id);

      setDocxBlob(null);
      setSignedPdf(null);
      setDrafts({});
      setApplyAll("");
      setNomorUrut("");
      setBuilt({ busy: false, paidOff: null, zip: null });

      onMoved?.(movedIds);
      showToast(
        `${moved ?? movedIds.length} data dipindahkan ke History Order Agunan.`,
      );
    } catch (error) {
      showToast(error?.message || "Gagal memindahkan ke History.", "error");
    } finally {
      setMoving(false);
    }
  };

  const toggleAttach = (key) =>
    setAttach((prev) => ({ ...prev, [key]: !prev[key] }));

  return (
    <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-3 sm:p-5 space-y-5">
      <div className="flex items-start gap-2 border-b border-slate-100 pb-3">
        <FileText className="w-4 h-4 text-[#003d79] mt-1 shrink-0" />
        <div>
          <h2 className="text-sm sm:text-base font-bold text-slate-900">
            Surat Pengambilan Agunan ({effectiveJkk})
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            <b>{items.length} data terkunci</b> · ubah jenis agunan &amp;
            keterangan, preview langsung menyesuaikan
          </p>
        </div>
      </div>

      {/* PENGATURAN SURAT */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="sm:col-span-2">
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Template nomor surat
          </label>
          <input
            type="text"
            value={nomorTemplate}
            onChange={(e) => setNomorTemplate(e.target.value)}
            className={`${inputCls} font-mono`}
          />
          <p className="text-[10.5px] text-slate-500 mt-1">
            Gunakan <code>{"{NO}"}</code> untuk nomor surat dan{" "}
            <code>{"{TAHUN}"}</code> untuk tahun otomatis.
          </p>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Nomor surat *
          </label>
          <input
            type="text"
            inputMode="numeric"
            value={nomorUrut}
            onChange={(e) => setNomorUrut(e.target.value)}
            placeholder="492"
            className={inputCls}
          />
          <p className="text-[10.5px] text-slate-500 mt-1 break-all">
            Hasil: <b className="font-mono">{nomor}</b>
          </p>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Tanggal surat (default hari ini)
          </label>
          <input
            type="date"
            value={tanggal}
            onChange={(e) => setTanggal(e.target.value)}
            className={inputCls}
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Unit
          </label>
          <select
            value={unit}
            disabled={!isAdmin}
            onChange={(e) => setUnit(e.target.value)}
            className={inputCls}
          >
            {JKK_TABS.map((jkk) => (
              <option key={jkk} value={jkk}>
                {UNIT_LABELS[jkk]}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Nama Penyelia Unit *
          </label>
          <input
            type="text"
            list="penyelia-options"
            value={penyelia}
            onChange={(e) => {
              penyeliaEditedRef.current = true;
              setPenyelia(e.target.value);
            }}
            placeholder="Terisi otomatis sesuai unit"
            className={inputCls}
          />
          <datalist id="penyelia-options">
            {penyeliaOptions.map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
          {!penyelia && (
            <p className="text-[10.5px] text-amber-700 mt-1">
              Penyelia {unitLabel} belum ditemukan di database, ketik manual.
            </p>
          )}
        </div>
      </div>

      {/* EDIT: JENIS AGUNAN + KETERANGAN */}
      <div className="space-y-2">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h3 className="text-xs font-bold text-slate-800 uppercase">
            Jenis agunan &amp; keterangan
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={applyAll}
              onChange={(e) => handleApplyAll(e.target.value)}
              className="flex-1 sm:flex-none px-2 py-2 rounded-lg border border-slate-300 text-base sm:text-xs bg-white"
            >
              <option value="">Isi semua keterangan…</option>
              {KETERANGAN_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => {
                setDrafts({});
                setApplyAll("");
              }}
              className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset
            </button>
          </div>
        </div>

        <div className="space-y-2">
          {rows.map((row, index) => (
            <div
              key={row.id}
              className="p-2.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 text-xs">
                  <div className="font-bold text-slate-900 break-words">
                    <span className="text-slate-400 mr-1.5">{index + 1}.</span>
                    {row.debitur}
                  </div>
                  <div className="text-[11px] text-slate-500 font-mono mt-0.5">
                    {row.rekening} · No Urut {row.noUrut || "-"}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div className="sm:col-span-2">
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">
                    Jenis Agunan (satu agunan per baris)
                  </label>
                  <textarea
                    rows={Math.max(2, parseAgunanLines(row.agunanText).length)}
                    value={row.agunanText}
                    onChange={(e) =>
                      setField(row.id, "agunanText", e.target.value)
                    }
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">
                    Keterangan
                  </label>
                  <select
                    value={row.keterangan}
                    onChange={(e) =>
                      setField(row.id, "keterangan", e.target.value)
                    }
                    className={`${inputCls} ${row.keterangan ? "" : "border-red-300"}`}
                  >
                    <option value="">Pilih…</option>
                    {KETERANGAN_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* PREVIEW */}
      <div className="space-y-2">
        <h3 className="text-xs font-bold text-slate-800 uppercase">
          Preview surat
        </h3>
        <LetterPreview
          nomor={nomor}
          tanggalText={tanggalText}
          rows={rows}
          unitLabel={unitLabel}
          penyelia={penyelia}
        />
      </div>

      {/* SUBMIT */}
      {canManage && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-xl bg-blue-50 border border-blue-200">
          <p className="text-xs text-blue-900">
            Jika preview sudah sesuai, tekan <b>Submit</b> untuk membuat file
            Word ({fileNames.docx}).
          </p>
          <button
            type="button"
            disabled={building}
            onClick={handleSubmit}
            className="inline-flex items-center justify-center gap-2 px-5 py-3 sm:py-2.5 rounded-xl bg-[#003d79] hover:bg-[#002b57] text-white font-bold text-sm shadow disabled:opacity-60"
          >
            {building ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4 text-amber-400" />
            )}
            {building
              ? "Membuat Word..."
              : submitted
                ? "Submit Ulang"
                : "Submit"}
          </button>
        </div>
      )}

      {/* FILE 1-4 */}
      {submitted && (
        <div className="space-y-4">
          <div className="border border-slate-200 rounded-xl p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-slate-800 uppercase">
                File 1 · Word
              </h3>
              <button
                type="button"
                onClick={() => downloadBlob(docxBlob, fileNames.docx)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 text-xs font-bold text-slate-800 hover:bg-slate-50"
              >
                <Download className="w-3.5 h-3.5" /> Unduh Word
              </button>
            </div>
            <p className="text-[11px] text-slate-500 break-all">
              {fileNames.docx}
            </p>
          </div>

          <div className="border border-slate-200 rounded-xl p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-slate-800 uppercase">
                File 2 · PDF bertanda tangan
              </h3>
              <div>
                <input
                  ref={signedInputRef}
                  type="file"
                  accept="application/pdf,.pdf"
                  onChange={handleSignedPdf}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => signedInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                >
                  <Upload className="w-3.5 h-3.5" />
                  {signedPdf ? "Ganti PDF" : "Upload PDF TTD"}
                </button>
              </div>
            </div>
            {signedPdf ? (
              <div className="flex items-center justify-between gap-2 text-xs bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                <span className="min-w-0 break-words">
                  <b>{signedPdf.name}</b> · {formatFileSize(signedPdf.size)}
                </span>
                <span className="flex gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      openPdfPreview(
                        signedPdf,
                        signedPdf.name,
                        fileNames.signed,
                      )
                    }
                    className="p-2 rounded-md hover:bg-emerald-100"
                    title="Lihat"
                  >
                    <Eye className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadBlob(signedPdf, fileNames.signed)}
                    className="p-2 rounded-md hover:bg-emerald-100"
                    title="Unduh"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSignedPdf(null)}
                    className="p-2 rounded-md hover:bg-red-100 text-red-600"
                    title="Hapus"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </span>
              </div>
            ) : (
              <p className="text-[11px] text-slate-500">
                Cetak surat Word, tanda tangani, lalu unggah hasil scan di sini.
              </p>
            )}
          </div>

          <div className="border border-slate-200 rounded-xl p-3 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold text-slate-800 uppercase">
                  File 3 · PDF Paid Off
                </h3>
                <p className="text-[11px] text-slate-500">
                  {paidOffCount} dari {rows.length} debitur sudah ada buktinya.
                  Gambar otomatis dikompres (maks. 2 MB per gambar).
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={built.busy || !built.paidOff}
                  onClick={() =>
                    openPdfPreview(
                      built.paidOff,
                      "PDF Paid Off",
                      fileNames.paidOff,
                    )
                  }
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 text-xs font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
                >
                  <Eye className="w-3.5 h-3.5" /> Lihat
                </button>
                <button
                  type="button"
                  disabled={built.busy || !built.paidOff}
                  onClick={handleMergePaidOff}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#003d79] hover:bg-[#002b57] text-white text-xs font-bold disabled:opacity-50"
                >
                  {built.busy ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  Unduh PDF Paid Off
                </button>
              </div>
            </div>

            <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
              {rows.map((row, index) => {
                const images = paidOff[row.id] || [];
                return (
                  <div key={row.id} className="p-2.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-xs min-w-0 break-words">
                        <span className="text-slate-400 font-bold mr-1.5">
                          {index + 1}.
                        </span>
                        <b className="text-slate-900">{row.debitur}</b>
                      </div>
                      {canManage && (
                        <div className="flex gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => openPaidOffPicker(row.id, "camera")}
                            className="md:hidden inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border border-slate-300 text-[11px] font-bold text-slate-800 hover:bg-slate-50"
                          >
                            <Camera className="w-3.5 h-3.5" /> Kamera
                          </button>
                          <button
                            type="button"
                            onClick={() => openPaidOffPicker(row.id, "gallery")}
                            className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border border-slate-300 text-[11px] font-bold text-slate-800 hover:bg-slate-50"
                          >
                            <ImagePlus className="w-3.5 h-3.5" />
                            <span className="md:hidden">Galeri</span>
                            <span className="hidden md:inline">
                              Unggah bukti
                            </span>
                          </button>
                        </div>
                      )}
                    </div>
                    {images.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {images.map((img) => (
                          <div
                            key={img.uid}
                            className="relative w-20 h-20 rounded-lg border border-slate-200 overflow-hidden bg-slate-50"
                            title={`${img.name} · ${formatFileSize(img.blob.size)}`}
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={img.url}
                              alt={img.name}
                              onClick={() =>
                                openImagePreview(
                                  img,
                                  `Bukti paid off · ${row.debitur}`,
                                )
                              }
                              className="w-full h-full object-cover cursor-zoom-in"
                            />
                            <span className="absolute bottom-0 inset-x-0 bg-black/55 text-white text-[9px] text-center py-0.5">
                              {formatFileSize(img.blob.size)}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                removePaidOffImage(row.id, img.uid)
                              }
                              className="absolute top-0.5 right-0.5 p-1 rounded-full bg-black/60 text-white"
                              title="Hapus"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="border border-slate-200 rounded-xl p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-slate-800 uppercase">
                File 4 · ZIP (gabungan 3 file)
              </h3>
              <button
                type="button"
                disabled={!built.zip || built.busy}
                onClick={() => downloadBlob(built.zip, fileNames.zip)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 text-xs font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
              >
                {built.busy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                Unduh ZIP
              </button>
            </div>
            <p className="text-[11px] text-slate-500 break-all">
              {fileNames.zip}
            </p>
          </div>

          <button
            type="button"
            disabled={built.busy}
            onClick={handleDownloadAll}
            className="w-full sm:w-auto sm:ml-auto flex items-center justify-center gap-2 px-4 py-3 sm:py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-900 font-bold text-xs shadow-sm disabled:opacity-60"
          >
            <Download className="w-4 h-4" /> Unduh Semua File (Word, PDF TTD,
            Paid Off, ZIP)
          </button>

          {/* EMAIL */}
          <div className="border border-blue-200 bg-blue-50/60 rounded-xl p-3 sm:p-4 space-y-3">
            <div>
              <h3 className="text-xs font-bold text-slate-800 uppercase">
                Kirim via Email
              </h3>
              {!emailComplete && (
                <p className="text-[11px] text-amber-800 mt-1">
                  Aktif setelah lengkap: Word dibuat, PDF TTD diunggah, dan
                  semua debitur punya bukti paid off.
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-2.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Kepada
                </label>
                <input
                  type="email"
                  value={emailTo}
                  onChange={(e) => setEmailTo(e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Subjek
                </label>
                <input
                  type="text"
                  value={emailSubject}
                  onChange={(e) => setSubjectEdit(e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Pesan
                </label>
                <textarea
                  rows={3}
                  value={emailBody}
                  onChange={(e) => setBodyEdit(e.target.value)}
                  className={inputCls}
                />
              </div>
            </div>

            <div>
              <div className="text-xs font-medium text-slate-700 mb-1.5">
                Lampiran
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {[
                  ["zip", `ZIP · ${fileNames.zip}`],
                  ["docx", `Word · ${fileNames.docx}`],
                  ["signed", `PDF TTD · ${fileNames.signed}`],
                  ["paidOff", `PDF Paid Off · ${fileNames.paidOff}`],
                ].map(([key, label]) => (
                  <label
                    key={key}
                    className="flex items-center gap-2 p-2 rounded-lg border border-slate-200 bg-white text-[11px] cursor-pointer break-all"
                  >
                    <input
                      type="checkbox"
                      checked={attach[key]}
                      onChange={() => toggleAttach(key)}
                      className="w-4 h-4 shrink-0"
                    />
                    {label}
                  </label>
                ))}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              {canShareFiles() && (
                <button
                  type="button"
                  disabled={!emailComplete}
                  onClick={handleShare}
                  className="flex items-center justify-center gap-2 px-4 py-3 sm:py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs disabled:opacity-50"
                >
                  <Send className="w-4 h-4" /> Bagikan ke Email (lampiran
                  otomatis)
                </button>
              )}
              <button
                type="button"
                disabled={!emailComplete}
                onClick={handleOpenMailApp}
                className="flex items-center justify-center gap-2 px-4 py-3 sm:py-2.5 rounded-xl bg-[#003d79] hover:bg-[#002b57] text-white font-bold text-xs disabled:opacity-50"
              >
                <Send className="w-4 h-4 text-amber-400" /> Buka Aplikasi Email
              </button>
              <button
                type="button"
                disabled={!emailComplete}
                onClick={handleOpenGmail}
                className="flex items-center justify-center gap-2 px-4 py-3 sm:py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-bold text-xs disabled:opacity-50"
              >
                <Send className="w-4 h-4" /> Buka Gmail
              </button>
            </div>

            <p className="text-[10.5px] text-slate-500">
              Browser tidak bisa menempelkan lampiran ke email desktop secara
              otomatis. Tombol Aplikasi Email dan Gmail mengisi penerima,
              subjek, pesan, lalu mengunduh lampiran terpilih untuk Anda tempel.
              Di HP, tombol Bagikan melampirkan file langsung.
            </p>
          </div>

          {/* PINDAHKAN KE HISTORY */}
          <div className="border border-amber-300 bg-amber-50/70 rounded-xl p-3 sm:p-4 space-y-2.5">
            <div>
              <h3 className="text-xs font-bold text-slate-800 uppercase">
                Selesai? Pindahkan ke History
              </h3>
              <p className="text-[11px] text-slate-600 mt-1">
                Setelah email order terkirim, {rows.length} data ini dikeluarkan
                dari SIATOMIC dan daftar order, lalu disimpan di History Order
                Agunan (folder tahun / bulan / tanggal hari ini) bersama PDF
                bertanda tangan. Bisa di-rollback bila orderan tidak datang.
              </p>
            </div>
            <button
              type="button"
              disabled={!emailComplete || moving || !canManage}
              onClick={handleMoveToHistory}
              className="w-full sm:w-auto flex items-center justify-center gap-2 px-5 py-3 sm:py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-900 font-bold text-xs shadow-sm disabled:opacity-50"
            >
              {moving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              {moving ? "Memindahkan..." : "Pindahkan ke History"}
            </button>
            {!emailComplete && (
              <p className="text-[10.5px] text-amber-800">
                Aktif setelah Word dibuat, PDF TTD diunggah, dan semua debitur
                punya bukti paid off.
              </p>
            )}
          </div>
        </div>
      )}

      <PreviewModal
        preview={preview}
        onClose={() => setPreview(null)}
        onDownload={() =>
          preview?.blob && downloadBlob(preview.blob, preview.filename)
        }
      />
    </section>
  );
}

/** jenis: "MANUAL" (nomor notasi) atau "DMS" (nomor folder dan rak). */
export default function OrderAgunan({ jenis = "MANUAL" }) {
  const dms = jenis === "DMS";
  const fileInputRef = useRef(null);
  const { activeUnit } = useUnit();

  const [identity, setIdentity] = useState(null);
  const [unitList, setUnitList] = useState([]);
  const [agunanList, setAgunanList] = useState([]);
  const [unitMenyusul, setUnitMenyusul] = useState(false); // data unit lain belum selesai dimuat

  const [activeJkk, setActiveJkk] = useState("JKK 1");
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [expandedRowId, setExpandedRowId] = useState(null);
  const [currentPage, setCurrentPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);

  const [isManualModalOpen, setIsManualModalOpen] = useState(false);
  const [isiNomor, setIsiNomor] = useState(null); // data yang diisi nomornya

  const [manualForm, setManualForm] = useState({
    jkk: "JKK 1",
    debitur: "",
    rekeningPinjaman: "",
    label: "",
    folder: "",
    rak: "",
    statusDokumen: "",
    agunanUtama: "",
    moralObligation: "",
    mbu: "KCP MMU Kuamang Kuning 1",
    langsungOrder: true,
  });

  // Bukti paid off: { [itemId]: [{ uid, name, blob, url, width, height }] }
  const paidOffInputRef = useRef(null);
  const paidOffCameraRef = useRef(null);
  const paidOffTargetRef = useRef(null);
  const [paidOff, setPaidOff] = useState({});
  const paidOffRef = useRef(paidOff);

  useEffect(() => {
    paidOffRef.current = paidOff;
  }, [paidOff]);

  useEffect(
    () => () => {
      Object.values(paidOffRef.current)
        .flat()
        .forEach((img) => URL.revokeObjectURL(img.url));
    },
    [],
  );
  const [toast, setToast] = useState(null);

  const showToast = useCallback((message, type = "success") => {
    setToast({ message, type });
    window.setTimeout(() => setToast(null), 4000);
  }, []);

  // mode: "gallery" (pilih banyak foto/berkas) atau "camera" (langsung kamera di HP)
  const openPaidOffPicker = (itemId, mode = "gallery") => {
    paidOffTargetRef.current = itemId;
    const input =
      mode === "camera" ? paidOffCameraRef.current : paidOffInputRef.current;
    input?.click();
  };

  const handlePaidOffFiles = async (event) => {
    const itemId = paidOffTargetRef.current;
    const files = Array.from(event.target.files || []);
    event.target.value = "";

    if (!itemId || !files.length) return;

    const added = [];
    let failed = 0;

    for (const file of files) {
      if (!file.type.startsWith("image/")) {
        failed++;
        continue;
      }

      try {
        const { blob, width, height } = await imageFileToJpeg(file);
        added.push({
          uid: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          name: file.name,
          blob,
          width,
          height,
          url: URL.createObjectURL(blob),
        });
      } catch {
        failed++;
      }
    }

    if (added.length) {
      setPaidOff((prev) => ({
        ...prev,
        [itemId]: [...(prev[itemId] || []), ...added],
      }));
    }

    if (failed) {
      showToast(
        `${failed} file bukan gambar yang valid dan dilewati.`,
        "error",
      );
    } else if (added.length) {
      showToast(`${added.length} bukti paid off diunggah.`);
    }
  };

  // Dipanggil builder setelah data berhasil dipindahkan ke History.
  const handleMovedToHistory = (movedIds) => {
    const idSet = new Set(movedIds);

    Object.entries(paidOffRef.current).forEach(([itemId, images]) => {
      if (idSet.has(itemId))
        images.forEach((img) => URL.revokeObjectURL(img.url));
    });

    setPaidOff((prev) => {
      const next = { ...prev };
      movedIds.forEach((id) => delete next[id]);
      return next;
    });

    setAgunanList((prev) => prev.filter((item) => !idSet.has(item.id)));
    setExpandedRowId(null);

    // sinkronkan ulang dengan database di latar belakang
    loadRows(identity, unitList, activeJkk).catch(() => {});
  };

  // foto SS BDS yang dikirim MKS otomatis menjadi bukti paid off (sekali per foto)
  const buktiMksDimuat = useRef(new Set());
  useEffect(() => {
    const perlu = [];
    agunanList.forEach((item) => {
      if (item.status !== "LOCKED") return;
      (item.orderBukti || []).forEach((b) => {
        if (!buktiMksDimuat.current.has(b.storage_path)) perlu.push({ itemId: item.id, b });
      });
    });
    if (!perlu.length) return;
    perlu.forEach(({ b }) => buktiMksDimuat.current.add(b.storage_path));
    (async () => {
      for (const { itemId, b } of perlu) {
        try {
          const { data: blobAsli, error } = await supabase.storage.from("siatomic-bukti").download(b.storage_path);
          if (error || !blobAsli) throw error || new Error("kosong");
          const { blob, width, height } = await imageFileToJpeg(blobAsli);
          const img = {
            uid: `mks-${b.id}`,
            name: b.file_name || "bukti-bds.jpg",
            blob,
            width,
            height,
            url: URL.createObjectURL(blob),
            dariMks: true,
          };
          setPaidOff((prev) => {
            const lama = prev[itemId] || [];
            if (lama.some((x) => x.uid === img.uid)) return prev;
            return { ...prev, [itemId]: [...lama, img] };
          });
        } catch {
          buktiMksDimuat.current.delete(b.storage_path);
        }
      }
    })();
  }, [agunanList]);

  const removePaidOffImage = (itemId, uid) => {
    const target = (paidOffRef.current[itemId] || []).find(
      (img) => img.uid === uid,
    );
    if (target) URL.revokeObjectURL(target.url);

    setPaidOff((prev) => {
      const next = (prev[itemId] || []).filter((img) => img.uid !== uid);
      const copy = { ...prev };
      if (next.length) copy[itemId] = next;
      else delete copy[itemId];
      return copy;
    });
  };

  /* ---------- Edit data (nama, rekening, agunan) ---------- */
  const [editForm, setEditForm] = useState(null);

  const openEditModal = (item) =>
    setEditForm({
      id: item.id,
      jkk: item.jkk,
      status: item.status,
      debitur: item.debitur,
      rekeningPinjaman: item.rekeningPinjaman,
      nomor: { label: item.belumBernomor ? "" : item.label, folder: item.nomorFolder, rak: item.nomorRak },
      agunanUtama:
        item.agunanUtama && item.agunanUtama !== "-"
          ? parseAgunanLines(item.agunanUtama).join("\n")
          : "",
    });

  const handleEditSubmit = async (event) => {
    event.preventDefault();
    if (!editForm) return;

    const debitur = editForm.debitur.trim().toUpperCase();
    const rekening = editForm.rekeningPinjaman.trim();

    if (!debitur || !rekening) {
      showToast("Nama debitur dan rekening wajib diisi.", "error");
      return;
    }
    if (editForm.status === "LOCKED" && !nomorLengkap(dms, editForm.nomor)) {
      showToast("Data sedang diorder, jadi nomornya tidak boleh kosong.", "error");
      return;
    }

    setSaving(true);

    try {
      const agunanLines = parseAgunanLines(editForm.agunanUtama);

      const { data, error } = await supabase
        .from("siatomic_data")
        .update({
          debitur,
          rekening_pinjaman: rekening,
          agunan_utama: agunanLines.length ? agunanLines.join("\n") : "-",
          ...keKolomNomor(dms, editForm.nomor),
        })
        .eq("id", editForm.id)
        .select("id");

      if (error) {
        if (error.code === "23505") {
          throw new Error(
            "Debitur dan rekening tersebut sudah terdaftar pada unit ini.",
          );
        }
        throw error;
      }

      // RLS: MKS hanya boleh mengubah data tersedia atau yang dikunci olehnya sendiri.
      if (!data?.length) {
        throw new Error(
          "Data tidak dapat diubah. Data yang dikunci MKS lain hanya bisa diubah oleh Admin atau pemiliknya.",
        );
      }

      await loadRows(identity, unitList, editForm.jkk);
      setEditForm(null);
      showToast(`Data "${debitur}" berhasil diperbarui.`);
    } catch (error) {
      showToast(error.message || "Gagal memperbarui data.", "error");
    } finally {
      setSaving(false);
    }
  };

  /* ---------- Template & ekspor Excel ---------- */
  const handleDownloadTemplate = async () => {
    await muatXlsx();
    const wb = XLSX.utils.book_new();

    const sample = [
      TEMPLATE_HEADERS,
      [
        "CONTOH NAMA DEBITUR",
        "1100100000000",
        "1689",
        "Tersedia",
        "SHM NO 123 AN CONTOH",
        "SHT I",
        "KCP MMU Kuamang Kuning 1",
      ],
    ];
    const ws = XLSX.utils.aoa_to_sheet(sample);
    ws["!cols"] = [30, 22, 10, 18, 50, 22, 30].map((wch) => ({ wch }));
    XLSX.utils.book_append_sheet(wb, ws, "Template");

    const guide = XLSX.utils.aoa_to_sheet([
      ["PETUNJUK PENGISIAN"],
      ["1. Isi data mulai baris 2 pada sheet Template. Hapus baris contoh."],
      ["2. Kolom Debitur dan Rekening Pinjaman wajib diisi."],
      ["3. Rekening ditulis sebagai teks (jangan format angka ilmiah)."],
      [
        "4. Kolom MBU menentukan unit: tulis 'Kuamang Kuning 1' atau 'Kuamang Kuning 2' (atau JKK 1 / JKK 2).",
      ],
      [
        "5. Beberapa agunan dalam satu sel: pisahkan dengan Alt+Enter atau titik koma (;).",
      ],
      ["6. Baris dengan Status Dokumen berisi 'Diambil' akan dilewati."],
    ]);
    guide["!cols"] = [{ wch: 110 }];
    XLSX.utils.book_append_sheet(wb, guide, "Petunjuk");

    XLSX.writeFile(wb, "TEMPLATE_IMPORT_ORDER_AGUNAN.xlsx");
  };

  const handleExportExcel = async () => {
    if (unitMenyusul) {
      showToast("Data unit lain belum selesai dimuat. Coba lagi sebentar.", "error");
      return;
    }
    const targets = isAdmin ? JKK_TABS : [effectiveJkk];
    await muatXlsx();
    const wb = XLSX.utils.book_new();
    let total = 0;

    targets.forEach((jkk) => {
      const list = agunanList.filter((item) => item.jkk === jkk);
      total += list.length;

      const aoa = [
        EXPORT_HEADERS,
        ...list.map((item, index) => [
          index + 1,
          item.debitur,
          String(item.rekeningPinjaman ?? ""),
          item.label === "-" ? "" : item.label,
          item.statusDokumen === "-" ? "" : item.statusDokumen,
          item.agunanUtama === "-" ? "" : item.agunanUtama,
          item.moralObligation === "-" ? "" : item.moralObligation,
          item.mbu === "-" ? "" : item.mbu,
          item.status === "LOCKED" ? "Terkunci" : "Tersedia",
          item.lockedByName || "",
          item.lockedAt ? formatDate(item.lockedAt) : "",
          item.sumber === "-" ? "" : item.sumber,
        ]),
      ];

      const ws = XLSX.utils.aoa_to_sheet(aoa);
      ws["!cols"] = EXPORT_WIDTHS.map((wch) => ({ wch }));
      ws["!autofilter"] = {
        ref: XLSX.utils.encode_range({
          s: { r: 0, c: 0 },
          e: { r: Math.max(1, list.length), c: EXPORT_HEADERS.length - 1 },
        }),
      };
      XLSX.utils.book_append_sheet(wb, ws, jkk);
    });

    if (!total) {
      showToast("Belum ada data untuk diekspor.", "error");
      return;
    }

    XLSX.writeFile(
      wb,
      `DATA_ORDER_${dms ? "DMS" : "AGUNAN"}_${isAdmin ? "JKK" : effectiveJkk.replace(/\s+/g, "")}_${formatTanggalFile(todayISO())}.xlsx`,
    );
    showToast(`${total} data berhasil diekspor ke Excel.`);
  };

  const role = String(identity?.role || "").toUpperCase();
  const isAdmin = role === "ADMIN";
  const isMks = role === "MKS";
  const isPengawas = role === "PENGAWAS";
  const canManage = isAdmin || isMks;

  const currentUnit = useMemo(
    () => unitList.find((unit) => unit.nama === activeJkk) || null,
    [unitList, activeJkk],
  );

  const selectedUnit = useMemo(() => {
    if (!identity) return null;
    if (isAdmin) return currentUnit;
    return unitList.find((unit) => unit.id === identity.unitId) || null;
  }, [identity, isAdmin, currentUnit, unitList]);

  const visibleJkk = useMemo(() => {
    if (isAdmin) return JKK_TABS;
    if (identity?.unitJkk) return [identity.unitJkk];
    if (identity?.unitCode === "11081A") return ["JKK 1"];
    if (identity?.unitCode === "11081B") return ["JKK 2"];
    return [];
  }, [isAdmin, identity]);

  const effectiveJkk = isAdmin ? activeJkk : visibleJkk[0] || activeJkk;

  useEffect(() => {
    if (!isAdmin && visibleJkk.length === 1) {
      setActiveJkk(visibleJkk[0]);
    }
  }, [isAdmin, visibleJkk]);

  const loadIdentity = useCallback(async () => {
    const [{ user, pengguna, pegawai }, { data: units, error: unitError }] = await Promise.all([
      ambilIdentitas(),
      supabase.from("unit").select("id, nama_unit, kode_unit"),
    ]);
    if (unitError) throw unitError;

    const userRole = String(pengguna.role || "")
      .trim()
      .toUpperCase();

    if (!["ADMIN", "MKS", "PENGAWAS"].includes(userRole)) {
      throw new Error("Role akun tidak memiliki akses ke Order Agunan.");
    }

    const unitId = pengguna.unit_id || pegawai?.unit_id || null;

    const mappedUnits = (units || [])
      .map((item) => {
        const jkk = resolveJkkFromUnitRow(item);
        if (!jkk) return null;

        return {
          id: item.id,
          nama: jkk,
          kode: normalizeUnitCode(item.kode_unit),
          namaUnit: item.nama_unit,
        };
      })
      .filter(Boolean);

    // Pastikan JKK 1 dan JKK 2 masing-masing memiliki entri unit agar tombol independen dari topbar.
    const uniqueUnits = JKK_TABS.map((jkk) => {
      const matched = mappedUnits.find((unit) => unit.nama === jkk);
      if (matched) return matched;

      if (userRole === "ADMIN") {
        return {
          id: `fallback-${jkk.toLowerCase().replace(/\s+/g, "-")}`,
          nama: jkk,
          kode: jkk === "JKK 1" ? "11081A" : "11081B",
          namaUnit:
            jkk === "JKK 1"
              ? "KCP MMU Kuamang Kuning 1"
              : "MBU Kuamang Kuning 2",
          isFallback: true,
        };
      }

      return null;
    }).filter(Boolean);

    const assignedUnit = uniqueUnits.find((unit) => unit.id === unitId) || null;

    const result = {
      userId: user.id,
      penggunaId: pengguna.id,
      pegawaiId: pengguna.pegawai_id || null,
      unitId,
      unitCode: assignedUnit?.kode || null,
      unitJkk: assignedUnit?.nama || null,
      name: pegawai?.nama || user.email || "Pengguna",
      role: userRole,
    };

    if (userRole !== "ADMIN" && !assignedUnit) {
      throw new Error(
        "Unit akun Anda belum terpetakan sebagai JKK 1 atau JKK 2. Periksa kode_unit dan nama_unit pada tabel unit.",
      );
    }

    setIdentity(result);
    setUnitList(uniqueUnits);

    return {
      identity: result,
      units: uniqueUnits,
    };
  }, []);

  const loadRows = useCallback(
    async (identityOverride, unitsOverride, targetJkkFilter = null) => {
      const currentIdentity = identityOverride || identity;
      const currentUnits = unitsOverride || unitList;

      if (!currentIdentity) {
        setAgunanList([]);
        return;
      }

      let targetUnits = [];

      if (currentIdentity.role === "ADMIN") {
        targetUnits = currentUnits.filter((unit) => {
          if (!JKK_TABS.includes(unit.nama)) return false;
          if (targetJkkFilter) return unit.nama === targetJkkFilter;
          return true;
        });
      } else {
        const ownUnit = currentUnits.find(
          (unit) => unit.id === currentIdentity.unitId,
        );
        if (ownUnit) {
          targetUnits = [ownUnit];
        }
      }

      if (!targetUnits.length) {
        if (!targetJkkFilter) setAgunanList([]);
        return;
      }

      const validDbUnits = targetUnits.filter((u) => !u.isFallback);

      const results = await Promise.all(
        validDbUnits.map(async (targetUnit) => {
          const semua = [];
          for (let dari = 0; ; dari += 1000) {
            const { data, error } = await supabase
              .from("siatomic_data")
              .select(
                `
            id,
            no_urut,
            unit_id,
            sumber,
            debitur,
            rekening_pinjaman,
            label,
            status_dokumen,
            agunan_utama,
            moral_obligation,
            mbu,
            status,
            locked_by_user_id,
            locked_by_pegawai_id,
            locked_by_name,
            locked_by_role,
            locked_at,
            created_at,
            nomor_folder,
            nomor_rak,
            kelengkapan,
            preview_id,
            tanggal_migrasi,
            siatomic_order(keterangan, catatan, dibuat_oleh, dibuat_oleh_nama, updated_at),
            siatomic_order_bukti(id, storage_path, file_name, uploaded_by_nama, created_at)
          `,
              )
              .eq("unit_id", targetUnit.id)
              .eq("jenis_migrasi", jenis)
              .order("created_at", { ascending: false })
              .order("id")
              .range(dari, dari + 999);

            if (error) {
              throw new Error(
                `Gagal memuat ${targetUnit.nama}: ${error.message}`,
              );
            }
            semua.push(...(data || []));
            if ((data || []).length < 1000) break;
          }

          return semua.map((row) => mapRow(row, targetUnit.nama));
        }),
      );

      const fetchedFlat = results.flat();

      if (targetJkkFilter) {
        setAgunanList((prev) => [
          ...prev.filter((item) => item.jkk !== targetJkkFilter),
          ...fetchedFlat,
        ]);
      } else {
        setAgunanList(fetchedFlat);
      }
    },
    [identity, unitList, jenis],
  );

  const initialize = useCallback(async () => {
    setLoading(true);

    try {
      const result = await loadIdentity();

      const topbarHint = String(
        activeUnit?.value || activeUnit?.kode || activeUnit?.nama || "",
      ).toLowerCase();

      const initialJkk =
        result.identity.role === "ADMIN"
          ? topbarHint.includes("2") || topbarHint.includes("11081b")
            ? "JKK 2"
            : "JKK 1"
          : result.units.find((unit) => unit.id === result.identity.unitId)
              ?.nama || "JKK 1";

      setActiveJkk(initialJkk);

      // unit yang dilihat tampil dulu, unit lainnya menyusul tanpa ditunggu
      await loadRows(result.identity, result.units, initialJkk);
      if (result.identity.role === "ADMIN") {
        setUnitMenyusul(true);
        Promise.all(JKK_TABS.filter((jkk) => jkk !== initialJkk).map((jkk) => loadRows(result.identity, result.units, jkk)))
          .then(() => setUnitMenyusul(false))
          .catch(() => showToast("Data unit lain gagal dimuat. Klik tombol muat ulang.", "error"));
      }
    } catch (error) {
      showToast(error.message || "Gagal memuat data Order Agunan.", "error");
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadIdentity, loadRows, showToast]);

  useEffect(() => {
    initialize();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSelectJkkButton = async (jkk) => {
    setActiveJkk(jkk);
    setExpandedRowId(null);

    if (!identity) return;

    // data unit ini belum pernah dimuat: tampilkan tanda memuat, bukan daftar kosong
    const belumAda = !agunanList.some((item) => item.jkk === jkk);
    if (belumAda) setLoading(true);
    try {
      await loadRows(identity, unitList, jkk);
    } catch (error) {
      showToast(error.message || `Gagal memuat data ${jkk}.`, "error");
    } finally {
      if (belumAda) setLoading(false);
    }
  };

  const refreshData = async () => {
    setLoading(true);

    try {
      await loadRows(identity, unitList);
      setUnitMenyusul(false);
      showToast("Data berhasil diperbarui.");
    } catch (error) {
      showToast(error.message || "Gagal memperbarui data.", "error");
    } finally {
      setLoading(false);
    }
  };

  // unit aktif di bar atas diganti: halaman ini ikut
  const unitTopbar = activeUnit?.value === "JKK2" ? "JKK 2" : "JKK 1";
  useEffect(() => {
    if (identity) handleSelectJkkButton(unitTopbar);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unitTopbar]);

  useCariUrl((cari, param) => {
    setSearchQuery(cari);
    setStatusFilter(param.get("terkunci") ? "LOCKED" : "ALL");
  });

  useEffect(() => {
    setCurrentPage(1);
    setExpandedRowId(null);
  }, [effectiveJkk, statusFilter, searchQuery]);

  const jkkData = useMemo(
    () => agunanList.filter((item) => item.jkk === effectiveJkk),
    [agunanList, effectiveJkk],
  );

  const availableJkkItems = useMemo(
    () => jkkData.filter((item) => item.status === "AVAILABLE"),
    [jkkData],
  );

  const lockedJkkItems = useMemo(
    () => jkkData.filter((item) => item.status === "LOCKED"),
    [jkkData],
  );

  const belumBernomor = useMemo(() => jkkData.filter((item) => item.belumBernomor), [jkkData]);

  const canCancelOrder = useCallback(
    (item) => {
      if (item.status !== "LOCKED") return false;
      if (isAdmin) return true;
      return item.lockedByUserId === identity?.userId;
    },
    [isAdmin, identity],
  );

  const handleSelectOrder = async (item) => {
    if (!canManage) {
      showToast("Akses hanya untuk Admin dan MKS.", "error");
      return;
    }

    if (item.status === "LOCKED") {
      showToast(
        `Data sudah dikunci oleh ${item.lockedByName || "pengguna lain"}.`,
        "error",
      );
      return;
    }

    if (item.belumBernomor) {
      setIsiNomor([item]);
      return;
    }

    setSaving(true);

    try {
      const { error } = await supabase
        .from("siatomic_data")
        .update({ status: "LOCKED" })
        .eq("id", item.id)
        .eq("status", "AVAILABLE");

      if (error) throw error;

      await loadRows(identity, unitList, item.jkk);
      showToast(`"${item.debitur}" berhasil dikunci.`);
    } catch (error) {
      showToast(error.message || "Gagal mengunci data.", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleCancelOrder = async (item) => {
    if (!canCancelOrder(item)) {
      showToast(
        "Hanya MKS yang melakukan order atau Admin yang dapat membatalkan.",
        "error",
      );
      return;
    }

    setSaving(true);

    try {
      const { error } = await supabase
        .from("siatomic_data")
        .update({ status: "AVAILABLE" })
        .eq("id", item.id)
        .eq("status", "LOCKED");

      if (error) throw error;

      await loadRows(identity, unitList, item.jkk);
      showToast(`Order "${item.debitur}" berhasil dibatalkan.`);
    } catch (error) {
      showToast(error.message || "Gagal membatalkan order.", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteItem = async (item) => {
    if (!isAdmin) {
      showToast("Hapus data hanya dapat dilakukan Admin.", "error");
      return;
    }

    if (item.dariMigrasi) {
      showToast("Data ini berasal dari Preview Migrasi. Batalkan migrasinya dari sana, di tab Sudah dimigrasi.", "error");
      return;
    }

    const confirmed = window.confirm(
      `Hapus data ${item.debitur} dengan rekening ${item.rekeningPinjaman}?`,
    );

    if (!confirmed) return;

    setSaving(true);

    try {
      const { error } = await supabase
        .from("siatomic_data")
        .delete()
        .eq("id", item.id);

      if (error) throw error;

      setAgunanList((prev) => prev.filter((row) => row.id !== item.id));

      if (expandedRowId === item.id) setExpandedRowId(null);

      showToast(`Data "${item.debitur}" berhasil dihapus.`);
    } catch (error) {
      showToast(error.message || "Gagal menghapus data.", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleExcelUpload = async (event) => {
    const file = event.target.files?.[0];

    if (!file || !identity) return;

    if (!canManage) {
      showToast("Pengawas hanya dapat melihat data.", "error");
      event.target.value = "";
      return;
    }

    setImporting(true);

    try {
      const buffer = await file.arrayBuffer();
      await muatXlsx();
      const workbook = XLSX.read(buffer, { type: "array" });
      const sheet = workbook.Sheets[workbook.SheetNames[0]];

      const matrix = XLSX.utils.sheet_to_json(sheet, {
        header: 1,
        defval: "",
      });

      if (matrix.length <= 1) {
        throw new Error("File Excel kosong atau tidak memiliki baris data.");
      }

      // Template baru dibaca lewat nama header, file SIATOMIC lama lewat posisi kolom.
      const cols = resolveImportColumns(matrix[0] || []);
      const cellAt = (row, idx) => (idx >= 0 ? (row[idx] ?? "") : "");

      const targetUnits = unitList.filter((unit) =>
        identity.role === "ADMIN"
          ? !unit.isFallback
          : unit.id === identity.unitId,
      );

      const unitByJkk = new Map(targetUnits.map((unit) => [unit.nama, unit]));

      let skippedDiambil = 0;
      let skippedDuplicate = 0;
      let skippedUnknownUnit = 0;
      let skippedMissingData = 0;
      let insertedCount = 0;

      const groupedRows = {
        "JKK 1": [],
        "JKK 2": [],
      };

      for (let index = 1; index < matrix.length; index++) {
        const row = matrix[index] || [];

        const debitur = String(cellAt(row, cols.debitur)).trim();
        const rekening = String(cellAt(row, cols.rekening)).trim();

        if (!debitur && !rekening) continue;

        if (!debitur || !rekening) {
          skippedMissingData++;
          continue;
        }

        const label = String(cellAt(row, cols.label)).trim();
        const statusDokumen = String(cellAt(row, cols.status)).trim();

        if (normalizeText(statusDokumen).includes("diambil")) {
          skippedDiambil++;
          continue;
        }

        const agunanUtama = String(cellAt(row, cols.agunan)).trim();
        const moralObligation = String(cellAt(row, cols.moral)).trim();
        const mbu = String(cellAt(row, cols.mbu)).trim();

        const detectedJkk = detectJkkCategory(mbu);

        if (!detectedJkk || !unitByJkk.has(detectedJkk)) {
          skippedUnknownUnit++;
          continue;
        }

        groupedRows[detectedJkk].push({
          unit_id: unitByJkk.get(detectedJkk).id,
          sumber: "Excel SIATOMIC",
          debitur: debitur.toUpperCase(),
          rekening_pinjaman: rekening,
          label: label || "-",
          status_dokumen: statusDokumen || "-",
          agunan_utama: agunanUtama || "-",
          moral_obligation: moralObligation || "-",
          mbu: mbu || "-",
          status: "AVAILABLE",
        });
      }

      for (const jkk of JKK_TABS) {
        const rows = groupedRows[jkk];
        if (!rows.length) continue;

        const unitId = unitByJkk.get(jkk)?.id;
        if (!unitId) continue;

        const { data: existingRows, error: existingError } = await supabase
          .from("siatomic_data")
          .select("debitur, rekening_pinjaman")
          .eq("unit_id", unitId);

        if (existingError) throw existingError;

        const existingKeys = new Set(
          (existingRows || []).map(
            (item) =>
              `${normalizeKey(item.debitur)}__${normalizeKey(item.rekening_pinjaman)}`,
          ),
        );

        const uniqueRows = [];

        for (const row of rows) {
          const key = `${normalizeKey(row.debitur)}__${normalizeKey(
            row.rekening_pinjaman,
          )}`;

          if (existingKeys.has(key)) {
            skippedDuplicate++;
            continue;
          }

          existingKeys.add(key);
          uniqueRows.push(row);
        }

        if (!uniqueRows.length) continue;

        const { data, error } = await supabase
          .from("siatomic_data")
          .upsert(uniqueRows, {
            onConflict: "unit_id,debitur_key,rekening_key",
            ignoreDuplicates: true,
          })
          .select("id");

        if (error) throw error;

        insertedCount += data?.length || 0;
      }

      await loadRows(identity, unitList);

      showToast(
        `Import selesai: ${insertedCount} data masuk. Dilewati: ${skippedDiambil} Diambil, ${skippedDuplicate} duplikat, ${skippedUnknownUnit} unit tidak valid/di luar akses, ${skippedMissingData} data tidak lengkap.`,
        insertedCount > 0 ? "success" : "error",
      );
    } catch (error) {
      showToast(error.message || "Gagal mengimpor Excel.", "error");
    } finally {
      setImporting(false);
      event.target.value = "";
    }
  };

  const resetManualForm = (jkk = effectiveJkk) => {
    setManualForm({
      jkk,
      debitur: "",
      rekeningPinjaman: "",
      label: "",
      folder: "",
      rak: "",
      statusDokumen: "",
      agunanUtama: "",
      moralObligation: "",
      mbu:
        jkk === "JKK 1" ? "KCP MMU Kuamang Kuning 1" : "MBU Kuamang Kuning 2",
      langsungOrder: true,
    });
  };

  const handleManualSubmit = async (event) => {
    event.preventDefault();

    if (!canManage) {
      showToast("Pengawas tidak dapat menambah data.", "error");
      return;
    }

    if (!manualForm.debitur.trim() || !manualForm.rekeningPinjaman.trim()) {
      showToast("Debitur dan Rekening Pinjaman wajib diisi.", "error");
      return;
    }

    const targetUnit = unitList.find((unit) => unit.nama === manualForm.jkk);

    if (!targetUnit || targetUnit.isFallback) {
      showToast("Unit tujuan belum terdaftar di database.", "error");
      return;
    }

    if (!isAdmin && targetUnit.id !== identity?.unitId) {
      showToast("Anda hanya dapat menambah data untuk unit sendiri.", "error");
      return;
    }

    if (manualForm.langsungOrder && !nomorLengkap(dms, manualForm)) {
      showToast(
        dms
          ? "Isi nomor folder dan rak dulu, atau hilangkan centang langsung order."
          : "Isi nomor notasi dulu, atau hilangkan centang langsung order.",
        "error",
      );
      return;
    }

    setSaving(true);

    try {
      const payload = {
        unit_id: targetUnit.id,
        sumber: "Input Manual",
        debitur: manualForm.debitur.trim().toUpperCase(),
        rekening_pinjaman: manualForm.rekeningPinjaman.trim(),
        jenis_migrasi: jenis,
        ...keKolomNomor(dms, manualForm),
        status_dokumen: manualForm.statusDokumen.trim() || "-",
        agunan_utama: manualForm.agunanUtama.trim() || "-",
        moral_obligation: manualForm.moralObligation.trim() || "-",
        mbu: manualForm.mbu.trim() || "-",
        status: manualForm.langsungOrder ? "LOCKED" : "AVAILABLE",
      };

      const { error } = await supabase.from("siatomic_data").insert(payload);

      if (error) {
        if (error.code === "23505") {
          throw new Error(
            "Debitur dan rekening tersebut sudah terdaftar pada unit ini.",
          );
        }
        throw error;
      }

      setActiveJkk(manualForm.jkk);
      setIsManualModalOpen(false);
      resetManualForm(manualForm.jkk);

      await loadRows(identity, unitList, manualForm.jkk);

      showToast(
        `Data manual "${payload.debitur}" berhasil ditambahkan${
          manualForm.langsungOrder ? " dan dikunci" : ""
        }.`,
      );
    } catch (error) {
      showToast(error.message || "Gagal menyimpan data manual.", "error");
    } finally {
      setSaving(false);
    }
  };

  const isSearchActive = searchQuery.trim().length > 0;

  const filteredData = useMemo(() => {
    const baseList =
      statusFilter === "LOCKED" ? lockedJkkItems : availableJkkItems;

    const query = normalizeText(searchQuery);

    return baseList.filter((item) => {
      if (!query) return true;

      return [
        item.debitur,
        item.rekeningPinjaman,
        item.label,
        item.statusDokumen,
        item.agunanUtama,
        item.moralObligation,
        item.mbu,
        item.lockedByName,
      ].some((value) => normalizeText(value).includes(query));
    });
  }, [statusFilter, lockedJkkItems, availableJkkItems, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredData.length / PAGE_SIZE));
  const safeCurrentPage = Math.min(currentPage, totalPages);

  const displayedData = useMemo(() => {
    if (isSearchActive) return filteredData;
    const start = (safeCurrentPage - 1) * PAGE_SIZE;
    return filteredData.slice(start, start + PAGE_SIZE);
  }, [filteredData, isSearchActive, safeCurrentPage]);

  const startRowNumber = isSearchActive
    ? 1
    : (safeCurrentPage - 1) * PAGE_SIZE + 1;

  const endRowNumber = isSearchActive
    ? filteredData.length
    : Math.min(safeCurrentPage * PAGE_SIZE, filteredData.length);

  const countJkk1 = agunanList.filter((item) => item.jkk === "JKK 1").length;
  const countJkk2 = agunanList.filter((item) => item.jkk === "JKK 2").length;

  const openManualModal = () => {
    resetManualForm(effectiveJkk);
    setIsManualModalOpen(true);
  };

  if (loading && !identity) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-100">
        <div className="flex items-center gap-3 text-sm font-semibold text-slate-600">
          <Loader2 className="w-5 h-5 animate-spin text-[#003d79]" />
          Memuat data Order Agunan...
        </div>
      </div>
    );
  }

  if (!identity) {
    return (
      <div className="min-h-screen bg-slate-100 p-4 flex items-center justify-center">
        <div className="bg-white rounded-2xl border border-red-200 p-5 max-w-md w-full">
          <AlertCircle className="w-8 h-8 text-red-600 mb-3" />
          <h2 className="font-bold text-slate-900">
            Tidak dapat membuka Order Agunan
          </h2>
          <p className="text-sm text-slate-600 mt-2">
            Periksa sesi login, status akun, dan role pengguna.
          </p>
          <button
            type="button"
            onClick={initialize}
            className="mt-4 px-4 py-2 rounded-lg bg-[#003d79] text-white text-sm font-bold"
          >
            Coba Lagi
          </button>
        </div>
      </div>
    );
  }

  // surat pengambilan agunan hanya dibuat oleh Admin
  const showLetterBuilder =
    isAdmin && statusFilter === "LOCKED" && lockedJkkItems.length > 0;

  return (
    <div className="min-h-screen bg-slate-100 pb-24 md:pb-12 font-sans text-slate-800">
      {toast && (
        <div className="fixed top-4 right-4 left-4 md:left-auto md:w-[440px] z-[80] print:hidden">
          <div
            className={`p-3.5 rounded-xl shadow-lg border flex items-start gap-2.5 text-xs font-semibold ${
              toast.type === "error"
                ? "bg-red-50 border-red-300 text-red-900"
                : "bg-emerald-50 border-emerald-300 text-emerald-900"
            }`}
          >
            {toast.type === "error" ? (
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            )}
            <span>{toast.message}</span>
          </div>
        </div>
      )}

      <main className="max-w-7xl mx-auto px-3 sm:px-4 pt-4 space-y-4">
        <div className="bg-white border border-slate-200 rounded-2xl px-4 py-3.5 shadow-sm print:hidden">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h1 className="text-base sm:text-xl font-extrabold tracking-tight text-[#003d79] uppercase">
                {dms ? "Siatomic & Order DMS" : "Siatomic & Order Agunan Manual"}
              </h1>
              <p className="text-[11px] text-slate-500 mt-1">
                {dms ? "Agunan yang dimigrasi lewat DMS, disimpan per folder dan rak" : "Agunan yang dimigrasi manual, disimpan per nomor notasi"}
              </p>
            </div>
            <button
              type="button"
              onClick={refreshData}
              disabled={loading}
              title="Muat ulang data"
              className="shrink-0 p-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw
                className={`w-4 h-4 ${loading ? "animate-spin" : ""}`}
              />
            </button>
          </div>
        </div>

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5 print:hidden">
          {/* TOMBOL JKK 1 & JKK 2 INDEPENDEN DARI TOPBAR */}
          <div
            className={`grid ${visibleJkk.length > 1 ? "grid-cols-2" : "grid-cols-1"} bg-white p-1 rounded-xl border border-slate-200 shadow-sm w-full md:w-80`}
          >
            {visibleJkk.map((jkk) => {
              const jumlah = jkk === "JKK 1" ? countJkk1 : countJkk2;
              const count = unitMenyusul && !jumlah ? "…" : jumlah;

              return (
                <button
                  key={jkk}
                  type="button"
                  onClick={() => handleSelectJkkButton(jkk)}
                  className={`py-2 px-3 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 ${
                    effectiveJkk === jkk
                      ? "bg-[#003d79] text-white shadow-sm"
                      : "text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  <span>{jkk}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] ${
                      effectiveJkk === jkk
                        ? "bg-amber-400 text-slate-900"
                        : "bg-slate-200 text-slate-700"
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-2 bg-white px-3 py-2 rounded-xl border border-slate-200 shadow-sm flex-1 sm:flex-initial">
              {isAdmin ? (
                <Shield className="w-4 h-4 text-amber-600 shrink-0" />
              ) : (
                <UserCheck className="w-4 h-4 text-emerald-600 shrink-0" />
              )}
              <div className="text-xs">
                <div className="font-bold text-slate-800">{identity.name}</div>
                <div className="text-[10px] text-slate-500">
                  {identity.role} ·{" "}
                  {isAdmin
                    ? "Akses seluruh unit"
                    : selectedUnit?.namaUnit || "Unit pengguna"}
                </div>
              </div>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleExcelUpload}
              className="hidden"
            />

            <input
              ref={paidOffInputRef}
              type="file"
              accept="image/*"
              multiple
              onChange={handlePaidOffFiles}
              className="hidden"
            />
            <input
              ref={paidOffCameraRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handlePaidOffFiles}
              className="hidden"
            />

            {canManage && (
              <div className="hidden md:flex items-center gap-2">
                {dms ? null : <button
                  type="button"
                  disabled={importing}
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs px-4 py-2.5 rounded-xl shadow-sm transition disabled:opacity-60"
                >
                  {importing ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <FileSpreadsheet className="w-4 h-4" />
                  )}
                  {importing ? "Mengimpor..." : "Import Excel"}
                </button>}

                <button
                  type="button"
                  onClick={openManualModal}
                  className="flex items-center gap-2 bg-amber-500 hover:bg-amber-600 text-slate-900 font-bold text-xs px-4 py-2.5 rounded-xl shadow-sm transition"
                >
                  <Plus className="w-4 h-4" /> Input Manual
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-2 print:hidden">
          {canManage && !dms && (
            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-bold text-xs shadow-sm"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-600" /> Template
              Excel
            </button>
          )}
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-bold text-xs shadow-sm"
          >
            <Download className="w-4 h-4 text-[#003d79]" /> Ekspor Excel
          </button>
        </div>

        {isPengawas && (
          <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 text-xs text-blue-900 print:hidden">
            Anda masuk sebagai Pengawas. Data hanya dapat dilihat dan tidak
            dapat diubah.
          </div>
        )}

        <div className="grid grid-cols-3 gap-2 print:hidden">
          <div className="bg-white border border-slate-200 rounded-xl p-2.5 sm:p-3">
            <p className="text-[11px] text-slate-500 font-medium">
              Total {effectiveJkk}
            </p>
            <p className="text-base sm:text-lg font-extrabold text-slate-900">
              {jkkData.length}
            </p>
          </div>
          <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-2.5 sm:p-3">
            <p className="text-[11px] text-emerald-800 font-medium">
              Bisa Di-order
            </p>
            <p className="text-base sm:text-lg font-extrabold text-emerald-700">
              {availableJkkItems.filter((item) => !item.belumBernomor).length}
            </p>
          </div>
          <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-2.5 sm:p-3">
            <p className="text-[11px] text-amber-900 font-medium">Terkunci</p>
            <p className="text-base sm:text-lg font-extrabold text-amber-700">
              {lockedJkkItems.length}
            </p>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-2.5 sm:p-3 shadow-sm flex flex-col sm:flex-row gap-2 print:hidden">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari Debitur, Rekening, Label, Agunan, Status Dokumen, atau MBU..."
              className="w-full pl-9 pr-8 py-2 rounded-lg border border-slate-300 focus:ring-2 focus:ring-[#003d79] focus:outline-none text-base sm:text-sm"
            />
            {isSearchActive && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Hapus pencarian"
                className="text-slate-400 hover:text-slate-700 absolute right-2.5 top-1/2 -translate-y-1/2"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => setStatusFilter("ALL")}
              className={`flex-1 sm:flex-none px-3.5 py-2 rounded-lg text-xs font-semibold border transition ${
                statusFilter === "ALL"
                  ? "bg-slate-800 text-white border-slate-800"
                  : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
              }`}
            >
              Semua ({availableJkkItems.length})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter("LOCKED")}
              className={`flex-1 sm:flex-none px-3.5 py-2 rounded-lg text-xs font-semibold border transition ${
                statusFilter === "LOCKED"
                  ? "bg-amber-500 text-slate-900 border-amber-500 font-bold"
                  : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
              }`}
            >
              Terkunci ({lockedJkkItems.length})
            </button>
          </div>
        </div>

        {belumBernomor.length > 0 ? (
          <button
            type="button"
            disabled={!canManage}
            onClick={() => setIsiNomor(belumBernomor)}
            className="inline-flex h-11 items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 text-sm font-semibold text-amber-900 hover:bg-amber-100 print:hidden"
          >
            <Tag className="h-4 w-4" />
            {belumBernomor.length} data belum berlabel
            {canManage ? <ChevronRight className="h-4 w-4" /> : null}
          </button>
        ) : null}

        <div className="flex items-center justify-between text-[11px] text-slate-600 px-1 print:hidden">
          {filteredData.length === 0 ? (
            <span>
              {statusFilter === "LOCKED"
                ? `Belum ada data terkunci pada ${effectiveJkk}.`
                : `Belum ada data tersedia pada ${effectiveJkk}.`}
            </span>
          ) : isSearchActive ? (
            <span>
              Mode Pencarian: menampilkan{" "}
              <b>semua {filteredData.length} hasil</b>
            </span>
          ) : (
            <span>
              Menampilkan data ke-<b>{startRowNumber}</b> s.d.{" "}
              <b>{endRowNumber}</b> dari <b>{filteredData.length}</b> data
              (maks. {PAGE_SIZE} / halaman)
            </span>
          )}
          {!isSearchActive && totalPages > 1 && (
            <span>
              Halaman <b>{safeCurrentPage}</b> / <b>{totalPages}</b>
            </span>
          )}
        </div>

        {/* MOBILE DATA LIST */}
        <div className="md:hidden bg-white rounded-2xl border border-slate-200 shadow-sm divide-y divide-slate-100 overflow-hidden print:hidden">
          {loading ? (
            <div className="p-8 text-center text-xs text-slate-500">
              <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2" />
              Memuat data...
            </div>
          ) : displayedData.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              Tidak ada data yang sesuai.
            </div>
          ) : (
            displayedData.map((item, index) => {
              const isLocked = item.status === "LOCKED";
              const isExpanded = expandedRowId === item.id;
              const allowableCancel = canCancelOrder(item);
              const rowNum = startRowNumber + index;

              return (
                <div
                  key={item.id}
                  className={isLocked ? "bg-amber-50/25" : "bg-white"}
                >
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedRowId(isExpanded ? null : item.id)
                    }
                    className="w-full px-3.5 py-3 text-left flex items-center justify-between gap-2.5 active:bg-slate-50 transition"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <span className="text-[11px] font-bold text-slate-400 mt-0.5 shrink-0 w-6">
                        {rowNum}.
                      </span>
                      <div className="min-w-0">
                        <div className="font-bold text-xs text-slate-900 truncate">
                          {item.debitur}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5 break-words">
                          Rek:{" "}
                          <span className="font-medium text-slate-700">
                            {item.rekeningPinjaman}
                          </span>{" "}
                          ·{" "}
                          {item.belumBernomor ? (
                            <span className="font-semibold text-amber-800">Belum berlabel</span>
                          ) : (
                            <>
                              {dms ? null : "Label: "}
                              <span className="font-semibold text-[#003d79]">{item.label}</span>
                            </>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-500 mt-1 truncate">
                          {item.tanggalMigrasi ? teksTersedia(item) : `Status dokumen: ${item.statusDokumen}`}
                        </div>
                        {item.belumLengkap ? (
                          <span className="mt-1 inline-flex items-center gap-1 rounded-md bg-amber-100 px-1.5 py-0.5 text-[11px] font-semibold text-amber-900">
                            <TriangleAlert className="h-3 w-3" /> Belum lengkap
                          </span>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {isLocked ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900">
                          <Lock className="w-2.5 h-2.5" /> Terkunci
                        </span>
                      ) : (
                        <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full ${item.belumBernomor ? "hidden" : "bg-emerald-100 text-emerald-800"}`}>
                          <Unlock className="w-2.5 h-2.5" /> Tersedia
                        </span>
                      )}
                      {isExpanded ? (
                        <ChevronUp className="w-4 h-4 text-slate-400" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-slate-400" />
                      )}
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="px-4 pb-3.5 pt-1 bg-slate-50/80 border-t border-slate-100 space-y-2.5 text-xs">
                      <div className="grid grid-cols-1 gap-2 bg-white p-3 rounded-xl border border-slate-200/80">
                        <div>
                          <span className="text-[10px] uppercase text-slate-400 font-bold block">
                            Status Dokumen (D)
                          </span>
                          <span className="font-semibold text-slate-800">
                            {item.statusDokumen}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] uppercase text-slate-400 font-bold block">
                            Agunan Utama (U)
                          </span>
                          <span className="whitespace-pre-line font-semibold text-slate-800">
                            {item.agunanUtama}
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-100">
                          <div>
                            <span className="text-[10px] uppercase text-slate-400 font-bold block">
                              Moral Obligation (X)
                            </span>
                            <span className="whitespace-pre-line font-medium text-slate-800">
                              {item.moralObligation}
                            </span>
                          </div>
                          <div>
                            <span className="text-[10px] uppercase text-slate-400 font-bold block">
                              MBU (AC)
                            </span>
                            <span className="font-medium text-slate-800">
                              {item.mbu}
                            </span>
                          </div>
                        </div>
                      </div>

                      {item.belumLengkap ? (
                        <Link
                          href={`/admin/daftar-migrasi-legal?${new URLSearchParams({ cari: item.rekeningPinjaman })}`}
                          className="flex min-h-11 items-center gap-2 rounded-lg bg-amber-100 px-3 py-2 text-xs font-semibold text-amber-900"
                        >
                          <TriangleAlert className="h-4 w-4 shrink-0" />
                          Masih ada agunan yang belum dimigrasi. Lihat di Migrasi Legal.
                        </Link>
                      ) : null}

                      {isLocked && (
                        <div className="text-[11px] bg-amber-100/80 text-amber-950 px-3 py-2 rounded-lg">
                          Dikunci oleh: <b>{item.lockedByName || "-"}</b>
                          <br />
                          {formatDate(item.lockedAt)}
                        </div>
                      )}

                      {isLocked && item.orderKeterangan ? (
                        <div className="rounded-lg bg-emerald-50 px-3 py-2 text-[11px] text-emerald-950 ring-1 ring-emerald-200">
                          <b>Order MKS:</b> {item.orderKeterangan} · {item.orderBukti.length} foto BDS
                          {item.orderCatatan ? (
                            <span className="mt-0.5 block text-emerald-900/80">Catatan: {item.orderCatatan}</span>
                          ) : null}
                        </div>
                      ) : null}

                      {canManage && (
                        <div className="flex flex-wrap gap-2">
                          {isLocked ? (
                            allowableCancel ? (
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => handleCancelOrder(item)}
                                className="flex-1 py-2.5 px-3 rounded-xl bg-amber-600 active:bg-amber-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 disabled:opacity-50"
                              >
                                <Unlock className="w-3.5 h-3.5" /> Batalkan
                                Order
                              </button>
                            ) : (
                              <div className="flex-1 py-2.5 px-3 rounded-xl bg-slate-200 text-slate-500 font-semibold text-xs flex items-center justify-center gap-1.5">
                                <Lock className="w-3.5 h-3.5" /> Dikunci MKS
                                Lain
                              </div>
                            )
                          ) : (
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => handleSelectOrder(item)}
                              className="flex-1 py-2.5 rounded-xl bg-[#003d79] active:bg-[#002b57] text-white font-bold text-xs flex items-center justify-center gap-1.5 disabled:opacity-50"
                            >
                              {item.belumBernomor ? (
                                <>
                                  <Tag className="w-4 h-4 text-amber-400" /> Isi nomor dulu
                                </>
                              ) : (
                                <>
                                  <Check className="w-4 h-4 text-amber-400" /> Pilih &amp; Order
                                </>
                              )}
                            </button>
                          )}

                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => openEditModal(item)}
                            className="py-2.5 px-3 rounded-xl bg-slate-200 active:bg-slate-300 text-slate-800 font-bold text-xs flex items-center justify-center gap-1.5"
                          >
                            <Pencil className="w-3.5 h-3.5" /> Edit
                          </button>

                          {isLocked && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  openPaidOffPicker(item.id, "camera")
                                }
                                className="py-2.5 px-3 rounded-xl bg-emerald-600 active:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-1.5"
                              >
                                <Camera className="w-3.5 h-3.5" /> Kamera
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  openPaidOffPicker(item.id, "gallery")
                                }
                                className="py-2.5 px-3 rounded-xl bg-emerald-600 active:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-1.5"
                              >
                                <ImagePlus className="w-3.5 h-3.5" /> Galeri
                                {paidOff[item.id]?.length
                                  ? ` (${paidOff[item.id].length})`
                                  : ""}
                              </button>
                            </>
                          )}

                          {isAdmin && (
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => handleDeleteItem(item)}
                              className="py-2.5 px-3 rounded-xl bg-red-600 active:bg-red-700 text-white font-bold text-xs flex items-center justify-center gap-1.5"
                            >
                              <Trash2 className="w-3.5 h-3.5" /> Hapus
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* DESKTOP TABLE — tanpa geser horizontal */}
        <div className="hidden md:block bg-white rounded-2xl border border-slate-200 shadow-sm print:hidden">
          <table className="w-full table-fixed border-collapse text-left text-xs">
            <colgroup>
              <col className="w-9" />
              <col className="w-[19%]" />
              <col className="w-[6%]" />
              <col className="w-[22%]" />
              <col className="w-[19%]" />
              <col className="w-[13%]" />
              <col />
            </colgroup>
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[10.5px]">
                <th className="py-3 px-2 text-center">No</th>
                <th className="py-3 px-2">Debitur &amp; Rekening</th>
                <th className="py-3 px-2">{dms ? "Folder / Rak" : "Label"}</th>
                <th className="py-3 px-2">Agunan Utama</th>
                <th className="py-3 px-2">Dokumen · Moral · MBU</th>
                <th className="py-3 px-2">Status Order</th>
                <th className="py-3 px-2 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500">
                    <Loader2 className="w-5 h-5 animate-spin inline-block mr-2" />
                    Memuat data...
                  </td>
                </tr>
              ) : displayedData.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500">
                    Tidak ada data yang sesuai.
                  </td>
                </tr>
              ) : (
                displayedData.map((item, index) => {
                  const isLocked = item.status === "LOCKED";
                  const allowableCancel = canCancelOrder(item);

                  return (
                    <tr
                      key={item.id}
                      className={
                        isLocked ? "bg-amber-50/30" : "hover:bg-slate-50/80"
                      }
                    >
                      <td className="py-3 px-2 text-center font-semibold text-slate-500 align-top">
                        {startRowNumber + index}
                      </td>
                      <td className="py-3 px-2 align-top break-words">
                        <div className="font-bold text-slate-900">
                          {item.debitur}
                        </div>
                        <div className="text-[11px] font-mono text-slate-600 mt-0.5 break-all">
                          {item.rekeningPinjaman}
                        </div>
                      </td>
                      <td className="py-3 px-2 align-top">
                        <span className="inline-block font-bold text-[#003d79] bg-blue-50 border border-blue-100 px-1.5 py-0.5 rounded break-all">
                          {item.belumBernomor ? "-" : dms ? `${item.nomorFolder} / ${item.nomorRak}` : item.label}
                        </span>
                      </td>
                      <td className="py-3 px-2 align-top font-semibold text-slate-800 break-words whitespace-pre-line">
                        {item.agunanUtama}
                      </td>
                      <td className="py-3 px-2 align-top text-[11px] text-slate-700 space-y-0.5 break-words">
                        <div>
                          <span className="text-slate-400">Dok:</span>{" "}
                          {item.statusDokumen}
                        </div>
                        <div>
                          <span className="text-slate-400">Moral:</span>{" "}
                          <span className="whitespace-pre-line">{item.moralObligation}</span>
                        </div>
                        <div>
                          <span className="text-slate-400">MBU:</span>{" "}
                          {item.mbu}
                        </div>
                      </td>
                      <td className="py-3 px-2 align-top">
                        {isLocked ? (
                          <div>
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-amber-100 text-amber-900">
                              <Lock className="w-3 h-3" /> Terkunci
                            </span>
                            <div className="text-[11px] font-semibold text-slate-800 mt-1 break-words">
                              {item.lockedByName || "-"}
                            </div>
                            <div className="text-[10px] text-slate-500">
                              {formatDate(item.lockedAt)}
                            </div>
                            {item.orderKeterangan ? (
                              <div className="mt-1 rounded-md bg-emerald-50 px-1.5 py-1 text-[10.5px] text-emerald-900 ring-1 ring-emerald-200">
                                <b>{item.orderKeterangan}</b> · {item.orderBukti.length} foto BDS
                                {item.orderCatatan ? <span className="block text-emerald-900/75">{item.orderCatatan}</span> : null}
                              </div>
                            ) : null}
                          </div>
                        ) : (
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold ${item.belumBernomor ? "bg-amber-100 text-amber-900" : "bg-emerald-100 text-emerald-800"}`}>
                            <Unlock className="w-3 h-3" /> {teksTersedia(item)}
                          </span>
                        )}
                        <TandaBelumLengkap item={item} />
                      </td>
                      <td className="py-3 px-2 align-top">
                        <div className="flex flex-wrap items-center justify-end gap-1">
                          {canManage &&
                            (isLocked ? (
                              allowableCancel ? (
                                <button
                                  type="button"
                                  disabled={saving}
                                  onClick={() => handleCancelOrder(item)}
                                  className="inline-flex items-center gap-1 bg-amber-600 hover:bg-amber-700 text-white font-bold px-2 py-1.5 rounded-lg text-[11px] transition disabled:opacity-50"
                                >
                                  <Unlock className="w-3.5 h-3.5" /> Batalkan
                                </button>
                              ) : (
                                <span
                                  title="Hanya MKS pemesan atau Admin yang dapat membatalkan"
                                  className="inline-flex items-center gap-1 bg-slate-200 text-slate-500 font-semibold px-2 py-1.5 rounded-lg text-[11px]"
                                >
                                  <Lock className="w-3.5 h-3.5" /> Terkunci
                                </span>
                              )
                            ) : (
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => handleSelectOrder(item)}
                                className="inline-flex items-center gap-1 bg-[#003d79] hover:bg-[#002b57] text-white font-bold px-2.5 py-1.5 rounded-lg text-[11px] transition disabled:opacity-50"
                              >
                                {item.belumBernomor ? (
                                  <>
                                    <Tag className="w-3.5 h-3.5 text-amber-400" /> Isi nomor
                                  </>
                                ) : (
                                  <>
                                    <Check className="w-3.5 h-3.5 text-amber-400" /> Pilih
                                  </>
                                )}
                              </button>
                            ))}

                          {canManage && isLocked && (
                            <button
                              type="button"
                              onClick={() => openPaidOffPicker(item.id)}
                              title="Unggah bukti paid off"
                              className="inline-flex items-center gap-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-2 py-1.5 rounded-lg text-[11px] transition"
                            >
                              <ImagePlus className="w-3.5 h-3.5" />
                              {paidOff[item.id]?.length
                                ? paidOff[item.id].length
                                : "Bukti"}
                            </button>
                          )}

                          {canManage && (
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => openEditModal(item)}
                              title="Edit nama, rekening, agunan"
                              className="inline-flex items-center bg-slate-100 hover:bg-slate-200 text-slate-700 p-1.5 rounded-lg transition"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {isAdmin && (
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => handleDeleteItem(item)}
                              title="Hapus data (khusus Admin)"
                              className="inline-flex items-center bg-red-600 hover:bg-red-700 text-white p-1.5 rounded-lg transition"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {!isSearchActive && totalPages > 1 && (
          <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 shadow-sm flex items-center justify-between gap-2 text-xs print:hidden">
            <button
              type="button"
              disabled={safeCurrentPage === 1}
              onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 font-semibold text-slate-700 disabled:opacity-40 hover:bg-slate-50"
            >
              <ChevronLeft className="w-4 h-4" /> Sebelumnya
            </button>

            <div className="flex items-center gap-1 overflow-x-auto max-w-[180px] sm:max-w-none">
              {Array.from({ length: totalPages }, (_, index) => index + 1).map(
                (page) => (
                  <button
                    key={page}
                    type="button"
                    onClick={() => setCurrentPage(page)}
                    className={`w-8 h-8 rounded-lg font-bold text-xs shrink-0 transition ${
                      safeCurrentPage === page
                        ? "bg-[#003d79] text-white"
                        : "text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    {page}
                  </button>
                ),
              )}
            </div>

            <button
              type="button"
              disabled={safeCurrentPage === totalPages}
              onClick={() =>
                setCurrentPage((page) => Math.min(totalPages, page + 1))
              }
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 font-semibold text-slate-700 disabled:opacity-40 hover:bg-slate-50"
            >
              Berikutnya <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {showLetterBuilder && (
          <AgunanLetterBuilder
            items={lockedJkkItems}
            effectiveJkk={effectiveJkk}
            unitList={unitList}
            isAdmin={isAdmin}
            canManage={canManage}
            paidOff={paidOff}
            openPaidOffPicker={openPaidOffPicker}
            removePaidOffImage={removePaidOffImage}
            showToast={showToast}
            userName={identity.name}
            onMoved={handleMovedToHistory}
          />
        )}
      </main>

      {/* BOTTOM FLOATING BAR MOBILE */}
      {canManage && (
        <div className="fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 p-3 flex gap-2.5 md:hidden shadow-lg print:hidden">
          {dms ? null : <button
            type="button"
            disabled={importing}
            onClick={() => fileInputRef.current?.click()}
            className="flex-1 flex items-center justify-center gap-1.5 bg-emerald-600 active:bg-emerald-700 text-white font-bold text-xs py-3 rounded-xl shadow-sm disabled:opacity-60"
          >
            {importing ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Upload className="w-4 h-4" />
            )}
            {importing ? "Mengimpor..." : "Import Excel"}
          </button>}
          <button
            type="button"
            onClick={openManualModal}
            className="flex-1 flex items-center justify-center gap-1.5 bg-amber-500 active:bg-amber-600 text-slate-900 font-bold text-xs py-3 rounded-xl shadow-sm"
          >
            <Plus className="w-4 h-4" /> Input Manual
          </button>
        </div>
      )}

      {isiNomor ? (
        <IsiNomor
          items={isiNomor}
          dms={dms}
          unit={effectiveJkk}
          onClose={() => setIsiNomor(null)}
          onSelesai={async (jumlah) => {
            if (jumlah) showToast(`${jumlah} nomor tersimpan.`);
            await loadRows(identity, unitList, effectiveJkk);
          }}
        />
      ) : null}

      {/* MODAL EDIT DATA */}
      {editForm && (
        <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/60 p-0 md:p-4 print:hidden">
          <LapisKembali tutup={() => setEditForm(null)} />
          <form
            onSubmit={handleEditSubmit}
            className="bg-white w-full md:max-w-lg rounded-t-2xl md:rounded-2xl max-h-[90vh] flex flex-col shadow-2xl"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-slate-800 text-base">
                  Edit Data Agunan
                </h3>
                <p className="text-xs text-slate-500">
                  Perbaiki nama, rekening, nomor, dan agunan ({editForm.jkk})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditForm(null)}
                className="p-2 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-sm">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nama Debitur *
                </label>
                <input
                  type="text"
                  required
                  value={editForm.debitur}
                  onChange={(e) =>
                    setEditForm((prev) => ({
                      ...prev,
                      debitur: e.target.value,
                    }))
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-base"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Rekening Pinjaman *
                </label>
                <input
                  type="tel"
                  inputMode="numeric"
                  required
                  value={editForm.rekeningPinjaman}
                  onChange={(e) =>
                    setEditForm((prev) => ({
                      ...prev,
                      rekeningPinjaman: e.target.value,
                    }))
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-base font-mono"
                />
              </div>

              <IsianNomor dms={dms} nilai={editForm.nomor} onUbah={(nomor) => setEditForm((prev) => ({ ...prev, nomor }))} />

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Agunan Utama (satu agunan per baris)
                </label>
                <textarea
                  rows={5}
                  value={editForm.agunanUtama}
                  onChange={(e) =>
                    setEditForm((prev) => ({
                      ...prev,
                      agunanUtama: e.target.value,
                    }))
                  }
                  placeholder={"SHM NO 123 AN NAMA\nSHM NO 124 AN NAMA"}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-base"
                />
              </div>
            </div>

            <div className="p-4 border-t border-slate-200 bg-slate-50 rounded-b-2xl">
              <button
                type="submit"
                disabled={saving}
                className="w-full flex items-center justify-center gap-2 bg-[#003d79] hover:bg-[#002b57] text-white font-bold py-3 rounded-xl text-sm shadow disabled:opacity-60"
              >
                {saving ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Check className="w-4 h-4" />
                )}
                {saving ? "Menyimpan..." : "Simpan Perubahan"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL INPUT MANUAL */}
      {isManualModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/60 backdrop-blur-xs p-0 md:p-4 print:hidden">
          <LapisKembali tutup={() => setIsManualModalOpen(false)} />
          <form
            onSubmit={handleManualSubmit}
            className="bg-white w-full md:max-w-lg rounded-t-2xl md:rounded-2xl max-h-[90vh] flex flex-col shadow-2xl"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-slate-800 text-base">
                  Input Manual Order Agunan
                </h3>
                <p className="text-xs text-slate-500">
                  Tambahkan baris baru ke {manualForm.jkk}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsManualModalOpen(false)}
                className="p-2 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-sm">
              {isAdmin && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Pilih JKK
                  </label>
                  <div className="grid grid-cols-2 gap-2.5">
                    {JKK_TABS.map((ver) => (
                      <button
                        type="button"
                        key={ver}
                        onClick={() =>
                          setManualForm((prev) => ({
                            ...prev,
                            jkk: ver,
                            mbu:
                              ver === "JKK 1"
                                ? "KCP MMU Kuamang Kuning 1"
                                : "MBU Kuamang Kuning 2",
                          }))
                        }
                        className={`py-2.5 rounded-xl border font-bold text-xs transition ${
                          manualForm.jkk === ver
                            ? "bg-[#003d79] text-white border-[#003d79]"
                            : "bg-white text-slate-700 border-slate-300"
                        }`}
                      >
                        {ver}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Debitur (Kolom A) *
                </label>
                <input
                  type="text"
                  required
                  value={manualForm.debitur}
                  onChange={(e) =>
                    setManualForm((prev) => ({
                      ...prev,
                      debitur: e.target.value,
                    }))
                  }
                  placeholder="Nama lengkap debitur"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-base"
                />
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Rekening Pinjaman (B) *
                  </label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    required
                    value={manualForm.rekeningPinjaman}
                    onChange={(e) =>
                      setManualForm((prev) => ({
                        ...prev,
                        rekeningPinjaman: e.target.value,
                      }))
                    }
                    placeholder="1100100..."
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-base"
                  />
                </div>
              </div>

              <IsianNomor dms={dms} nilai={manualForm} onUbah={(nilai) => setManualForm(nilai)} />

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Status Dokumen (Kolom D)
                </label>
                <input
                  type="text"
                  value={manualForm.statusDokumen}
                  onChange={(e) =>
                    setManualForm((prev) => ({
                      ...prev,
                      statusDokumen: e.target.value,
                    }))
                  }
                  placeholder="Contoh: Tersedia / #N/A"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-base"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Agunan Utama (Kolom U)
                </label>
                <input
                  type="text"
                  value={manualForm.agunanUtama}
                  onChange={(e) =>
                    setManualForm((prev) => ({
                      ...prev,
                      agunanUtama: e.target.value,
                    }))
                  }
                  placeholder="SHM NO. ... A/N ..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-base"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Moral Obligation (Kolom X)
                  </label>
                  <input
                    type="text"
                    value={manualForm.moralObligation}
                    onChange={(e) =>
                      setManualForm((prev) => ({
                        ...prev,
                        moralObligation: e.target.value,
                      }))
                    }
                    placeholder="SHT I / SKMHT..."
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-base"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    MBU (Kolom AC)
                  </label>
                  <input
                    type="text"
                    value={manualForm.mbu}
                    onChange={(e) =>
                      setManualForm((prev) => ({
                        ...prev,
                        mbu: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-base"
                  />
                </div>
              </div>

              <label className="flex items-center gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer">
                <input
                  type="checkbox"
                  checked={manualForm.langsungOrder}
                  onChange={(e) =>
                    setManualForm((prev) => ({
                      ...prev,
                      langsungOrder: e.target.checked,
                    }))
                  }
                  className="w-5 h-5 rounded text-[#003d79]"
                />
                <div className="text-xs">
                  <div className="font-bold text-slate-800">
                    Langsung Order &amp; Kunci atas nama saya
                  </div>
                  <div className="text-slate-500">
                    Dikunci atas nama <b>{identity.name}</b>
                  </div>
                </div>
              </label>
            </div>

            <div className="p-4 border-t border-slate-200 bg-slate-50 rounded-b-2xl">
              <button
                type="submit"
                disabled={saving}
                className="w-full flex items-center justify-center gap-2 bg-[#003d79] hover:bg-[#002b57] text-white font-bold py-3 rounded-xl text-sm shadow disabled:opacity-60"
              >
                {saving ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Check className="w-4 h-4" />
                )}
                {saving ? "Menyimpan..." : "Simpan Data Agunan"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
