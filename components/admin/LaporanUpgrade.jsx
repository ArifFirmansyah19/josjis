"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Search,
  RefreshCw,
  Loader2,
  AlertCircle,
  Check,
  ClipboardList,
  Users,
  Wallet,
  CalendarClock,
  ChevronDown,
  AlertTriangle,
  FileSpreadsheet,
  X,
  MessageCircle,
  ExternalLink,
  Eye,
  Save,
} from "lucide-react";

import { barisPotensi } from "@/lib/easycall-detail";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { useUnit } from "@/components/UnitContext";
import { LapisKembali } from "@/lib/kembali";
import { BukaBlokirProvider, TombolBukaBlokir } from "@/components/admin/BukaBlokir";
import ProsesTerpilih from "@/components/admin/ProsesTerpilih";
import { hariIniWib, kunciCeklis, useCentangOtomatis, useCeklis } from "@/lib/ceklis";
import {
  CATEGORY_GROUPS,
  CATEGORY_LABEL,
  EASYCALL_KEYS,
  EASYCALL_MAX,
  cekKategoriMassal,
  simpanKategoriMassal,
} from "@/lib/upgrade-kategori";
import { kategoriBaris, kategoriDariAgf, normRek, simpanUpgradeTerpadu } from "@/lib/upgrade-terpadu";
import { tampilan as tampilanKurang, JUDUL as JUDUL_KURANG } from "@/components/agf-kurang/agfKurang";

const namaSumber = (row) =>
  row.sumber_data === "AGF_CUKUP"
    ? "AGF Cukup Belum Posting"
    : row.sumber_data === "AGF_KURANG"
      ? "AGF Kurang Belum Posting"
      : row.sumber_data === "DUA_A"
        ? "Data Kol > 1"
        : row.potensi
          ? "Potensi DG H+1"
          : "Sudah DG to 2A";

// urutan baris yang dipakai bila satu debitur ada di beberapa data
const URUT_SUMBER = { DUA_A: 0, EASYCALL: 1, POTENSI: 2, AGF_CUKUP: 3, AGF_KURANG: 4 };
const urutSumber = (row) => URUT_SUMBER[row.potensi ? "POTENSI" : row.sumber_data] ?? 9;

const PRODUCT_INDEX = 14;
const ACCOUNT_INDEX = 5;
const NAME_INDEX = 6;
const BADE_INDEX = 8;
const TOTAL_TAGIHAN_INDEX = 24;
const AGF_INDEX = 25;
const MKS_INDEX = 30;
const KOL_INDEX = 11;

const QUALITY_CATEGORIES = [
  ["UP_TO_1", "Up to 01"],
  ["RESTRU", "Restru"],
  ["DEBET_AGF", "Pendebetan AGF"],
  ["EASYCALL", "Easy Call 2A"],
  ["LUNAS", "Lunas"],
];

const NPL_KUM_CATEGORIES = [
  ["NPL_DOWN_TO_03", "Down to 03"],
  ["NPL_UP_TO_2", "Up to 2"],
  ["NPL_LUNAS_SUBRO", "Lunas/Subro"],
  ["NPL_RESTRU", "Restru"],
];

const NPL_KUR_CATEGORIES = [
  ["NPL_UP_TO_1", "Up to 01"],
  ["NPL_RESTRU", "Restru"],
  ["NPL_DEBET_AGF", "Pendebetan AGF"],
  ["NPL_EASYCALL", "Easy Call 2A"],
  ["NPL_LUNAS", "Lunas"],
];

// Template 2 ("Semangat Pagi"): satu daftar untuk KUM dan KUR.
// Tiap baris menggabungkan kategori yang sama artinya.
const TEMPLATE2_LINES = [
  { label: "Up To 01", keys: ["UP_TO_1", "NPL_UP_TO_1"] },
  { label: "Restru", keys: ["RESTRU", "NPL_RESTRU"] },
  { label: "Pendebetan AGF", keys: ["DEBET_AGF", "NPL_DEBET_AGF"] },
  { label: "Easycoll", keys: ["EASYCALL", "NPL_EASYCALL"] },
  { label: "Lunas", keys: ["LUNAS", "NPL_LUNAS", "NPL_LUNAS_SUBRO"] },
  { label: "Up NPL to 2", keys: ["NPL_UP_TO_2"] },
  { label: "Down to 03", keys: ["NPL_DOWN_TO_03"] },
];

function getJakartaDate() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const values = Object.fromEntries(
    parts.map((part) => [part.type, part.value]),
  );

  return `${values.year}-${values.month}-${values.day}`;
}

function toNumber(value) {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : 0;
  }

  if (value === null || value === undefined || value === "") return 0;

  const cleaned = String(value)
    .replace(/[^\d,.-]/g, "")
    .replace(/\.(?=\d{3}(\D|$))/g, "")
    .replace(",", ".");

  const number = Number(cleaned);
  return Number.isFinite(number) ? number : 0;
}

function formatNumber(value) {
  return new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 2,
  }).format(toNumber(value));
}

function formatRupiah(value) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(toNumber(value));
}

// BADE dari Excel/Supabase sudah dalam satuan Juta.
function formatJuta(value) {
  return `Rp ${formatNumber(value)} Juta`;
}

function clean(value) {
  return String(value ?? "").trim();
}

function getProduct(row) {
  const product = clean(row?.[PRODUCT_INDEX]).toUpperCase();

  if (product.includes("KUM")) return "KUM";
  if (product.includes("KUR")) return "KUR";

  return "LAINNYA";
}

function getRowKey(recordId, index) {
  return `${recordId}:${index}`;
}

function getRowData(record, index, row) {
  return {
    key: getRowKey(record.id, index),
    ceklis: kunciCeklis(row?.[ACCOUNT_INDEX], getRowKey(record.id, index)),
    record_id: record.id,
    row_index: index,
    unit_id: record.unit_id,
    tanggal_data: record.tanggal_data,
    sumber_data: record.jenis_data,
    potensi: record.jenis_data === "EASYCALL" && barisPotensi(row),
    nama: clean(row?.[NAME_INDEX]) || "Nama tidak tersedia",
    rekening: clean(row?.[ACCOUNT_INDEX]),
    rekening_agf: clean(row?.[AGF_INDEX]),
    bade: toNumber(row?.[BADE_INDEX]),
    total_tagihan: toNumber(row?.[TOTAL_TAGIHAN_INDEX]),
    produk: getProduct(row),
    kol: clean(row?.[KOL_INDEX]),
    mks: clean(row?.[MKS_INDEX]) || "MKS tidak diketahui",
  };
}

/** Satu debitur dihitung sekali di laporan: baris yang sudah punya kategori didahulukan. */
function satukanDebitur(rows, selections) {
  const peta = new Map();
  const tanpaRekening = [];
  rows.forEach((row) => {
    const rek = normRek(row.rekening);
    if (!rek) {
      tanpaRekening.push(row);
      return;
    }
    const ada = peta.get(rek);
    if (!ada) {
      peta.set(rek, row);
      return;
    }
    const punya = (r) => Boolean(getSelection(r, selections).kategori) && !getSelection(r, selections).perlu_diperiksa;
    if (!punya(ada) && punya(row)) peta.set(rek, row);
  });
  return [...peta.values(), ...tanpaRekening];
}

function getSelection(row, selections) {
  return (
    selections[row.key] || {
      kategori: null,
      perlu_diperiksa: false,
      catatan: "",
    }
  );
}

function getDisplayDate(date) {
  if (!date) return "-";

  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "long",
    timeZone: "Asia/Jakarta",
  }).format(new Date(`${date}T00:00:00+07:00`));
}

function getSummary(rows, selections) {
  const result = {
    total: { count: 0, bade: 0 },
    updated: { count: 0, bade: 0 },
    review: { count: 0, bade: 0 },
  };

  rows.forEach((row) => {
    const selection = getSelection(row, selections);

    result.total.count += 1;
    result.total.bade += row.bade;

    if (selection.perlu_diperiksa) {
      result.review.count += 1;
      result.review.bade += row.bade;
      return;
    }

    if (selection.kategori) {
      result.updated.count += 1;
      result.updated.bade += row.bade;
    }
  });

  return result;
}

function getCategoryStats(rows, selections, product, categories) {
  return categories.map(([key, label]) => {
    const selected = rows.filter((row) => {
      const selection = getSelection(row, selections);

      return (
        row.produk === product &&
        selection.kategori === key &&
        !selection.perlu_diperiksa
      );
    });

    return {
      key,
      label,
      count: selected.length,
      bade: selected.reduce((sum, row) => sum + row.bade, 0),
    };
  });
}

function getMergedStats(rows, selections, product, lines) {
  return lines.map((line) => {
    const selected = rows.filter((row) => {
      const selection = getSelection(row, selections);

      return (
        row.produk === product &&
        !selection.perlu_diperiksa &&
        line.keys.includes(selection.kategori)
      );
    });

    return {
      label: line.label,
      count: selected.length,
      bade: selected.reduce((sum, row) => sum + row.bade, 0),
    };
  });
}

// Template 4 (Laporan Penyelia): upgrade per SGP/MKS. Semua kategori yang menaikkan kol dihitung upgrade
// (Up to 01, Pendebetan AGF, Easy Call, Up NPL to 2), KUM dan KUR tidak dibedakan.
// Barisnya mengikuti kol awal debitur, naik satu tingkat.
const KATEGORI_UPGRADE_T4 = ["UP_TO_1", "DEBET_AGF", "EASYCALL", "NPL_UP_TO_1", "NPL_DEBET_AGF", "NPL_EASYCALL", "NPL_UP_TO_2"];
const LANGKAH_KOL_T4 = [
  { label: "KOL 2A KE KOL 1", kol: ["2A"], selalu: true },
  { label: "KOL 2B KE KOL 2A", kol: ["2B"] },
  { label: "KOL 2C KE KOL 2B", kol: ["2C"] },
  { label: "NPL KE 2C", kol: ["3", "4", "5"], selalu: true },
];
const kolPendek = (kol) => String(kol ?? "").trim().toUpperCase().replace(/^KOL\s*/, "").replace(/^0+(?=\d)/, "");
const namaSgp = (nama) =>
  String(nama || "")
    .toLowerCase()
    .replace(/\b\p{L}/gu, (h) => h.toUpperCase());

function laporanPerSgp(rows, selections, unit) {
  const jt = (n) => (Number(n) || 0).toLocaleString("id-ID", { maximumFractionDigits: 1 });
  const naik = rows.filter((row) => {
    const s = getSelection(row, selections);
    return !s.perlu_diperiksa && KATEGORI_UPGRADE_T4.includes(s.kategori);
  });
  const daftarMks = [...new Set(rows.map((row) => row.mks))]
    .filter((mks) => mks !== "MKS tidak diketahui" || naik.some((row) => row.mks === mks))
    .sort((a, b) => a.localeCompare(b, "id"));
  const out = [`Unit : ${unit || "-"}`];
  daftarMks.forEach((mks) => {
    out.push("");
    out.push(`SGP : ${namaSgp(mks)}`);
    LANGKAH_KOL_T4.forEach((langkah) => {
      const isi = naik.filter((row) => row.mks === mks && langkah.kol.includes(kolPendek(row.kol)));
      if (!isi.length && !langkah.selalu) return;
      const bade = isi.reduce((n, row) => n + row.bade, 0);
      out.push(`${langkah.label} : ${formatNumber(isi.length)} Noa / ${jt(bade)} jt`);
    });
  });
  out.push("");
  out.push("Terima kasih");
  return out.join("\n");
}

function formatNoa(item) {
  return `${formatNumber(item.count)} NoA/${formatNumber(item.bade)} jt`;
}

function getMbuName(name) {
  const base = String(name || "")
    .replace(/^(jambi|mbu)\s+/i, "")
    .trim();

  return `MBU ${base || "-"}`;
}

function SummaryTile({ title, count, amount, icon: Icon, subtitle }) {
  return (
    <div className="min-w-0 rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold text-zinc-500">{title}</p>
        <div className="rounded-xl bg-zinc-100 p-2">
          <Icon className="h-4 w-4 text-zinc-600" />
        </div>
      </div>

      <p className="mt-3 text-2xl font-bold tracking-tight text-zinc-900">
        {formatNumber(count)}
        <span className="ml-1 text-xs font-medium text-zinc-400">NoA</span>
      </p>

      <p className="mt-1 text-sm font-bold text-blue-700">
        {formatJuta(amount)}
      </p>

      {subtitle && <p className="mt-1 text-[11px] text-zinc-400">{subtitle}</p>}
    </div>
  );
}

function StatusBadge({ selection }) {
  if (selection.perlu_diperiksa) {
    return (
      <span className="inline-flex rounded-full bg-amber-100 px-2 py-1 text-[10px] font-bold text-amber-800">
        Perlu diperiksa
      </span>
    );
  }

  if (selection.kategori) {
    return (
      <span className="inline-flex rounded-full bg-green-100 px-2 py-1 text-[10px] font-bold text-green-800">
        {CATEGORY_LABEL[selection.kategori] || selection.kategori}
      </span>
    );
  }

  return (
    <span className="inline-flex rounded-full bg-zinc-100 px-2 py-1 text-[10px] font-semibold text-zinc-500">
      Belum dipilih
    </span>
  );
}

function DebtorDetailModal({
  row,
  selection,
  onClose,
  onCategoryChange,
  onReviewChange,
  onNoteChange,
  saving,
}) {
  const [note, setNote] = useState(selection.catatan || "");

  useEffect(() => {
    setNote(selection.catatan || "");
  }, [row.key, selection.catatan]);

  if (!row) return null;

  const isReview = selection.perlu_diperiksa;
  const overEasycall = row.total_tagihan > EASYCALL_MAX;
  const easycallSelected = EASYCALL_KEYS.includes(selection.kategori);

  const saveNote = () => {
    if (note !== (selection.catatan || "")) {
      onNoteChange(row, note);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center bg-black/50 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <LapisKembali tutup={onClose} />
      <div className="flex max-h-[94dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:max-h-[90vh] sm:rounded-2xl">
        <div className="flex items-start justify-between border-b border-zinc-200 px-4 py-4 sm:px-6">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-wider text-blue-700">
              Detail debitur
            </p>
            <h2 className="mt-1 break-words text-lg font-bold text-zinc-900">
              {row.nama}
            </h2>
            <p className="mt-1 text-xs text-zinc-500">
              {row.mks} · {row.produk} ·{" "}
              {namaSumber(row)}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="ml-3 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-zinc-100 text-zinc-600 hover:bg-zinc-200"
            aria-label="Tutup detail"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4 sm:p-6">
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2 rounded-xl border border-zinc-200 bg-zinc-50 p-3">
              <p className="text-[10px] font-semibold uppercase text-zinc-400">
                MKS
              </p>
              <p className="mt-1 text-sm font-bold text-zinc-900">{row.mks}</p>
            </div>

            <div className="min-w-0 rounded-xl border border-zinc-200 p-3">
              <p className="text-[10px] font-semibold uppercase text-zinc-400">
                Rekening Pinjaman
              </p>
              <p className="mt-1 break-all text-xs font-semibold text-zinc-800">
                {row.rekening || "-"}
              </p>
            </div>

            <div className="min-w-0 rounded-xl border border-zinc-200 p-3">
              <p className="text-[10px] font-semibold uppercase text-zinc-400">
                Rekening AGF
              </p>
              <p className="mt-1 break-all text-xs font-semibold text-zinc-800">
                {row.rekening_agf || "-"}
              </p>
            </div>

            <div className="rounded-xl border border-blue-100 bg-blue-50 p-3">
              <p className="text-[10px] font-semibold uppercase text-blue-600">
                BADE
              </p>
              <p className="mt-1 text-base font-bold text-blue-800">
                {formatJuta(row.bade)}
              </p>
            </div>

            <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3">
              <p className="text-[10px] font-semibold uppercase text-zinc-400">
                Total Tagihan
              </p>
              <p className="mt-1 text-base font-bold text-zinc-900">
                {formatRupiah(row.total_tagihan)}
              </p>
              {row.tunggakan_agf ? (
                <p className="mt-0.5 text-[11px] text-zinc-500">dari AGF Cukup Belum Posting</p>
              ) : null}
            </div>
          </div>

          <div>
            <label className="mb-2 block text-xs font-bold text-zinc-700">
              Pilih kategori update
            </label>

            <div className="relative">
              <select
                value={selection.kategori || ""}
                disabled={saving || isReview}
                onChange={(event) =>
                  onCategoryChange(row, event.target.value || null)
                }
                className="h-12 w-full appearance-none rounded-xl border border-zinc-300 bg-white px-3 pr-10 text-sm font-semibold text-zinc-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-zinc-100 disabled:opacity-60"
              >
                <option value="">Belum ada kategori</option>

                {CATEGORY_GROUPS.map((group) => (
                  <optgroup key={group.label} label={group.label}>
                    {group.options.map((option) => (
                      <option
                        key={option.value}
                        value={option.value}
                        disabled={
                          overEasycall && EASYCALL_KEYS.includes(option.value)
                        }
                      >
                        {option.label}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>

              <ChevronDown className="pointer-events-none absolute right-3 top-4 h-4 w-4 text-zinc-400" />
            </div>

            <p
              className={[
                "mt-2 text-[11px] leading-5",
                overEasycall && easycallSelected
                  ? "font-semibold text-red-600"
                  : "text-zinc-500",
              ].join(" ")}
            >
              {overEasycall
                ? `Tunggakan ${formatRupiah(row.total_tagihan)} lebih dari ${formatRupiah(EASYCALL_MAX)}, jadi tidak masuk Easy Call.${easycallSelected ? " Ganti kategorinya." : ""}`
                : `Easy Call untuk tunggakan sampai ${formatRupiah(EASYCALL_MAX)}.`}{" "}
              Setor ke agen langsung masuk Up to 01.
            </p>
          </div>

          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
            <label className="flex cursor-pointer items-center gap-3">
              <input
                type="checkbox"
                checked={Boolean(isReview)}
                disabled={saving}
                onChange={(event) => onReviewChange(row, event.target.checked)}
                className="h-5 w-5 rounded accent-amber-600"
              />
              <span className="text-sm font-bold text-amber-900">
                Tandai perlu pemeriksaan
              </span>
            </label>

            {isReview && (
              <div className="mt-3">
                <label className="mb-1.5 block text-xs font-semibold text-amber-900">
                  Catatan pemeriksaan
                </label>
                <textarea
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  onBlur={saveNote}
                  disabled={saving}
                  rows={3}
                  placeholder="Tuliskan alasan atau catatan pemeriksaan..."
                  className="w-full resize-y rounded-xl border border-amber-300 bg-white p-3 text-sm text-zinc-800 outline-none focus:border-amber-500"
                />
              </div>
            )}
          </div>

          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase text-zinc-400">
                Status saat ini
              </p>
              <div className="mt-1">
                <StatusBadge selection={selection} />
              </div>
            </div>

            {saving && (
              <span className="flex items-center gap-2 text-xs font-semibold text-blue-700">
                <Loader2 className="h-4 w-4 animate-spin" />
                Menyimpan...
              </span>
            )}
          </div>
        </div>

        <div className="border-t border-zinc-200 bg-white p-4 sm:px-6">
          <button
            type="button"
            onClick={() => {
              saveNote();
              onClose();
            }}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-blue-700 text-sm font-bold text-white hover:bg-blue-800"
          >
            <Check className="h-4 w-4" />
            Selesai
          </button>
        </div>
      </div>
    </div>
  );
}

/** pengawas: tanpa buka blokir dan advis, yang hanya ada di halaman Admin. */
export default function LaporanUpgrade({ pengawas = false }) {
  return pengawas ? (
    <LaporanUpgradePage pengawas />
  ) : (
    <BukaBlokirProvider>
      <LaporanUpgradePage />
    </BukaBlokirProvider>
  );
}

function LaporanUpgradePage({ pengawas = false }) {
  const { activeUnit } = useUnit();

  const [unitId, setUnitId] = useState("");
  const [unitName, setUnitName] = useState("");
  const [twoARecords, setTwoARecords] = useState([]);
  const [easyCallRecords, setEasyCallRecords] = useState([]);
  const [selectionsDb, setSelections] = useState({});
  // AGF Cukup dan AGF Kurang unit ini: satu kesatuan dengan Kol > 1 dan Easy Call
  const [agfRows, setAgfRows] = useState([]);
  const [kurangRows, setKurangRows] = useState([]);
  const [mksFilter, setMksFilter] = useState("SEMUA");
  // SEMUA | SUDAH | BELUM | DIPERIKSA: untuk mengecek pilihan yang sudah / belum diisi
  const [statusFilter, setStatusFilter] = useState("SEMUA");
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState("DUA_A");
  const [loading, setLoading] = useState(true);
  const [savingKey, setSavingKey] = useState("");
  const [error, setError] = useState("");
  const [detailRowKey, setDetailRowKey] = useState("");
  const [template, setTemplate] = useState("1");
  // ceklis 2A sama dengan tabel 2A di RaportMU; ceklis Easycall terpisah. Ceklis hanya berlaku hari ini.
  const [ceklis2A, pilih2A] = useCeklis("DUA_A", hariIniWib());
  const [ceklisEc, pilihEc] = useCeklis("EASYCALL", getJakartaDate());

  const today = getJakartaDate();

  const loadData = useCallback(async () => {
    if (!activeUnit?.code) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");

    try {
      const { data: units, error: unitError } = await supabase
        .from("unit")
        .select("id,nama_unit,kode_unit,kode_legacy");

      if (unitError) throw unitError;

      const activeCode = String(activeUnit.code).toUpperCase();

      const unit = (units || []).find(
        (item) =>
          String(item.kode_unit || "").toUpperCase() === activeCode ||
          String(item.kode_legacy || "").toUpperCase() === activeCode,
      );

      if (!unit?.id) {
        throw new Error(
          `Unit ${activeUnit.code} tidak ditemukan pada master unit.`,
        );
      }

      setUnitId(unit.id);
      setUnitName(unit.nama_unit || activeUnit.name || activeUnit.code);

      // tanpa izin atau belum ada data: dianggap kosong
      const [agfHasil, kurangHasil] = await Promise.all([
        supabase
          .from("laporan_agf")
          .select("id,rekening_pinjaman,nama_debitur,bade,total_tunggakan,tunggakan_bulat,kol,jenis_kredit,rek_agf,mks,status,kategori_upgrade")
          .eq("unit_id", unit.id),
        supabase.from("agf_kurang").select("id,rekening,data,status,kategori_upgrade").eq("unit_kode", unit.kode_unit).eq("tanggal", today),
      ]);
      setAgfRows(agfHasil.error ? [] : agfHasil.data || []);
      setKurangRows(kurangHasil.error ? [] : kurangHasil.data || []);

      const { data: records, error: recordsError } = await supabase
        .from("raportmu_hasil")
        .select(
          "id,unit_id,mks_id,jenis_data,tanggal_data,data,total_rows,nama_file,updated_at",
        )
        .eq("unit_id", unit.id)
        // 2A tersimpan sampai ditimpa; Easycall hanya data hari ini
        .or(`jenis_data.eq.DUA_A,and(jenis_data.eq.EASYCALL,tanggal_data.eq.${today})`)
        .order("updated_at", { ascending: false });

      if (recordsError) throw recordsError;

      const allRecords = records || [];

      setTwoARecords(allRecords.filter((item) => item.jenis_data === "DUA_A"));
      setEasyCallRecords(
        allRecords.filter((item) => item.jenis_data === "EASYCALL"),
      );

      const recordIds = allRecords.map((item) => item.id);

      if (recordIds.length) {
        const { data: savedSelections, error: selectionError } = await supabase
          .from("laporan_upgrade_pilihan")
          .select("record_id,row_index,kategori,perlu_diperiksa,catatan")
          .in("record_id", recordIds);

        if (selectionError) throw selectionError;

        const mapped = {};

        (savedSelections || []).forEach((item) => {
          mapped[getRowKey(item.record_id, item.row_index)] = {
            kategori: item.kategori,
            perlu_diperiksa: Boolean(item.perlu_diperiksa),
            catatan: item.catatan || "",
          };
        });

        setSelections(mapped);
      } else {
        setSelections({});
      }
    } catch (err) {
      console.error("Gagal memuat Laporan Upgrade:", err);
      setError(err?.message || "Gagal memuat data Laporan Upgrade.");
      setTwoARecords([]);
      setEasyCallRecords([]);
      setSelections({});
    } finally {
      setLoading(false);
    }
  }, [activeUnit?.code, activeUnit?.name, today]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const agfPeta = useMemo(() => new Map(agfRows.map((r) => [normRek(r.rekening_pinjaman), r])), [agfRows]);
  // keterangan upgrade dari AGF Kurang (hanya yang berstatus UPGRADE KOL 1 dan sudah diberi keterangan)
  const kurangPeta = useMemo(
    () =>
      new Map(
        kurangRows
          .filter((r) => r.status === "UPGRADE KOL 1" && r.kategori_upgrade)
          .map((r) => [normRek(r.rekening), r]),
      ),
    [kurangRows],
  );

  // tunggakan memakai data AGF Cukup (lebih baru) bila debiturnya ada di sana
  const pakaiTunggakanAgf = useCallback(
    (row) => {
      const agf = agfPeta.get(normRek(row.rekening));
      if (!agf) return row;
      const tunggakan = Number(agf.tunggakan_bulat ?? agf.total_tunggakan);
      return Number.isFinite(tunggakan) ? { ...row, total_tagihan: tunggakan, tunggakan_agf: true } : row;
    },
    [agfPeta],
  );

  const twoARows = useMemo(
    () =>
      twoARecords.flatMap((record) => {
        const rows = Array.isArray(record.data) ? record.data : [];
        return rows.map((row, index) => pakaiTunggakanAgf(getRowData(record, index, row)));
      }),
    [twoARecords, pakaiTunggakanAgf],
  );

  const easyCallRows = useMemo(
    () =>
      easyCallRecords.flatMap((record) => {
        const rows = Array.isArray(record.data) ? record.data : [];
        return rows.map((row, index) => pakaiTunggakanAgf(getRowData(record, index, row)));
      }),
    [easyCallRecords, pakaiTunggakanAgf],
  );

  const allRows = useMemo(
    () => [...twoARows, ...easyCallRows],
    [twoARows, easyCallRows],
  );

  // debitur AGF Cukup yang sudah upgrade tetapi tidak ada di Kol > 1 maupun Easy Call
  const barisTambahan = useMemo(() => {
    const ada = new Set(allRows.map((row) => normRek(row.rekening)).filter(Boolean));
    const hasil = [];
    agfRows.forEach((r) => {
      const rek = normRek(r.rekening_pinjaman);
      const kategori = kategoriDariAgf(r);
      if (!rek || ada.has(rek) || !kategori) return;
      ada.add(rek);
      hasil.push({
        key: `agf:${r.id}`,
        sumber_data: "AGF_CUKUP",
        nama: r.nama_debitur || "-",
        rekening: r.rekening_pinjaman,
        rekening_agf: r.rek_agf || "",
        bade: Number(r.bade || 0) / 1000000,
        total_tagihan: Number(r.tunggakan_bulat || 0),
        produk: ["KUM", "KUR"].includes(r.jenis_kredit) ? r.jenis_kredit : "LAINNYA",
        kol: r.kol || "",
        mks: r.mks || "",
        kategori,
      });
    });
    // AGF Kurang: hanya yang sudah diberi keterangan upgrade (UPGRADE KOL 1 tanpa keterangan tidak dihitung)
    const iTunggakan = JUDUL_KURANG.indexOf("total_tunggakan");
    const iBade = JUDUL_KURANG.indexOf("bade_daily");
    kurangRows.forEach((r) => {
      const rek = normRek(r.rekening);
      if (!rek || ada.has(rek) || r.status !== "UPGRADE KOL 1" || !r.kategori_upgrade) return;
      ada.add(rek);
      const d = Array.isArray(r.data) ? r.data : [];
      const t = tampilanKurang(d);
      const tunggakan = Number(d[iTunggakan]) || 0;
      const jenis = String(t.jenis || "").toUpperCase();
      hasil.push({
        key: `kurang:${r.id}`,
        sumber_data: "AGF_KURANG",
        nama: t.nama || "-",
        rekening: t.rekening || r.rekening,
        rekening_agf: t.rekeningAgf || "",
        bade: (Number(d[iBade]) || 0) / 1000000,
        total_tagihan: tunggakan > 0 ? Math.ceil(tunggakan / 1000) * 1000 : 0,
        produk: jenis.includes("KUR") ? "KUR" : jenis.includes("KUM") ? "KUM" : "LAINNYA",
        kol: t.kol || "",
        mks: t.mks || "",
        kategori: r.kategori_upgrade,
      });
    });
    return hasil;
  }, [allRows, agfRows, kurangRows]);

  /*
   * Pilihan yang dipakai: pilihan Laporan Upgrade, lalu upgrade dari AGF Cukup
   * untuk debitur yang sama (data yang diunggah sebelum penyatuan).
   */
  const selections = useMemo(() => {
    const hasil = { ...selectionsDb };
    allRows.forEach((row) => {
      if (hasil[row.key]?.kategori || hasil[row.key]?.perlu_diperiksa) return;
      if (hasil[row.key]) return; // sengaja dikosongkan
      const rek = normRek(row.rekening);
      const agf = agfPeta.get(rek);
      const dariAgf = (agf ? kategoriDariAgf(agf) : null) || kurangPeta.get(rek)?.kategori_upgrade || null;
      const kategori = dariAgf ? kategoriBaris(dariAgf, row.kol, row.produk) : null;
      if (kategori) hasil[row.key] = { kategori, perlu_diperiksa: false, catatan: "" };
    });
    barisTambahan.forEach((row) => {
      hasil[row.key] = { kategori: row.kategori, perlu_diperiksa: false, catatan: "" };
    });
    return hasil;
  }, [selectionsDb, allRows, barisTambahan, agfPeta, kurangPeta]);

  /** Setelah upgrade satu debitur disimpan: baris lain dengan rekening sama ikut berubah di layar. */
  const samakanDebitur = (rekening, kategori) => {
    const reks = new Set(rekening.map(normRek).filter(Boolean));
    if (!reks.size) return;
    setSelections((previous) => {
      const next = { ...previous };
      allRows.forEach((row) => {
        if (!reks.has(normRek(row.rekening))) return;
        next[row.key] = {
          ...getSelection(row, previous),
          kategori: kategoriBaris(kategori, row.kol, row.produk),
          perlu_diperiksa: false,
        };
      });
      return next;
    });
    setAgfRows((cur) =>
      cur.map((r) =>
        reks.has(normRek(r.rekening_pinjaman))
          ? {
              ...r,
              status: !kategori
                ? "BELUM_UPGRADE"
                : /DEBET_AGF$/.test(kategori)
                  ? "PENDEBETAN_AGF"
                  : /EASYCALL$/.test(kategori)
                    ? "EASYCALL"
                    : "UPGRADE_LAIN",
              kategori_upgrade: kategoriBaris(kategori, r.kol, r.jenis_kredit),
            }
          : r,
      ),
    );
    setKurangRows((cur) =>
      cur.map((r) =>
        reks.has(normRek(r.rekening))
          ? {
              ...r,
              status: kategori ? "UPGRADE KOL 1" : r.status === "UPGRADE KOL 1" ? null : r.status,
              kategori_upgrade: kategori ? kategoriBaris(kategori, r.data?.[14], r.data?.[15]) : null,
            }
          : r,
      ),
    );
  };

  /** Simpan ke AGF Cukup, AGF Kurang, dan baris lain debitur yang sama. */
  const sebarkanUpgrade = async (rekening, kategori) => {
    try {
      await simpanUpgradeTerpadu({ unitId, rekening, kategori });
      samakanDebitur(rekening, kategori);
    } catch (err) {
      // database belum punya penyatuan: pilihan baris ini tetap tersimpan
      if (err?.code === "PGRST202" || /upgrade_terpadu/.test(err?.message || "")) return;
      console.error("Upgrade terpadu:", err);
      setError("Pilihan tersimpan, tetapi belum ikut ke AGF Cukup / AGF Kurang. Muat ulang lalu coba lagi.");
    }
  };

  const mksOptions = useMemo(
    () =>
      [...new Set(twoARows.map((row) => row.mks))]
        .filter(Boolean)
        .sort((a, b) => a.localeCompare(b, "id")),
    [twoARows],
  );

  const filteredTwoA = useMemo(() => {
    const keyword = search.trim().toLowerCase();

    return twoARows.filter((row) => {
      const matchesMks = mksFilter === "SEMUA" || row.mks === mksFilter;

      const matchesSearch =
        !keyword ||
        row.nama.toLowerCase().includes(keyword) ||
        row.mks.toLowerCase().includes(keyword) ||
        row.rekening.toLowerCase().includes(keyword) ||
        row.rekening_agf.toLowerCase().includes(keyword);

      return matchesMks && matchesSearch;
    });
  }, [twoARows, mksFilter, search]);

  const filteredEasyCall = useMemo(() => {
    const keyword = search.trim().toLowerCase();

    return easyCallRows.filter(
      (row) =>
        !keyword ||
        row.nama.toLowerCase().includes(keyword) ||
        row.mks.toLowerCase().includes(keyword) ||
        row.rekening.toLowerCase().includes(keyword) ||
        row.rekening_agf.toLowerCase().includes(keyword),
    );
  }, [easyCallRows, search]);

  const potensiRows = useMemo(() => easyCallRows.filter((row) => row.potensi), [easyCallRows]);

  // Potensi DG H+1 masih kol 1, jadi dihitung terpisah di ringkasan (template tetap menghitungnya)
  const rowsLaporan = useMemo(() => allRows.filter((row) => !row.potensi), [allRows]);

  // satu nomor rekening dihitung 1 NoA walau muncul di beberapa data
  const summary = useMemo(
    () => getSummary(satukanDebitur(rowsLaporan, selections), selections),
    [rowsLaporan, selections],
  );
  const summaryPotensi = useMemo(() => getSummary(potensiRows, selections), [potensiRows, selections]);

  const rowsTab = useMemo(
    () => (tab === "DUA_A" ? filteredTwoA : filteredEasyCall.filter((row) => row.potensi === (tab === "POTENSI"))),
    [tab, filteredTwoA, filteredEasyCall],
  );

  const statusBaris = useCallback(
    (row) => {
      const selection = getSelection(row, selections);
      if (selection.perlu_diperiksa) return "DIPERIKSA";
      return selection.kategori ? "SUDAH" : "BELUM";
    },
    [selections],
  );

  // yang terceklis selalu di atas, urutan lainnya tetap
  const currentRows = useMemo(() => {
    const daftar = statusFilter === "SEMUA" ? rowsTab : rowsTab.filter((row) => statusBaris(row) === statusFilter);
    const ceklis = tab === "DUA_A" ? ceklis2A : ceklisEc;
    return [
      ...daftar.filter((row) => ceklis.has(row.ceklis)),
      ...daftar.filter((row) => !ceklis.has(row.ceklis)),
    ];
  }, [tab, rowsTab, statusFilter, statusBaris, ceklis2A, ceklisEc]);

  const detailRow = useMemo(
    () => allRows.find((row) => row.key === detailRowKey) || null,
    [allRows, detailRowKey],
  );

  const updateSelection = async (row, patch) => {
    if (!unitId || savingKey) return;

    const current = getSelection(row, selections);
    const next = { ...current, ...patch };
    const key = row.key;

    setSavingKey(key);
    setError("");

    setSelections((previous) => ({
      ...previous,
      [key]: next,
    }));

    try {
      const payload = {
        unit_id: row.unit_id,
        tanggal_data: row.tanggal_data,
        sumber_data: row.sumber_data,
        record_id: row.record_id,
        row_index: row.row_index,
        kategori: next.perlu_diperiksa ? null : next.kategori,
        perlu_diperiksa: next.perlu_diperiksa,
        catatan: next.catatan || null,
        updated_at: new Date().toISOString(),
      };

      const { error: saveError } = await supabase
        .from("laporan_upgrade_pilihan")
        .upsert(payload, {
          onConflict: "record_id,row_index",
        });

      if (saveError) throw saveError;

      if ("kategori" in patch || "perlu_diperiksa" in patch) {
        await sebarkanUpgrade([row.rekening], next.perlu_diperiksa ? null : next.kategori);
      }
    } catch (err) {
      console.error("Gagal menyimpan pilihan:", err);
      setError(
        err?.message ||
          "Pilihan gagal disimpan. Periksa izin tabel dan koneksi.",
      );
      await loadData();
    } finally {
      setSavingKey("");
    }
  };

  const dataBlokir = (row) => ({
    nama: row.nama,
    norekPinjaman: row.rekening,
    norekTabungan: row.rekening_agf,
    tunggakan: row.total_tagihan,
    mks: row.mks,
    unit: activeUnit?.value,
    sumber: row.potensi ? "Potensi DG H+1" : row.sumber_data === "EASYCALL" ? "Easy Call" : "data Kol > 1",
  });

  /* ceklis beberapa debitur */
  const tercentang = (row) =>
    (row.sumber_data === "EASYCALL" ? ceklisEc : ceklis2A).has(row.ceklis);

  const pilihBaris = (daftar, aktif) => {
    const kunci = (sumber) =>
      daftar
        .filter((row) => row.sumber_data === sumber)
        .map((row) => row.ceklis);
    pilih2A(kunci("DUA_A"), aktif);
    pilihEc(kunci("EASYCALL"), aktif);
  };

  // debitur yang sudah upgrade (termasuk dari AGF Cukup / AGF Kurang) ikut tercentang
  const kunciUpgrade = (sumber) =>
    allRows
      .filter((row) => row.sumber_data === sumber && row.ceklis)
      .filter((row) => {
        const s = getSelection(row, selections);
        return Boolean(s.kategori) && !s.perlu_diperiksa;
      })
      .map((row) => row.ceklis);
  const hariIni = hariIniWib();
  useCentangOtomatis("DUA_A", hariIni, kunciUpgrade("DUA_A"), pilih2A);
  useCentangOtomatis("EASYCALL", hariIni, kunciUpgrade("EASYCALL"), pilihEc);

  const terpilih = allRows.filter(tercentang);
  const semuaTercentang =
    currentRows.length > 0 && currentRows.every(tercentang);
  const toggleSemua = () =>
    pilihBaris(currentRows, !semuaTercentang);

  const simpanStatusTerpilih = async (kategori, keys) => {
    const pilihan = terpilih.filter((row) => keys.includes(row.key));
    await simpanKategoriMassal(pilihan, kategori);
    await sebarkanUpgrade(pilihan.map((row) => row.rekening), kategori);
    setSelections((previous) => ({
      ...previous,
      ...Object.fromEntries(
        pilihan.map((row) => [
          row.key,
          { ...getSelection(row, previous), kategori, perlu_diperiksa: false },
        ]),
      ),
    }));
  };

  const handleCategoryChange = (row, kategori) => {
    if (
      kategori &&
      EASYCALL_KEYS.includes(kategori) &&
      row.total_tagihan > EASYCALL_MAX
    ) {
      setError(
        `Easy Call hanya untuk tunggakan sampai ${formatRupiah(EASYCALL_MAX)}. Tunggakan ${row.nama} ${formatRupiah(row.total_tagihan)}, tidak masuk Easy Call.`,
      );
      return;
    }

    setError("");
    updateSelection(row, {
      kategori,
      perlu_diperiksa: false,
    });
  };

  const handleReviewChange = (row, checked) => {
    updateSelection(row, {
      perlu_diperiksa: checked,
      kategori: null,
    });
  };

  const handleNoteChange = (row, catatan) => {
    updateSelection(row, { catatan });
  };

  // Template 1/2: semua data (Kol > 1, Sudah DG to 2A, Potensi DG H+1, AGF Cukup, AGF Kurang),
  // satu debitur dihitung sekali
  const reportRows = useMemo(
    () =>
      satukanDebitur(
        [...allRows, ...barisTambahan].sort((a, b) => urutSumber(a) - urutSumber(b)),
        selections,
      ).filter((row) => ["KUM", "KUR"].includes(row.produk)),
    [allRows, barisTambahan, selections],
  );

  const reportText = useMemo(() => {
    if (template === "4") {
      const unitPendek = String(activeUnit?.value || unitName || "")
        .replace(/^([A-Za-z]+)\s*(\d+)$/, "$1 $2")
        .toUpperCase();
      return laporanPerSgp(reportRows, selections, unitPendek);
    }

    if (template === "3") {
      const juta = (n) => (Number(n) || 0).toLocaleString("id-ID", { maximumFractionDigits: 3 });
      const unitPendek = String(activeUnit?.value || unitName || "")
        .replace(/^([A-Za-z]+)\s*(\d+)$/, "$1 $2")
        .toLowerCase();
      const out = [
        "Semangat Pagi",
        "*Urgent mohon Segera laporan Kualitas posisi pukul 15.00 wib* :",
        getDisplayDate(today),
        "",
        `Unit : ${unitPendek || "-"}`,
      ];
      ["KUM", "KUR"].forEach((product) => {
        out.push("");
        out.push(`*${product}*`);
        getMergedStats(reportRows, selections, product, TEMPLATE2_LINES).forEach((item) => {
          out.push(`${item.label} : ${formatNumber(item.count)} NoA/ ${juta(item.bade)} JT`);
        });
      });
      out.push("");
      out.push("*Mohon bantuanya pada kesempatan pertama*");
      out.push("Ditunggu sebelum pukul 16.00 wib");
      out.push("");
      out.push("Terima kasih");
      return out.join("\n");
    }

    if (template === "2") {
      const out = [
        "Semangat Pagi",
        "*Urgent mohon Segera laporan Kualitas* :",
        getDisplayDate(today),
        "",
        `Unit : ${getMbuName(unitName || activeUnit?.name)}`,
      ];

      ["KUM", "KUR"].forEach((product, index) => {
        if (index > 0) out.push("");
        out.push(`*${product}*`);

        getMergedStats(
          reportRows,
          selections,
          product,
          TEMPLATE2_LINES,
        ).forEach((item) => {
          out.push(`${item.label} : ${formatNoa(item)}`);
        });
      });

      out.push("");
      out.push("*Mohon bantuanya pada kesempatan pertama*");
      out.push("");
      out.push("Terima kasih.");

      return out.join("\n");
    }

    const lines = [
      "Update Kualitas hari ini",
      `Tanggal : ${getDisplayDate(today)}`,
      "",
      `Unit : ${unitName || activeUnit?.name || "-"}`,
      "",
      "*KUM*",
    ];

    const addCategories = (product, categories) => {
      const items = getCategoryStats(
        reportRows,
        selections,
        product,
        categories,
      );

      items.forEach((item) => {
        lines.push(
          `${item.label} : ${formatNumber(item.count)} NoA / ${formatJuta(item.bade)}`,
        );
      });
    };

    addCategories("KUM", QUALITY_CATEGORIES);

    lines.push("");
    lines.push("*KUR*");

    addCategories("KUR", QUALITY_CATEGORIES);

    lines.push("");
    lines.push("*Upgrade NPL*");
    lines.push("");
    lines.push("*KUM*");

    addCategories("KUM", NPL_KUM_CATEGORIES);

    lines.push("");
    lines.push("*KUR*");

    addCategories("KUR", NPL_KUR_CATEGORIES);

    lines.push("");
    lines.push("Demikian kami sampaikan, terima kasih.");

    return lines.join("\n");
  }, [today, unitName, activeUnit?.name, activeUnit?.value, reportRows, selections, template]);

  const handleSendWhatsApp = () => {
    const url = `https://wa.me/?text=${encodeURIComponent(reportText)}`;
    window.open(url, "_blank", "noopener,noreferrer");
  };

  // dihitung dari semua data di tab ini, sebelum saringan status
  const selectedCount = rowsTab.filter((row) => statusBaris(row) === "SUDAH").length;
  const reviewCount = rowsTab.filter((row) => statusBaris(row) === "DIPERIKSA").length;
  const pendingCount = Math.max(0, rowsTab.length - selectedCount - reviewCount);

  return (
    <main className="mx-auto w-full max-w-[1600px] min-w-0 space-y-5 px-3 pb-24 sm:px-5 lg:px-7">
      <div className="flex flex-col gap-3 rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div>
          <div className="flex items-center gap-2">
            <div className="rounded-xl bg-blue-50 p-2.5">
              <FileSpreadsheet className="h-5 w-5 text-blue-700" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-zinc-900 sm:text-xl">
                Laporan Upgrade
              </h1>
            </div>
          </div>

          <p className="mt-3 text-xs text-zinc-500">
            {unitName || activeUnit?.name || "-"} · {getDisplayDate(today)}
            {twoARecords[0] && twoARecords[0].tanggal_data !== today
              ? ` · Data Kol > 1 disimpan ${getDisplayDate(twoARecords[0].tanggal_data)}`
              : ""}
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            Kol &gt; 1, Easy Call, Potensi DG H+1, dan AGF Cukup dihitung satu per debitur.
            {barisTambahan.length ? ` ${barisTambahan.length} debitur upgrade dari AGF ikut di template.` : ""}
          </p>
        </div>

        <button
          type="button"
          onClick={loadData}
          disabled={loading}
          className="flex h-11 items-center justify-center gap-2 rounded-xl border border-zinc-200 bg-white px-4 text-sm font-semibold text-zinc-700 transition hover:bg-zinc-50 disabled:opacity-50"
        >
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <RefreshCw className="h-4 w-4" />
          )}
          Muat ulang data
        </button>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span className="break-words">{error}</span>
        </div>
      )}

      <section className="space-y-3">
        <div>
          <h2 className="text-sm font-bold text-zinc-900">Ringkasan</h2>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <SummaryTile
            title="Total data tersedia"
            count={summary.total.count}
            amount={summary.total.bade}
            icon={Users}
          />

          <SummaryTile
            title="Sudah di-update"
            count={summary.updated.count}
            amount={summary.updated.bade}
            icon={Check}
          />

          <SummaryTile
            title="Belum di-update"
            count={Math.max(
              0,
              summary.total.count -
                summary.updated.count -
                summary.review.count,
            )}
            amount={Math.max(
              0,
              summary.total.bade - summary.updated.bade - summary.review.bade,
            )}
            icon={AlertTriangle}
            subtitle={`${formatNumber(summary.review.count)} data perlu diperiksa`}
          />

          <SummaryTile
            title="Potensi DG H+1"
            count={summaryPotensi.total.count}
            amount={summaryPotensi.total.bade}
            icon={CalendarClock}
            subtitle={`${formatNumber(summaryPotensi.updated.count)} sudah di-update`}
          />
        </div>
      </section>

      <section className="space-y-4">
        <div className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="relative block">
              <span className="mb-2 block text-xs font-semibold text-zinc-600">
                Cari debitur
              </span>

              <Search className="absolute left-3 top-[39px] h-4 w-4 text-zinc-400" />

              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Nama, rekening pinjaman, AGF, MKS..."
                className="h-12 w-full rounded-xl border border-zinc-200 bg-white pl-10 pr-3 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              />
            </label>

            {tab === "DUA_A" && (
              <label className="block">
                <span className="mb-2 block text-xs font-semibold text-zinc-600">
                  Filter MKS
                </span>

                <div className="relative">
                  <select
                    value={mksFilter}
                    onChange={(event) => setMksFilter(event.target.value)}
                    className="h-12 w-full appearance-none rounded-xl border border-zinc-200 bg-white px-3 pr-10 text-sm outline-none focus:border-blue-500"
                  >
                    <option value="SEMUA">Semua MKS</option>
                    {mksOptions.map((mks) => (
                      <option key={mks} value={mks}>
                        {mks}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-3 top-4 h-4 w-4 text-zinc-400" />
                </div>
              </label>
            )}
          </div>

          <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
            <button
              type="button"
              onClick={() => setTab("DUA_A")}
              className={[
                "min-h-12 rounded-xl px-3 text-sm font-bold transition",
                tab === "DUA_A"
                  ? "bg-blue-700 text-white shadow-sm"
                  : "border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50",
              ].join(" ")}
            >
              Data Kol &gt; 1 ({formatNumber(twoARows.length)})
            </button>

            <button
              type="button"
              onClick={() => setTab("EASYCALL")}
              className={[
                "min-h-12 rounded-xl px-3 text-sm font-bold transition",
                tab === "EASYCALL"
                  ? "bg-blue-700 text-white shadow-sm"
                  : "border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50",
              ].join(" ")}
            >
              Sudah DG to 2A ({formatNumber(easyCallRows.length - potensiRows.length)})
            </button>

            <button
              type="button"
              onClick={() => setTab("POTENSI")}
              className={[
                "min-h-12 rounded-xl px-3 text-sm font-bold transition",
                tab === "POTENSI"
                  ? "bg-blue-700 text-white shadow-sm"
                  : "border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50",
              ].join(" ")}
            >
              Potensi DG H+1 ({formatNumber(potensiRows.length)})
            </button>
          </div>

          <div className="mt-4 border-t border-zinc-100 pt-3">
            <p className="mb-2 text-xs font-semibold text-zinc-600">Tampilkan</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="group" aria-label="Saring status update">
              {[
                ["SEMUA", "Semua", rowsTab.length, "bg-zinc-800 text-white"],
                ["SUDAH", "Sudah update", selectedCount, "bg-emerald-700 text-white"],
                ["BELUM", "Belum update", pendingCount, "bg-amber-600 text-white"],
                ["DIPERIKSA", "Perlu diperiksa", reviewCount, "bg-red-700 text-white"],
              ].map(([nilai, label, jumlah, aktif]) => (
                <button
                  key={nilai}
                  type="button"
                  onClick={() => setStatusFilter(nilai)}
                  aria-pressed={statusFilter === nilai}
                  className={[
                    "min-h-11 rounded-xl px-3 text-sm font-semibold transition",
                    statusFilter === nilai ? `${aktif} shadow-sm` : "border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50",
                  ].join(" ")}
                >
                  {label} ({formatNumber(jumlah)})
                </button>
              ))}
            </div>
            <p className="mt-3 text-xs font-semibold text-zinc-700">
              {formatNumber(currentRows.length)} data ditampilkan
            </p>
          </div>
        </div>

        {loading ? (
          <div className="flex min-h-48 items-center justify-center gap-2 rounded-2xl border border-zinc-200 bg-white text-sm text-zinc-500">
            <Loader2 className="h-5 w-5 animate-spin" />
            Memuat data...
          </div>
        ) : currentRows.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-zinc-300 bg-white px-4 py-14 text-center">
            <Users className="mx-auto h-8 w-8 text-zinc-300" />
            <p className="mt-3 text-sm font-semibold text-zinc-700">
              Data tidak ditemukan
            </p>
            <p className="mt-1 text-xs text-zinc-500">
              {rowsTab.length && statusFilter !== "SEMUA"
                ? "Tidak ada data dengan status ini di tab ini."
                : tab === "DUA_A"
                ? `Belum ada data Kol > 1 tersimpan untuk unit ini. ${pengawas ? "Data muncul setelah Admin menyimpannya." : "Simpan dulu lewat RaportMU."}`
                : easyCallRows.length
                  ? "Tidak ada untuk unit ini."
                  : "Belum ada data Easy Call hari ini untuk unit ini."}
            </p>
            {!pengawas && tab !== "DUA_A" && !easyCallRows.length ? (
              <Link
                href="/admin/raportmu/easy-call?sumber=detail"
                className="mt-4 inline-flex h-11 items-center rounded-xl bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800"
              >
                Pilih file Detail Rek
              </Link>
            ) : null}
          </div>
        ) : (
          <>
            {/* Tampilan HP */}
            <div className="grid grid-cols-1 gap-3 md:hidden">
              <label className="flex min-h-11 items-center gap-3 rounded-xl border border-zinc-200 bg-white px-4 text-sm font-semibold text-zinc-700">
                <input
                  type="checkbox"
                  checked={semuaTercentang}
                  onChange={toggleSemua}
                  className="size-5 accent-emerald-700"
                />
                Pilih semua yang tampil
              </label>

              {currentRows.map((row, index) => {
                const selection = getSelection(row, selections);

                return (
                  <div key={row.key} className="relative">
                  <label className="absolute left-0 top-0 z-10 flex size-12 cursor-pointer items-center justify-center">
                    <input
                      type="checkbox"
                      checked={tercentang(row)}
                      onChange={() =>
                        pilihBaris([row], !tercentang(row))
                      }
                      aria-label={`Pilih ${row.nama}`}
                      className="size-5 accent-emerald-700"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => setDetailRowKey(row.key)}
                    className={[
                      "w-full rounded-2xl border p-4 text-left shadow-sm transition active:scale-[0.99]",
                      selection.perlu_diperiksa
                        ? "border-amber-300 bg-amber-50"
                        : selection.kategori
                          ? "border-green-200 bg-green-50"
                          : "border-zinc-200 bg-white",
                    ].join(" ")}
                  >
                    <div className="flex items-start justify-between gap-3 pl-8">
                      <div className="min-w-0">
                        <p className="text-[10px] font-semibold text-zinc-400">
                          No. {index + 1} · {row.produk}
                        </p>
                        <h3 className="mt-1 break-words text-sm font-bold text-zinc-900">
                          {row.nama}
                        </h3>
                        <p className="mt-1 text-xs text-zinc-500">
                          MKS: <span className="font-semibold">{row.mks}</span>
                        </p>
                      </div>
                      <StatusBadge selection={selection} />
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-2">
                      <div className="rounded-xl bg-white/90 p-3">
                        <p className="text-[10px] font-semibold text-zinc-400">
                          BADE
                        </p>
                        <p className="mt-1 text-sm font-bold text-blue-700">
                          {formatJuta(row.bade)}
                        </p>
                      </div>
                      <div className="rounded-xl bg-white/90 p-3">
                        <p className="text-[10px] font-semibold text-zinc-400">
                          Total Tagihan
                        </p>
                        <p className="mt-1 text-sm font-bold text-zinc-900">
                          {formatRupiah(row.total_tagihan)}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-2 border-t border-zinc-200/70 pt-3">
                      <span className="text-[11px] text-zinc-500">
                        {namaSumber(row)}
                      </span>
                      <span className="flex items-center gap-1 text-xs font-bold text-blue-700">
                        <Eye className="h-4 w-4" />
                        Lihat detail & update
                      </span>
                    </div>
                  </button>
                  {pengawas ? null : <TombolBukaBlokir data={dataBlokir(row)} className="mt-1.5 !h-11 w-full" />}
                  </div>
                );
              })}
            </div>

            {/* Tampilan desktop: tabel ringkas tanpa scroll horizontal */}
            <div className="hidden overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm md:block">
              <div className="max-h-[70vh] overflow-y-auto">
                <table className="w-full table-fixed border-collapse text-[11px] lg:text-xs">
                  <colgroup>
                    <col className="w-[4%]" />
                    <col className="w-[19%]" />
                    <col className="w-[8%]" />
                    <col className="w-[9%]" />
                    <col className="w-[12%]" />
                    <col className="w-[11%]" />
                    <col className="w-[10%]" />
                    <col className="w-[12%]" />
                    <col className="w-[15%]" />
                  </colgroup>

                  <thead className="sticky top-0 z-10 bg-zinc-100">
                    <tr className="text-left font-bold text-zinc-600">
                      <th className="border-b border-zinc-200 px-2 py-3">
                        <input
                          type="checkbox"
                          checked={semuaTercentang}
                          onChange={toggleSemua}
                          aria-label="Pilih semua yang tampil"
                          className="size-4 accent-emerald-700"
                        />
                      </th>
                      <th className="border-b border-zinc-200 px-2 py-3">
                        Debitur / MKS
                      </th>
                      <th className="border-b border-zinc-200 px-2 py-3">
                        Produk
                      </th>
                      <th className="border-b border-zinc-200 px-2 py-3">
                        Rek. Pinjaman
                      </th>
                      <th className="border-b border-zinc-200 px-2 py-3">
                        Rek. AGF
                      </th>
                      <th className="border-b border-zinc-200 px-2 py-3 text-right">
                        BADE
                      </th>
                      <th className="border-b border-zinc-200 px-2 py-3 text-right">
                        Total Tagihan
                      </th>
                      <th className="border-b border-zinc-200 px-2 py-3">
                        Kategori
                      </th>
                      <th className="border-b border-zinc-200 px-2 py-3">
                        Pemeriksaan
                      </th>
                    </tr>
                  </thead>

                  <tbody>
                    {currentRows.map((row, index) => {
                      const selection = getSelection(row, selections);
                      const review = selection.perlu_diperiksa;

                      return (
                        <tr
                          key={row.key}
                          onClick={() => setDetailRowKey(row.key)}
                          className={[
                            "cursor-pointer transition hover:bg-blue-50",
                            review
                              ? "bg-amber-50"
                              : selection.kategori
                                ? "bg-green-50"
                                : "bg-white",
                          ].join(" ")}
                        >
                          <td className="border-b border-zinc-100 px-2 py-3 text-zinc-400">
                            <input
                              type="checkbox"
                              checked={tercentang(row)}
                              onClick={(event) => event.stopPropagation()}
                              onChange={() =>
                                pilihBaris([row], !tercentang(row))
                              }
                              aria-label={`Pilih ${row.nama}`}
                              className="mb-1 block size-4 accent-emerald-700"
                            />
                            {index + 1}
                          </td>

                          <td className="border-b border-zinc-100 px-2 py-3">
                            <p className="break-words font-bold text-zinc-900">
                              {row.nama}
                            </p>
                            <p className="mt-1 break-words text-[10px] text-zinc-500">
                              {row.mks}
                            </p>
                          </td>

                          <td className="border-b border-zinc-100 px-2 py-3 font-semibold text-zinc-700">
                            {row.produk}
                          </td>

                          <td className="break-all border-b border-zinc-100 px-2 py-3 text-zinc-700">
                            {row.rekening || "-"}
                          </td>

                          <td className="break-all border-b border-zinc-100 px-2 py-3 text-zinc-700">
                            {row.rekening_agf || "-"}
                          </td>

                          <td className="border-b border-zinc-100 px-2 py-3 text-right font-bold text-blue-700">
                            {formatJuta(row.bade)}
                          </td>

                          <td className="border-b border-zinc-100 px-2 py-3 text-right font-semibold text-zinc-800">
                            {formatRupiah(row.total_tagihan)}
                          </td>

                          <td className="border-b border-zinc-100 px-2 py-3">
                            <p className="break-words font-semibold text-zinc-700">
                              {selection.kategori
                                ? CATEGORY_LABEL[selection.kategori]
                                : "Belum dipilih"}
                            </p>
                          </td>

                          <td className="border-b border-zinc-100 px-2 py-3">
                            <button
                              type="button"
                              disabled={
                                savingKey === row.key || Boolean(savingKey)
                              }
                              onClick={(event) => {
                                event.stopPropagation();
                                handleReviewChange(row, !review);
                              }}
                              className={[
                                "flex min-h-11 w-full items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-[10px] font-bold transition disabled:opacity-50",
                                review
                                  ? "bg-amber-200 text-amber-900 hover:bg-amber-300"
                                  : "border border-zinc-200 bg-white text-zinc-600 hover:border-amber-300 hover:bg-amber-50 hover:text-amber-800",
                              ].join(" ")}
                            >
                              {savingKey === row.key ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : review ? (
                                <Check className="h-3 w-3" />
                              ) : (
                                <AlertTriangle className="h-3 w-3" />
                              )}
                              {review ? "Diperiksa" : "Periksa"}
                            </button>
                            {pengawas ? null : (
                              <TombolBukaBlokir
                                data={dataBlokir(row)}
                                className="mt-1.5 !h-8 w-full !px-1 !text-[10px]"
                              />
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="flex items-center justify-between border-t border-zinc-100 bg-zinc-50 px-3 py-2 text-[10px] text-zinc-500">
                <span>{formatNumber(currentRows.length)} data</span>
              </div>
            </div>
          </>
        )}
      </section>

      <ProsesTerpilih
        items={terpilih.map((row) => ({
          key: row.key,
          statusKini: getSelection(row, selections).perlu_diperiksa
            ? "Perlu diperiksa"
            : CATEGORY_LABEL[getSelection(row, selections).kategori] || "",
          nama: row.nama,
          norekPinjaman: row.rekening,
          norekTabungan: row.rekening_agf,
          tunggakan: row.total_tagihan,
          bade: row.bade,
          badeJuta: true,
          mbu: unitName,
        }))}
        tanpaAdvis={pengawas}
        opsiStatus={CATEGORY_GROUPS}
        cekStatus={cekKategoriMassal}
        simpanStatus={simpanStatusTerpilih}
        onKosongkan={() => pilihBaris(terpilih, false)}
      />

      {/* Rekap WhatsApp */}
      <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="mb-4 flex items-start gap-3">
          <div className="rounded-xl bg-green-50 p-2.5">
            <MessageCircle className="h-5 w-5 text-green-700" />
          </div>

          <div>
            <h2 className="text-base font-bold text-zinc-900">
              Rekap WhatsApp
            </h2>
          </div>
        </div>

        <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            ["1", "Template 1", "Update Kualitas hari ini"],
            ["2", "Template 2", "Semangat Pagi (Urgent)"],
            ["3", "Template 3", "Posisi 15.00 WIB"],
            ["4", "Laporan Penyelia", "Upgrade per SGP"],
          ].map(([value, title, subtitle]) => (
            <button
              key={value}
              type="button"
              onClick={() => setTemplate(value)}
              className={[
                "rounded-xl border px-3 py-2.5 text-left transition",
                template === value
                  ? "border-green-600 bg-green-50 ring-2 ring-green-100"
                  : "border-zinc-200 bg-white hover:bg-zinc-50",
              ].join(" ")}
            >
              <p className="text-sm font-bold text-zinc-900">{title}</p>
              <p className="mt-0.5 text-[11px] text-zinc-500">{subtitle}</p>
            </button>
          ))}
        </div>

        <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="text-xs font-bold text-zinc-700">Pratinjau laporan</p>
            <span className="text-[10px] text-zinc-400">
              Diperbarui otomatis
            </span>
          </div>

          <pre className="max-h-[520px] overflow-auto whitespace-pre-wrap break-words text-xs leading-6 text-zinc-700">
            {reportText}
          </pre>
        </div>

        <button
          type="button"
          onClick={handleSendWhatsApp}
          disabled={loading}
          className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-green-700 px-4 text-sm font-bold text-white transition hover:bg-green-800 disabled:opacity-50"
        >
          <MessageCircle className="h-5 w-5" />
          Kirim Laporan ke WhatsApp
          <ExternalLink className="h-4 w-4" />
        </button>

      </section>

      {detailRow && (
        <DebtorDetailModal
          key={detailRow.key}
          row={detailRow}
          selection={getSelection(detailRow, selections)}
          onClose={() => setDetailRowKey("")}
          onCategoryChange={handleCategoryChange}
          onReviewChange={handleReviewChange}
          onNoteChange={handleNoteChange}
          saving={savingKey === detailRow.key}
        />
      )}
    </main>
  );
}
