"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Download, FileSpreadsheet, GitMerge, Plus, RefreshCw, Upload } from "lucide-react";

import { useCariUrl } from "@/lib/cari-url";
import Halaman from "./Halaman";
import HapusPkDialog from "./HapusPkDialog";
import PkDetail from "./PkDetail";
import PkFilterBar from "./PkFilterBar";
import PkImportModal from "./PkImportModal";
import PkList from "./PkList";
import PkTambahModal from "./PkTambahModal";
import SinkronRaportmu from "./SinkronRaportmu";
import { btnGhost, btnPrimary, useToast } from "./ui";
import { eksporPkExcel, unduhTemplatePk } from "./pkExcel";
import {
  EMPTY_FILTER,
  clearListCache,
  fetchPkExport,
  fetchPkList,
  fetchRefsExcel,
  fetchStatusPreview,
  friendlyError,
  hapusPk,
  kirimPreviewMigrasi,
  kunciPk,
  peekPkList,
  siapkanDetail,
} from "./pkData";

export const PAGE_SIZE = 10;

/**
 * Daftar dan pengelolaan PK, dipakai Admin dan MKS.
 * - Admin: semua PK unit, bisa kunci, hapus, dan impor.
 * - MKS (isAdmin=false, mksId diisi): hanya PK miliknya (dibatasi RLS), bisa tambah dan ubah
 *   selama datanya belum dikunci Admin.
 */
export default function PkManager({ unit, isAdmin = false, mksOptions = [], mksId = null, setupError = "" }) {
  const [toastNode, toast] = useToast();

  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState(EMPTY_FILTER);
  // null = halaman terakhir (PK terbaru). Halaman 1 berisi tanggal PK terlama.
  const [page, setPage] = useState(null);

  const [data, setData] = useState({ rows: [], total: 0 });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(setupError || "");

  const [openRow, setOpenRow] = useState(null);
  const [showTambah, setShowTambah] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [showSinkron, setShowSinkron] = useState(false);
  const [hapusTarget, setHapusTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [kirimId, setKirimId] = useState(null);
  const [preview, setPreview] = useState({}); // PK yang sudah ada di Preview Migrasi
  const reqRef = useRef(0);
  // tanggal PK bisa berubah di detail, jadi urutan daftar dimuat ulang saat detail ditutup
  const perluMuat = useRef(""); // "" | "ubah" | "baru"
  const filtersRef = useRef(filters);
  filtersRef.current = filters;

  /* ----- dibuka dari pencarian di bar atas: saring lalu buka detail PK-nya ----- */
  const [bukaId, setBukaId] = useState(null);
  useCariUrl((cari, param) => {
    setSearch(cari);
    setPage(null);
    setFilters({ ...EMPTY_FILTER, q: cari.trim() });
    setBukaId(param.get("buka"));
  });
  useEffect(() => {
    const row = bukaId && data.rows.find((r) => r.id === bukaId);
    if (!row) return;
    setBukaId(null);
    setOpenRow(row);
  }, [bukaId, data.rows]);

  /* ----- ganti unit: kembali ke halaman terbaru ----- */
  useEffect(() => {
    setPage(null);
  }, [unit?.id]);

  /* ----- pencarian dengan jeda ----- */
  useEffect(() => {
    const t = window.setTimeout(() => {
      const next = search.trim();
      if (next === filtersRef.current.q) return;
      setPage(null);
      setFilters((cur) => ({ ...cur, q: next }));
    }, 250);
    return () => window.clearTimeout(t);
  }, [search]);

  /* ----- muat daftar: tampilkan cache dulu, segarkan di latar ----- */
  const load = useCallback(
    async (force = false) => {
      if (!unit?.id) return;
      const pageKey = page ?? "last";
      const cached = peekPkList(unit.id, filters, pageKey, PAGE_SIZE);
      if (cached) {
        setData(cached);
        setLoading(false);
      } else {
        setLoading(true);
      }
      setRefreshing(true);
      const req = ++reqRef.current;
      try {
        const result = await fetchPkList(unit.id, filters, pageKey, PAGE_SIZE, { force });
        if (req !== reqRef.current) return;
        setData(result);
        setError("");
        if (page === null) {
          // halaman terakhir sudah diketahui nomornya; datanya sudah ada di cache
          setPage(result.page);
          return;
        }
        // siapkan halaman sebelumnya (data yang lebih lama)
        if (page > 1) {
          fetchPkList(unit.id, filters, page - 1, PAGE_SIZE).catch(() => {});
        }
      } catch (err) {
        if (req !== reqRef.current) return;
        setError(friendlyError(err, "Data PK gagal dimuat."));
      } finally {
        if (req === reqRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [unit?.id, filters, page],
  );

  useEffect(() => {
    load();
  }, [load]);

  const idTampil = data.rows.map((r) => r.id).join(",");
  const muatPreview = useCallback(async () => {
    if (!isAdmin || !idTampil) return;
    try {
      const status = await fetchStatusPreview(idTampil.split(","));
      setPreview((lama) => ({ ...lama, ...Object.fromEntries(idTampil.split(",").map((id) => [id, status[id]])) }));
    } catch (err) {
      console.error("Status Preview Migrasi:", err);
    }
  }, [isAdmin, idTampil]);

  useEffect(() => {
    muatPreview();
  }, [muatPreview]);

  // detail PK yang tampil diambil lebih dulu dalam satu permintaan, supaya langsung terbuka saat diklik
  useEffect(() => {
    if (idTampil && !openRow) siapkanDetail(idTampil.split(","));
  }, [idTampil, openRow]);

  /* ----- aksi ----- */
  const setFilter = useCallback((key, value) => {
    setPage(null);
    setFilters((cur) => {
      const next = { ...cur, [key]: value };
      if (key === "tahun" && !value) next.bulan = "";
      return next;
    });
  }, []);

  function resetFilters() {
    setSearch("");
    setPage(null);
    setFilters(EMPTY_FILTER);
  }

  const onListChange = useCallback((row) => {
    clearListCache();
    perluMuat.current ||= "ubah";
    setData((cur) => ({
      ...cur,
      rows: cur.rows.map((r) => (r.id === row.id ? { ...r, ...row } : r)),
    }));
  }, []);

  const closeDetail = useCallback(() => {
    setOpenRow(null);
    const alasan = perluMuat.current;
    perluMuat.current = "";
    if (alasan === "baru" && page !== null) setPage(null);
    else if (alasan) load(true);
  }, [page, load]);

  function onCreated(row) {
    clearListCache();
    setShowTambah(false);
    setOpenRow(row);
    perluMuat.current = "baru";
    if (page === null) load(true);
    else setPage(null);
  }

  async function kirimMigrasi(pk) {
    setKirimId(pk.id);
    try {
      await kirimPreviewMigrasi(pk.id);
      setPreview((lama) => ({ ...lama, [pk.id]: { pk_id: pk.id, dimigrasi_at: null } }));
      toast(`Data ${pk.nama_debitur} dikirim ke Preview Data Migrasi.`);
    } catch (err) {
      toast(friendlyError(err, "Data gagal dikirim ke Preview Data Migrasi."), "error");
    } finally {
      setKirimId(null);
    }
  }

  async function toggleLock(pk) {
    const kunci = !pk.dikunci;
    try {
      await kunciPk(pk.id, kunci);
      onListChange({ ...pk, dikunci: kunci });
      toast(kunci ? `Data ${pk.nama_debitur} dikunci. Hanya Admin yang bisa mengubahnya.` : `Kunci data ${pk.nama_debitur} dibuka.`);
    } catch (err) {
      toast(friendlyError(err, "Kunci data gagal diubah."), "error");
    }
  }

  const afterDelete = useCallback(
    (pk) => {
      clearListCache();
      setOpenRow((cur) => (cur && cur.id === pk.id ? null : cur));
      if (data.rows.length <= 1 && (page ?? 1) > 1) setPage((p) => (p ?? 1) - 1);
      else load(true);
    },
    [data.rows.length, page, load],
  );

  async function confirmDelete() {
    if (!hapusTarget) return;
    setDeleting(true);
    try {
      const catatan = await hapusPk(hapusTarget.id);
      toast(`PK ${hapusTarget.nama_debitur} dihapus.${catatan}`);
      afterDelete(hapusTarget);
      setHapusTarget(null);
    } catch (err) {
      toast(friendlyError(err, "PK gagal dihapus."), "error");
    } finally {
      setDeleting(false);
    }
  }

  async function unduhTemplate() {
    try {
      await unduhTemplatePk(await fetchRefsExcel(mksOptions));
      toast("Template import PK diunduh.");
    } catch (err) {
      toast(friendlyError(err, "Template gagal dibuat."), "error");
    }
  }

  async function exportExcel() {
    if (!unit?.id) return;
    setExporting(true);
    try {
      const [data, refs] = await Promise.all([fetchPkExport(unit.id), fetchRefsExcel(mksOptions)]);
      if (data.pk.length === 0) {
        toast("Belum ada data PK untuk diunduh.", "error");
        return;
      }
      await eksporPkExcel({ data, refs, unitNama: unit.kode_unit });
      toast(`${data.pk.length.toLocaleString("id-ID")} data PK diunduh.`);
    } catch (err) {
      toast(friendlyError(err, "Excel gagal dibuat."), "error");
    } finally {
      setExporting(false);
    }
  }

  const mksNames = useMemo(() => {
    const m = {};
    mksOptions.forEach((o) => {
      m[o.value] = o.label;
    });
    return m;
  }, [mksOptions]);

  const totalPages = Math.max(1, Math.ceil(data.total / PAGE_SIZE));
  const curPage = page ?? data.page ?? totalPages;
  const from = data.total === 0 ? 0 : (curPage - 1) * PAGE_SIZE + 1;
  const to = Math.min(curPage * PAGE_SIZE, data.total);
  const filtered = Boolean(filters.q || filters.status || filters.jenis || filters.mks || filters.tahun);

  return (
    <div className="w-full space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-lg font-bold tracking-tight text-zinc-900 sm:text-xl">Data PK</h1>
          <p className="mt-0.5 text-xs text-zinc-500">
            {unit ? `${unit.kode_unit} · ${unit.nama_unit}` : "Perjanjian kredit pada unit aktif."}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
          <button
            type="button"
            onClick={() => {
              clearListCache();
              load(true);
              muatPreview();
            }}
            disabled={refreshing}
            className={`${btnGhost} whitespace-nowrap !px-2 !text-xs sm:!px-4 sm:!text-sm`}
          >
            <RefreshCw size={15} className={refreshing ? "animate-spin" : ""} />
            Muat ulang
          </button>
          <button type="button" onClick={exportExcel} disabled={!unit || exporting} className={`${btnGhost} whitespace-nowrap !px-2 !text-xs sm:!px-4 sm:!text-sm`}>
            <Download size={15} />
            {exporting ? "Menyiapkan..." : "Export Excel"}
          </button>
          {isAdmin ? (
            <button type="button" onClick={unduhTemplate} className={`${btnGhost} whitespace-nowrap !px-2 !text-xs sm:!px-4 sm:!text-sm`}>
              <FileSpreadsheet size={15} />
              Template Excel
            </button>
          ) : null}
          {isAdmin ? (
            <button type="button" onClick={() => setShowImport(true)} disabled={!unit} className={`${btnGhost} whitespace-nowrap !px-2 !text-xs sm:!px-4 sm:!text-sm`}>
              <Upload size={15} />
              Import Excel
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => setShowSinkron(true)}
            disabled={!unit}
            className={`${btnGhost} col-span-2 whitespace-nowrap !px-2 !text-xs sm:col-span-1 sm:!px-4 sm:!text-sm`}
          >
            <GitMerge size={15} />
            Sinkronkan dengan RaportMU
          </button>
          {unit ? (
            <button type="button" onClick={() => setShowTambah(true)} disabled={!unit} className={`${btnPrimary} order-first col-span-2 !h-11 sm:order-none sm:col-span-1 sm:!h-10`}>
              <Plus size={16} />
              Tambah PK
            </button>
          ) : null}
        </div>
      </div>

      <PkFilterBar
        search={search}
        onSearch={setSearch}
        filters={filters}
        onFilter={setFilter}
        onReset={resetFilters}
        mksOptions={mksOptions}
        showMks={isAdmin && mksOptions.length > 0}
      />

      {error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700">{error}</div>
      ) : null}

      <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white">
        <PkList
          rows={data.rows}
          loading={loading}
          mksNames={mksNames}
          onOpen={setOpenRow}
          filtered={filtered}
          isAdmin={isAdmin}
          onToggleLock={toggleLock}
          onDelete={setHapusTarget}
          onKirim={isAdmin ? kirimMigrasi : null}
          kirimId={kirimId}
          preview={preview}
        />

        {data.total > 0 ? (
          <div className="flex flex-col gap-2.5 border-t border-zinc-200 px-4 py-3 xl:flex-row xl:items-center xl:justify-between">
            <p className="text-center text-xs text-zinc-500 xl:text-left">
              {from}–{to} dari {data.total.toLocaleString("id-ID")} PK
            </p>
            <Halaman aktif={curPage} total={totalPages} onPindah={setPage} disabled={loading} />
          </div>
        ) : null}
      </div>

      {openRow ? (
        <PkDetail
          key={openRow.id}
          pkId={openRow.id}
          initial={openRow}
          isAdmin={isAdmin}
          mksOptions={mksOptions}
          onClose={closeDetail}
          onListChange={onListChange}
          onDeleted={afterDelete}
          onKirim={isAdmin ? kirimMigrasi : null}
          kirimId={kirimId}
          preview={preview[openRow.id]}
          toast={toast}
        />
      ) : null}

      {showSinkron && unit ? (
        <SinkronRaportmu
          unitId={unit.id}
          onClose={() => setShowSinkron(false)}
          onSelesai={() => {
            clearListCache();
            return load(true);
          }}
          toast={toast}
        />
      ) : null}

      {showTambah && unit ? (
        <PkTambahModal
          unit={unit}
          mksOptions={mksOptions}
          mksId={isAdmin ? null : mksId}
          onClose={() => setShowTambah(false)}
          onCreated={onCreated}
          toast={toast}
        />
      ) : null}

      {showImport && unit ? (
        <PkImportModal
          unit={unit}
          mksOptions={mksOptions}
          onClose={() => setShowImport(false)}
          onDone={() => {
            clearListCache();
            if (page === null) load(true);
            else setPage(null);
          }}
          toast={toast}
        />
      ) : null}

      {hapusTarget ? (
        <HapusPkDialog
          pk={hapusTarget}
          busy={deleting}
          onCancel={() => !deleting && setHapusTarget(null)}
          onConfirm={confirmDelete}
        />
      ) : null}

      {toastNode}
    </div>
  );
}
