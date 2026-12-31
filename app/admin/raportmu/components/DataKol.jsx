"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  ChevronDown,
  Loader2,
  RefreshCw,
  Database,
  FileSpreadsheet,
  FileText,
  LockOpen,
  TrendingUp,
  X,
  Trash2,
} from "lucide-react";

import { supabase } from "@/lib/supabase";

import { useRaport } from "./RaportProvider";
import { LapisKembali } from "@/lib/kembali";
import { useUnit } from "@/components/UnitContext";
import { BukaBlokirProvider, TombolBukaBlokir, useBukaBlokir } from "@/components/admin/BukaBlokir";
import PilihAdvis, { TombolAdvis } from "@/components/admin/PilihAdvis";
import ProsesTerpilih, { JendelaProses } from "@/components/admin/ProsesTerpilih";
import { useRouter } from "next/navigation";
import { KIRIM_LMAP, simpanKiriman } from "@/lib/agunan-teks";
import { KOL_LEBIH_1 } from "@/lib/raportmu-lokal";
import { hariIniWib, kunciCeklis, useCentangOtomatis, useCeklis } from "@/lib/ceklis";
import { simpanUpgradeTerpadu } from "@/lib/upgrade-terpadu";
import { CATEGORY_GROUPS, CATEGORY_LABEL, cekKategoriMassal, simpanKategoriMassal } from "@/lib/upgrade-kategori";
import { daftarUnit, gabungLabelUnit, labelUnit } from "@/lib/unit";

// Unit dari Master Data > Unit (dibaca saat dipakai)
const UNITS = new Proxy([], {
  get(_, kunci) {
    const daftar = daftarUnit().map((u) => ({ id: u.value, name: u.name }));
    const nilai = Reflect.get(daftar, kunci);
    return typeof nilai === "function" ? nilai.bind(daftar) : nilai;
  },
});

const COLUMNS = [
  { index: 5, label: "No. Rekening" },
  { index: 6, label: "Nama Debitur" },
  { index: 7, label: "Limit" },
  { index: 8, label: "BADE" },
  { index: 14, label: "Produk" },
  { index: 11, label: "Kol" },
  { index: 19, label: "Angsuran" },
  { index: 24, label: "Total Tunggakan" },
  { index: 25, label: "Rek AGF" },
  { index: 26, label: "Saldo AGF1" },
  { index: 27, label: "Kecukupan Saldo" },
  { index: 28, label: "Easy Coll" },
  { index: 30, label: "Nama MKS" },
  { index: 36, label: "CIF" },
];

// rekening tampil di bawah nama, saldo di bawah rekening AGF; sisanya ada di detail
const DESKTOP_COLUMNS = COLUMNS.filter((column) => ![5, 26, 28, 30, 36].includes(column.index));
// lebar kolom tetap supaya tidak ada kolom yang terjepit jadi huruf per baris
const LEBAR = { 6: "w-[16%]", 7: "w-16", 8: "w-20", 25: "w-[13%]", 24: "w-[11%]", 19: "w-[9%]", 11: "w-12", 14: "w-16", 27: "w-28" };

const MKS_PRIORITY = ["syech", "aris", "andri", "fadil"];

function formatNumber(value) {
  if (value === null || value === undefined || value === "") return "-";

  const number = Number(value);

  if (!Number.isFinite(number)) return String(value);

  return new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 2,
  }).format(number);
}

function formatCell(column, value) {
  if (value === null || value === undefined || value === "") return "-";

  if ([5, 11, 25, 36].includes(column.index)) {
    return String(value);
  }

  if ([7, 8, 19, 24, 26, 27].includes(column.index)) {
    return formatNumber(value);
  }

  return String(value);
}

function formatUpdatedAt(value) {
  if (!value) return "-";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "-";

  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Jakarta",
  }).format(date);
}

function normalizeMksName(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

function getMksName(row) {
  return String(row?.[30] ?? "").trim() || "MKS tidak diketahui";
}

function getMksPriority(name) {
  const normalized = normalizeMksName(name);

  const index = MKS_PRIORITY.findIndex((priority) =>
    normalized.includes(priority),
  );

  return index === -1 ? MKS_PRIORITY.length : index;
}

function DetailItem({ label, value }) {
  return (
    <div className="min-w-0 rounded-lg border border-zinc-100 bg-zinc-50 p-3">
      <p className="text-[11px] font-medium text-zinc-500">{label}</p>
      <p className="mt-1 break-words text-sm font-semibold text-zinc-800">
        {value === null || value === undefined || value === "" ? "-" : value}
      </p>
    </div>
  );
}

// baris Kol > 1 (urutan kolom Excel) -> data advis
const dataAdvisKol = (item) => ({
  key: item.key,
  nama: item.row?.[6],
  norekPinjaman: item.row?.[5],
  norekTabungan: item.row?.[25],
  tunggakan: item.row?.[24],
  bade: item.row?.[8],
  badeJuta: true,
  mbu: item.unitName,
});

function TombolUpgrade({ onClick, className = "" }) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-[#174C40] bg-[#174C40] px-3 text-xs font-semibold text-white hover:bg-[#123d33] ${className}`}
    >
      <TrendingUp size={14} />
      Upgrade
    </button>
  );
}

const dataBlokirKol = (item) => ({
  nama: item.row?.[6],
  norekPinjaman: item.row?.[5],
  norekTabungan: item.row?.[25],
  tunggakan: item.row?.[24],
  mks: item.mks,
  unit: item.unit,
  sumber: "data Kol > 1",
});

function DataDetailModal({ item, onClose, onAdvis, onUpgrade }) {
  if (!item) return null;

  const row = item.row;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center bg-black/50 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <LapisKembali tutup={onClose} />
      <div className="flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl">
        <div className="flex shrink-0 items-center justify-between border-b border-zinc-200 px-4 py-4 sm:px-6">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-blue-600">
              Detail Data Kol &gt; 1
            </p>
            <h3 className="mt-1 truncate text-base font-bold text-zinc-900">
              {row?.[6] || "Nama Debitur tidak tersedia"}
            </h3>
            <p className="mt-1 text-xs text-zinc-500">
              {item.unit} · {item.mks}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="ml-3 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-zinc-200 text-zinc-600 hover:bg-zinc-100"
            aria-label="Tutup detail"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-4 sm:p-6">
          <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-blue-100 bg-blue-50 p-3">
              <p className="text-[11px] font-medium text-blue-700">BADE</p>
              <p className="mt-1 text-lg font-bold text-blue-950">
                {formatNumber(row?.[8])}
              </p>
            </div>

            <div className="rounded-xl border border-amber-100 bg-amber-50 p-3">
              <p className="text-[11px] font-medium text-amber-700">
                Total Tunggakan
              </p>
              <p className="mt-1 text-lg font-bold text-amber-950">
                {formatNumber(row?.[24])}
              </p>
            </div>

            <div className="col-span-2 rounded-xl border border-zinc-100 bg-zinc-50 p-3 sm:col-span-1">
              <p className="text-[11px] font-medium text-zinc-500">
                Jenis Pinjaman
              </p>
              <p className="mt-1 text-lg font-bold text-zinc-900">
                {row?.[14] || "-"}
              </p>
            </div>
          </div>

          <h4 className="mb-3 text-xs font-bold uppercase tracking-wide text-zinc-500">
            Informasi Debitur dan Pinjaman
          </h4>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {COLUMNS.map((column) => (
              <DetailItem
                key={column.index}
                label={column.label}
                value={formatCell(column, row?.[column.index])}
              />
            ))}
          </div>

          <h4 className="mb-3 mt-6 text-xs font-bold uppercase tracking-wide text-zinc-500">
            Informasi Sumber Data
          </h4>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <DetailItem label="Unit" value={item.unitName} />
            <DetailItem label="Kode Unit" value={item.unit} />
            <DetailItem label="Nama MKS" value={item.mks} />
            <DetailItem label="Nama File Excel" value={item.namaFile} />
            <DetailItem
              label="Terakhir Diperbarui"
              value={formatUpdatedAt(item.updatedAt)}
            />
            <DetailItem label="Tanggal Data" value={item.tanggalData} />
          </div>
        </div>

        <div className="grid shrink-0 grid-cols-3 gap-2 border-t border-zinc-200 bg-white px-4 py-3 sm:px-6">
          <TombolAdvis
            nama={row?.[6]}
            onClick={() => onAdvis(item)}
            className="!h-11 w-full !text-sm"
          />
          <TombolBukaBlokir data={dataBlokirKol(item)} className="!h-11 w-full !px-2 !text-sm" />
          <TombolUpgrade onClick={() => onUpgrade(item)} className="!h-11 w-full !text-sm" />
          <button
            type="button"
            onClick={onClose}
            className="col-span-3 h-10 w-full rounded-lg bg-zinc-900 text-sm font-semibold text-white hover:bg-zinc-800"
          >
            Tutup Detail
          </button>
        </div>
      </div>
    </div>
  );
}

export default function DataKol() {
  const { bolehLagi } = useRaport();
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedItem, setSelectedItem] = useState(null);
  const [advis, setAdvis] = useState(null);
  const [upgradeSatu, setUpgradeSatu] = useState(null); // upgrade satu debitur
  const [pesanUpgrade, setPesanUpgrade] = useState("");
  // ceklis sama dengan tab Kol > 1 di Laporan Upgrade
  const [dipilih, pilihBaris] = useCeklis("DUA_A", hariIniWib());
  const [statusBaris, setStatusBaris] = useState({});
  const [konfirmasi, setKonfirmasi] = useState(false);
  const { activeUnit } = useUnit();
  const router = useRouter();
  const blokir = useBukaBlokir();
  const [unitHapus, setUnitHapus] = useState("");
  const [unitF, setUnitF] = useState(activeUnit.value);
  // mengikuti unit aktif di bar atas
  useEffect(() => setUnitF(activeUnit.value), [activeUnit.value]);
  const [mksF, setMksF] = useState("");
  const [kolF, setKolF] = useState("");
  const [cari, setCari] = useState("");
  useEffect(() => setMksF(""), [unitF]);
  const [menghapus, setMenghapus] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const { data, error: queryError } = await supabase
        .from("raportmu_hasil")
        .select(
          "id,unit_id,mks_id,jenis_data,tanggal_data,nama_file,data,total_rows,updated_at",
        )
        .eq("jenis_data", "DUA_A")
        .order("updated_at", { ascending: false });

      if (queryError) throw queryError;

      const { data: unitData, error: unitError } = await supabase
        .from("unit")
        .select("id,nama_unit");

      if (unitError) throw unitError;

      const unitMap = new Map(
        (unitData || []).map((item) => [item.id, item.nama_unit]),
      );

      const normalized = (data || []).map((record) => ({
        ...record,
        nama_unit: unitMap.get(record.unit_id) || "Unit tidak diketahui",
        kode_unit:
          UNITS.find((unit) => unit.name === unitMap.get(record.unit_id))?.id ||
          "-",
      }));

      setRecords(normalized);

      // status dari Laporan Upgrade; bila gagal, tabel tetap tampil
      const ids = normalized.map((record) => record.id);
      const { data: pilihan } = ids.length
        ? await supabase
            .from("laporan_upgrade_pilihan")
            .select("record_id,row_index,kategori,perlu_diperiksa")
            .in("record_id", ids)
        : { data: [] };
      setStatusBaris(
        Object.fromEntries(
          (pilihan || []).map((item) => [
            `${item.record_id}-${item.row_index}`,
            item.perlu_diperiksa ? "Perlu diperiksa" : CATEGORY_LABEL[item.kategori] || "",
          ]),
        ),
      );
    } catch (err) {
      console.error("Gagal mengambil data Kol > 1:", err);
      setError(err?.message || "Data Kol > 1 gagal dimuat.");
      setRecords([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
    window.addEventListener("raportmu-data-updated", loadData);
    return () => window.removeEventListener("raportmu-data-updated", loadData);
  }, [loadData]);

  async function bersihkanSemua() {
    const dihapus = records.filter((record) => record.kode_unit === unitHapus);
    if (!dihapus.length) return;
    setMenghapus(true);
    setError("");
    try {
      // status Laporan Upgrade milik data ini ikut terhapus di database
      const { data, error: hapusError } = await supabase
        .from("raportmu_hasil")
        .delete()
        .eq("jenis_data", "DUA_A")
        .in("id", dihapus.map((record) => record.id))
        .select("id");
      if (hapusError) throw hapusError;
      if (!data?.length) throw new Error("Tidak ada data yang terhapus. Muat ulang lalu coba lagi.");
      pilihBaris(
        groupedRows
          .flatMap((group) => group.rows)
          .filter((item) => item.unit === unitHapus)
          .map((item) => item.ceklis),
        false,
      );
      setKonfirmasi(false);
      // hasilnya sudah dihapus, jadi file yang sama boleh diproses lagi
      await bolehLagi("kol").catch((err) => console.error("Buka proses Kol > 1:", err));
      await loadData();
    } catch (err) {
      setKonfirmasi(false);
      setError(err?.message || "Data Kol > 1 gagal dihapus.");
    } finally {
      setMenghapus(false);
    }
  }

  const tanggalTersimpan = [...new Set(records.map((record) => record.tanggal_data))]
    .filter(Boolean)
    .sort()
    .map((t) => t.split("-").reverse().join("/"))
    .join(" dan ");

  const unitSummary = useMemo(() => {
    return UNITS.map((unit) => {
      const unitRecords = records.filter(
        (record) => record.nama_unit === unit.name,
      );

      const totalRows = unitRecords.reduce(
        (total, record) => total + (Number(record.total_rows) || 0),
        0,
      );

      return {
        ...unit,
        records: unitRecords,
        totalRows,
      };
    });
  }, [records]);

  const groupedRows = useMemo(() => {
    const allRows = [];

    records.forEach((record) => {
      const rows = Array.isArray(record.data) ? record.data : [];

      rows.forEach((row, index) => {
        allRows.push({
          key: `${record.id}-${index}`,
          recordId: record.id,
          ceklis: kunciCeklis(row?.[5], `${record.id}-${index}`),
          unitId: record.unit_id,
          rowIndex: index,
          row,
          unit: record.kode_unit || "-",
          unitName: record.nama_unit,
          namaFile: record.nama_file || "Nama file tidak tersedia",
          updatedAt: record.updated_at,
          tanggalData: record.tanggal_data,
          mks: getMksName(row),
        });
      });
    });

    const groups = new Map();

    allRows.forEach((item) => {
      const key = normalizeMksName(item.mks);

      if (!groups.has(key)) {
        groups.set(key, {
          name: item.mks,
          rows: [],
        });
      }

      groups.get(key).rows.push(item);
    });

    return Array.from(groups.values()).sort((a, b) => {
      const priorityA = getMksPriority(a.name);
      const priorityB = getMksPriority(b.name);

      if (priorityA !== priorityB) {
        return priorityA - priorityB;
      }

      return a.name.localeCompare(b.name, "id");
    });
  }, [records]);

  const totalRows = unitSummary.reduce(
    (total, unit) => total + unit.totalRows,
    0,
  );

  const terpilih = groupedRows
    .flatMap((group) => group.rows)
    .filter((item) => dipilih.has(item.ceklis));

  // debitur yang sudah upgrade (termasuk dari AGF Cukup / AGF Kurang) ikut tercentang
  useCentangOtomatis(
    "DUA_A",
    hariIniWib(),
    groupedRows
      .flatMap((group) => group.rows)
      .filter((item) => statusBaris[item.key] && statusBaris[item.key] !== "Perlu diperiksa")
      .map((item) => item.ceklis),
    pilihBaris,
  );

  const kata = cari.trim().toLowerCase();
  const saring = Boolean(unitF || mksF || kolF || kata);
  const cocok = (item, kol = kolF) =>
    (!unitF || item.unit === unitF) &&
    (!mksF || item.mks === mksF) &&
    (!kol || String(item.row?.[11] ?? "").trim().toUpperCase() === kol) &&
    (!kata || [item.row?.[6], item.row?.[5], item.row?.[25], item.row?.[36]].some((v) => String(v ?? "").toLowerCase().includes(kata)));
  const daftarMks = groupedRows
    .filter((group) => group.rows.some((item) => !unitF || item.unit === unitF))
    .map((group) => group.name);

  // yang terceklis dikumpulkan di kelompok paling atas, sisanya tetap per MKS
  const kelompokTampil = [
    { key: "terceklis", name: "Terceklis", rows: terpilih.filter((item) => cocok(item)), terceklis: true },
    ...groupedRows.map((group) => ({
      ...group,
      key: normalizeMksName(group.name),
      rows: group.rows.filter((item) => !dipilih.has(item.ceklis) && cocok(item)),
    })),
  ].filter((group) => group.rows.length);

  const simpanStatusDari = (sumber) => async (kategori, keys) => {
    const pilihan = sumber.filter((item) => keys.includes(item.key));
    await simpanKategoriMassal(
      pilihan.map((item) => ({
        unit_id: item.unitId,
        tanggal_data: item.tanggalData,
        sumber_data: "DUA_A",
        record_id: item.recordId,
        row_index: item.rowIndex,
      })),
      kategori,
    );
    // status sama di AGF Cukup, AGF Kurang, dan Laporan Upgrade untuk nomor rekening yang sama
    const perUnit = new Map();
    pilihan.forEach((item) => {
      if (!perUnit.has(item.unitId)) perUnit.set(item.unitId, []);
      perUnit.get(item.unitId).push(item.row?.[5]);
    });
    for (const [unitId, rekening] of perUnit) {
      try {
        await simpanUpgradeTerpadu({ unitId, rekening, kategori });
      } catch (err) {
        if (err?.code !== "PGRST202" && !/upgrade_terpadu/.test(err?.message || "")) throw err;
      }
    }
    setStatusBaris((cur) => ({
      ...cur,
      ...Object.fromEntries(pilihan.map((item) => [item.key, CATEGORY_LABEL[kategori]])),
    }));
  };

  const simpanStatusTerpilih = simpanStatusDari(terpilih);

  const displayedRows = groupedRows.reduce(
    (total, group) => total + group.rows.length,
    0,
  );

  return (
    <>
      <section className="rounded-2xl border border-zinc-200 bg-white xl:overflow-hidden xl:shadow-sm">
        {/* HEADER */}
        <div className="flex items-center justify-between gap-3 border-b border-zinc-200 px-4 py-3 sm:px-5 xl:py-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="hidden h-10 w-10 items-center justify-center rounded-xl bg-green-50 text-green-700 xl:flex">
              <Database className="h-5 w-5" />
            </div>

            <div>
              <h2 className="text-base font-bold text-zinc-900">
                Data Kol &gt; 1 Tersimpan
              </h2>
              <p className="mt-0.5 text-xs text-zinc-500">
                {unitSummary.map((unit) => `${labelUnit(unit.id)}: ${formatNumber(unit.totalRows)}`).join(", ")}
                {tanggalTersimpan ? `, disimpan ${tanggalTersimpan}` : ""}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 gap-2">
          {records.length ? (
            <button
              type="button"
              onClick={() => {
                const ada = UNITS.filter((unit) =>
                  records.some((record) => record.kode_unit === unit.id),
                );
                setUnitHapus(
                  (ada.find((unit) => unit.id === activeUnit?.value) || ada[0])?.id || "",
                );
                setKonfirmasi(true);
              }}
              disabled={loading}
              aria-label="Bersihkan data"
              className="flex h-11 w-11 items-center justify-center gap-2 rounded-lg border border-red-200 text-xs font-semibold text-red-700 transition hover:bg-red-50 disabled:opacity-50 xl:h-9 xl:w-auto xl:px-3"
            >
              <Trash2 className="h-4 w-4" />
              <span className="hidden xl:inline">Bersihkan data</span>
            </button>
          ) : null}
          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            aria-label="Muat ulang"
            className="flex h-11 w-11 items-center justify-center gap-2 rounded-lg border border-zinc-200 text-xs font-semibold text-zinc-700 transition hover:bg-zinc-50 disabled:opacity-50 xl:h-9 xl:w-auto xl:px-3"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4" />
            )}
            <span className="hidden xl:inline">Muat Ulang</span>
          </button>
          </div>
        </div>

        {/* RINGKASAN */}
        <div className="hidden grid-cols-3 gap-3 border-b border-zinc-200 bg-zinc-50 p-4 xl:grid">
          <div className="rounded-xl border border-zinc-200 bg-white p-3">
            <p className="text-xs text-zinc-500">Total Seluruh Data</p>
            <p className="mt-1 text-xl font-bold text-zinc-900">
              {formatNumber(totalRows)}
            </p>
            <p className="text-xs text-zinc-500">Baris data tersimpan</p>
          </div>

          {unitSummary.map((unit) => (
            <div
              key={unit.id}
              className="rounded-xl border border-zinc-200 bg-white p-3"
            >
              <p className="text-xs font-medium text-zinc-600">{unit.name}</p>
              <p className="mt-1 text-xl font-bold text-zinc-900">
                {formatNumber(unit.totalRows)}
              </p>
              <p className="text-xs text-zinc-500">
                {unit.records.length > 0
                  ? `${unit.records.length} data tersimpan`
                  : "Belum ada data"}
              </p>
            </div>
          ))}
        </div>

        {error && (
          <div className="m-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {loading ? (
          <div className="flex min-h-40 items-center justify-center gap-2 text-sm text-zinc-500">
            <Loader2 className="h-5 w-5 animate-spin" />
            Memuat data Kol &gt; 1...
          </div>
        ) : displayedRows > 0 ? (
          <>
            <div className="grid grid-cols-2 gap-2 border-b border-zinc-200 p-3 sm:px-5 xl:grid-cols-[10rem_14rem_9rem_1fr]">
              {[
                ["Unit", unitF, setUnitF, gabungLabelUnit(), UNITS.map((u) => [u.id, labelUnit(u.id)])],
                ["SGP/MKS", mksF, setMksF, "Semua SGP/MKS", daftarMks.map((n) => [n, n])],
                ["Kol", kolF, setKolF, "Semua kol", KOL_LEBIH_1.map((k) => [k, `Kol ${k}`])],
              ].map(([label, nilai, ubah, semuanya, opsi]) => (
                <select
                  key={label}
                  aria-label={label}
                  value={nilai}
                  onChange={(event) => ubah(event.target.value)}
                  className={`h-11 w-full min-w-0 rounded-lg border border-zinc-300 bg-white px-2.5 text-base text-zinc-800 outline-none focus:border-emerald-600 sm:text-sm ${label === "Kol" ? "hidden xl:block" : ""}`}
                >
                  <option value="">{semuanya}</option>
                  {opsi.map(([v, teks]) => (
                    <option key={v} value={v}>
                      {teks}
                    </option>
                  ))}
                </select>
              ))}
              <input
                type="search"
                value={cari}
                onChange={(event) => setCari(event.target.value)}
                placeholder="Cari nama atau rekening"
                aria-label="Cari debitur"
                className="order-first col-span-2 h-11 w-full min-w-0 rounded-lg border border-zinc-300 bg-white px-3 text-base outline-none focus:border-emerald-600 sm:text-sm xl:order-none xl:col-span-1"
              />
              <div className="col-span-2 flex flex-wrap gap-1.5 xl:hidden" role="group" aria-label="Pilih kol">
                {["", ...KOL_LEBIH_1].map((k) => {
                  const isi = groupedRows.flatMap((group) => group.rows).filter((item) => cocok(item, k));
                  const jumlah = isi.length;
                  const bade = isi.reduce((n, item) => n + (Number(item.row?.[8]) || 0), 0);
                  if (k && !jumlah && kolF !== k) return null;
                  return (
                    <button
                      key={k || "semua"}
                      type="button"
                      aria-pressed={kolF === k}
                      onClick={() => setKolF(k)}
                      className={`min-h-11 rounded-lg border px-2 py-1 text-left text-sm font-semibold leading-tight sm:px-3 ${
                        kolF === k ? "border-[#174C40] bg-[#174C40] text-white" : "border-zinc-300 bg-white text-zinc-700"
                      }`}
                    >
                      <span className="block">
                        {k ? `Kol ${k}` : "Semua"} <span className={kolF === k ? "text-emerald-100" : "text-zinc-500"}>{jumlah}</span>
                      </span>
                      <span className={`block text-[11px] font-medium tabular-nums ${kolF === k ? "text-emerald-100" : "text-zinc-500"}`}>
                        Bade {formatNumber(bade)} jt
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="hidden flex-wrap items-center justify-between gap-2 border-b border-zinc-200 px-5 py-3 xl:flex">
              <div>
                <p className="text-sm font-bold text-zinc-800">
                  {saring ? "Hasil saringan" : "Semua debitur"}
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  {formatNumber(kelompokTampil.reduce((n, group) => n + group.rows.length, 0))} dari{" "}
                  {formatNumber(displayedRows)} debitur
                </p>
              </div>
              {/* total bade: semua, lalu per kol */}
              <div className="flex flex-wrap gap-1.5">
                {["", ...KOL_LEBIH_1].map((k) => {
                  const isi = groupedRows.flatMap((group) => group.rows).filter((item) => cocok(item, k));
                  if (k && !isi.length) return null;
                  const bade = isi.reduce((n, item) => n + (Number(item.row?.[8]) || 0), 0);
                  return (
                    <span key={k || "semua"} className="rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-xs text-zinc-700">
                      <b className="text-zinc-900">{k ? `Kol ${k}` : "Semua"}</b> {isi.length} NoA · Bade{" "}
                      <b className="tabular-nums text-zinc-900">{formatNumber(bade)} jt</b>
                    </span>
                  );
                })}
              </div>

            </div>

            {/* HP, TABLET, DAN LAYAR SEMPIT: KARTU */}
            <div className="xl:hidden">
              {kelompokTampil.length ? (
                kelompokTampil.map((group) => (
                  <KelompokKartu
                    key={group.key}
                    group={group}
                    unitGabungan={!unitF}
                    onSelect={setSelectedItem}
                    dipilih={dipilih}
                    statusBaris={statusBaris}
                    onPilih={pilihBaris}
                    onAdvis={(item) => setAdvis(dataAdvisKol(item))}
                    onUpgrade={setUpgradeSatu}
                  />
                ))
              ) : (
                <p className="px-4 py-12 text-center text-sm text-zinc-500">Tidak ada debitur yang cocok dengan saringan ini.</p>
              )}
            </div>

            {/* LAPTOP: TABEL */}
            <div className="hidden bg-zinc-50 p-4 xl:block">
              <div className="max-h-[650px] overflow-auto rounded-xl border border-zinc-200 bg-white shadow-sm">
                <table className="w-full min-w-[78rem] table-fixed border-separate border-spacing-0 text-xs">
                  <thead className="sticky top-0 z-20 bg-zinc-100">
                    {/* HEADER DESKTOP */}
                    <tr>
                      <th className="w-12 border-b border-zinc-200 bg-zinc-100 px-4 py-3 text-center font-bold text-zinc-700">
                        No.
                      </th>

                      {DESKTOP_COLUMNS.map((column) => (
                        <th
                          key={column.index}
                          className={`border-b border-zinc-200 bg-zinc-100 px-3 py-3 text-left font-bold text-zinc-700 ${LEBAR[column.index] || ""}`}
                        >
                          {column.label}
                        </th>
                      ))}

                      <th className="w-72 border-b border-zinc-200 bg-zinc-100 px-3 py-3 text-center font-bold text-zinc-700">
                        Aksi
                      </th>
                    </tr>
                  </thead>

                  <tbody>
                    {!kelompokTampil.length ? (
                      <tr>
                        <td colSpan={DESKTOP_COLUMNS.length + 2} className="px-4 py-10 text-center text-sm text-zinc-500">
                          Tidak ada debitur yang cocok dengan saringan ini.
                        </td>
                      </tr>
                    ) : null}
                    {(() => {
                      let rowNumber = 0;

                      return kelompokTampil.map((group) => (
                        <FragmentGroup
                          key={group.key}
                          group={group}
                          getRowNumber={() => ++rowNumber}
                          onSelect={setSelectedItem}
                          dipilih={dipilih}
                          statusBaris={statusBaris}
                          onPilih={pilihBaris}
                          onAdvis={(item) => setAdvis(dataAdvisKol(item))}
                    onUpgrade={setUpgradeSatu}
                        />
                      ));
                    })()}
                  </tbody>
                </table>
              </div>
            </div>

          </>
        ) : (
          <div className="px-5 py-10 text-center">
            <Database className="mx-auto h-8 w-8 text-zinc-300" />
            <p className="mt-3 text-sm font-semibold text-zinc-700">
              Belum ada data Kol &gt; 1 tersimpan
            </p>
            <p className="mt-1 text-xs text-zinc-500">
              Data {gabungLabelUnit()} tampil di sini setelah filenya diproses.
            </p>
          </div>
        )}
      </section>

      <ProsesTerpilih
        items={terpilih.map((item) => ({ ...dataAdvisKol(item), statusKini: statusBaris[item.key] || "" }))}
        opsiStatus={CATEGORY_GROUPS}
        cekStatus={cekKategoriMassal}
        simpanStatus={simpanStatusTerpilih}
        onKosongkan={() => pilihBaris(terpilih.map((item) => item.ceklis), false)}
        tombolUpgrade
        aksiLain={[
          blokir
            ? {
                label: (
                  <span className="inline-flex items-center gap-1.5">
                    <LockOpen size={15} />
                    Blokir
                  </span>
                ),
                judul: "Buka blokir debitur yang dipilih",
                onClick: () => {
                  const pilih = terpilih.map(dataBlokirKol);
                  const belum = pilih.filter((d) => !blokir.terbuka[String(d.norekPinjaman ?? "").trim()]);
                  if (!belum.length) {
                    window.alert("Semua debitur yang dipilih sudah ada di Blokiran Pinjaman.");
                    return;
                  }
                  if (belum.length < pilih.length) {
                    window.alert(`${pilih.length - belum.length} debitur sudah ada di Blokiran Pinjaman dan dilewati.`);
                  }
                  blokir.bukaBanyak(belum);
                },
              }
            : null,
          {
          label: (
            <span className="inline-flex items-center gap-1.5">
              <FileText size={15} />
              LMAP
            </span>
          ),
          judul: "Masukkan debitur yang diceklis ke template Underlying LMAP",
          onClick: () => {
            const unitDipilih = [...new Set(terpilih.map((item) => item.unit))];
            if (unitDipilih.length > 1) {
              window.alert("Debitur yang diceklis berasal dari beberapa unit. Pilih debitur satu unit saja untuk satu surat LMAP.");
              return;
            }
            const kirim = terpilih.map((item) => ({
              id: item.key,
              rekening_pinjaman: String(item.row?.[5] ?? "").replace(/\.0+$/, "").trim(),
              nama_debitur: item.row?.[6],
              cif: /^\d+$/.test(String(item.row?.[36] ?? "")) ? String(item.row[36]) : "",
              rek_agf: String(item.row?.[25] ?? "").replace(/\.0+$/, "").trim(),
              total_tunggakan: Number(item.row?.[24]) || 0,
            }));
            if (!simpanKiriman(KIRIM_LMAP, { unit_kode: unitDipilih[0], sumber: "DUA_A", rows: kirim })) {
              window.alert("Browser menolak menyimpan data sementara. Coba lagi.");
              return;
            }
            if (activeUnit?.value && activeUnit.value !== unitDipilih[0]) {
              window.alert(`Debitur ini milik ${labelUnit(unitDipilih[0])}. Ganti unit aktif ke ${labelUnit(unitDipilih[0])} di Underlying LMAP.`);
            }
            router.push("/admin/surat/underlying-lmap");
          },
          },
        ]}
      />

      {konfirmasi ? (
        <div
          className="fixed inset-0 z-[200] flex items-end justify-center bg-black/50 sm:items-center sm:p-4"
          onMouseDown={() => !menghapus && setKonfirmasi(false)}
        >
          <LapisKembali tutup={() => !menghapus && setKonfirmasi(false)} />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Bersihkan data Kol lebih dari 1"
            onMouseDown={(event) => event.stopPropagation()}
            className="w-full rounded-t-2xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl sm:max-w-md sm:rounded-2xl"
          >
            <h3 className="text-base font-bold text-zinc-900">Bersihkan data Kol &gt; 1</h3>
            <div className="mt-3 grid grid-cols-2 gap-2" role="group" aria-label="Pilih unit">
              {unitSummary.map((unit) => (
                <button
                  key={unit.id}
                  type="button"
                  aria-pressed={unitHapus === unit.id}
                  onClick={() => setUnitHapus(unit.id)}
                  disabled={menghapus || !unit.records.length}
                  className={`min-h-14 rounded-lg border px-3 py-2 text-left disabled:opacity-50 ${
                    unitHapus === unit.id
                      ? "border-red-600 bg-red-50 ring-1 ring-red-600"
                      : "border-zinc-300 hover:bg-zinc-50"
                  }`}
                >
                  <span className="block text-sm font-bold text-zinc-900">
                    {labelUnit(unit.id)}
                  </span>
                  <span className="block text-xs text-zinc-500">
                    {unit.records.length ? `${formatNumber(unit.totalRows)} data` : "Belum ada data"}
                  </span>
                </button>
              ))}
            </div>
            <p className="mt-3 text-sm text-zinc-600">
              Data unit yang dipilih, beserta ceklis dan status upgrade-nya, dihapus permanen dan
              tidak bisa dikembalikan. Unit lain tidak ikut terhapus.
            </p>
            <div className="mt-5 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setKonfirmasi(false)}
                disabled={menghapus}
                className="h-11 rounded-lg border border-zinc-300 text-sm font-semibold text-zinc-700 hover:bg-zinc-50"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={bersihkanSemua}
                disabled={menghapus || !unitHapus}
                className="flex h-11 items-center justify-center gap-2 rounded-lg bg-red-700 text-sm font-semibold text-white hover:bg-red-800 disabled:opacity-60"
              >
                {menghapus ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Hapus {labelUnit(unitHapus)}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <DataDetailModal
        item={selectedItem}
        onClose={() => setSelectedItem(null)}
        onAdvis={(item) => setAdvis(dataAdvisKol(item))}
                    onUpgrade={setUpgradeSatu}
      />

      <PilihAdvis data={advis} onClose={() => setAdvis(null)} />

      {upgradeSatu ? (
        <JendelaProses
          judul="Upgrade"
          items={[{ ...dataAdvisKol(upgradeSatu), key: upgradeSatu.key, statusKini: "" }]}
          opsiStatus={CATEGORY_GROUPS}
          cekStatus={cekKategoriMassal}
          simpanStatus={simpanStatusDari([upgradeSatu])}
          tanpaAdvis
          onClose={() => setUpgradeSatu(null)}
          onSelesai={(teks) => {
            setUpgradeSatu(null);
            setSelectedItem(null);
            setPesanUpgrade(teks);
            window.setTimeout(() => setPesanUpgrade(""), 4500);
          }}
        />
      ) : null}
      {pesanUpgrade ? (
        <div role="status" className="fixed inset-x-3 bottom-4 z-[300] mx-auto max-w-md rounded-xl bg-emerald-800 px-4 py-3 text-sm font-medium text-white shadow-lg">
          {pesanUpgrade}
        </div>
      ) : null}
    </>
  );
}

/** "Bade 450,2 jt · 2A 300 jt · 2B 150,2 jt" untuk satu kelompok debitur. */
function ringkasBade(rows) {
  const total = rows.reduce((n, item) => n + (Number(item.row?.[8]) || 0), 0);
  const perKol = KOL_LEBIH_1.map((k) => {
    const isi = rows.filter((item) => String(item.row?.[11] ?? "").trim().toUpperCase() === k);
    return isi.length ? `${k} ${formatNumber(isi.reduce((n, item) => n + (Number(item.row?.[8]) || 0), 0))} jt` : "";
  }).filter(Boolean);
  return [`Bade ${formatNumber(total)} jt`, ...(perKol.length > 1 ? perKol : [])].join(" · ");
}

function KotakPilih({ label, ...props }) {
  return (
    <input
      type="checkbox"
      aria-label={label}
      onClick={(event) => event.stopPropagation()}
      className="size-5 shrink-0 cursor-pointer accent-emerald-700"
      {...props}
    />
  );
}

function FragmentGroup({ group, getRowNumber, onSelect, onAdvis, onUpgrade, dipilih, onPilih, statusBaris }) {
  const keys = group.rows.map((item) => item.ceklis);
  const semua = keys.every((key) => dipilih.has(key));
  const kotakGrup = (
    <KotakPilih
      label={group.terceklis ? "Lepas semua ceklis" : `Pilih semua debitur ${group.name}`}
      checked={semua}
      onChange={() => onPilih(keys, !semua)}
    />
  );

  return (
    <>
      {/* HEADER KELOMPOK MKS */}
      <tr className="bg-blue-50">
        <td
          colSpan={DESKTOP_COLUMNS.length + 2}
          className="border-b border-t border-blue-100 px-5 py-3.5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {kotakGrup}
              <span className="text-sm font-bold text-blue-950">
                {group.name}
              </span>
            </div>

            <span className="rounded-full border border-blue-100 bg-white px-3 py-1 text-[11px] font-semibold text-blue-700">
              {formatNumber(group.rows.length)} debitur · {ringkasBade(group.rows)}
            </span>
          </div>
        </td>
      </tr>

      {group.rows.map((item) => {
        const number = getRowNumber();
        const row = item.row;
        const kotak = (
          <KotakPilih
            label={`Pilih ${row?.[6] || "debitur"}`}
            checked={dipilih.has(item.ceklis)}
            onChange={() => onPilih([item.ceklis], !dipilih.has(item.ceklis))}
          />
        );

        const status = statusBaris[item.key] ? (
          <span className="mt-1 inline-block rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
            {statusBaris[item.key]}
          </span>
        ) : null;

        return (
          <tr
            key={item.key}
            onClick={() => onSelect(item)}
            className="group cursor-pointer bg-white transition-colors hover:bg-blue-50/70 active:bg-blue-100"
            title="Klik untuk melihat detail lengkap"
          >
            {/* DESKTOP: NOMOR */}
            <td className="border-b border-zinc-100 px-4 py-3 text-center text-xs text-zinc-400">
              {kotak}
              <span className="mt-1 block">{number}</span>
            </td>

            {/* DESKTOP: DATA LENGKAP */}
            {DESKTOP_COLUMNS.map((column) => (
              <td
                key={column.index}
                className="break-words border-b border-zinc-100 px-3 py-3 text-xs leading-5 text-zinc-700"
              >
                <span
                  className={
                    column.index === 6
                      ? "font-bold text-zinc-900"
                      : column.index === 8 || column.index === 24
                        ? "font-semibold tabular-nums text-zinc-800"
                        : ""
                  }
                >
                  {formatCell(column, row?.[column.index])}
                </span>
                {column.index === 25 ? (
                  <span className="block text-zinc-500">Saldo {formatNumber(Math.round(Number(row?.[26]) || 0))}</span>
                ) : null}
                {column.index === 6 ? (
                  <span className="block">
                    <span className="block text-zinc-500">{row?.[5]}</span>
                    {status}
                    {group.terceklis ? (
                      <span className="block text-[10px] text-zinc-500">{item.mks}</span>
                    ) : null}
                  </span>
                ) : null}
              </td>
            ))}

            {/* DESKTOP: AKSI (klik baris untuk detail) */}
            <td className="border-b border-zinc-100 px-3 py-3">
              <div className="grid grid-cols-3 gap-1.5">
                <TombolAdvis nama={row?.[6]} onClick={() => onAdvis(item)} className="!h-9 w-full !px-1.5" />
                <TombolBukaBlokir data={dataBlokirKol(item)} className="!h-9 w-full !gap-1 !px-1 !text-[11px]" />
                <TombolUpgrade onClick={() => onUpgrade(item)} className="!h-9 w-full !gap-1 !px-1 !text-[11px]" />
              </div>
            </td>
          </tr>
        );
      })}
    </>
  );
}

const AWAL_TAMPIL = 10;
const WARNA_KOL = { "2A": "bg-amber-100 text-amber-900", "2B": "bg-orange-100 text-orange-900", "2C": "bg-orange-200 text-orange-950" };

/** Satu MKS di HP: kepala yang ikut menempel saat digulir, lalu kartu debiturnya. */
function KelompokKartu({ group, unitGabungan, onSelect, onAdvis, onUpgrade, dipilih, onPilih, statusBaris }) {
  const [buka, setBuka] = useState(true);
  const [tampil, setTampil] = useState(AWAL_TAMPIL);
  const semuaDipilih = group.rows.every((item) => dipilih.has(item.ceklis));
  const sisa = group.rows.length - tampil;

  return (
    <section className="border-b border-zinc-200 last:border-0">
      <header className="sticky top-16 z-10 flex items-center border-b border-zinc-200 bg-zinc-100 sm:top-20">
        <label className="flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center">
          <input
            type="checkbox"
            checked={semuaDipilih}
            onChange={() => onPilih(group.rows.map((item) => item.ceklis), !semuaDipilih)}
            aria-label={`Pilih semua ${group.name}`}
            className="size-5 accent-emerald-700"
          />
        </label>
        <button
          type="button"
          aria-expanded={buka}
          onClick={() => setBuka((v) => !v)}
          className="flex min-h-12 min-w-0 flex-1 items-center justify-between gap-3 py-1.5 pr-4 text-left"
        >
          <span className="min-w-0">
            <span className="block truncate text-sm font-bold text-zinc-900">{group.name}</span>
            <span className="block text-[11px] font-medium tabular-nums text-zinc-600">{ringkasBade(group.rows)}</span>
          </span>
          <span className="flex shrink-0 items-center gap-1.5 text-xs text-zinc-600">
            {group.rows.length} debitur
            <ChevronDown className={`h-4 w-4 transition-transform ${buka ? "rotate-180" : ""}`} />
          </span>
        </button>
      </header>

      {buka ? (
        <ul className="divide-y divide-zinc-200">
          {group.rows.slice(0, tampil).map((item) => {
            const row = item.row;
            const kol = String(row?.[11] ?? "-").trim().toUpperCase();
            const pilih = dipilih.has(item.ceklis);
            const cukup = /cukup/i.test(String(row?.[27] ?? ""));
            return (
              <li key={item.key} className={pilih ? "bg-emerald-50/70" : "bg-white"}>
                <div className="flex">
                  <label className="flex w-12 shrink-0 cursor-pointer justify-center pt-4">
                    <input
                      type="checkbox"
                      checked={pilih}
                      onChange={() => onPilih([item.ceklis], !pilih)}
                      aria-label={`Pilih ${row?.[6] || "debitur"}`}
                      className="size-5 accent-emerald-700"
                    />
                  </label>
                  <button type="button" onClick={() => onSelect(item)} className="min-w-0 flex-1 pb-3 pr-4 pt-3.5 text-left active:bg-zinc-50">
                    <span className="flex items-start justify-between gap-3">
                      <span className="min-w-0">
                        <span className="block break-words text-base font-bold leading-snug text-zinc-900">{row?.[6] || "Nama tidak tersedia"}</span>
                        <span className="mt-0.5 block text-sm text-zinc-500">
                          {row?.[14] || "-"}, {row?.[5]}
                        </span>
                        {unitGabungan || group.terceklis ? (
                          <span className="block text-sm text-zinc-500">
                            {[unitGabungan && labelUnit(item.unit), group.terceklis && item.mks].filter(Boolean).join(", ")}
                          </span>
                        ) : null}
                      </span>
                      <span className={`shrink-0 rounded-md px-2 py-1 text-xs font-bold ${WARNA_KOL[kol] || "bg-red-100 text-red-800"}`}>Kol {kol}</span>
                    </span>
                    <span className="mt-2.5 grid grid-cols-2 gap-3">
                      <span>
                        <span className="block text-xs text-zinc-500">Tunggakan</span>
                        <span className="block text-base font-bold tabular-nums text-red-700">
                          Rp {formatNumber(Math.round(Number(row?.[24]) || 0))}
                        </span>
                      </span>
                      <span>
                        <span className="block text-xs text-zinc-500">Bade</span>
                        <span className="block text-base font-semibold tabular-nums text-zinc-900">{formatNumber(row?.[8])} jt</span>
                      </span>
                    </span>
                    <span className={`mt-1.5 block text-sm ${cukup ? "font-medium text-emerald-800" : "text-zinc-600"}`}>
                      Saldo AGF Rp {formatNumber(Math.round(Number(row?.[26]) || 0))}
                      {row?.[27] ? `, ${String(row[27]).replace(/^saldo\s*/i, "").toLowerCase()}` : ""}
                    </span>
                    {statusBaris[item.key] ? (
                      <span className="mt-2 inline-block rounded-md bg-emerald-100 px-2 py-1 text-xs font-semibold text-emerald-800">
                        {statusBaris[item.key]}
                      </span>
                    ) : null}
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-2 px-4 pb-4 pl-12">
                  <TombolAdvis nama={row?.[6]} onClick={() => onAdvis(item)} className="!h-11 w-full !px-1 !text-sm" />
                  <TombolBukaBlokir data={dataBlokirKol(item)} className="!h-11 w-full !gap-1 !px-1 !text-[13px]" />
                  <TombolUpgrade onClick={() => onUpgrade(item)} className="!h-11 w-full !px-1 !text-sm" />
                </div>
              </li>
            );
          })}
          {sisa > 0 ? (
            <li>
              <button
                type="button"
                onClick={() => setTampil((n) => n + 20)}
                className="h-12 w-full text-sm font-semibold text-[#174C40] active:bg-zinc-50"
              >
                Tampilkan lagi ({sisa} debitur)
              </button>
            </li>
          ) : null}
        </ul>
      ) : null}
    </section>
  );
}
