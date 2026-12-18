"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  CheckCircle2,
  ChevronRight,
  Download,
  Eye,
  FileText,
  Folder,
  FolderPlus,
  Home,
  Loader2,
  RefreshCw,
  Search,
  Shield,
  Trash2,
  Undo2,
  Upload,
  UserCheck,
  X,
} from "lucide-react";

import { supabase } from "@/lib/supabase";
import { useUnit } from "@/components/UnitContext";
import { useCariUrl } from "@/lib/cari-url";
import { LapisKembali } from "@/lib/kembali";
import ProsesCabang, { TUJUAN, tujuanOrder } from "./ProsesCabang";
import DetailOrder from "./DetailOrder";

const BUCKET = "history-order-agunan";
const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB (sama dengan batas bucket)
const JKK_TABS = ["JKK 1", "JKK 2"];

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

/* ---------- helper ---------- */
const normalizeText = (value) =>
  String(value ?? "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();

const normalizeUnitCode = (value) =>
  String(value ?? "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "");

const detectJkk = (value) => {
  const text = normalizeText(value)
    .replace(/[._-]+/g, " ")
    .replace(/\s+/g, " ");

  const jkk1 =
    /\bkuamang kuning\s*(1|i)\b/.test(text) ||
    /\bjkk\s*1\b/.test(text) ||
    /\bjkk1\b/.test(text) ||
    /\b11081a\b/.test(text);
  const jkk2 =
    /\bkuamang kuning\s*(2|ii)\b/.test(text) ||
    /\bjkk\s*2\b/.test(text) ||
    /\bjkk2\b/.test(text) ||
    /\b11081b\b/.test(text);

  if (jkk1 === jkk2) return null;
  return jkk1 ? "JKK 1" : "JKK 2";
};

const resolveJkkFromUnitRow = (row) =>
  detectJkk(normalizeUnitCode(row?.kode_unit)) || detectJkk(row?.nama_unit);

const pad2 = (n) => String(n).padStart(2, "0");

const todayDdmmyyyy = () => {
  const d = new Date();
  return `${pad2(d.getDate())}${pad2(d.getMonth() + 1)}${d.getFullYear()}`;
};

// Nama folder default sesuai kedalaman: tahun > "12 - Desember" > ddmmyyyy
const defaultFolderName = (depth) => {
  const d = new Date();
  if (depth === 0) return String(d.getFullYear());
  if (depth === 1)
    return `${pad2(d.getMonth() + 1)} - ${BULAN_ID[d.getMonth()]}`;
  return todayDdmmyyyy();
};

// "13122026" -> "13 Desember 2026"; selain itu null
const folderDateLabel = (name) => {
  const m = /^(\d{2})(\d{2})(\d{4})$/.exec(String(name || "").trim());
  if (!m) return null;
  const month = Number(m[2]);
  if (month < 1 || month > 12) return null;
  return `${Number(m[1])} ${BULAN_ID[month - 1]} ${m[3]}`;
};

// Urutan terbaru di atas: tanggal (yyyymmdd) / tahun / bulan
const folderSortKey = (folder) => {
  const name = String(folder.nama || "").trim();
  let m = /^(\d{2})(\d{2})(\d{4})$/.exec(name);
  if (m) return Number(`${m[3]}${m[2]}${m[1]}`);
  if (/^\d{4}$/.test(name)) return Number(name);
  m = /^(\d{2})\s*-/.exec(name);
  if (m) return Number(m[1]);
  return 0;
};

const formatFileSize = (bytes) => {
  if (!bytes && bytes !== 0) return "";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const formatDateTime = (value) => {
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

const safeFileName = (name) =>
  String(name || "file.pdf")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9._-]+/g, "_")
    .replace(/_+/g, "_")
    .slice(-120);

const countOf = (embedded) =>
  Array.isArray(embedded) ? Number(embedded[0]?.count || 0) : 0;

// Supabase membatasi 1000 baris per permintaan -> ambil bertahap
const fetchAllPages = async (buildQuery, pageSize = 1000) => {
  const all = [];
  let from = 0;

  for (;;) {
    const { data, error } = await buildQuery().range(from, from + pageSize - 1);
    if (error) throw error;
    all.push(...(data || []));
    if (!data || data.length < pageSize) break;
    from += pageSize;
  }
  return all;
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

export default function HistoryOrderAgunanPage() {
  const fileInputRef = useRef(null);

  const [identity, setIdentity] = useState(null);
  const [unitList, setUnitList] = useState([]);
  const { activeUnit } = useUnit();
  const unitTopbar = activeUnit.value === "JKK2" ? "JKK 2" : "JKK 1";
  const [activeJkk, setActiveJkk] = useState(unitTopbar);
  // mengikuti unit aktif di bar atas
  useEffect(() => setActiveJkk(unitTopbar), [unitTopbar]);

  const [folders, setFolders] = useState([]);
  const [files, setFiles] = useState([]);
  const [items, setItems] = useState([]);
  const [currentFolderId, setCurrentFolderId] = useState(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadingItems, setLoadingItems] = useState(false);
  const [busy, setBusy] = useState(false);
  const [dragOver, setDragOver] = useState(false);

  const [isFolderModalOpen, setIsFolderModalOpen] = useState(false);
  const [folderName, setFolderName] = useState("");
  const [toast, setToast] = useState(null);
  const [preview, setPreview] = useState(null);
  const [detailId, setDetailId] = useState(null);
  const [diproses, setDiproses] = useState(null); // data yang akan diproses di cabang

  const showToast = useCallback((message, type = "success") => {
    setToast({ message, type });
    window.setTimeout(() => setToast(null), 4500);
  }, []);

  const role = String(identity?.role || "").toUpperCase();
  const isAdmin = role === "ADMIN";
  const canWrite = isAdmin || role === "MKS";

  const visibleJkk = useMemo(() => {
    if (isAdmin) return JKK_TABS;
    return identity?.unitJkk ? [identity.unitJkk] : [];
  }, [isAdmin, identity]);

  const effectiveJkk = isAdmin ? activeJkk : visibleJkk[0] || activeJkk;

  const currentUnit = useMemo(
    () => unitList.find((unit) => unit.nama === effectiveJkk) || null,
    [unitList, effectiveJkk],
  );

  /* ---------- identitas & unit ---------- */
  const loadIdentity = useCallback(async () => {
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      throw new Error("Sesi login tidak ditemukan. Silakan login kembali.");
    }

    const { data: pengguna, error: penggunaError } = await supabase
      .from("pengguna")
      .select("id, auth_user_id, pegawai_id, unit_id, role, aktif")
      .eq("auth_user_id", user.id)
      .maybeSingle();

    if (penggunaError) throw penggunaError;

    if (!pengguna || pengguna.aktif !== true) {
      throw new Error("Akun pengguna tidak aktif atau tidak ditemukan.");
    }

    const userRole = String(pengguna.role || "")
      .trim()
      .toUpperCase();

    if (!["ADMIN", "MKS", "PENGAWAS"].includes(userRole)) {
      throw new Error(
        "Role akun tidak memiliki akses ke History Order Agunan.",
      );
    }

    let pegawai = null;
    if (pengguna.pegawai_id) {
      const { data } = await supabase
        .from("pegawai")
        .select("id, nama, unit_id")
        .eq("id", pengguna.pegawai_id)
        .maybeSingle();
      pegawai = data;
    }

    const unitId = pengguna.unit_id || pegawai?.unit_id || null;

    const { data: units, error: unitError } = await supabase
      .from("unit")
      .select("id, nama_unit, kode_unit");

    if (unitError) throw unitError;

    const mapped = (units || [])
      .map((row) => {
        const jkk = resolveJkkFromUnitRow(row);
        if (!jkk) return null;
        return { id: row.id, nama: jkk, namaUnit: row.nama_unit };
      })
      .filter(Boolean);

    const uniqueUnits = JKK_TABS.map((jkk) =>
      mapped.find((unit) => unit.nama === jkk),
    ).filter(Boolean);

    const assigned = uniqueUnits.find((unit) => unit.id === unitId) || null;

    if (userRole !== "ADMIN" && !assigned) {
      throw new Error(
        "Unit akun Anda belum terpetakan sebagai JKK 1 atau JKK 2.",
      );
    }

    const result = {
      userId: user.id,
      unitId,
      unitJkk: assigned?.nama || null,
      name: pegawai?.nama || user.email || "Pengguna",
      role: userRole,
    };

    setIdentity(result);
    setUnitList(uniqueUnits);
    return { identity: result, units: uniqueUnits };
  }, []);

  /* ---------- folder & file ---------- */
  const loadData = useCallback(async (units) => {
    const unitIds = units.map((unit) => unit.id);

    if (!unitIds.length) {
      setFolders([]);
      setFiles([]);
      return;
    }

    const [folderRows, fileRows] = await Promise.all([
      fetchAllPages(() =>
        supabase
          .from("history_order_agunan_folder")
          .select(
            "id, unit_id, parent_id, nama, created_by_name, created_at, history_order_agunan_item(count), history_order_agunan_file(count)",
          )
          .in("unit_id", unitIds)
          .order("created_at", { ascending: false })
          .order("id"),
      ),
      fetchAllPages(() =>
        supabase
          .from("history_order_agunan_file")
          .select(
            "id, folder_id, unit_id, file_name, storage_path, size_bytes, uploaded_by_name, created_at",
          )
          .in("unit_id", unitIds)
          .order("created_at", { ascending: false })
          .order("id"),
      ),
    ]);

    setFolders(
      folderRows.map((row) => ({
        id: row.id,
        unit_id: row.unit_id,
        parent_id: row.parent_id,
        nama: row.nama,
        created_by_name: row.created_by_name,
        created_at: row.created_at,
        itemCount: countOf(row.history_order_agunan_item),
      })),
    );
    setFiles(fileRows);
  }, []);

  const loadItems = useCallback(async (folderId) => {
    if (!folderId) {
      setItems([]);
      return;
    }

    setLoadingItems(true);
    try {
      const rows = await fetchAllPages(() =>
        supabase
          .from("history_order_agunan_item")
          .select(
            "id, folder_id, unit_id, debitur, rekening_pinjaman, label, agunan_utama, agunan_surat, moral_obligation, keterangan, status_dokumen, mbu, sumber, locked_by_name, locked_at, tanggal_order, moved_by_name",
          )
          .eq("folder_id", folderId)
          .order("tanggal_order", { ascending: false })
          .order("id"),
      );
      setItems(rows);
    } finally {
      setLoadingItems(false);
    }
  }, []);

  const initialize = useCallback(async () => {
    setLoading(true);
    try {
      const result = await loadIdentity();
      if (result.identity.role !== "ADMIN" && result.identity.unitJkk) {
        setActiveJkk(result.identity.unitJkk);
      }
      await loadData(result.units);
    } catch (error) {
      showToast(
        /history_order_agunan|relation|schema cache/i.test(error?.message || "")
          ? "Tabel history belum tersedia. Jalankan migrasi Supabase history order agunan."
          : error.message || "Gagal memuat History Order Agunan.",
        "error",
      );
    } finally {
      setLoading(false);
    }
  }, [loadIdentity, loadData, showToast]);

  useEffect(() => {
    initialize();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    setCurrentFolderId(null);
    setSearchQuery("");
  }, [effectiveJkk]);

  useEffect(() => {
    setSearchQuery("");
    loadItems(currentFolderId).catch((error) =>
      showToast(error.message || "Gagal memuat data folder.", "error"),
    );
  }, [currentFolderId, loadItems, showToast]);

  // dari pencarian di bar atas: langsung buka folder tempat datanya berada
  const [folderTujuan, setFolderTujuan] = useState(null);
  useCariUrl((cari, param) => setFolderTujuan(param.get("folder")));
  useEffect(() => {
    if (!folderTujuan) return;
    if (!folders.some((f) => f.id === folderTujuan && f.unit_id === currentUnit?.id)) return;
    setCurrentFolderId(folderTujuan);
    setFolderTujuan(null);
  }, [folderTujuan, folders, currentUnit]);

  const refresh = async () => {
    setLoading(true);
    try {
      await loadData(unitList);
      await loadItems(currentFolderId);
      showToast("Data berhasil diperbarui.");
    } catch (error) {
      showToast(error.message || "Gagal memperbarui data.", "error");
    } finally {
      setLoading(false);
    }
  };

  /* ---------- turunan ---------- */
  const unitFolders = useMemo(
    () => folders.filter((folder) => folder.unit_id === currentUnit?.id),
    [folders, currentUnit],
  );

  const folderById = useMemo(
    () => new Map(unitFolders.map((folder) => [folder.id, folder])),
    [unitFolders],
  );

  const childrenByParent = useMemo(() => {
    const map = new Map();
    unitFolders.forEach((folder) => {
      const key = folder.parent_id || "root";
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(folder);
    });
    return map;
  }, [unitFolders]);

  const ownFileCount = useMemo(() => {
    const map = new Map();
    files.forEach((file) =>
      map.set(file.folder_id, (map.get(file.folder_id) || 0) + 1),
    );
    return map;
  }, [files]);

  // total data & PDF pada folder beserta seluruh isi di bawahnya
  const subtreeStats = useMemo(() => {
    const cache = new Map();

    const walk = (folder) => {
      if (cache.has(folder.id)) return cache.get(folder.id);

      let itemTotal = folder.itemCount || 0;
      let fileTotal = ownFileCount.get(folder.id) || 0;

      (childrenByParent.get(folder.id) || []).forEach((child) => {
        const stat = walk(child);
        itemTotal += stat.items;
        fileTotal += stat.files;
      });

      const result = { items: itemTotal, files: fileTotal };
      cache.set(folder.id, result);
      return result;
    };

    unitFolders.forEach(walk);
    return cache;
  }, [unitFolders, childrenByParent, ownFileCount]);

  const currentFolder = currentFolderId
    ? folderById.get(currentFolderId) || null
    : null;

  // Jika folder aktif sudah tidak ada (mis. dihapus), kembali ke atas.
  useEffect(() => {
    if (currentFolderId && !loading && !folderById.has(currentFolderId)) {
      setCurrentFolderId(null);
    }
  }, [currentFolderId, folderById, loading]);

  const breadcrumb = useMemo(() => {
    const chain = [];
    let cursor = currentFolder;
    while (cursor) {
      chain.unshift(cursor);
      cursor = cursor.parent_id ? folderById.get(cursor.parent_id) : null;
    }
    return chain;
  }, [currentFolder, folderById]);

  const depth = breadcrumb.length; // 0 = akar

  const query = normalizeText(searchQuery);

  const subFolders = useMemo(() => {
    const list = childrenByParent.get(currentFolderId || "root") || [];

    return list
      .filter((folder) => {
        if (!query) return true;
        return (
          normalizeText(folder.nama).includes(query) ||
          normalizeText(folderDateLabel(folder.nama)).includes(query)
        );
      })
      .sort((a, b) => {
        const diff = folderSortKey(b) - folderSortKey(a);
        if (diff !== 0) return diff;
        return new Date(b.created_at) - new Date(a.created_at);
      });
  }, [childrenByParent, currentFolderId, query]);

  const folderFiles = useMemo(
    () => files.filter((file) => file.folder_id === currentFolderId),
    [files, currentFolderId],
  );

  const visibleItems = useMemo(() => {
    if (!query) return items;
    return items.filter((item) =>
      [
        item.debitur,
        item.rekening_pinjaman,
        item.label,
        item.agunan_surat,
        item.agunan_utama,
      ].some((value) => normalizeText(value).includes(query)),
    );
  }, [items, query]);

  // detail tertutup sendiri bila datanya sudah dirollback, dihapus, atau dipindahkan
  const detail = items.find((item) => item.id === detailId) || null;

  const rootStats = useMemo(() => {
    const roots = childrenByParent.get("root") || [];
    return roots.length;
  }, [childrenByParent]);

  /* ---------- aksi folder ---------- */
  const openFolderModal = () => {
    setFolderName(defaultFolderName(depth));
    setIsFolderModalOpen(true);
  };

  const handleCreateFolder = async (event) => {
    event.preventDefault();

    const nama = folderName.trim();

    if (!nama) {
      showToast("Nama folder wajib diisi.", "error");
      return;
    }
    if (/[\\/]/.test(nama)) {
      showToast("Nama folder tidak boleh mengandung / atau \\.", "error");
      return;
    }
    if (!currentUnit) {
      showToast("Unit tujuan belum terdaftar.", "error");
      return;
    }

    setBusy(true);
    try {
      const { data, error } = await supabase
        .from("history_order_agunan_folder")
        .insert({
          unit_id: currentUnit.id,
          parent_id: currentFolderId,
          nama,
          created_by_name: identity?.name || null,
        })
        .select("id")
        .single();

      if (error) {
        if (error.code === "23505") {
          throw new Error(`Folder "${nama}" sudah ada di lokasi ini.`);
        }
        throw error;
      }

      await loadData(unitList);
      setIsFolderModalOpen(false);
      setCurrentFolderId(data.id);
      showToast(`Folder "${nama}" berhasil dibuat.`);
    } catch (error) {
      showToast(error.message || "Gagal membuat folder.", "error");
    } finally {
      setBusy(false);
    }
  };

  const collectSubtreeIds = (folderId) => {
    const ids = [folderId];
    (childrenByParent.get(folderId) || []).forEach((child) =>
      ids.push(...collectSubtreeIds(child.id)),
    );
    return ids;
  };

  const handleDeleteFolder = async (folder) => {
    if (!isAdmin) {
      showToast("Hapus folder hanya dapat dilakukan Admin.", "error");
      return;
    }

    const stat = subtreeStats.get(folder.id) || { items: 0, files: 0 };
    const detail = [
      stat.items ? `${stat.items} data agunan` : null,
      stat.files ? `${stat.files} file PDF` : null,
    ]
      .filter(Boolean)
      .join(" dan ");

    const confirmed = window.confirm(
      detail
        ? `Hapus permanen folder "${folder.nama}" beserta seluruh isinya (${detail})?\n\nData agunan di dalamnya TIDAK bisa di-rollback lagi.`
        : `Hapus folder "${folder.nama}"?`,
    );
    if (!confirmed) return;

    setBusy(true);
    try {
      const ids = new Set(collectSubtreeIds(folder.id));
      const paths = files
        .filter((file) => ids.has(file.folder_id))
        .map((file) => file.storage_path);

      if (paths.length) {
        const { error: storageError } = await supabase.storage
          .from(BUCKET)
          .remove(paths);
        if (storageError) throw storageError;
      }

      const { error } = await supabase
        .from("history_order_agunan_folder")
        .delete()
        .eq("id", folder.id);
      if (error) throw error;

      setCurrentFolderId(folder.parent_id || null);
      await loadData(unitList);
      showToast(`Folder "${folder.nama}" berhasil dihapus.`);
    } catch (error) {
      showToast(error.message || "Gagal menghapus folder.", "error");
    } finally {
      setBusy(false);
    }
  };

  /* ---------- aksi data agunan ---------- */
  const handleRollback = async (item) => {
    if (!canWrite) {
      showToast("Hanya Admin dan MKS yang dapat melakukan rollback.", "error");
      return;
    }

    const confirmed = window.confirm(
      `Rollback "${item.debitur}"?\n\nData dikembalikan ke database SIATOMIC (status tersedia) sehingga bisa di-order kembali, dan dihapus dari History.`,
    );
    if (!confirmed) return;

    setBusy(true);
    try {
      const { error } = await supabase.rpc("rollback_history_item", {
        p_item_id: item.id,
      });
      if (error) throw error;

      setItems((prev) => prev.filter((row) => row.id !== item.id));
      await loadData(unitList);
      showToast(
        `"${item.debitur}" dikembalikan ke SIATOMIC dan bisa di-order kembali.`,
      );
    } catch (error) {
      showToast(error.message || "Gagal melakukan rollback.", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteItem = async (item) => {
    if (!isAdmin) {
      showToast("Hapus data hanya dapat dilakukan Admin.", "error");
      return;
    }

    const confirmed = window.confirm(
      `Hapus permanen "${item.debitur}" (rekening ${item.rekening_pinjaman})?\n\nData ini tidak bisa dikembalikan lagi. Gunakan hanya jika orderan sudah sampai di unit.`,
    );
    if (!confirmed) return;

    setBusy(true);
    try {
      const { data, error } = await supabase
        .from("history_order_agunan_item")
        .delete()
        .eq("id", item.id)
        .select("id");
      if (error) throw error;
      if (!data?.length) throw new Error("Data tidak dapat dihapus.");

      setItems((prev) => prev.filter((row) => row.id !== item.id));
      await loadData(unitList);
      showToast(`Data "${item.debitur}" dihapus permanen.`);
    } catch (error) {
      showToast(error.message || "Gagal menghapus data.", "error");
    } finally {
      setBusy(false);
    }
  };

  const selesaiProses = async ({ berhasil, gagal, ringkas }) => {
    setDiproses(null);
    setItems((prev) => prev.filter((row) => !berhasil.includes(row.id)));
    showToast(
      [ringkas && `Dipindahkan: ${ringkas}.`, gagal.length && `Gagal: ${gagal.join("; ")}`]
        .filter(Boolean)
        .join(" "),
      gagal.length ? "error" : "success",
    );
    try {
      await loadData(unitList);
    } catch {
      /* dimuat ulang saat refresh */
    }
  };

  /* ---------- aksi file PDF ---------- */
  const uploadFiles = async (fileList) => {
    const picked = Array.from(fileList || []);
    if (!picked.length || !currentFolder) return;

    if (!canWrite) {
      showToast("Hanya Admin dan MKS yang dapat mengunggah.", "error");
      return;
    }

    setBusy(true);
    let success = 0;
    const errors = [];

    for (const file of picked) {
      const isPdf =
        file.type === "application/pdf" || /\.pdf$/i.test(file.name || "");

      if (!isPdf) {
        errors.push(`${file.name}: bukan PDF`);
        continue;
      }
      if (file.size > MAX_FILE_BYTES) {
        errors.push(`${file.name}: lebih dari 10 MB`);
        continue;
      }

      const path = `${currentFolder.unit_id}/${currentFolder.id}/${Date.now()}-${safeFileName(
        file.name,
      )}`;

      try {
        const { error: uploadError } = await supabase.storage
          .from(BUCKET)
          .upload(path, file, {
            contentType: "application/pdf",
            upsert: false,
          });

        if (uploadError) throw uploadError;

        const { error: insertError } = await supabase
          .from("history_order_agunan_file")
          .insert({
            folder_id: currentFolder.id,
            unit_id: currentFolder.unit_id,
            file_name: file.name,
            storage_path: path,
            size_bytes: file.size,
            uploaded_by_name: identity?.name || null,
          });

        if (insertError) {
          await supabase.storage.from(BUCKET).remove([path]);
          throw insertError;
        }

        success++;
      } catch (error) {
        errors.push(`${file.name}: ${error.message || "gagal diunggah"}`);
      }
    }

    try {
      await loadData(unitList);
    } catch {
      /* dimuat ulang saat refresh */
    }

    setBusy(false);

    if (success && !errors.length) {
      showToast(`${success} file PDF berhasil diunggah.`);
    } else if (success) {
      showToast(
        `${success} file berhasil. Gagal: ${errors.join("; ")}`,
        "error",
      );
    } else {
      showToast(errors.join("; ") || "Tidak ada file yang diunggah.", "error");
    }
  };

  const handleFileInput = (event) => {
    const list = event.target.files;
    uploadFiles(list);
    event.target.value = "";
  };

  const handleDrop = (event) => {
    event.preventDefault();
    setDragOver(false);
    uploadFiles(event.dataTransfer?.files);
  };

  const getSignedUrl = async (file, asDownload) => {
    const { data, error } = await supabase.storage
      .from(BUCKET)
      .createSignedUrl(
        file.storage_path,
        300,
        asDownload ? { download: file.file_name } : undefined,
      );

    if (error || !data?.signedUrl) {
      throw new Error(error?.message || "Gagal membuat tautan file.");
    }
    return data.signedUrl;
  };

  // Lihat PDF di modal (tidak membuka tab baru)
  const handleViewFile = async (file) => {
    try {
      const url = await getSignedUrl(file, false);
      setPreview({ type: "pdf", url, title: file.file_name, file });
    } catch (error) {
      showToast(error.message, "error");
    }
  };

  const handleDownloadFile = async (file) => {
    try {
      const url = await getSignedUrl(file, true);
      const a = document.createElement("a");
      a.href = url;
      a.download = file.file_name;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (error) {
      showToast(error.message, "error");
    }
  };

  const handleDeleteFile = async (file) => {
    if (!isAdmin) {
      showToast("Hapus file hanya dapat dilakukan Admin.", "error");
      return;
    }
    if (!window.confirm(`Hapus file "${file.file_name}"?`)) return;

    setBusy(true);
    try {
      const { error: storageError } = await supabase.storage
        .from(BUCKET)
        .remove([file.storage_path]);
      if (storageError) throw storageError;

      const { error } = await supabase
        .from("history_order_agunan_file")
        .delete()
        .eq("id", file.id);
      if (error) throw error;

      setFiles((prev) => prev.filter((item) => item.id !== file.id));
      showToast("File berhasil dihapus.");
    } catch (error) {
      showToast(error.message || "Gagal menghapus file.", "error");
    } finally {
      setBusy(false);
    }
  };

  /* ---------- tampilan ---------- */
  if (loading && !identity) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-100">
        <div className="flex items-center gap-3 text-sm font-semibold text-slate-600">
          <Loader2 className="w-5 h-5 animate-spin text-[#003d79]" />
          Memuat History Order Agunan...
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
            Tidak dapat membuka History Order Agunan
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

  const hasContent =
    subFolders.length > 0 || items.length > 0 || folderFiles.length > 0;

  return (
    <div className="min-h-screen bg-slate-100 pb-16 font-sans text-slate-800">
      {toast && (
        <div className="fixed top-4 right-4 left-4 md:left-auto md:w-[440px] z-[80]">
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
            <span className="break-words min-w-0">{toast.message}</span>
          </div>
        </div>
      )}

      <main className="max-w-6xl mx-auto px-3 sm:px-4 pt-4 space-y-4">
        {/* HEADER */}
        <div className="bg-white border border-slate-200 rounded-2xl px-4 py-3.5 shadow-sm">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h1 className="text-base sm:text-xl font-extrabold tracking-tight text-[#003d79] uppercase">
                History Order Agunan
              </h1>
              <p className="text-[11px] text-slate-500 mt-1">
                Arsip data agunan yang sudah di-order beserta PDF bertanda
                tangan, per tahun / bulan / tanggal
              </p>
            </div>
            <button
              type="button"
              onClick={refresh}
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

        {/* UNIT + USER */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
          <div
            className={`grid ${visibleJkk.length > 1 ? "grid-cols-2" : "grid-cols-1"} bg-white p-1 rounded-xl border border-slate-200 shadow-sm w-full md:w-80`}
          >
            {visibleJkk.map((jkk) => (
              <button
                key={jkk}
                type="button"
                onClick={() => setActiveJkk(jkk)}
                className={`py-2.5 px-3 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 ${
                  effectiveJkk === jkk
                    ? "bg-[#003d79] text-white shadow-sm"
                    : "text-slate-600 hover:bg-slate-50"
                }`}
              >
                {jkk}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 bg-white px-3 py-2 rounded-xl border border-slate-200 shadow-sm">
            {isAdmin ? (
              <Shield className="w-4 h-4 text-amber-600 shrink-0" />
            ) : (
              <UserCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            )}
            <div className="text-xs min-w-0">
              <div className="font-bold text-slate-800 truncate">
                {identity.name}
              </div>
              <div className="text-[10px] text-slate-500">{identity.role}</div>
            </div>
          </div>
        </div>

        {!currentUnit && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-900">
            Unit {effectiveJkk} belum terdaftar di database.
          </div>
        )}

        {/* BREADCRUMB */}
        <nav
          aria-label="Lokasi folder"
          className="bg-white border border-slate-200 rounded-xl px-3 py-2 shadow-sm flex flex-wrap items-center gap-1 text-xs"
        >
          <button
            type="button"
            onClick={() => setCurrentFolderId(null)}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg font-bold ${
              !currentFolder
                ? "text-[#003d79]"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <Home className="w-3.5 h-3.5" /> {effectiveJkk}
          </button>
          {breadcrumb.map((folder, index) => (
            <React.Fragment key={folder.id}>
              <LapisKembali
                tutup={() => setCurrentFolderId(folder.parent_id || null)}
              />
              <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <button
                type="button"
                onClick={() => setCurrentFolderId(folder.id)}
                className={`px-2 py-1 rounded-lg font-bold break-all ${
                  index === breadcrumb.length - 1
                    ? "text-[#003d79]"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                {folder.nama}
              </button>
            </React.Fragment>
          ))}
        </nav>

        {/* TOOLBAR */}
        <div className="flex flex-col sm:flex-row gap-2">
          {currentFolder && (
            <button
              type="button"
              onClick={() =>
                setCurrentFolderId(currentFolder.parent_id || null)
              }
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-3 sm:py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700"
            >
              <ArrowLeft className="w-4 h-4" /> Kembali
            </button>
          )}

          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                currentFolder
                  ? "Cari debitur, rekening, label, atau agunan..."
                  : "Cari folder, mis. 2026 atau Desember"
              }
              className="w-full pl-9 pr-8 py-2.5 rounded-xl border border-slate-300 bg-white focus:ring-2 focus:ring-[#003d79] focus:outline-none text-base sm:text-sm"
            />
            {searchQuery && (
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

          {canWrite && (
            <button
              type="button"
              disabled={!currentUnit}
              onClick={openFolderModal}
              className="inline-flex items-center justify-center gap-2 bg-amber-500 hover:bg-amber-600 text-slate-900 font-bold text-xs px-4 py-3 sm:py-2.5 rounded-xl shadow-sm disabled:opacity-50"
            >
              <FolderPlus className="w-4 h-4" /> Buat Folder
            </button>
          )}

          {currentFolder && canWrite && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf,.pdf"
                multiple
                onChange={handleFileInput}
                className="hidden"
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs px-4 py-3 sm:py-2.5 rounded-xl shadow-sm disabled:opacity-60"
              >
                {busy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Upload className="w-4 h-4" />
                )}
                Unggah PDF
              </button>
            </>
          )}

          {currentFolder && isAdmin && (
            <button
              type="button"
              disabled={busy}
              onClick={() => handleDeleteFolder(currentFolder)}
              className="inline-flex items-center justify-center gap-1.5 bg-red-600 hover:bg-red-700 text-white font-bold text-xs px-3.5 py-3 sm:py-2.5 rounded-xl disabled:opacity-60"
            >
              <Trash2 className="w-4 h-4" /> Hapus Folder
            </button>
          )}
        </div>

        {loading ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-xs text-slate-500">
            <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2" />
            Memuat...
          </div>
        ) : (
          <>
            {/* ===== SUB-FOLDER ===== */}
            {subFolders.length > 0 && (
              <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-3">
                {subFolders.map((folder) => {
                  const stat = subtreeStats.get(folder.id) || {
                    items: 0,
                    files: 0,
                  };
                  const label = folderDateLabel(folder.nama);
                  const childCount = (childrenByParent.get(folder.id) || [])
                    .length;

                  return (
                    <button
                      key={folder.id}
                      type="button"
                      onClick={() => setCurrentFolderId(folder.id)}
                      className="text-left bg-white border border-slate-200 hover:border-[#003d79] hover:shadow-md rounded-2xl p-3.5 transition group"
                    >
                      <Folder className="w-9 h-9 text-amber-500 group-hover:text-[#003d79] transition" />
                      <div className="mt-2 font-extrabold text-sm text-slate-900 break-words">
                        {folder.nama}
                      </div>
                      {label && (
                        <div className="text-[11px] text-slate-500">
                          {label}
                        </div>
                      )}
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {childCount > 0 && (
                          <span className="text-[10.5px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                            {childCount} folder
                          </span>
                        )}
                        <span className="text-[10.5px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-[#003d79]">
                          {stat.items} data
                        </span>
                        <span className="text-[10.5px] font-bold px-2 py-0.5 rounded-full bg-red-50 text-red-700">
                          {stat.files} PDF
                        </span>
                      </div>
                    </button>
                  );
                })}
              </section>
            )}

            {/* ===== FILE PDF ===== */}
            {currentFolder && (
              <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-3.5 sm:p-5 space-y-3">
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-red-500" />
                  <h2 className="text-sm font-bold text-slate-900">
                    PDF bertanda tangan ({folderFiles.length})
                  </h2>
                </div>

                {canWrite && (
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragOver(true);
                    }}
                    onDragLeave={() => setDragOver(false)}
                    onDrop={handleDrop}
                    onClick={() => !busy && fileInputRef.current?.click()}
                    className={`hidden sm:flex flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed py-4 text-xs cursor-pointer transition ${
                      dragOver
                        ? "border-[#003d79] bg-blue-50 text-[#003d79]"
                        : "border-slate-300 text-slate-500 hover:bg-slate-50"
                    }`}
                  >
                    <Upload className="w-4 h-4" />
                    Tarik &amp; lepas PDF di sini, atau klik untuk memilih
                    (maks. 10 MB per file)
                  </div>
                )}

                {folderFiles.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Belum ada PDF di folder ini.
                  </p>
                ) : (
                  <ul className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                    {folderFiles.map((file) => (
                      <li
                        key={file.id}
                        className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 hover:bg-slate-50/70"
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          <FileText className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-slate-900 break-words">
                              {file.file_name}
                            </div>
                            <div className="text-[10.5px] text-slate-500 mt-0.5">
                              {formatFileSize(file.size_bytes)} ·{" "}
                              {file.uploaded_by_name || "-"} ·{" "}
                              {formatDateTime(file.created_at)}
                            </div>
                          </div>
                        </div>

                        <div className="flex gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleViewFile(file)}
                            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 text-xs font-bold text-slate-800 hover:bg-white"
                          >
                            <Eye className="w-3.5 h-3.5" /> Lihat
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownloadFile(file)}
                            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#003d79] hover:bg-[#002b57] text-white text-xs font-bold"
                          >
                            <Download className="w-3.5 h-3.5" /> Unduh
                          </button>
                          {isAdmin && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleDeleteFile(file)}
                              title="Hapus file"
                              className="inline-flex items-center justify-center px-2.5 py-2 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 disabled:opacity-60"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}

            {/* ===== DATA AGUNAN ===== */}
            {currentFolder && (loadingItems || items.length > 0) && (
              <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-3.5 sm:p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-slate-900">
                    Data agunan ({items.length})
                  </h2>
                  <div className="flex items-center gap-2.5">
                    {query && (
                      <span className="text-[11px] text-slate-500">
                        {visibleItems.length} hasil
                      </span>
                    )}
                    {isAdmin && visibleItems.length > 0 && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setDiproses(visibleItems)}
                        className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[#003d79] px-3.5 text-xs font-bold text-white hover:bg-[#002b57] disabled:opacity-60"
                      >
                        <Building2 className="w-4 h-4" /> Proses data di cabang
                      </button>
                    )}
                  </div>
                </div>

                {loadingItems ? (
                  <div className="py-6 text-center text-xs text-slate-500">
                    <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2" />
                    Memuat data...
                  </div>
                ) : visibleItems.length === 0 ? (
                  <p className="text-xs text-slate-500 py-3">
                    Tidak ada data yang sesuai.
                  </p>
                ) : (
                  <>
                    {/* Desktop: tabel tanpa geser horizontal */}
                    <div className="hidden md:block border border-slate-200 rounded-xl overflow-hidden">
                      <table className="w-full table-fixed border-collapse text-left text-xs">
                        <colgroup>
                          <col className="w-10" />
                          <col className="w-[24%]" />
                          <col />
                          <col className="w-[9%]" />
                          <col className="w-[15%]" />
                          <col className="w-[17%]" />
                        </colgroup>
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[10.5px]">
                            <th className="py-3 px-2 text-center">No</th>
                            <th className="py-3 px-2">
                              Debitur &amp; Rekening
                            </th>
                            <th className="py-3 px-2">Agunan</th>
                            <th className="py-3 px-2">No. Label</th>
                            <th className="py-3 px-2">Tanggal Order</th>
                            <th className="py-3 px-2 text-right">Aksi</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {visibleItems.map((item, index) => (
                            <tr key={item.id} className="hover:bg-slate-50/80">
                              <td className="py-3 px-2 text-center font-semibold text-slate-500 align-top">
                                {index + 1}
                              </td>
                              <td className="py-3 px-2 align-top break-words">
                                <button
                                  type="button"
                                  onClick={() => setDetailId(item.id)}
                                  className="text-left font-bold text-[#003d79] underline-offset-2 hover:underline"
                                >
                                  {item.debitur}
                                </button>
                                <div className="text-[11px] font-mono text-slate-600 mt-0.5 break-all">
                                  {item.rekening_pinjaman}
                                </div>
                                <span className={`mt-1.5 inline-block rounded-full px-2 py-0.5 text-[10.5px] font-bold ${
                                  tujuanOrder(item.keterangan) === "PAID_OFF"
                                    ? "bg-emerald-50 text-emerald-700"
                                    : "bg-slate-100 text-slate-700"
                                }`}>
                                  {item.keterangan || "Tanpa keterangan"}
                                </span>
                              </td>
                              <td className="py-3 px-2 align-top text-slate-800 break-words whitespace-pre-line">
                                {item.agunan_surat || item.agunan_utama || "-"}
                              </td>
                              <td className="py-3 px-2 align-top">
                                <span className="inline-block font-bold text-[#003d79] bg-blue-50 border border-blue-100 px-1.5 py-0.5 rounded break-all">
                                  {item.label || "-"}
                                </span>
                              </td>
                              <td className="py-3 px-2 align-top text-[11px] text-slate-700">
                                {formatDateTime(item.tanggal_order)}
                              </td>
                              <td className="py-3 px-2 align-top">
                                <div className="flex flex-wrap justify-end gap-1">
                                  <button
                                    type="button"
                                    onClick={() => setDetailId(item.id)}
                                    className="inline-flex items-center gap-1 border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-bold px-2.5 py-1.5 rounded-lg text-[11px]"
                                  >
                                    <Eye className="w-3.5 h-3.5" /> Detail
                                  </button>
                                  {isAdmin && (
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => setDiproses([item])}
                                      title={`Pindahkan ke ${TUJUAN[tujuanOrder(item.keterangan)] || "data agunan unit"}`}
                                      className="inline-flex items-center gap-1 bg-[#003d79] hover:bg-[#002b57] text-white font-bold px-2.5 py-1.5 rounded-lg text-[11px] disabled:opacity-60"
                                    >
                                      <Building2 className="w-3.5 h-3.5" /> Proses
                                    </button>
                                  )}
                                  {canWrite && (
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => handleRollback(item)}
                                      title="Kembalikan ke database SIATOMIC"
                                      className="inline-flex items-center gap-1 bg-amber-500 hover:bg-amber-600 text-slate-900 font-bold px-2.5 py-1.5 rounded-lg text-[11px] disabled:opacity-60"
                                    >
                                      <Undo2 className="w-3.5 h-3.5" /> Rollback
                                    </button>
                                  )}
                                  {isAdmin && (
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => handleDeleteItem(item)}
                                      title="Hapus permanen"
                                      className="inline-flex items-center gap-1 bg-red-600 hover:bg-red-700 text-white font-bold px-2.5 py-1.5 rounded-lg text-[11px] disabled:opacity-60"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" /> Hapus
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {/* HP: kartu */}
                    <div className="md:hidden space-y-2">
                      {visibleItems.map((item, index) => (
                        <div
                          key={item.id}
                          className="border border-slate-200 rounded-xl p-3 space-y-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="font-bold text-xs text-slate-900 break-words">
                                <span className="text-slate-400 mr-1.5">
                                  {index + 1}.
                                </span>
                                {item.debitur}
                              </div>
                              <div className="text-[11px] font-mono text-slate-600 mt-0.5 break-all">
                                {item.rekening_pinjaman}
                              </div>
                              <span className={`mt-1.5 inline-block rounded-full px-2 py-0.5 text-[10.5px] font-bold ${
                                  tujuanOrder(item.keterangan) === "PAID_OFF"
                                    ? "bg-emerald-50 text-emerald-700"
                                    : "bg-slate-100 text-slate-700"
                                }`}>
                                  {item.keterangan || "Tanpa keterangan"}
                                </span>
                            </div>
                            <span className="shrink-0 font-bold text-[11px] text-[#003d79] bg-blue-50 border border-blue-100 px-1.5 py-0.5 rounded">
                              {item.label || "-"}
                            </span>
                          </div>

                          <div className="text-[11.5px] text-slate-800 whitespace-pre-line break-words bg-slate-50 rounded-lg px-2.5 py-2">
                            {item.agunan_surat || item.agunan_utama || "-"}
                          </div>

                          <div className="text-[10.5px] text-slate-500">
                            Tanggal order: {formatDateTime(item.tanggal_order)}
                          </div>

                          <button
                            type="button"
                            onClick={() => setDetailId(item.id)}
                            className="w-full inline-flex items-center justify-center gap-1.5 border border-slate-300 bg-white active:bg-slate-50 text-slate-800 font-bold py-2.5 rounded-xl text-xs"
                          >
                            <Eye className="w-3.5 h-3.5" /> Lihat detail
                          </button>

                          {(canWrite || isAdmin) && (
                            <div className="flex flex-wrap gap-2">
                              {isAdmin && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => setDiproses([item])}
                                  className="w-full inline-flex items-center justify-center gap-1.5 bg-[#003d79] active:bg-[#002b57] text-white font-bold py-2.5 rounded-xl text-xs disabled:opacity-60"
                                >
                                  <Building2 className="w-3.5 h-3.5" /> Proses data di cabang
                                </button>
                              )}
                              {canWrite && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleRollback(item)}
                                  className="flex-1 inline-flex items-center justify-center gap-1.5 bg-amber-500 active:bg-amber-600 text-slate-900 font-bold py-2.5 rounded-xl text-xs disabled:opacity-60"
                                >
                                  <Undo2 className="w-3.5 h-3.5" /> Rollback
                                </button>
                              )}
                              {isAdmin && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleDeleteItem(item)}
                                  className="flex-1 inline-flex items-center justify-center gap-1.5 bg-red-600 active:bg-red-700 text-white font-bold py-2.5 rounded-xl text-xs disabled:opacity-60"
                                >
                                  <Trash2 className="w-3.5 h-3.5" /> Hapus
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </section>
            )}

            {/* ===== KOSONG ===== */}
            {!hasContent && !loadingItems && (
              <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center text-sm text-slate-500">
                <Folder className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                {query
                  ? "Tidak ada yang sesuai dengan pencarian."
                  : currentFolder
                    ? "Folder ini masih kosong."
                    : rootStats === 0
                      ? `Belum ada history pada ${effectiveJkk}. Folder dibuat otomatis saat data dipindahkan dari Order Agunan.`
                      : "Tidak ada folder."}
              </div>
            )}
          </>
        )}
      </main>

      <PreviewModal
        preview={preview}
        onClose={() => setPreview(null)}
        onDownload={() => preview?.file && handleDownloadFile(preview.file)}
      />

      {detail ? (
        <DetailOrder
          item={detail}
          lokasi={[effectiveJkk, ...breadcrumb.map((f) => f.nama)].join(" / ")}
          files={folderFiles}
          formatWaktu={formatDateTime}
          bisaProses={isAdmin}
          bisaRollback={canWrite}
          bisaHapus={isAdmin}
          busy={busy}
          onClose={() => setDetailId(null)}
          onProses={() => {
            setDetailId(null);
            setDiproses([detail]);
          }}
          onRollback={() => handleRollback(detail)}
          onHapus={() => handleDeleteItem(detail)}
          onLihatFile={handleViewFile}
        />
      ) : null}

      {diproses?.length && currentUnit ? (
        <ProsesCabang
          items={diproses}
          kodeUnit={currentUnit.nama.replace(" ", "")}
          onClose={() => setDiproses(null)}
          onSelesai={selesaiProses}
        />
      ) : null}

      {/* MODAL BUAT FOLDER */}
      {isFolderModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/60 p-0 md:p-4">
          <LapisKembali tutup={() => setIsFolderModalOpen(false)} />
          <form
            onSubmit={handleCreateFolder}
            className="bg-white w-full md:max-w-md rounded-t-2xl md:rounded-2xl shadow-2xl"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div className="min-w-0">
                <h3 className="font-bold text-slate-800 text-base">
                  Buat Folder Baru
                </h3>
                <p className="text-xs text-slate-500 break-words">
                  Di {effectiveJkk}
                  {breadcrumb.length
                    ? ` / ${breadcrumb.map((f) => f.nama).join(" / ")}`
                    : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsFolderModalOpen(false)}
                className="p-2 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-2">
              <label className="block text-xs font-medium text-slate-700">
                Nama folder
              </label>
              <input
                type="text"
                autoFocus
                required
                maxLength={60}
                value={folderName}
                onChange={(e) => setFolderName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-base font-mono"
              />
              <p className="text-[11px] text-slate-500">
                Struktur otomatis: tahun &rarr; bulan (mis. 12 - Desember)
                &rarr; tanggal (ddmmyyyy).
                {folderDateLabel(folderName) &&
                  ` = ${folderDateLabel(folderName)}`}
              </p>
            </div>

            <div className="p-4 border-t border-slate-200 bg-slate-50 rounded-b-2xl">
              <button
                type="submit"
                disabled={busy}
                className="w-full flex items-center justify-center gap-2 bg-[#003d79] hover:bg-[#002b57] text-white font-bold py-3 rounded-xl text-sm shadow disabled:opacity-60"
              >
                {busy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <FolderPlus className="w-4 h-4" />
                )}
                {busy ? "Membuat..." : "Buat Folder"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
