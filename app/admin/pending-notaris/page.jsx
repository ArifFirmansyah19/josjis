"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Search,
  Plus,
  Pencil,
  Trash2,
  X,
  RefreshCw,
  Database,
  Building2,
  FileText,
  CheckCircle2,
  Clock3,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Save,
  UserRound,
  Landmark,
  Upload,
  Download,
  FileSpreadsheet,
  Check,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useUnit } from "@/components/UnitContext";
import { useCariUrl } from "@/lib/cari-url";
import { LapisKembali } from "@/lib/kembali";

// pustaka Excel baru dimuat saat ekspor/impor dipakai
let XLSX;
async function muatXlsx() {
  XLSX ??= await import("xlsx");
}

const UNITS = [
  {
    id: "e2b50285-3bd4-4f78-bbde-c299f92ae1e8",
    kode: "JKK1",
    nama: "Kuamang Kuning 1",
    mbu: "Kuamang Kuning 1",
    kode_mbu: "11081A",
  },
  {
    id: "0baec32b-1845-45f3-bcc0-d2202b0b5976",
    kode: "JKK2",
    nama: "Kuamang Kuning 2",
    mbu: "Kuamang Kuning 2",
    kode_mbu: "11081B",
  },
];

const PAGE_SIZE = 20;

const EMPTY_AGUNAN = () => ({
  id: null,
  pk_agunan_id: null,
  jenis_agunan: "",
  nomor_agunan: "",
  lokasi_agunan: "",
  nama_pemilik: "",
  status_pengikatan: "PENDING",
});

const EMPTY_FORM = (unit) => ({
  id: null,
  unit_id: unit.id,
  kode_unit: unit.kode,
  pk_id: null,
  mbu: unit.mbu,
  kode_mbu: unit.kode_mbu,
  cif: "",
  norek: "",
  nama: "",
  produk: "",
  status_pending_pengikatan: "PENDING",
  nomor_covernote: "",
  tanggal_covernote: "",
  tahun_covernote: "",
  notaris_id: "",
  bulan_order_notaris: "",
  nominal_pengikatan: "",
  limit_kredit: "",
  jenis_migrasi_legal: "",
  nomor_rak: "",
  nomor_folder: "",
  nomor_notasi: "",
  posisi_agunan: "",
  migrasi_ulang: "",
  agunan: [EMPTY_AGUNAN()],
});

const inputClass =
  "w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

const selectClass = inputClass;

const clean = (value) =>
  value === null || value === undefined ? "" : String(value).trim();

const normalize = (value) => clean(value).toLowerCase().replace(/\s+/g, "");

const normalizeNotarisName = (value) =>
  clean(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(
      /\b(s\.?\s*h\.?|m\.?\s*kn\.?|m\.?\s*h\.?|notaris|ppat|dr\.?|drs\.?|ir\.?|hj\.?|h\.?)\b/gi,
      " ",
    )
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .sort()
    .join(" ");

const parseNumber = (value) => {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;

  let text = String(value).trim();
  if (!text) return null;

  text = text.replace(/[^\d,.-]/g, "");

  if (text.includes(".") && text.includes(",")) {
    text = text.replace(/\./g, "").replace(",", ".");
  } else if (text.includes(",")) {
    text = text.replace(",", ".");
  }

  const result = Number(text);
  return Number.isFinite(result) ? result : null;
};

const roundJuta = (num) => Number(Number(num).toFixed(4));

/**
 * Sinkronisasi dua arah Limit Kredit (Juta) <-> Nominal Pengikatan (125% dalam Juta)
 */
const syncLimitAndPengikatan = (limitRaw, pengikatanRaw, lastEdited = null) => {
  const limNum = parseNumber(limitRaw);
  const pengNum = parseNumber(pengikatanRaw);

  if (lastEdited === "limit") {
    if (limNum === null) return { limit_kredit: "", nominal_pengikatan: "" };
    return {
      limit_kredit: limitRaw,
      nominal_pengikatan: String(roundJuta(limNum * 1.25)),
    };
  }

  if (lastEdited === "pengikatan") {
    if (pengNum === null) return { limit_kredit: "", nominal_pengikatan: "" };
    return {
      limit_kredit: String(roundJuta(pengNum / 1.25)),
      nominal_pengikatan: pengikatanRaw,
    };
  }

  if (limNum !== null && pengNum === null) {
    return {
      limit_kredit: String(roundJuta(limNum)),
      nominal_pengikatan: String(roundJuta(limNum * 1.25)),
    };
  }

  if (pengNum !== null && limNum === null) {
    return {
      limit_kredit: String(roundJuta(pengNum / 1.25)),
      nominal_pengikatan: String(roundJuta(pengNum)),
    };
  }

  if (limNum !== null && pengNum !== null) {
    return {
      limit_kredit: String(roundJuta(limNum)),
      nominal_pengikatan: String(roundJuta(pengNum)),
    };
  }

  return { limit_kredit: "", nominal_pengikatan: "" };
};

const moneyJuta = (value) => {
  const num = parseNumber(value);
  if (num === null) return "-";
  return `${num.toLocaleString("id-ID", { maximumFractionDigits: 4 })} Jt`;
};

const moneyRupiah = (value) => {
  if (value === null || value === undefined || value === "") return "-";
  return `Rp ${Number(value).toLocaleString("id-ID")}`;
};

const dateID = (value) => {
  if (!value) return "-";
  const d = new Date(`${String(value).slice(0, 10)}T00:00:00`);
  return Number.isNaN(d.getTime())
    ? value
    : d.toLocaleDateString("id-ID", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      });
};

const mainStatus = (agunan = []) => {
  if (!agunan.length) return "PENDING";

  const done = agunan.filter((a) => a.status_pengikatan === "SELESAI").length;

  if (done === agunan.length) return "SELESAI";
  if (done > 0) return "SELESAI_SEBAGIAN";
  return "PENDING";
};

const statusLabel = (value) =>
  ({
    PENDING: "Pending",
    SELESAI_SEBAGIAN: "Selesai Sebagian",
    SELESAI: "Selesai",
    PROSES: "Proses",
  })[value] ||
  value ||
  "-";

function StatusPill({ value }) {
  const cls =
    value === "SELESAI"
      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
      : value === "SELESAI_SEBAGIAN" || value === "PROSES"
        ? "border-amber-200 bg-amber-50 text-amber-700"
        : "border-rose-200 bg-rose-50 text-rose-700";

  const Icon =
    value === "SELESAI"
      ? CheckCircle2
      : value === "PENDING"
        ? Clock3
        : AlertCircle;

  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-semibold ${cls}`}
    >
      <Icon className="h-3.5 w-3.5" />
      {statusLabel(value)}
    </span>
  );
}

function Field({ label, children, className = "" }) {
  return (
    <label className={`block min-w-0 ${className}`}>
      <span className="mb-1.5 block text-xs font-semibold text-slate-600">
        {label}
      </span>
      {children}
    </label>
  );
}

const parseExcelDate = (value) => {
  if (!value) return "";

  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }

  if (typeof value === "number") {
    const parsed = XLSX.SSF.parse_date_code(value);
    if (parsed) {
      return `${parsed.y}-${String(parsed.m).padStart(2, "0")}-${String(
        parsed.d,
      ).padStart(2, "0")}`;
    }
  }

  const text = clean(value);
  if (!text) return "";

  if (/^\d{4}-\d{1,2}-\d{1,2}/.test(text)) {
    const [y, m, d] = text.slice(0, 10).split("-");
    return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  }

  const partsMatch = text.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (partsMatch) {
    let [, first, second, y] = partsMatch;
    if (y.length === 2) y = `20${y}`;

    const a = Number(first);
    const b = Number(second);

    let month = a;
    let day = b;

    // Jika format MM/DD/YYYY (bulan <= 12 dan hari > 12), tukar posisi
    if (a <= 12 && b > 12) {
      month = b > 12 && a <= 12 ? a : b;
      month = a;
      day = b;
    } else if (a > 12 && b <= 12) {
      // Format DD/MM/YYYY
      day = a;
      month = b;
    }

    // Validasi rentang bulan & tanggal sebelum dikembalikan
    if (month < 1 || month > 12 || day < 1 || day > 31) {
      return "";
    }

    return `${y}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  }

  return "";
};

const getUnitFromMBU = (value) => {
  const text = clean(value).toLowerCase();

  if (
    text.includes("kuamang kuning 1") ||
    text.includes("jkk 1") ||
    text.includes("jkk1")
  ) {
    return UNITS[0];
  }

  if (
    text.includes("kuamang kuning 2") ||
    text.includes("jkk 2") ||
    text.includes("jkk2")
  ) {
    return UNITS[1];
  }

  return null;
};

/*
 * Memisahkan beberapa agunan dalam kolom P.
 * Pemisah koma hanya dianggap sebagai agunan baru jika
 * setelahnya diawali jenis dokumen/agunan yang dikenal.
 * Koma dalam nama pemilik tetap dipertahankan.
 */
const parseAgunanColumnP = (value, statusExcel = "", colorInfo = null) => {
  const text = clean(value);
  if (!text) return [];

  const normalizedStatus = clean(statusExcel).toLowerCase();
  const allDone =
    normalizedStatus.includes("selesai") &&
    !normalizedStatus.includes("sebagian");

  const boundary =
    /,\s*(?=(?:(?:APHT|APHB|SKMHT|HT|ROYA|HAK\s+TANGGUNGAN|HIBAH|TURUN\s+WARIS)\s*(?:\/\s*|\s+))?(?:SHM(?:\s*NIB)?|SHGB|HGB|AJB|SKT|BPKB|SERTIFIKAT)\b)/gi;

  const parts = text
    .split(boundary)
    .map((v) => v.trim())
    .filter(Boolean);

  const isMulti = parts.length > 1;
  const redSegments = Array.isArray(colorInfo?.redSegments)
    ? colorInfo.redSegments
    : [];
  const isWholeCellRed = Boolean(colorInfo?.isWholeCellRed);

  return parts.map((rawPart) => {
    let part = rawPart;
    let itemStatus = allDone ? "SELESAI" : "PENDING";

    // Khusus agunan > 1: teks merah/selesai -> SELESAI, hitam/pending -> PENDING
    if (isMulti) {
      const markerMatch = part.match(
        /[\[\(]\s*(SELESAI|PENDING|MERAH|HITAM)\s*[\]\)]\s*$/i,
      );

      if (markerMatch) {
        const marker = markerMatch[1].toUpperCase();
        itemStatus =
          marker === "SELESAI" || marker === "MERAH" ? "SELESAI" : "PENDING";
        part = part.replace(markerMatch[0], "").trim();
      } else {
        const partLower = clean(part).toLowerCase();
        const matchesRedSegment = redSegments.some((seg) => {
          const s = clean(seg).toLowerCase();
          return s && (partLower.includes(s) || s.includes(partLower));
        });

        itemStatus =
          isWholeCellRed || matchesRedSegment ? "SELESAI" : "PENDING";
      }
    }

    const typeMatch = part.match(
      /\b(SHM\s*NIB|SHM|SHGB|HGB|AJB|SKT|BPKB|SERTIFIKAT)\b/i,
    );

    return {
      id: null,
      pk_agunan_id: null,
      jenis_agunan: typeMatch
        ? typeMatch[1].toUpperCase().replace(/\s+/g, " ")
        : "",
      nomor_agunan: part,
      lokasi_agunan: "",
      nama_pemilik: "",
      status_pengikatan: itemStatus,
    };
  });
};

const serializeAgunanColumnP = (agunan = []) =>
  agunan
    .map((a) => {
      const type = clean(a.jenis_agunan);
      const number = clean(a.nomor_agunan);
      const location = clean(a.lokasi_agunan);
      const owner = clean(a.nama_pemilik);

      return [
        type,
        number ? `No. ${number}` : "",
        location ? `/Desa ${location}` : "",
        owner ? `an ${owner}` : "",
      ]
        .filter(Boolean)
        .join(" ");
    })
    .filter(Boolean)
    .join(", ");

const getExcelHeaders = () => [
  "Region",
  "Area",
  "Cluster",
  "Mbu",
  "Kode Mbu",
  "Cabang Reguler",
  "Kode Cabang",
  "CIFNO",
  "NOREK",
  "Nama",
  "Produk",
  "Status Pending Pengikatan",
  "Nomor Covernote",
  "Tanggal Covernote",
  "Nama Notaris",
  "Dokumen Pengikatan",
  "Nominal Pengikatan",
  "Komitmen Penyelesaian Notaris",
  "Tahun Covernote",
  "Penyebab Belum Selesai / Masih Pending",
  "Apabila Lainya (Kolom T) Jelaskan",
  "Limit Pinjaman (Juta)",
  "Jenis Migrasi Legal",
  "Nomor Rak",
  "Nomor Folder",
  "Nomor Notasi",
  "Posisi Agunan",
  "Migrasi Ulang",
];

// Supabase membatasi 1000 baris per permintaan: diambil bertahap supaya tidak ada yang hilang
async function semuaBaris(buat) {
  const data = [];
  for (let dari = 0; ; dari += 1000) {
    const hasil = await buat().range(dari, dari + 999);
    if (hasil.error) return { data: null, error: hasil.error };
    data.push(...hasil.data);
    if (hasil.data.length < 1000) return { data, error: null };
  }
}

export default function PendingNotarisPage() {
  const { activeUnit } = useUnit();
  const unitTopbar = UNITS.find((u) => u.kode === activeUnit.value) || UNITS[0];
  const [unit, setUnit] = useState(unitTopbar);
  // mengikuti unit aktif di bar atas
  useEffect(() => setUnit(unitTopbar), [unitTopbar]);
  const [allRecords, setAllRecords] = useState([]);
  const records = useMemo(
    () => allRecords.filter((r) => r.unit_id === unit.id),
    [allRecords, unit.id],
  );

  const unitTotals = useMemo(() => {
    const jkk1 = allRecords.filter((r) => r.kode_unit === "JKK1").length;
    const jkk2 = allRecords.filter((r) => r.kode_unit === "JKK2").length;
    return {
      jkk1,
      jkk2,
      gabungan: jkk1 + jkk2,
    };
  }, [allRecords]);
  const [notaris, setNotaris] = useState([]);
  // PK kedua unit dimuat sekali, jadi ganti unit tidak perlu memuat ulang
  const [semuaPk, setSemuaPk] = useState([]);
  const pkOptions = useMemo(() => semuaPk.filter((pk) => pk.unit_id === unit.id), [semuaPk, unit.id]);
  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState("SEMUA");
  useCariUrl((cari) => {
    setSearch(cari);
    setFilterStatus("SEMUA");
  });
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [modal, setModal] = useState(false);
  const [pkModal, setPkModal] = useState(false);
  const [detail, setDetail] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [form, setForm] = useState(() => EMPTY_FORM(UNITS[0]));
  const [importPreview, setImportPreview] = useState(null);
  const fileInputRef = useRef(null);

  const notify = (message) => {
    setToast(message);
    window.setTimeout(() => setToast(""), 3500);
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    const [dataRes, notarisRes, pkRes] = await Promise.all([
      semuaBaris(() =>
        supabase
          .from("pending_notaris")
          .select("*, pending_notaris_agunan(*)")
          .order("urutan_tampil", { ascending: false })
          .order("id"),
      ),
      supabase
        .from("notaris")
        .select("id,nama_notaris,jabatan,jenis_rekanan")
        .order("nama_notaris", { ascending: true }),
      supabase
        .from("pk")
        .select(
          "id,unit_id,cif,nama_debitur,nomor_pk,rekening_kredit,limit_kredit,status_pk,notaris_id",
        )
        .eq("status_pk", "AKTIF")
        .gt("limit_kredit", 200000000)
        .order("nama_debitur", { ascending: true }),
    ]);

    if (dataRes.error) {
      setError(`Gagal memuat Pending Notaris: ${dataRes.error.message}`);
    } else {
      const notarisById = new Map((notarisRes.data || []).map((n) => [n.id, n]));
      setAllRecords(
        (dataRes.data || []).map((row) => ({
          ...row,
          notaris: notarisById.get(row.notaris_id) || null,
          agunan: row.pending_notaris_agunan || [],
        })),
      );
    }

    if (notarisRes.error) {
      setError((prev) => prev || `Master notaris: ${notarisRes.error.message}`);
    } else {
      setNotaris(notarisRes.data || []);
    }

    if (pkRes.error) {
      setError((prev) => prev || `Database PK: ${pkRes.error.message}`);
    } else {
      setSemuaPk(pkRes.data || []);
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    setPage(1);
  }, [unit, search, filterStatus]);

  const summary = useMemo(
    () => ({
      semua: records.length,
      pending: records.filter((r) => r.status_pending_pengikatan === "PENDING")
        .length,
      sebagian: records.filter(
        (r) => r.status_pending_pengikatan === "SELESAI_SEBAGIAN",
      ).length,
      selesai: records.filter((r) => r.status_pending_pengikatan === "SELESAI")
        .length,
      agunanDua: records.filter((r) => (r.agunan || []).length === 2).length,
      belumMigrasiUlang: records.filter(
        (r) => String(r.migrasi_ulang || "").toLowerCase() === "belum",
      ).length,
      sudahMigrasiUlang: records.filter(
        (r) => String(r.migrasi_ulang || "").toLowerCase() === "sudah",
      ).length,
    }),
    [records],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();

    return records.filter((r) => {
      const migrasiVal = String(r.migrasi_ulang || "").toLowerCase();

      if (filterStatus === "AGUNAN_2") {
        if ((r.agunan || []).length !== 2) return false;
      } else if (filterStatus === "BELUM_MIGRASI_ULANG") {
        if (migrasiVal !== "belum") return false;
      } else if (filterStatus === "SUDAH_MIGRASI_ULANG") {
        if (migrasiVal !== "sudah") return false;
      } else if (
        filterStatus !== "SEMUA" &&
        r.status_pending_pengikatan !== filterStatus
      ) {
        return false;
      }

      if (!q) return true;

      const agunanText = (r.agunan || [])
        .map((a) =>
          [
            a.jenis_agunan,
            a.nomor_agunan,
            a.lokasi_agunan,
            a.nama_pemilik,
          ].join(" "),
        )
        .join(" ");

      return [
        r.nama,
        r.cif,
        r.norek,
        r.nomor_covernote,
        r.notaris?.nama_notaris,
        r.migrasi_ulang,
        agunanText,
      ].some((v) =>
        String(v || "")
          .toLowerCase()
          .includes(q),
      );
    });
  }, [records, search, filterStatus]);

  const displayedRows = useMemo(() => {
    const getOrderValue = (row) => {
      const val = Number(row.urutan_tampil ?? row.excel_row_order ?? 0);
      return Number.isFinite(val) ? val : 0;
    };

    return [...filtered].sort((a, b) => {
      const orderDiff = getOrderValue(b) - getOrderValue(a);
      if (orderDiff !== 0) return orderDiff;

      const timeDiff =
        new Date(b.created_at || 0).getTime() -
        new Date(a.created_at || 0).getTime();
      if (timeDiff !== 0) return timeDiff;

      return String(b.id || "").localeCompare(String(a.id || ""));
    });
  }, [filtered]);

  const totalPages = Math.max(1, Math.ceil(displayedRows.length / PAGE_SIZE));
  const visible = displayedRows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const openCreate = () => {
    setForm(EMPTY_FORM(unit));
    setDetail(null);
    setModal(true);
  };

  const openEdit = (row) => {
    const synced = syncLimitAndPengikatan(
      row.limit_kredit,
      row.nominal_pengikatan,
    );
    setForm({
      ...EMPTY_FORM(unit),
      ...row,
      limit_kredit: synced.limit_kredit,
      nominal_pengikatan: synced.nominal_pengikatan,
      notaris_id: row.notaris_id || "",
      agunan: row.agunan?.length
        ? row.agunan.map((a) => ({ ...a }))
        : [EMPTY_AGUNAN()],
    });
    setDetail(null);
    setModal(true);
  };

  const choosePK = async (pk) => {
    const { data: collateral, error: collateralError } = await supabase
      .from("pk_agunan")
      .select(
        "id,jenis_agunan,nomor_sertifikat,alamat_agunan,desa_kelurahan,nama_pemilik,status_pengikatan",
      )
      .eq("pk_id", pk.id);

    if (collateralError) {
      notify(`Gagal mengambil agunan PK: ${collateralError.message}`);
      return;
    }

    const limitJuta =
      pk.limit_kredit === null || pk.limit_kredit === undefined
        ? ""
        : String(roundJuta(Number(pk.limit_kredit) / 1000000));
    const synced = syncLimitAndPengikatan(limitJuta, "", "limit");

    setForm((prev) => ({
      ...prev,
      pk_id: pk.id,
      unit_id: unit.id,
      kode_unit: unit.kode,
      cif: pk.cif || "",
      norek: pk.rekening_kredit || "",
      nama: pk.nama_debitur || "",
      limit_kredit: synced.limit_kredit,
      nominal_pengikatan: synced.nominal_pengikatan,
      notaris_id: pk.notaris_id || prev.notaris_id,
      agunan: collateral?.length
        ? collateral.map((a) => ({
            id: null,
            pk_agunan_id: a.id,
            jenis_agunan: a.jenis_agunan || "",
            nomor_agunan: a.nomor_sertifikat || "",
            lokasi_agunan: [a.alamat_agunan, a.desa_kelurahan]
              .filter(Boolean)
              .join(", "),
            nama_pemilik: a.nama_pemilik || "",
            status_pengikatan:
              a.status_pengikatan === "SELESAI" ? "SELESAI" : "PENDING",
          }))
        : [EMPTY_AGUNAN()],
    }));

    setPkModal(false);
    setModal(true);
  };

  const updateAgunan = (index, key, value) => {
    setForm((prev) => ({
      ...prev,
      agunan: prev.agunan.map((a, i) =>
        i === index ? { ...a, [key]: value } : a,
      ),
    }));
  };

  const saveRecord = async (event) => {
    event.preventDefault();

    if (!form.nama.trim()) return notify("Nama debitur wajib diisi.");
    if (!form.unit_id) return notify("Unit wajib dipilih.");

    setSaving(true);

    const status = mainStatus(form.agunan);
    const synced = syncLimitAndPengikatan(
      form.limit_kredit,
      form.nominal_pengikatan,
    );

    // Hitung urutan_tampil terbesar dari semua data yang sudah ada (khusus data baru)
    const maxUrutan = allRecords.reduce((max, item) => {
      const orderVal = Number(item.urutan_tampil ?? item.excel_row_order ?? 0);
      return Math.max(max, Number.isFinite(orderVal) ? orderVal : 0);
    }, 0);

    const payload = {
      unit_id: unit.id,
      kode_unit: unit.kode,
      pk_id: form.pk_id || null,

      mbu: form.mbu || unit.mbu,
      kode_mbu: form.kode_mbu || unit.kode_mbu,

      cif: form.cif || null,
      norek: form.norek || null,
      nama: form.nama.trim(),
      produk: form.produk || null,

      status_pending_pengikatan: status,
      nomor_covernote: form.nomor_covernote || null,
      tanggal_covernote: form.tanggal_covernote || null,
      tahun_covernote: form.tahun_covernote
        ? Number(form.tahun_covernote)
        : null,

      notaris_id: form.notaris_id || null,
      bulan_order_notaris: form.bulan_order_notaris || null,

      nominal_pengikatan:
        synced.nominal_pengikatan === ""
          ? null
          : Number(synced.nominal_pengikatan),

      limit_kredit:
        synced.limit_kredit === "" ? null : Number(synced.limit_kredit),

      jenis_migrasi_legal: form.jenis_migrasi_legal || null,

      nomor_rak:
        form.jenis_migrasi_legal === "DMS" ? form.nomor_rak || null : null,

      nomor_folder:
        form.jenis_migrasi_legal === "DMS" ? form.nomor_folder || null : null,

      nomor_notasi:
        form.jenis_migrasi_legal === "NON DMS"
          ? form.nomor_notasi || null
          : null,

      posisi_agunan: form.posisi_agunan || null,

      migrasi_ulang:
        form.posisi_agunan === "Di Cabang" && status === "SELESAI"
          ? form.migrasi_ulang || null
          : null,

      // Hanya isi urutan_tampil saat insert data baru agar urutan data lama tidak berubah
      ...(!form.id ? { urutan_tampil: maxUrutan + 1 } : {}),
    };

    let parentId = form.id;
    let parentError = null;

    if (form.id) {
      const result = await supabase
        .from("pending_notaris")
        .update(payload)
        .eq("id", form.id)
        .select("id")
        .single();

      parentError = result.error;
    } else {
      const result = await supabase
        .from("pending_notaris")
        .insert(payload)
        .select("id")
        .single();

      parentError = result.error;
      parentId = result.data?.id;
    }

    if (parentError || !parentId) {
      notify(
        `Gagal menyimpan data: ${parentError?.message || "ID data tidak ditemukan"}`,
      );
      setSaving(false);
      return;
    }

    const { error: deleteAgunanError } = await supabase
      .from("pending_notaris_agunan")
      .delete()
      .eq("pending_id", parentId);

    if (deleteAgunanError) {
      notify(
        `Data utama tersimpan, agunan gagal diperbarui: ${deleteAgunanError.message}`,
      );
      setSaving(false);
      await loadData();
      return;
    }

    const children = form.agunan
      .filter(
        (a) =>
          a.jenis_agunan ||
          a.nomor_agunan ||
          a.lokasi_agunan ||
          a.nama_pemilik ||
          a.pk_agunan_id,
      )
      .map((a) => ({
        pending_id: parentId,
        pk_agunan_id: a.pk_agunan_id || null,
        jenis_agunan: a.jenis_agunan || null,
        nomor_agunan: a.nomor_agunan || null,
        lokasi_agunan: a.lokasi_agunan || null,
        nama_pemilik: a.nama_pemilik || null,
        status_pengikatan: a.status_pengikatan || "PENDING",
      }));

    if (children.length) {
      const { error: childError } = await supabase
        .from("pending_notaris_agunan")
        .insert(children);

      if (childError) {
        notify(
          `Data utama tersimpan, agunan gagal disimpan: ${childError.message}`,
        );
        setSaving(false);
        await loadData();
        return;
      }
    }

    setSaving(false);
    setModal(false);
    notify(
      form.id
        ? "Data Pending Notaris berhasil diperbarui."
        : "Data Pending Notaris berhasil ditambahkan.",
    );

    await loadData();
  };

  const deleteRecord = async () => {
    if (!deleteTarget) return;

    const { error: childError } = await supabase
      .from("pending_notaris_agunan")
      .delete()
      .eq("pending_id", deleteTarget.id);

    if (childError) {
      notify(`Gagal menghapus rincian agunan: ${childError.message}`);
      return;
    }

    const { error: deleteError } = await supabase
      .from("pending_notaris")
      .delete()
      .eq("id", deleteTarget.id);

    if (deleteError) {
      notify(`Gagal menghapus data: ${deleteError.message}`);
    } else {
      notify("Data Pending Notaris berhasil dihapus.");
      if (detail?.id === deleteTarget.id) setDetail(null);
      await loadData();
    }

    setDeleteTarget(null);
  };

  // ---------------------------------------------------------
  // IMPORT EXCEL
  // ---------------------------------------------------------

  const handleExcelSelect = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    try {
      const buffer = await file.arrayBuffer();
      await muatXlsx();
      const workbook = XLSX.read(buffer, {
        type: "array",
        cellDates: true,
      });

      const targetSheetName =
        workbook.SheetNames.find((name) => name === "Notaris Update") ||
        workbook.SheetNames[0];

      const sheet = workbook.Sheets[targetSheetName];

      if (!sheet) {
        notify("Sheet Excel tidak ditemukan.");
        return;
      }

      // Coba baca warna font per sel/rich-text menggunakan ExcelJS (khusus .xlsx)
      let excelJsWorksheet = null;
      const isXlsx = !String(file.name || "")
        .toLowerCase()
        .endsWith(".xls");

      if (isXlsx && typeof ExcelJS !== "undefined") {
        try {
          const excelJsWb = new ExcelJS.Workbook();
          await excelJsWb.xlsx.load(buffer.slice(0));
          excelJsWorksheet =
            excelJsWb.getWorksheet("Notaris Update") ||
            excelJsWb.getWorksheet(targetSheetName) ||
            excelJsWb.worksheets[0] ||
            null;
        } catch (styleErr) {
          console.warn(
            "Gagal membaca style warna ExcelJS, lanjut tanpa style:",
            styleErr,
          );
          excelJsWorksheet = null;
        }
      }

      // Pastikan master notaris tersedia agar pencocokan nama otomatis tidak gagal
      let masterNotaris = notaris;
      if (!masterNotaris.length) {
        const { data: freshNotaris, error: freshNotarisError } = await supabase
          .from("notaris")
          .select("id,nama_notaris,jabatan,jenis_rekanan");

        if (!freshNotarisError && freshNotaris?.length) {
          masterNotaris = freshNotaris;
          setNotaris(freshNotaris);
        }
      }

      const rows = XLSX.utils.sheet_to_json(sheet, {
        header: "A",
        defval: "",
        raw: true,
      });

      let headerIndex = rows.findIndex((row, index) => {
        if (index > 9) return false;

        const values = Object.values(row).map((v) => clean(v).toLowerCase());

        return (
          values.some((v) => v.includes("cifno")) ||
          values.some((v) => v === "norek") ||
          values.some((v) => v.includes("nama notaris"))
        );
      });

      if (headerIndex < 0) headerIndex = 1;

      const dataRows = rows.slice(headerIndex + 1);

      const prepared = [];
      const skipped = [];

      dataRows.forEach((row, index) => {
        const excelRowNumber = headerIndex + index + 2;
        const mbu = clean(row.D);
        const targetUnit = getUnitFromMBU(mbu);

        if (!targetUnit) {
          if (clean(row.H) || clean(row.I) || clean(row.J)) {
            skipped.push({
              row: excelRowNumber,
              reason: `MBU tidak dikenali: ${mbu || "(kosong)"}`,
            });
          }
          return;
        }

        const nama = clean(row.J);
        const cif = clean(row.H);
        const norek = clean(row.I);

        if (!nama && !cif && !norek) return;

        if (!nama) {
          skipped.push({
            row: excelRowNumber,
            reason: "Nama debitur kosong",
          });
          return;
        }

        // Ambil informasi warna pada kolom P di baris Excel yang sama
        let colorInfoP = null;
        if (excelJsWorksheet && typeof inspectExcelCellColor === "function") {
          const cellP = excelJsWorksheet.getCell(`P${excelRowNumber}`);
          colorInfoP = inspectExcelCellColor(cellP?.value);
        }

        const tanggalCovernote = parseExcelDate(row.N);
        const parsedAgunan = parseAgunanColumnP(row.P, row.L, colorInfoP);
        const statusRow = mainStatus(parsedAgunan);

        const synced = syncLimitAndPengikatan(row.V, row.Q);
        const limitKredit =
          synced.limit_kredit === "" ? null : Number(synced.limit_kredit);
        const nominalPengikatan =
          synced.nominal_pengikatan === ""
            ? null
            : Number(synced.nominal_pengikatan);

        // Pencocokan nama notaris otomatis (mengabaikan kapitalisasi & gelar)
        const notarisName = clean(row.O);
        const targetNotarisNorm = normalizeNotarisName(notarisName);
        const matchedNotaris = targetNotarisNorm
          ? masterNotaris.find((n) => {
              const dbNorm = normalizeNotarisName(n.nama_notaris);
              return (
                dbNorm === targetNotarisNorm ||
                dbNorm.includes(targetNotarisNorm) ||
                targetNotarisNorm.includes(dbNorm)
              );
            })
          : null;

        // Amankan migrasi_ulang agar sesuai check constraint ("Sudah" / "Belum" / null)
        const rawMigrasiUlang = clean(row.AB);
        const validMigrasiUlang = ["sudah", "belum"].includes(
          rawMigrasiUlang.toLowerCase(),
        )
          ? rawMigrasiUlang.charAt(0).toUpperCase() +
            rawMigrasiUlang.slice(1).toLowerCase()
          : null;

        prepared.push({
          unit: targetUnit,
          excelRow: excelRowNumber,

          payload: {
            unit_id: targetUnit.id,
            kode_unit: targetUnit.kode,

            mbu: mbu || targetUnit.mbu,
            kode_mbu: clean(row.E) || targetUnit.kode_mbu,

            cif: cif || null,
            norek: norek || null,
            nama,
            produk: clean(row.K) || null,

            status_pending_pengikatan: statusRow,

            nomor_covernote: clean(row.M) || null,
            tanggal_covernote: tanggalCovernote || null,
            tahun_covernote:
              parseNumber(row.S) ||
              (tanggalCovernote ? Number(tanggalCovernote.slice(0, 4)) : null),

            notaris_id: matchedNotaris?.id || null,
            bulan_order_notaris: null,

            nominal_pengikatan: nominalPengikatan,
            limit_kredit: limitKredit,

            jenis_migrasi_legal: ["DMS", "NON DMS"].includes(
              clean(row.W).toUpperCase(),
            )
              ? clean(row.W).toUpperCase()
              : null,

            nomor_rak: clean(row.X) || null,
            nomor_folder: clean(row.Y) || null,
            nomor_notasi: clean(row.Z) || null,
            posisi_agunan: clean(row.AA) || null,
            migrasi_ulang: validMigrasiUlang,
          },

          agunan: parsedAgunan,
        });
      });

      if (!prepared.length) {
        notify("Tidak ada baris data valid untuk diimpor.");
        return;
      }

      setImportPreview({
        fileName: file.name,
        total: prepared.length,
        skipped,
        rows: prepared,
      });
    } catch (err) {
      notify(`Gagal membaca Excel: ${err.message}`);
    }
  };

  const confirmImport = async () => {
    if (!importPreview?.rows?.length) return;

    setImporting(true);

    try {
      const { data: existing, error: existingError } = await semuaBaris(() =>
        supabase
          .from("pending_notaris")
          .select("unit_id,cif,norek,nomor_covernote,tahun_covernote,urutan_tampil")
          .order("id"),
      );

      if (existingError) throw existingError;

      const duplicateKeys = new Set();
      const makeDuplicateKey = (row) => {
        const cif = normalize(row.cif);
        const norek = normalize(row.norek);
        const cn = normalize(row.nomor_covernote);
        const thn = normalize(row.tahun_covernote);
        return cif && norek
          ? `${row.unit_id}|${cif}|${norek}|${cn}|${thn}`
          : null;
      };

      let maxUrutan = allRecords.reduce((max, item) => {
        const val = Number(item.urutan_tampil ?? item.excel_row_order ?? 0);
        return Math.max(max, Number.isFinite(val) ? val : 0);
      }, 0);

      (existing || []).forEach((row) => {
        const key = makeDuplicateKey(row);
        if (key) duplicateKeys.add(key);

        const existingUrutan = Number(row.urutan_tampil ?? 0);
        if (Number.isFinite(existingUrutan) && existingUrutan > maxUrutan) {
          maxUrutan = existingUrutan;
        }
      });

      let inserted = 0;
      let duplicates = 0;
      let failed = 0;
      const errors = [];

      // Urutkan dari baris teratas ke terbawah Excel agar nomor urutannya naik:
      // baris terbawah Excel mendapat urutan_tampil terbesar -> tampil di paling atas (#1)
      const sortedForInsert = [...importPreview.rows].sort(
        (a, b) => Number(a.excelRow || 0) - Number(b.excelRow || 0),
      );

      let nextUrutan = maxUrutan;

      for (const item of sortedForInsert) {
        nextUrutan += 1;

        const p = {
          ...item.payload,
          urutan_tampil: nextUrutan,
        };

        const duplicateKey = makeDuplicateKey(p);

        if (duplicateKey && duplicateKeys.has(duplicateKey)) {
          duplicates++;
          continue;
        }

        const { data: parent, error: parentError } = await supabase
          .from("pending_notaris")
          .insert(p)
          .select("id")
          .single();

        if (parentError || !parent?.id) {
          failed++;
          errors.push(
            `Baris ${item.excelRow}: ${parentError?.message || "Gagal membuat data utama"}`,
          );
          continue;
        }

        if (item.agunan.length) {
          const children = item.agunan.map((a) => ({
            pending_id: parent.id,
            pk_agunan_id: null,
            jenis_agunan: a.jenis_agunan || null,
            nomor_agunan: a.nomor_agunan || null,
            lokasi_agunan: a.lokasi_agunan || null,
            nama_pemilik: a.nama_pemilik || null,
            status_pengikatan: a.status_pengikatan || "PENDING",
          }));

          const { error: childError } = await supabase
            .from("pending_notaris_agunan")
            .insert(children);

          if (childError) {
            failed++;
            errors.push(
              `Baris ${item.excelRow}: data utama masuk, agunan gagal: ${childError.message}`,
            );
            continue;
          }
        }

        inserted++;

        if (duplicateKey) duplicateKeys.add(duplicateKey);
      }

      setImportPreview(null);
      await loadData();

      notify(
        `Import selesai. Berhasil: ${inserted}, duplikat dilewati: ${duplicates}, gagal: ${failed}.`,
      );

      if (errors.length > 0) {
        console.error("Detail kesalahan import Pending Notaris:", errors);

        setError(
          "Sebagian data gagal diimpor:\n" + errors.slice(0, 5).join("\n"),
        );
      }
    } catch (err) {
      console.error("Import Pending Notaris gagal:", err);
      notify(`Import gagal: ${err.message}`);
    } finally {
      setImporting(false);
    }
  };

  // ---------------------------------------------------------
  // EXPORT EXCEL
  // ---------------------------------------------------------

  const exportExcel = async () => {
    try {
      const headers = getExcelHeaders();

      const instructionRow = [
        "Region 2",
        "Jambi",
        "Cluster Jambi Bungo",
        unit.mbu,
        unit.kode_mbu,
        "Branch Jambi Kuamang Kuning",
        "11081",
        "CIF",
        "Nomor Rekening",
        "Nama Debitur",
        "KUR/KUM",
        "Pending/Selesai Sebagian/Selesai",
        "Nomor Covernote",
        "Tanggal Covernote",
        "Nama Notaris",
        "Contoh: APHT/SHM No. 123/Desa ... an ...",
        "Dalam Juta (125%)",
        "Contoh: 1 Bulan",
        "Tahun",
        "Penyebab pending",
        "Penjelasan",
        "Dalam Juta",
        "DMS/NON DMS",
        "",
        "",
        "",
        "",
        "",
      ];

      // Balik urutan kembali ke kecil -> besar (kronologis / atas ke bawah Excel)
      const exportSortedRecords = [...records].sort((a, b) => {
        const orderA = Number(a.urutan_tampil ?? a.excel_row_order ?? 0);
        const orderB = Number(b.urutan_tampil ?? b.excel_row_order ?? 0);

        if (orderA !== orderB) {
          return orderA - orderB;
        }

        return (
          new Date(a.created_at || 0).getTime() -
            new Date(b.created_at || 0).getTime() ||
          String(a.id || "").localeCompare(String(b.id || ""))
        );
      });

      const dataRows = exportSortedRecords.map((row) => {
        const notarisName = row.notaris?.nama_notaris || "";
        const synced = syncLimitAndPengikatan(
          row.limit_kredit,
          row.nominal_pengikatan,
        );

        const agunanText = (row.agunan || [])
          .map((a) => {
            const fullText = clean(a.nomor_agunan);
            if (fullText) {
              const extraParts = [
                clean(a.lokasi_agunan),
                clean(a.nama_pemilik) ? `a.n. ${clean(a.nama_pemilik)}` : "",
              ].filter(Boolean);

              return extraParts.length
                ? `${fullText} (${extraParts.join(" · ")})`
                : fullText;
            }
            return serializeAgunanColumnP([a]);
          })
          .filter(Boolean)
          .join(", ");

        return [
          "",
          "",
          "",
          row.mbu || unit.mbu,
          row.kode_mbu || unit.kode_mbu,
          "",
          "",
          row.cif || "",
          row.norek || "",
          row.nama || "",
          row.produk || "",
          row.status_pending_pengikatan || "PENDING",
          row.nomor_covernote || "",
          row.tanggal_covernote || "",
          notarisName,
          agunanText,
          synced.nominal_pengikatan === ""
            ? ""
            : Number(synced.nominal_pengikatan),
          "",
          row.tahun_covernote || "",
          "",
          "",
          synced.limit_kredit === "" ? "" : Number(synced.limit_kredit),
          row.jenis_migrasi_legal || "",
          row.nomor_rak || "",
          row.nomor_folder || "",
          row.nomor_notasi || "",
          row.posisi_agunan || "",
          row.migrasi_ulang || "",
        ];
      });

      await muatXlsx();
      const worksheet = XLSX.utils.aoa_to_sheet([
        instructionRow,
        headers,
        ...dataRows,
      ]);

      worksheet["!cols"] = [
        { wch: 14 },
        { wch: 14 },
        { wch: 22 },
        { wch: 22 },
        { wch: 14 },
        { wch: 32 },
        { wch: 14 },
        { wch: 18 },
        { wch: 20 },
        { wch: 28 },
        { wch: 14 },
        { wch: 25 },
        { wch: 25 },
        { wch: 18 },
        { wch: 28 },
        { wch: 65 },
        { wch: 20 },
        { wch: 28 },
        { wch: 16 },
        { wch: 35 },
        { wch: 35 },
        { wch: 20 },
        { wch: 22 },
        { wch: 16 },
        { wch: 16 },
        { wch: 16 },
        { wch: 20 },
        { wch: 18 },
      ];

      worksheet["!autofilter"] = {
        ref: `A2:AB${Math.max(2, dataRows.length + 2)}`,
      };

      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "Notaris Update");

      const today = new Date().toISOString().slice(0, 10);
      XLSX.writeFile(
        workbook,
        `Update_Pending_Notaris_${unit.kode}_${today}.xlsx`,
      );

      notify(
        `Export ${exportSortedRecords.length} data ${unit.kode} berhasil.`,
      );
    } catch (err) {
      notify(`Gagal export Excel: ${err.message}`);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 pb-12 text-slate-800">
      {toast && (
        <div className="fixed bottom-5 right-5 z-[100] max-w-[90vw] rounded-xl bg-slate-900 px-4 py-3 text-sm font-medium text-white shadow-xl">
          {toast}
        </div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept=".xlsx,.xls,.xlsm"
        className="hidden"
        onChange={handleExcelSelect}
      />

      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-wider text-blue-700">
              <Building2 className="h-4 w-4" />
              Legal & Agunan
              <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 normal-case text-emerald-700">
                <Database className="mr-1 inline h-3 w-3" />
                Supabase
              </span>
            </div>
            <h1 className="mt-1 text-xl font-bold text-slate-900 sm:text-2xl">
              Monitoring Pending Notaris
            </h1>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              onClick={loadData}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
              />
              Refresh
            </button>

            <button
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-700 hover:bg-emerald-100"
            >
              <Upload className="h-4 w-4" />
              Import Excel
            </button>

            <button
              onClick={exportExcel}
              disabled={!records.length}
              className="inline-flex items-center gap-2 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-sm font-semibold text-sky-700 hover:bg-sky-100 disabled:opacity-50"
            >
              <Download className="h-4 w-4" />
              Export Excel
            </button>

            <button
              onClick={() => {
                setForm(EMPTY_FORM(unit));
                setPkModal(true);
              }}
              className="inline-flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-100"
            >
              <Database className="h-4 w-4" />
              Ambil dari PK
            </button>

            <button
              onClick={openCreate}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800"
            >
              <Plus className="h-4 w-4" />
              Input Manual
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-5 px-4 pt-6 sm:px-6 lg:px-8">
        <div className="space-y-2">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {UNITS.map((u) => {
              const active = unit.kode === u.kode;
              const total =
                u.kode === "JKK1" ? unitTotals.jkk1 : unitTotals.jkk2;

              return (
                <button
                  key={u.kode}
                  type="button"
                  onClick={() => setUnit(u)}
                  className={`flex items-center justify-between rounded-xl border p-4 text-left transition ${
                    active
                      ? "border-blue-700 bg-blue-700 text-white shadow-sm"
                      : "border-slate-200 bg-white hover:border-blue-300"
                  }`}
                >
                  <span>
                    <span
                      className={`block text-xs ${
                        active ? "text-blue-100" : "text-slate-500"
                      }`}
                    >
                      {u.kode}
                    </span>
                    <strong className="mt-1 block text-base">{u.nama}</strong>
                  </span>
                  <span
                    className={`rounded-full px-3 py-1 text-sm font-bold ${
                      active
                        ? "bg-white/20 text-white"
                        : "bg-slate-100 text-slate-700"
                    }`}
                  >
                    {total} Data
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-600">
            <span>
              Total Data Gabungan (<strong>JKK1 + JKK2</strong>):{" "}
              <strong className="text-sm text-slate-900">
                {unitTotals.gabungan} Data
              </strong>
            </span>
            <span>
              JKK1: <strong>{unitTotals.jkk1}</strong> · JKK2:{" "}
              <strong>{unitTotals.jkk2}</strong>
            </span>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-7">
          {[
            ["SEMUA", "Semua", summary.semua],
            ["PENDING", "Pending", summary.pending],
            ["SELESAI_SEBAGIAN", "Selesai Sebagian", summary.sebagian],
            ["SELESAI", "Selesai", summary.selesai],
            ["AGUNAN_2", "Agunan 2", summary.agunanDua],
            [
              "BELUM_MIGRASI_ULANG",
              "Belum Migrasi Ulang",
              summary.belumMigrasiUlang,
            ],
            [
              "SUDAH_MIGRASI_ULANG",
              "Sudah Migrasi Ulang",
              summary.sudahMigrasiUlang,
            ],
          ].map(([key, label, count]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilterStatus(key)}
              className={`rounded-xl border p-3 text-left ${
                filterStatus === key
                  ? "border-slate-800 bg-slate-900 text-white"
                  : "border-slate-200 bg-white text-slate-700"
              }`}
            >
              <span className="block text-xs opacity-75">{label}</span>
              <strong className="mt-1 block text-xl">{count}</strong>
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama, CIF, rekening, notaris, nomor agunan..."
              className={`${inputClass} pl-9`}
            />
          </div>
          <span className="text-xs text-slate-500">
            {filtered.length} data ditemukan
          </span>
        </div>

        {error && (
          <div className="whitespace-pre-line rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        {loading ? (
          <div className="rounded-xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
            <RefreshCw className="mx-auto mb-2 h-5 w-5 animate-spin" />
            Memuat data...
          </div>
        ) : visible.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-12 text-center">
            <FileText className="mx-auto h-9 w-9 text-slate-300" />
            <h3 className="mt-3 font-semibold text-slate-900">
              Belum ada data di {unit.nama}
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              Gunakan Import Excel, Ambil dari PK, atau Input Manual.
            </p>
          </div>
        ) : (
          <>
            <div className="grid gap-3 md:hidden">
              {visible.map((row) => {
                const synced = syncLimitAndPengikatan(
                  row.limit_kredit,
                  row.nominal_pengikatan,
                );
                return (
                  <div
                    key={row.id}
                    className="rounded-xl border border-slate-200 bg-white p-4"
                  >
                    <button
                      onClick={() => setDetail(row)}
                      className="block w-full text-left"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-blue-700">
                            {row.produk || "Kredit"}
                          </div>
                          <div className="mt-1 truncate font-bold text-slate-900">
                            {row.nama}
                          </div>
                          <div className="mt-1 text-xs text-slate-500">
                            CIF {row.cif || "-"} · {row.norek || "-"}
                          </div>
                        </div>
                        <StatusPill value={row.status_pending_pengikatan} />
                      </div>

                      <div className="mt-3 grid grid-cols-2 gap-3 border-t border-slate-100 pt-3 text-xs">
                        <div>
                          <span className="text-slate-400">Notaris</span>
                          <strong className="mt-1 block break-words">
                            {row.notaris?.nama_notaris || "-"}
                          </strong>
                        </div>
                        <div>
                          <span className="text-slate-400">
                            Limit / Pengikatan
                          </span>
                          <strong className="mt-1 block">
                            {moneyJuta(synced.limit_kredit)} /{" "}
                            {moneyJuta(synced.nominal_pengikatan)}
                          </strong>
                        </div>
                        <div>
                          <span className="text-slate-400">Agunan</span>
                          <strong className="mt-1 block">
                            {row.agunan?.length || 0} item
                          </strong>
                        </div>
                        <div>
                          <span className="text-slate-400">Covernote</span>
                          <strong className="mt-1 block break-words">
                            {row.nomor_covernote || "-"}
                          </strong>
                        </div>
                      </div>
                    </button>

                    <div className="mt-3 flex justify-end gap-2 border-t border-slate-100 pt-3">
                      <button
                        onClick={() => openEdit(row)}
                        className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-blue-50"
                        aria-label="Edit"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => setDeleteTarget(row)}
                        className="rounded-lg border border-slate-200 p-2 text-rose-600 hover:bg-rose-50"
                        aria-label="Hapus"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="hidden overflow-hidden rounded-xl border border-slate-200 bg-white md:block">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Debitur</th>
                      <th className="px-4 py-3">Notaris / Covernote</th>
                      <th className="px-4 py-3">Agunan</th>
                      <th className="px-4 py-3">Limit & Pengikatan</th>
                      <th className="px-4 py-3">Pengikatan</th>
                      <th className="px-4 py-3">Migrasi Legal</th>
                      <th className="px-4 py-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {visible.map((row) => {
                      const synced = syncLimitAndPengikatan(
                        row.limit_kredit,
                        row.nominal_pengikatan,
                      );
                      return (
                        <tr
                          key={row.id}
                          onClick={() => setDetail(row)}
                          className="cursor-pointer align-top hover:bg-blue-50/40"
                        >
                          <td className="px-4 py-3">
                            <strong className="text-slate-900">
                              {row.nama}
                            </strong>
                            <div className="mt-1 text-xs text-slate-500">
                              CIF {row.cif || "-"} · Rek {row.norek || "-"}
                            </div>
                            <div className="mt-1 text-xs text-blue-700">
                              {row.produk || "-"}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-medium">
                              {row.notaris?.nama_notaris || "-"}
                            </div>
                            <div className="mt-1 text-xs text-slate-500">
                              {row.nomor_covernote || "Belum ada covernote"}
                            </div>
                            <div className="text-xs text-slate-400">
                              {dateID(row.tanggal_covernote)}
                            </div>
                          </td>
                          <td className="max-w-xs px-4 py-3">
                            {(row.agunan || []).map((a, idx) => (
                              <div
                                key={a.id || idx}
                                className="mb-1 rounded-lg bg-slate-50 p-2 text-xs"
                              >
                                <div className="flex flex-wrap items-center gap-1">
                                  <strong className="break-words text-slate-900">
                                    {a.nomor_agunan || "-"}
                                  </strong>
                                  <StatusPill value={a.status_pengikatan} />
                                </div>
                                {a.lokasi_agunan && (
                                  <div className="mt-0.5 break-words text-slate-500">
                                    {a.lokasi_agunan}
                                  </div>
                                )}
                              </div>
                            ))}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3">
                            <div className="text-xs text-slate-500">
                              Limit:{" "}
                              <strong className="text-slate-900">
                                {moneyJuta(synced.limit_kredit)}
                              </strong>
                            </div>
                            <div className="mt-1 text-xs text-slate-500">
                              Pengikatan (125%):{" "}
                              <strong className="text-blue-700">
                                {moneyJuta(synced.nominal_pengikatan)}
                              </strong>
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <StatusPill value={row.status_pending_pengikatan} />
                          </td>
                          <td className="px-4 py-3">
                            <div className="text-xs font-semibold">
                              {row.jenis_migrasi_legal || "-"}
                            </div>
                            <div className="mt-1 text-xs text-slate-500">
                              {row.posisi_agunan || "Posisi belum diisi"}
                            </div>
                          </td>
                          <td
                            className="whitespace-nowrap px-4 py-3 text-right"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              onClick={() => openEdit(row)}
                              className="mr-1 rounded-lg border border-slate-200 p-2 hover:bg-blue-50"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              onClick={() => setDeleteTarget(row)}
                              className="rounded-lg border border-slate-200 p-2 text-rose-600 hover:bg-rose-50"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="flex flex-col items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3 text-sm sm:flex-row">
              <span className="text-slate-500">
                Halaman {page} dari {totalPages} · {filtered.length} data
              </span>
              <div className="flex gap-2">
                <button
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                  className="rounded-lg border px-3 py-2 disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="rounded-lg border px-3 py-2 disabled:opacity-40"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </>
        )}
      </main>

      {/* FORM TAMBAH / EDIT */}
      {modal && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-950/50 p-3 sm:p-6">
          <LapisKembali tutup={() => setModal(false)} />
          <form
            onSubmit={saveRecord}
            className="my-4 w-full max-w-5xl overflow-hidden rounded-2xl bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-4">
              <div>
                <h2 className="font-bold text-slate-900">
                  {form.id ? "Edit Pending Notaris" : "Input Pending Notaris"}
                </h2>
                <p className="text-xs text-slate-500">
                  {unit.kode} · {unit.nama}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModal(false)}
                className="rounded-lg p-2 hover:bg-slate-200"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="max-h-[75vh] space-y-5 overflow-y-auto p-4 sm:p-5">
              <section>
                <h3 className="mb-3 flex items-center gap-2 text-sm font-bold">
                  <UserRound className="h-4 w-4 text-blue-700" />
                  Identitas Debitur
                </h3>

                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <Field label="MBU">
                    <select
                      value={form.unit_id}
                      onChange={(e) => {
                        const selected = UNITS.find(
                          (u) => u.id === e.target.value,
                        );
                        if (!selected) return;
                        setForm({
                          ...form,
                          unit_id: selected.id,
                          kode_unit: selected.kode,
                          mbu: selected.mbu,
                          kode_mbu: selected.kode_mbu,
                        });
                      }}
                      className={selectClass}
                    >
                      {UNITS.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.mbu}
                        </option>
                      ))}
                    </select>
                  </Field>

                  <Field label="Kode MBU">
                    <input
                      value={form.kode_mbu || ""}
                      onChange={(e) =>
                        setForm({ ...form, kode_mbu: e.target.value })
                      }
                      className={inputClass}
                    />
                  </Field>

                  <Field label="Nama Debitur *">
                    <input
                      required
                      value={form.nama}
                      onChange={(e) =>
                        setForm({ ...form, nama: e.target.value })
                      }
                      className={inputClass}
                    />
                  </Field>

                  <Field label="CIF">
                    <input
                      value={form.cif || ""}
                      onChange={(e) =>
                        setForm({ ...form, cif: e.target.value })
                      }
                      className={inputClass}
                    />
                  </Field>

                  <Field label="Nomor Rekening">
                    <input
                      value={form.norek || ""}
                      onChange={(e) =>
                        setForm({ ...form, norek: e.target.value })
                      }
                      className={inputClass}
                    />
                  </Field>

                  <Field label="Produk">
                    <select
                      value={form.produk || ""}
                      onChange={(e) =>
                        setForm({ ...form, produk: e.target.value })
                      }
                      className={selectClass}
                    >
                      <option value="">Pilih produk</option>
                      {["KUR", "KUM", "KPP", "KPR", "Lainnya"].map((v) => (
                        <option key={v} value={v}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </Field>

                  <Field label="Limit Pinjaman (Juta)">
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={form.limit_kredit ?? ""}
                      onChange={(e) => {
                        const synced = syncLimitAndPengikatan(
                          e.target.value,
                          form.nominal_pengikatan,
                          "limit",
                        );
                        setForm({
                          ...form,
                          limit_kredit: synced.limit_kredit,
                          nominal_pengikatan: synced.nominal_pengikatan,
                        });
                      }}
                      className={inputClass}
                    />
                  </Field>
                </div>
              </section>

              <section>
                <h3 className="mb-3 flex items-center gap-2 text-sm font-bold">
                  <Landmark className="h-4 w-4 text-blue-700" />
                  Covernote & Pengikatan
                </h3>

                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <Field label="Notaris">
                    <select
                      value={form.notaris_id || ""}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          notaris_id: e.target.value,
                        })
                      }
                      className={selectClass}
                    >
                      <option value="">Pilih dari master notaris</option>
                      {notaris.map((n) => (
                        <option key={n.id} value={n.id}>
                          {n.nama_notaris}
                          {n.jabatan ? ` — ${n.jabatan}` : ""}
                        </option>
                      ))}
                    </select>
                  </Field>

                  <Field label="Bulan Order Notaris">
                    <select
                      value={form.bulan_order_notaris || ""}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          bulan_order_notaris: e.target.value,
                        })
                      }
                      className={selectClass}
                    >
                      <option value="">Belum ditentukan</option>
                      {[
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
                      ].map((bulan) => (
                        <option key={bulan} value={bulan}>
                          {bulan}
                        </option>
                      ))}
                    </select>
                  </Field>

                  <Field label="Nomor Covernote">
                    <input
                      value={form.nomor_covernote || ""}
                      onChange={(e) =>
                        setForm({ ...form, nomor_covernote: e.target.value })
                      }
                      className={inputClass}
                    />
                  </Field>

                  <Field label="Tanggal Covernote">
                    <input
                      type="date"
                      value={form.tanggal_covernote || ""}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          tanggal_covernote: e.target.value,
                          tahun_covernote: e.target.value?.slice(0, 4) || "",
                        })
                      }
                      className={inputClass}
                    />
                  </Field>

                  <Field label="Tahun Covernote">
                    <input
                      type="number"
                      value={form.tahun_covernote || ""}
                      onChange={(e) =>
                        setForm({ ...form, tahun_covernote: e.target.value })
                      }
                      className={inputClass}
                    />
                  </Field>

                  <Field label="Nominal Pengikatan (Juta — 125% Limit)">
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={form.nominal_pengikatan ?? ""}
                      onChange={(e) => {
                        const synced = syncLimitAndPengikatan(
                          form.limit_kredit,
                          e.target.value,
                          "pengikatan",
                        );
                        setForm({
                          ...form,
                          nominal_pengikatan: synced.nominal_pengikatan,
                          limit_kredit: synced.limit_kredit,
                        });
                      }}
                      className={inputClass}
                    />
                  </Field>
                </div>
              </section>

              <section>
                <div className="mb-3 flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold">Daftar Agunan</h3>
                  <button
                    type="button"
                    onClick={() =>
                      setForm((p) => ({
                        ...p,
                        agunan: [...p.agunan, EMPTY_AGUNAN()],
                      }))
                    }
                    className="rounded-lg border border-blue-200 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-50"
                  >
                    <Plus className="mr-1 inline h-3.5 w-3.5" />
                    Tambah Agunan
                  </button>
                </div>

                <div className="space-y-3">
                  {form.agunan.map((a, i) => (
                    <div
                      key={a.id || a.pk_agunan_id || i}
                      className="rounded-xl border border-slate-200 bg-slate-50 p-3"
                    >
                      <div className="mb-2 flex items-center justify-between">
                        <strong className="text-xs text-slate-700">
                          Agunan {i + 1}
                        </strong>
                        {form.agunan.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setForm((p) => ({
                                ...p,
                                agunan: p.agunan.filter((_, idx) => idx !== i),
                              }))
                            }
                            className="text-xs font-semibold text-rose-600"
                          >
                            Hapus
                          </button>
                        )}
                      </div>

                      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                        <Field label="Jenis Agunan">
                          <select
                            value={a.jenis_agunan || ""}
                            onChange={(e) =>
                              updateAgunan(i, "jenis_agunan", e.target.value)
                            }
                            className={selectClass}
                          >
                            <option value="">Pilih</option>
                            {[
                              "SHM",
                              "SHM NIB",
                              "SHGB",
                              "AJB",
                              "SKT",
                              "BPKB",
                              "Lainnya",
                            ].map((v) => (
                              <option key={v} value={v}>
                                {v}
                              </option>
                            ))}
                          </select>
                        </Field>

                        <Field label="Uraian / Nomor Agunan">
                          <input
                            value={a.nomor_agunan || ""}
                            onChange={(e) =>
                              updateAgunan(i, "nomor_agunan", e.target.value)
                            }
                            placeholder="Contoh: SHM 764 / Desa Tirta Mulya a.n. SUTRISNO B"
                            className={inputClass}
                          />
                        </Field>

                        <Field label="Status Pengikatan">
                          <select
                            value={a.status_pengikatan || "PENDING"}
                            onChange={(e) =>
                              updateAgunan(
                                i,
                                "status_pengikatan",
                                e.target.value,
                              )
                            }
                            className={selectClass}
                          >
                            <option value="PENDING">Pending</option>
                            <option value="SELESAI">Selesai</option>
                          </select>
                        </Field>

                        <Field label="Nama Pemilik (Opsional)">
                          <input
                            value={a.nama_pemilik || ""}
                            onChange={(e) =>
                              updateAgunan(i, "nama_pemilik", e.target.value)
                            }
                            placeholder="Kosongkan jika sudah ada di uraian"
                            className={inputClass}
                          />
                        </Field>

                        <Field label="Lokasi Agunan (Opsional)">
                          <input
                            value={a.lokasi_agunan || ""}
                            onChange={(e) =>
                              updateAgunan(i, "lokasi_agunan", e.target.value)
                            }
                            placeholder="Kosongkan jika sudah ada di uraian"
                            className={inputClass}
                          />
                        </Field>
                      </div>
                    </div>
                  ))}
                </div>

                <p className="mt-2 text-xs text-slate-500">
                  Status utama Pending Notaris dihitung otomatis dari status
                  masing-masing agunan.
                </p>
              </section>

              <section>
                <h3 className="mb-3 text-sm font-bold">
                  Informasi Migrasi Legal
                </h3>

                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <Field label="Jenis Migrasi Legal">
                    <select
                      value={form.jenis_migrasi_legal || ""}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          jenis_migrasi_legal: e.target.value,
                          nomor_rak: "",
                          nomor_folder: "",
                          nomor_notasi: "",
                        })
                      }
                      className={selectClass}
                    >
                      <option value="">Pilih</option>
                      <option value="DMS">DMS</option>
                      <option value="NON DMS">NON DMS</option>
                    </select>
                  </Field>

                  {form.jenis_migrasi_legal === "DMS" && (
                    <>
                      <Field label="Nomor Rak">
                        <input
                          value={form.nomor_rak || ""}
                          onChange={(e) =>
                            setForm({ ...form, nomor_rak: e.target.value })
                          }
                          className={inputClass}
                        />
                      </Field>
                      <Field label="Nomor Folder">
                        <input
                          value={form.nomor_folder || ""}
                          onChange={(e) =>
                            setForm({ ...form, nomor_folder: e.target.value })
                          }
                          className={inputClass}
                        />
                      </Field>
                    </>
                  )}

                  {form.jenis_migrasi_legal === "NON DMS" && (
                    <Field label="Nomor Notasi">
                      <input
                        value={form.nomor_notasi || ""}
                        onChange={(e) =>
                          setForm({ ...form, nomor_notasi: e.target.value })
                        }
                        className={inputClass}
                      />
                    </Field>
                  )}

                  <Field label="Posisi Agunan">
                    <select
                      value={form.posisi_agunan || ""}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          posisi_agunan: e.target.value,
                          migrasi_ulang: "",
                        })
                      }
                      className={selectClass}
                    >
                      <option value="">Pilih posisi</option>
                      {["Di Cabang", "Di Notaris", "Proses Order"].map((v) => (
                        <option key={v} value={v}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </Field>

                  {form.posisi_agunan === "Di Cabang" &&
                    mainStatus(form.agunan) === "SELESAI" && (
                      <Field label="Migrasi Ulang">
                        <select
                          value={form.migrasi_ulang || ""}
                          onChange={(e) =>
                            setForm({
                              ...form,
                              migrasi_ulang: e.target.value,
                            })
                          }
                          className={selectClass}
                        >
                          <option value="">Pilih</option>
                          <option value="Sudah">Sudah</option>
                          <option value="Belum">Belum</option>
                        </select>
                      </Field>
                    )}
                </div>
              </section>
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-200 bg-slate-50 px-4 py-4 sm:px-5">
              <button
                type="button"
                onClick={() => setModal(false)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium"
              >
                Batal
              </button>
              <button
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
              >
                <Save className="h-4 w-4" />
                {saving ? "Menyimpan..." : "Simpan Data"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* PILIH PK */}
      {pkModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/50 p-3">
          <LapisKembali tutup={() => setPkModal(false)} />
          <div className="w-full max-w-3xl overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b p-4">
              <div>
                <h2 className="font-bold">Pilih dari Database PK</h2>
                <p className="text-xs text-slate-500">
                  {unit.nama} · PK aktif · Limit di atas Rp200 juta
                </p>
              </div>
              <button
                onClick={() => setPkModal(false)}
                className="rounded-lg p-2 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="max-h-[65vh] overflow-y-auto p-3">
              {pkOptions.length === 0 ? (
                <p className="p-8 text-center text-sm text-slate-500">
                  Tidak ada PK aktif dengan limit di atas Rp200 juta pada cabang
                  ini.
                </p>
              ) : (
                pkOptions.map((pk) => (
                  <button
                    key={pk.id}
                    onClick={() => choosePK(pk)}
                    className="mb-2 w-full rounded-xl border border-slate-200 p-3 text-left hover:border-blue-400 hover:bg-blue-50/40"
                  >
                    <div className="flex flex-col justify-between gap-2 sm:flex-row">
                      <div>
                        <strong className="text-sm text-slate-900">
                          {pk.nama_debitur || "-"}
                        </strong>
                        <div className="mt-1 text-xs text-slate-500">
                          CIF {pk.cif || "-"} · Rek {pk.rekening_kredit || "-"}{" "}
                          · PK {pk.nomor_pk || "-"}
                        </div>
                      </div>
                      <strong className="text-sm text-blue-700">
                        {moneyRupiah(pk.limit_kredit)}
                      </strong>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* DETAIL */}
      {detail && (
        <div
          className="fixed inset-0 z-[55] flex items-center justify-center overflow-y-auto bg-slate-950/50 p-3"
          onClick={() => setDetail(null)}
        >
          <LapisKembali tutup={() => setDetail(null)} />
          <div
            className="my-6 w-full max-w-2xl rounded-2xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b bg-slate-50 p-5">
              <div>
                <StatusPill value={detail.status_pending_pengikatan} />
                <h2 className="mt-2 text-lg font-bold">{detail.nama}</h2>
                <p className="text-xs text-slate-500">
                  CIF {detail.cif || "-"} · {detail.norek || "-"}
                </p>
              </div>
              <button
                onClick={() => setDetail(null)}
                className="rounded-lg p-2 hover:bg-slate-200"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {(() => {
              const synced = syncLimitAndPengikatan(
                detail.limit_kredit,
                detail.nominal_pengikatan,
              );
              return (
                <div className="space-y-4 p-5 text-sm">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <span className="text-xs text-slate-400">Cabang</span>
                      <p className="font-semibold">{detail.kode_unit}</p>
                    </div>
                    <div>
                      <span className="text-xs text-slate-400">Produk</span>
                      <p className="font-semibold">{detail.produk || "-"}</p>
                    </div>
                    <div>
                      <span className="text-xs text-slate-400">
                        Limit Kredit
                      </span>
                      <p className="font-semibold">
                        {moneyJuta(synced.limit_kredit)}
                      </p>
                    </div>
                    <div>
                      <span className="text-xs text-slate-400">
                        Nominal Pengikatan (125%)
                      </span>
                      <p className="font-semibold text-blue-700">
                        {moneyJuta(synced.nominal_pengikatan)}
                      </p>
                    </div>
                    <div>
                      <span className="text-xs text-slate-400">Notaris</span>
                      <p className="font-semibold">
                        {detail.notaris?.nama_notaris || "-"}
                      </p>
                    </div>
                    <div>
                      <span className="text-xs text-slate-400">
                        Bulan Order Notaris
                      </span>
                      <p className="font-semibold">
                        {detail.bulan_order_notaris || "Belum ditentukan"}
                      </p>
                    </div>
                    <div>
                      <span className="text-xs text-slate-400">Covernote</span>
                      <p className="font-semibold">
                        {detail.nomor_covernote || "-"}
                      </p>
                    </div>
                    <div>
                      <span className="text-xs text-slate-400">
                        Tanggal Covernote
                      </span>
                      <p className="font-semibold">
                        {dateID(detail.tanggal_covernote)}
                      </p>
                    </div>
                    <div>
                      <span className="text-xs text-slate-400">
                        Jenis Migrasi
                      </span>
                      <p className="font-semibold">
                        {detail.jenis_migrasi_legal || "-"}
                      </p>
                    </div>
                    <div>
                      <span className="text-xs text-slate-400">
                        Posisi Agunan
                      </span>
                      <p className="font-semibold">
                        {detail.posisi_agunan || "Belum diisi"}
                      </p>
                    </div>
                    <div>
                      <span className="text-xs text-slate-400">Nomor Rak</span>
                      <p className="font-semibold">{detail.nomor_rak || "-"}</p>
                    </div>
                    <div>
                      <span className="text-xs text-slate-400">
                        Nomor Folder
                      </span>
                      <p className="font-semibold">
                        {detail.nomor_folder || "-"}
                      </p>
                    </div>
                    <div>
                      <span className="text-xs text-slate-400">
                        Nomor Notasi
                      </span>
                      <p className="font-semibold">
                        {detail.nomor_notasi || "-"}
                      </p>
                    </div>
                    <div>
                      <span className="text-xs text-slate-400">
                        Migrasi Ulang
                      </span>
                      <p className="font-semibold">
                        {detail.migrasi_ulang || "-"}
                      </p>
                    </div>
                  </div>
                  <div>
                    <h3 className="mb-2 font-bold">Daftar Agunan</h3>
                    {(detail.agunan || []).map((a, idx) => (
                      <div
                        key={a.id || idx}
                        className="mb-2 rounded-lg border border-slate-200 p-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <strong className="break-words text-sm text-slate-900">
                            {a.nomor_agunan || "-"}
                          </strong>
                          <StatusPill value={a.status_pengikatan} />
                        </div>
                        {(a.lokasi_agunan || a.nama_pemilik) && (
                          <p className="mt-1 break-words text-xs text-slate-500">
                            {[
                              a.lokasi_agunan,
                              a.nama_pemilik ? `a.n. ${a.nama_pemilik}` : "",
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>

                  <div className="flex justify-end gap-2">
                    <button
                      onClick={() => setDeleteTarget(detail)}
                      className="rounded-lg border border-rose-200 px-3 py-2 text-sm font-semibold text-rose-700"
                    >
                      Hapus
                    </button>
                    <button
                      onClick={() => openEdit(detail)}
                      className="rounded-lg bg-blue-700 px-3 py-2 text-sm font-semibold text-white"
                    >
                      Edit Data
                    </button>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* PREVIEW IMPORT */}
      {importPreview && (
        <div className="fixed inset-0 z-[75] flex items-center justify-center overflow-y-auto bg-slate-950/60 p-3 sm:p-6">
          <LapisKembali tutup={() => setImportPreview(null)} />
          <div className="my-5 w-full max-w-3xl overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b p-4 sm:p-5">
              <div className="flex min-w-0 items-center gap-3">
                <div className="rounded-xl bg-emerald-50 p-2.5 text-emerald-700">
                  <FileSpreadsheet className="h-6 w-6" />
                </div>
                <div className="min-w-0">
                  <h2 className="font-bold text-slate-900">
                    Pratinjau Import Excel
                  </h2>
                  <p className="truncate text-xs text-slate-500">
                    {importPreview.fileName}
                  </p>
                </div>
              </div>
              <button
                disabled={importing}
                onClick={() => setImportPreview(null)}
                className="rounded-lg p-2 hover:bg-slate-100 disabled:opacity-40"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4 p-4 sm:p-5">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <div className="rounded-xl bg-slate-50 p-3">
                  <span className="text-xs text-slate-500">
                    Data siap import
                  </span>
                  <strong className="mt-1 block text-2xl text-slate-900">
                    {importPreview.total}
                  </strong>
                </div>
                <div className="rounded-xl bg-blue-50 p-3">
                  <span className="text-xs text-blue-700">JKK1</span>
                  <strong className="mt-1 block text-2xl text-blue-900">
                    {
                      importPreview.rows.filter((r) => r.unit.kode === "JKK1")
                        .length
                    }
                  </strong>
                </div>
                <div className="rounded-xl bg-indigo-50 p-3">
                  <span className="text-xs text-indigo-700">JKK2</span>
                  <strong className="mt-1 block text-2xl text-indigo-900">
                    {
                      importPreview.rows.filter((r) => r.unit.kode === "JKK2")
                        .length
                    }
                  </strong>
                </div>
              </div>

              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-800">
                <strong>Perhatian:</strong> Data dipisahkan berdasarkan MBU dan
                diurutkan dari nomor terbesar ke terkecil. Baris dengan CIF &
                nomor rekening sama pada unit yang sama dilewati. Kolom yang
                tidak ada di Excel tetap kosong, sedangkan Limit & Nominal
                Pengikatan (125%) saling terisi otomatis jika salah satu ada.
              </div>

              {importPreview.skipped.length > 0 && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-3">
                  <strong className="text-xs text-rose-800">
                    Baris dilewati saat pembacaan:{" "}
                    {importPreview.skipped.length}
                  </strong>
                  <div className="mt-2 max-h-24 space-y-1 overflow-y-auto text-xs text-rose-700">
                    {importPreview.skipped.slice(0, 10).map((s, i) => (
                      <p key={i}>
                        Baris {s.row}: {s.reason}
                      </p>
                    ))}
                  </div>
                </div>
              )}

              <div className="max-h-64 overflow-auto rounded-xl border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-slate-50 text-slate-500">
                    <tr>
                      <th className="px-3 py-2">Unit</th>
                      <th className="px-3 py-2">Nama</th>
                      <th className="px-3 py-2">CIF</th>
                      <th className="px-3 py-2">NOREK</th>
                      <th className="px-3 py-2">Agunan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {importPreview.rows.slice(0, 30).map((r, i) => (
                      <tr key={`${r.excelRow}-${i}`}>
                        <td className="whitespace-nowrap px-3 py-2 font-semibold">
                          {r.unit.kode}
                        </td>
                        <td className="min-w-40 px-3 py-2">{r.payload.nama}</td>
                        <td className="px-3 py-2">{r.payload.cif || "-"}</td>
                        <td className="px-3 py-2">{r.payload.norek || "-"}</td>
                        <td className="px-3 py-2">{r.agunan.length}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {importPreview.rows.length > 30 && (
                  <p className="border-t bg-slate-50 p-2 text-center text-xs text-slate-500">
                    Menampilkan 30 dari {importPreview.rows.length} baris.
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-col-reverse justify-end gap-2 border-t bg-slate-50 p-4 sm:flex-row sm:px-5">
              <button
                disabled={importing}
                onClick={() => setImportPreview(null)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium disabled:opacity-50"
              >
                Batal
              </button>
              <button
                disabled={importing}
                onClick={confirmImport}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
              >
                {importing ? (
                  <RefreshCw className="h-4 w-4 animate-spin" />
                ) : (
                  <Check className="h-4 w-4" />
                )}
                {importing ? "Mengimpor..." : "Konfirmasi Import"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* KONFIRMASI HAPUS */}
      {deleteTarget && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/50 p-4">
          <LapisKembali tutup={() => setDeleteTarget(null)} />
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl">
            <h3 className="font-bold text-slate-900">
              Hapus data Pending Notaris?
            </h3>
            <p className="mt-2 text-sm text-slate-500">
              Data {deleteTarget.nama} beserta rincian agunannya akan dihapus.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                onClick={() => setDeleteTarget(null)}
                className="rounded-lg border px-3 py-2 text-sm"
              >
                Batal
              </button>
              <button
                onClick={deleteRecord}
                className="rounded-lg bg-rose-600 px-3 py-2 text-sm font-semibold text-white"
              >
                Ya, Hapus
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
