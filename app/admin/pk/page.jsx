"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Download,
  FileSpreadsheet,
  Plus,
  RefreshCw,
  Upload,
} from "lucide-react";
import { useUnit } from "@/components/UnitContext";

import PkDetail from "./components/PkDetail";
import PkFilterBar from "./components/PkFilterBar";
import PkImportModal from "./components/PkImportModal";
import PkList from "./components/PkList";
import PkTambahModal from "./components/PkTambahModal";
import { ConfirmDialog, btnGhost, btnPrimary, useToast } from "./components/ui";
import { eksporPkExcel, unduhTemplatePk } from "./components/pkExcel";
import {
  EMPTY_FILTER,
  checkIsAdmin,
  clearListCache,
  fetchMksOptions,
  fetchPkExport,
  fetchPkList,
  friendlyError,
  hapusPk,
  kunciPk,
  peekIsAdmin,
  peekPkList,
  resolveUnit,
  unitCandidates,
} from "./components/pkData";

const PAGE_SIZE = 10;

export default function PkPage() {
  const { activeUnit } = useUnit();
  const unitKey = unitCandidates(activeUnit)[0] || "";
  const [toastNode, toast] = useToast();

  const [isAdmin, setIsAdmin] = useState(peekIsAdmin() === true);
  const [unit, setUnit] = useState(null);
  const [mksOptions, setMksOptions] = useState([]);

  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState(EMPTY_FILTER);
  const [page, setPage] = useState(1);

  const [data, setData] = useState({ rows: [], total: 0 });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const [openRow, setOpenRow] = useState(null);
  const [showTambah, setShowTambah] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [hapusTarget, setHapusTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const reqRef = useRef(0);
  const filtersRef = useRef(filters);
  filtersRef.current = filters;

  /* ----- unit aktif, peran, dan daftar MKS ----- */
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        setError("");
        const [u, admin] = await Promise.all([
          resolveUnit(activeUnit),
          checkIsAdmin(),
        ]);
        if (!alive) return;
        if (!u) {
          setUnit(null);
          setLoading(false);
          setError("Unit kerja belum ditentukan.");
          return;
        }
        setIsAdmin(admin);
        setUnit(u);
        setPage(1);
        setMksOptions(admin ? await fetchMksOptions(u.id) : []);
      } catch (err) {
        if (alive) {
          setLoading(false);
          setError(friendlyError(err, "Data unit gagal dimuat."));
        }
      }
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unitKey]);

  /* ----- pencarian dengan jeda ----- */
  useEffect(() => {
    const t = window.setTimeout(() => {
      const next = search.trim();
      if (next === filtersRef.current.q) return;
      setPage(1);
      setFilters((cur) => ({ ...cur, q: next }));
    }, 250);
    return () => window.clearTimeout(t);
  }, [search]);

  /* ----- muat daftar: tampilkan cache dulu, segarkan di latar ----- */
  const load = useCallback(
    async (force = false) => {
      if (!unit?.id) return;
      const cached = peekPkList(unit.id, filters, page, PAGE_SIZE);
      if (cached) {
        setData(cached);
        setLoading(false);
      } else {
        setLoading(true);
      }
      setRefreshing(true);
      const req = ++reqRef.current;
      try {
        const result = await fetchPkList(unit.id, filters, page, PAGE_SIZE, {
          force,
        });
        if (req !== reqRef.current) return;
        setData(result);
        setError("");
        // siapkan halaman berikutnya
        if (page * PAGE_SIZE < result.total) {
          fetchPkList(unit.id, filters, page + 1, PAGE_SIZE).catch(() => {});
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

  /* ----- aksi ----- */
  const setFilter = useCallback((key, value) => {
    setPage(1);
    setFilters((cur) => {
      const next = { ...cur, [key]: value };
      if (key === "tahun" && !value) next.bulan = "";
      return next;
    });
  }, []);

  function resetFilters() {
    setSearch("");
    setPage(1);
    setFilters(EMPTY_FILTER);
  }

  const onListChange = useCallback((row) => {
    clearListCache();
    setData((cur) => ({
      ...cur,
      rows: cur.rows.map((r) => (r.id === row.id ? { ...r, ...row } : r)),
    }));
  }, []);

  const closeDetail = useCallback(() => setOpenRow(null), []);

  function onCreated(row) {
    clearListCache();
    setShowTambah(false);
    setOpenRow(row);
    load(true);
  }

  async function toggleLock(pk) {
    const kunci = !pk.dikunci;
    try {
      await kunciPk(pk.id, kunci);
      onListChange({ ...pk, dikunci: kunci });
      toast(
        kunci
          ? `Data ${pk.nama_debitur} dikunci. Hanya Admin yang bisa mengubahnya.`
          : `Kunci data ${pk.nama_debitur} dibuka.`,
      );
    } catch (err) {
      toast(friendlyError(err, "Kunci data gagal diubah."), "error");
    }
  }

  const afterDelete = useCallback(
    (pk) => {
      clearListCache();
      setOpenRow((cur) => (cur && cur.id === pk.id ? null : cur));
      if (data.rows.length <= 1 && page > 1) setPage((p) => p - 1);
      else load(true);
    },
    [data.rows.length, page, load],
  );

  async function confirmDelete() {
    if (!hapusTarget) return;
    setDeleting(true);
    try {
      await hapusPk(hapusTarget.id);
      toast(`PK ${hapusTarget.nama_debitur} dihapus.`);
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
      await unduhTemplatePk();
      toast("Template import PK diunduh.");
    } catch (err) {
      toast(friendlyError(err, "Template gagal dibuat."), "error");
    }
  }

  async function exportExcel() {
    if (!unit?.id) return;
    setExporting(true);
    try {
      const { pk, agunan } = await fetchPkExport(unit.id);
      if (pk.length === 0) {
        toast("Belum ada data PK untuk diunduh.", "error");
        return;
      }
      await eksporPkExcel({ pk, agunan, mksNames, unitNama: unit.kode_unit });
      toast(`${pk.length.toLocaleString("id-ID")} data PK diunduh.`);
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
  const from = data.total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const to = Math.min(page * PAGE_SIZE, data.total);
  const filtered = Boolean(
    filters.q ||
    filters.status ||
    filters.jenis ||
    filters.mks ||
    filters.tahun,
  );

  return (
    <div className="w-full space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-lg font-bold tracking-tight text-zinc-900 sm:text-xl">
            Data PK
          </h1>
          <p className="mt-0.5 text-xs text-zinc-500">
            {unit
              ? `${unit.kode_unit} · ${unit.nama_unit}`
              : "Perjanjian kredit pada unit aktif."}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
          <button
            type="button"
            onClick={() => {
              clearListCache();
              load(true);
            }}
            disabled={refreshing}
            className={`${btnGhost} whitespace-nowrap !px-2 !text-xs sm:!px-4 sm:!text-sm`}
          >
            <RefreshCw size={15} className={refreshing ? "animate-spin" : ""} />
            Muat ulang
          </button>
          <button
            type="button"
            onClick={exportExcel}
            disabled={!unit || exporting}
            className={`${btnGhost} whitespace-nowrap !px-2 !text-xs sm:!px-4 sm:!text-sm`}
          >
            <Download size={15} />
            {exporting ? "Menyiapkan..." : "Export Excel"}
          </button>
          {isAdmin ? (
            <button
              type="button"
              onClick={unduhTemplate}
              className={`${btnGhost} whitespace-nowrap !px-2 !text-xs sm:!px-4 sm:!text-sm`}
            >
              <FileSpreadsheet size={15} />
              Template Excel
            </button>
          ) : null}
          {isAdmin ? (
            <button
              type="button"
              onClick={() => setShowImport(true)}
              disabled={!unit}
              className={`${btnGhost} whitespace-nowrap !px-2 !text-xs sm:!px-4 sm:!text-sm`}
            >
              <Upload size={15} />
              Import Excel
            </button>
          ) : null}
          {isAdmin ? (
            <button
              type="button"
              onClick={() => setShowTambah(true)}
              disabled={!unit}
              className={`${btnPrimary} order-first col-span-2 !h-11 sm:order-none sm:col-span-1 sm:!h-10`}
            >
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
        <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700">
          {error}
        </div>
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
        />

        {data.total > 0 ? (
          <div className="flex flex-col gap-2.5 border-t border-zinc-200 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-center text-xs text-zinc-500 sm:text-left">
              {from}–{to} dari {data.total.toLocaleString("id-ID")} PK
            </p>
            <div className="flex w-full items-center gap-2 sm:w-auto">
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1 || loading}
                className={`${btnGhost} !h-11 flex-1 !px-3 sm:!h-9 sm:flex-none`}
              >
                Sebelumnya
              </button>
              <span className="shrink-0 px-1 text-center text-xs font-semibold text-zinc-600 sm:min-w-24">
                {page} / {totalPages}
              </span>
              <button
                type="button"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages || loading}
                className={`${btnGhost} !h-11 flex-1 !px-3 sm:!h-9 sm:flex-none`}
              >
                Berikutnya
              </button>
            </div>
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
          toast={toast}
        />
      ) : null}

      {showTambah && unit ? (
        <PkTambahModal
          unit={unit}
          mksOptions={mksOptions}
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
            setPage(1);
            load(true);
          }}
          toast={toast}
        />
      ) : null}

      {hapusTarget ? (
        <ConfirmDialog
          title="Hapus PK"
          text={`PK ${hapusTarget.nama_debitur}${hapusTarget.nomor_pk ? ` (${hapusTarget.nomor_pk})` : ""} akan dihapus permanen beserta data pinjaman, agunan, pengikatan, asuransi, dan dokumennya. Nomor suratnya di register surat keluar juga dilepas. Tindakan ini tidak bisa dibatalkan.`}
          confirmLabel="Hapus PK"
          busy={deleting}
          onCancel={() => !deleting && setHapusTarget(null)}
          onConfirm={confirmDelete}
        />
      ) : null}

      {toastNode}
    </div>
  );
}
