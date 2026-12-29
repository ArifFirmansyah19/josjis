"use client";

import { useCallback, useRef, useEffect, useState } from "react";
import Link from "next/link";
import {
  Search,
  RefreshCw,
  Eye,
  Download,
  ChevronLeft,
  ChevronRight,
  FileText,
  AlertCircle,
  AlertTriangle,
  FolderOpen,
  Trash2,
  CheckSquare,
  Square,
  X,
  MessageCircle,
  Share2,
  FolderArchive,
  CalendarDays,
  CreditCard,
  LoaderCircle,
  Pencil,
  ImagePlus,
} from "lucide-react";
import EditFotoBukti from "./EditFotoBukti";
import { useUnit } from "@/components/UnitContext";
import { supabase } from "@/lib/supabase";
import { useCariUrl } from "@/lib/cari-url";
import { LapisKembali } from "@/lib/kembali";
import { labelUnit } from "@/lib/unit";
import { konfirmasi } from "@/lib/konfirmasi";

const PAGE_SIZE = 10;
const API_BASE = "/api/admin/penyerahan-agunan-lunas";
const DRAFT_PAGE_PATH = "/admin/penyerahan-agunan-lunas/draft";
const BUCKET = "dokumen-penyerahan-agunan-lunas";

// Kolom ringan untuk daftar (data_lengkap yang besar hanya dimuat saat detail dibuka)
const LIST_COLUMNS =
  "id, nama_debitur, nomor_rekening_pinjaman, tanggal_penyerahan, tahun_surat, nomor_urut_surat, nama_file_asli, ukuran_file_bytes, tipe_file_asli, created_at, dokumen_path, nomor_bast, nomor_pk, jumlah_foto, jenis:data_lengkap->>jenis";

const CACHE_TTL = 30 * 1000; // data dianggap segar 30 detik
const SIGNED_TTL = 8 * 60 * 1000; // URL PDF dipakai ulang 8 menit

// Cache tingkat modul: bertahan selama pindah halaman tanpa reload
const unitIdCache = new Map(); // "JKK2" -> uuid
const listCache = new Map(); // "unit|q|page" -> { rows, total, ts }
const extraCache = new Map(); // id -> { nomor_bast, nomor_pk, jumlah_foto, data_lengkap }
const signedCache = new Map(); // path -> { url, ts }
let adminCache = null;

function unitCandidates(unit) {
  return [unit?.code, unit?.value, unit?.kode]
    .map((v) => String(v || "").trim())
    .filter(Boolean);
}

async function resolveUnitId(unit) {
  const candidates = unitCandidates(unit);
  for (const c of candidates) {
    if (unitIdCache.has(c)) return unitIdCache.get(c);
  }
  if (!candidates.length) return null;
  const { data, error } = await supabase
    .from("unit")
    .select("id, kode_unit")
    .in("kode_unit", candidates)
    .limit(1);
  if (error) throw error;
  const row = data?.[0];
  if (!row) return null;
  candidates.forEach((c) => unitIdCache.set(c, row.id));
  return row.id;
}

async function queryPage({ unitId, q, page, status = "SEMUA" }) {
  const from = (page - 1) * PAGE_SIZE;
  let request = supabase
    .from("serah_terima_agunan_lunas")
    .select(LIST_COLUMNS, { count: "exact" })
    .eq("unit_id", unitId)
    .order("tanggal_penyerahan", { ascending: false })
    .order("nomor_urut_surat", { ascending: false })
    .order("id")
    .range(from, from + PAGE_SIZE - 1);

  const safe = String(q || "")
    .replace(/[%,()*\\]/g, " ")
    .trim();
  if (safe) {
    request = request.or(
      `nama_debitur.ilike.%${safe}%,nomor_rekening_pinjaman.ilike.%${safe}%,nomor_bast.ilike.%${safe}%`,
    );
  }

  if (status === "LENGKAP") request = request.not("dokumen_path", "is", null);
  else if (status === "BELUM") request = request.is("dokumen_path", null);

  const { data, error, count } = await request;
  if (error) throw error;
  return { rows: data ?? [], total: count ?? 0 };
}

async function hitungBelumLengkap(unitId) {
  const { count, error } = await supabase
    .from("serah_terima_agunan_lunas")
    .select("id", { count: "exact", head: true })
    .eq("unit_id", unitId)
    .is("dokumen_path", null);
  if (error) throw error;
  return count ?? 0;
}

const FILTER_STATUS = [
  { id: "SEMUA", label: "Semua" },
  { id: "LENGKAP", label: "Lengkap" },
  { id: "BELUM", label: "Belum lengkap" },
];

function TandaBelumBukti({ className = "", pendek = false }) {
  return (
    <span
      title="Bukti belum diunggah"
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900 ${className}`}
    >
      <AlertTriangle className="h-3 w-3 shrink-0" />
      {pendek ? "Belum ada bukti" : "Bukti belum diunggah"}
    </span>
  );
}

async function getSignedUrl(path) {
  const hit = signedCache.get(path);
  if (hit && Date.now() - hit.ts < SIGNED_TTL) return hit.url;
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(path, 600);
  if (error || !data?.signedUrl)
    throw error || new Error("URL dokumen tidak tersedia.");
  signedCache.set(path, { url: data.signedUrl, ts: Date.now() });
  return data.signedUrl;
}

async function prefetchSignedUrls(paths) {
  const need = paths.filter((path) => {
    const hit = signedCache.get(path);
    return path && !(hit && Date.now() - hit.ts < SIGNED_TTL);
  });
  if (!need.length) return;
  const { data } = await supabase.storage
    .from(BUCKET)
    .createSignedUrls(need, 600);
  (data || []).forEach((item) => {
    if (item?.signedUrl && item.path)
      signedCache.set(item.path, { url: item.signedUrl, ts: Date.now() });
  });
}

function friendlyError(err, fallback) {
  const message = String(err?.message || "");
  if (/failed to fetch|networkerror|load failed/i.test(message))
    return "Koneksi terputus. Periksa internet Anda lalu coba lagi.";
  return message || fallback;
}

function Toast({ toast, onClose }) {
  if (!toast) return null;
  const isError = toast.type === "error";
  return (
    <div className="pointer-events-none fixed inset-x-3 top-3 z-[300] flex justify-center sm:inset-x-auto sm:right-4 sm:justify-end">
      <style>{`@keyframes stToastIn{from{opacity:0;transform:translateY(-12px) scale(.98)}to{opacity:1;transform:none}}`}</style>
      <div
        key={toast.id}
        role={isError ? "alert" : "status"}
        style={{ animation: "stToastIn .22s ease-out" }}
        className={`pointer-events-auto flex w-full max-w-md items-start gap-3 rounded-2xl border p-3.5 shadow-xl ${
          isError
            ? "border-red-200 bg-red-50 text-red-900"
            : "border-emerald-200 bg-emerald-50 text-emerald-900"
        }`}
      >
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

function SkeletonRows() {
  return (
    <div className="divide-y divide-zinc-100" aria-busy="true">
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="flex items-center gap-4 px-4 py-4">
          <div className="h-4 w-4 animate-pulse rounded bg-zinc-200" />
          <div className="h-4 w-14 animate-pulse rounded bg-zinc-200" />
          <div className="h-4 flex-1 animate-pulse rounded bg-zinc-200" />
          <div className="hidden h-4 w-24 animate-pulse rounded bg-zinc-200 sm:block" />
          <div className="hidden h-4 w-32 animate-pulse rounded bg-zinc-200 sm:block" />
        </div>
      ))}
    </div>
  );
}

function formatTanggal(value) {
  if (!value) return "-";

  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return "-";

  return `${String(date.getUTCDate()).padStart(2, "0")}/${String(
    date.getUTCMonth() + 1,
  ).padStart(2, "0")}/${String(date.getUTCFullYear()).slice(-2)}`;
}

function formatTanggalWaktu(value) {
  if (!value) return "-";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";

  return date.toLocaleString("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

// Agunan yang dipakai lagi di pinjaman lain: tidak punya BAST dan nomor surat
const isPindah = (item) => item?.jenis === "PINDAH_PINJAMAN";

function formatNomorBast(item) {
  if (isPindah(item)) return "Pindah";
  if (item?.nomor_urut_surat == null || item?.tahun_surat == null) {
    return "-";
  }

  return `${String(item.nomor_urut_surat).padStart(3, "0")}/${item.tahun_surat}`;
}

function formatUkuran(bytes) {
  if (bytes == null || Number.isNaN(Number(bytes))) return "-";

  const size = Number(bytes);

  if (size < 1024) return `${size} byte`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;

  return `${(size / (1024 * 1024)).toFixed(2)} MB`;
}

function safeFilename(value) {
  return (
    String(value || "Tanpa Nama")
      .replace(/[<>:"/\\|?*\u0000-\u001F]/g, "-")
      .replace(/\s+/g, " ")
      .replace(/[. ]+$/g, "")
      .trim()
      .slice(0, 140) || "Tanpa Nama"
  );
}

function filenameFromResponse(response, fallback) {
  const disposition = response.headers.get("Content-Disposition") || "";

  const utf8Match = disposition.match(/filename\*=UTF-8''([^;]+)/i);
  if (utf8Match?.[1]) {
    try {
      return safeFilename(decodeURIComponent(utf8Match[1]));
    } catch {
      // Gunakan nama biasa bila encoding nama file tidak valid.
    }
  }

  const regularMatch = disposition.match(/filename="?([^";]+)"?/i);

  return safeFilename(regularMatch?.[1] || fallback);
}

async function readJsonResponse(response, fallbackMessage) {
  const result = await response.json().catch(() => ({}));

  if (!response.ok || !result.success) {
    throw new Error(result.message || fallbackMessage);
  }

  return result;
}

function saveBlobToDevice(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = safeFilename(filename);
  link.style.display = "none";

  document.body.appendChild(link);
  link.click();
  link.remove();

  setTimeout(() => URL.revokeObjectURL(url), 3000);
}

function PdfCanvasViewer({ url, fileName, onError }) {
  const containerRef = useRef(null);
  const pagesRef = useRef(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    let loadingTask = null;
    let pdfDocument = null;
    const renderTasks = [];

    async function renderPdf() {
      setLoading(true);
      setError("");

      try {
        const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");

        if (cancelled) return;

        pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.mjs";

        loadingTask = pdfjs.getDocument({
          url,
          withCredentials: false,
          rangeChunkSize: 262144,
        });

        pdfDocument = await loadingTask.promise;

        if (cancelled) return;

        const container = containerRef.current;
        const pagesElement = pagesRef.current;

        if (!container || !pagesElement) {
          throw new Error("Area preview PDF tidak tersedia.");
        }

        pagesElement.replaceChildren();

        for (
          let pageNumber = 1;
          pageNumber <= pdfDocument.numPages;
          pageNumber++
        ) {
          if (cancelled) return;

          const page = await pdfDocument.getPage(pageNumber);

          if (cancelled) return;

          const baseViewport = page.getViewport({ scale: 1 });
          const availableWidth = Math.max(container.clientWidth - 24, 280);

          // PDF menyesuaikan lebar layar, maksimal skala 2.
          const scale = Math.min(availableWidth / baseViewport.width, 2);

          const viewport = page.getViewport({ scale });
          const pageWrapper = document.createElement("div");

          pageWrapper.className =
            "mx-auto mb-4 w-fit max-w-full overflow-hidden rounded-sm bg-white shadow-md";

          const canvas = document.createElement("canvas");
          const context = canvas.getContext("2d");

          if (!context) {
            throw new Error("Browser tidak mendukung render canvas PDF.");
          }

          const outputScale = Math.min(window.devicePixelRatio || 1, 2);

          canvas.width = Math.floor(viewport.width * outputScale);
          canvas.height = Math.floor(viewport.height * outputScale);
          canvas.style.width = `${viewport.width}px`;
          canvas.style.height = `${viewport.height}px`;
          canvas.style.display = "block";

          canvas.setAttribute(
            "aria-label",
            `Halaman ${pageNumber} dari ${pdfDocument.numPages}`,
          );

          pageWrapper.appendChild(canvas);
          pagesElement.appendChild(pageWrapper);

          const renderTask = page.render({
            canvasContext: context,
            viewport,
            transform:
              outputScale !== 1 ? [outputScale, 0, 0, outputScale, 0, 0] : null,
          });

          renderTasks.push(renderTask);
          await renderTask.promise;

          // Halaman pertama langsung tampil; sisanya dirender sambil dibaca
          if (pageNumber === 1 && !cancelled) setLoading(false);
        }

        if (!cancelled) setLoading(false);
      } catch (err) {
        if (!cancelled) {
          setError(err?.message || "Gagal menampilkan PDF.");
          setLoading(false);
          if (typeof onError === "function") onError(err);
        }
      }
    }

    renderPdf();

    return () => {
      cancelled = true;

      for (const task of renderTasks) {
        try {
          task.cancel();
        } catch {}
      }

      try {
        loadingTask?.destroy();
      } catch {}

      try {
        pdfDocument?.destroy();
      } catch {}
    };
  }, [url]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="relative h-full min-h-0 bg-slate-200">
      {/* Area scroll khusus PDF */}
      <div
        ref={containerRef}
        className="h-full min-h-0 overflow-y-auto overscroll-contain touch-pan-y px-3 py-4 sm:px-5"
        style={{
          WebkitOverflowScrolling: "touch",
          overscrollBehaviorY: "contain",
          touchAction: "pan-y",
        }}
      >
        {!loading && !error && (
          <p className="pb-3 text-center text-xs text-slate-500">{fileName}</p>
        )}
        <div ref={pagesRef} className="min-h-full" />
      </div>

      {loading && (
        <div className="absolute inset-0 flex items-center justify-center bg-slate-100/90">
          <div className="flex items-center gap-2 text-sm text-slate-600">
            <LoaderCircle size={22} className="animate-spin" />
            Merender halaman PDF...
          </div>
        </div>
      )}

      {error && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 overflow-auto p-6 text-center">
          <AlertTriangle size={30} className="text-red-600" />
          <p className="break-words text-sm text-red-700">{error}</p>
          <p className="max-w-lg text-xs text-slate-500">
            Periksa instalasi pdfjs-dist dan file worker PDF.js.
          </p>
        </div>
      )}
    </div>
  );
}

export default function PenyerahanAgunanLunasPage() {
  const { activeUnit } = useUnit();

  const [data, setData] = useState([]);
  const [isAdmin, setIsAdmin] = useState(adminCache === true);
  const [toast, setToast] = useState(null);
  const toastTimer = useRef(null);
  const reqRef = useRef(0);
  const previewSourceRef = useRef(null);
  const [detailExtraLoading, setDetailExtraLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("SEMUA");
  const [jumlahBelum, setJumlahBelum] = useState(0);
  useCariUrl((cari) => setSearch(cari));
  const [page, setPage] = useState(1);

  const [pagination, setPagination] = useState({
    page: 1,
    limit: PAGE_SIZE,
    total: 0,
    totalPages: 0,
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [selectedIds, setSelectedIds] = useState([]);
  const [zipLoading, setZipLoading] = useState(false);
  const [bulkDeleteLoading, setBulkDeleteLoading] = useState(false);

  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [editFoto, setEditFoto] = useState(null);

  const [previewUrl, setPreviewUrl] = useState("");
  const [previewName, setPreviewName] = useState("");
  const [previewLoading, setPreviewLoading] = useState(false);

  const [fileAction, setFileAction] = useState(null);
  const [sharing, setSharing] = useState(false);

  const isPreviewOpen = previewLoading || Boolean(previewUrl);

  const showToast = useCallback((message, type = "success") => {
    window.clearTimeout(toastTimer.current);
    setToast({ message, type, id: Date.now() });
    toastTimer.current = window.setTimeout(
      () => setToast(null),
      type === "error" ? 6500 : 3800,
    );
  }, []);

  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  const unitKey = activeUnit?.code || activeUnit?.value || "";

  // Hak akses: dicek sekali lalu disimpan di cache
  useEffect(() => {
    if (adminCache !== null) return;
    let alive = true;
    supabase.rpc("is_active_admin").then(({ data, error: rpcError }) => {
      adminCache = !rpcError && data === true;
      if (alive) setIsAdmin(adminCache);
    });
    return () => {
      alive = false;
    };
  }, []);

  // Stale-while-revalidate: tampilkan cache seketika, segarkan di latar belakang
  const loadData = useCallback(
    async (options) => {
      const force = options?.force === true;

      if (!unitKey) {
        setData([]);
        setPagination({ page: 1, limit: PAGE_SIZE, total: 0, totalPages: 0 });
        return;
      }

      const ticket = ++reqRef.current;
      const key = `${unitKey}|${query}|${status}|${page}`;
      const cached = listCache.get(key);
      const toPagination = (total) => ({
        page,
        limit: PAGE_SIZE,
        total,
        totalPages: Math.ceil(total / PAGE_SIZE),
      });

      if (cached && !force) {
        setData(cached.rows);
        setPagination(toPagination(cached.total));
        setError("");
        setLoading(false);
        if (Date.now() - cached.ts < CACHE_TTL) return;
      } else {
        setLoading(true);
      }
      if (force || !cached) setError("");

      try {
        const unitId = await resolveUnitId(activeUnit);
        if (!unitId) throw new Error("Unit kerja tidak ditemukan.");

        const result = await queryPage({ unitId, q: query, page, status });
        hitungBelumLengkap(unitId)
          .then((n) => ticket === reqRef.current && setJumlahBelum(n))
          .catch(() => {});
        if (ticket !== reqRef.current) return;

        listCache.set(key, { ...result, ts: Date.now() });
        setData(result.rows);
        setPagination(toPagination(result.total));

        // Muat halaman berikutnya diam-diam agar tombol Berikutnya instan
        const totalPages = Math.ceil(result.total / PAGE_SIZE);
        if (page < totalPages) {
          const nextKey = `${unitKey}|${query}|${status}|${page + 1}`;
          if (!listCache.has(nextKey)) {
            queryPage({ unitId, q: query, page: page + 1, status })
              .then((next) =>
                listCache.set(nextKey, { ...next, ts: Date.now() }),
              )
              .catch(() => {});
          }
        }

        // Siapkan URL PDF untuk halaman ini (khusus Admin) agar preview terasa instan
        if (adminCache === true) {
          prefetchSignedUrls(
            result.rows.map((row) => row.dokumen_path).filter(Boolean),
          ).catch(() => {});
        }
      } catch (err) {
        if (ticket !== reqRef.current) return;
        if (!cached) {
          setData([]);
          setError(friendlyError(err, "Terjadi kesalahan saat memuat data."));
        }
      } finally {
        if (ticket === reqRef.current) setLoading(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [unitKey, query, page, status],
  );

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Admin: siapkan URL PDF halaman aktif supaya preview terbuka seketika
  useEffect(() => {
    if (!isAdmin || !data.length) return;
    prefetchSignedUrls(
      data.map((row) => row.dokumen_path).filter(Boolean),
    ).catch(() => {});
  }, [isAdmin, data]);

  useEffect(() => {
    setSelectedIds([]);
  }, [activeUnit?.code]);

  // Kunci scroll halaman belakang, tetapi biarkan area PDF menerima sentuhan.

  useEffect(() => {
    if (!isPreviewOpen) return;

    const body = document.body;
    const html = document.documentElement;
    const scrollY = window.scrollY;

    const previous = {
      bodyOverflow: body.style.overflow,
      bodyPosition: body.style.position,
      bodyTop: body.style.top,
      bodyWidth: body.style.width,
      bodyTouchAction: body.style.touchAction,
      htmlOverflow: html.style.overflow,
      htmlOverscroll: html.style.overscrollBehavior,
    };

    body.style.overflow = "hidden";
    body.style.position = "fixed";
    body.style.top = `-${scrollY}px`;
    body.style.width = "100%";
    body.style.touchAction = "none";

    html.style.overflow = "hidden";
    html.style.overscrollBehavior = "none";

    return () => {
      body.style.overflow = previous.bodyOverflow;
      body.style.position = previous.bodyPosition;
      body.style.top = previous.bodyTop;
      body.style.width = previous.bodyWidth;
      body.style.touchAction = previous.bodyTouchAction;

      html.style.overflow = previous.htmlOverflow;
      html.style.overscrollBehavior = previous.htmlOverscroll;

      window.scrollTo(0, scrollY);
    };
  }, [isPreviewOpen]);

  // Lepaskan URL PDF lama ketika preview ditutup atau diganti.
  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  // Pencarian langsung saat mengetik (debounce 250 ms)
  useEffect(() => {
    const t = window.setTimeout(() => {
      const next = search.trim();
      if (next !== query) {
        setPage(1);
        setQuery(next);
      }
    }, 250);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  function handleSearch(event) {
    event.preventDefault();
    const nextQuery = search.trim();

    if (nextQuery === query) {
      if (page !== 1) setPage(1);
      else loadData({ force: true });
      return;
    }

    setPage(1);
    setQuery(nextQuery);
  }

  function toggleSelected(id) {
    setSelectedIds((current) =>
      current.includes(id)
        ? current.filter((selectedId) => selectedId !== id)
        : [...current, id],
    );
  }

  const currentPageIds = data.map((item) => item.id);

  const allCurrentPageSelected =
    currentPageIds.length > 0 &&
    currentPageIds.every((id) => selectedIds.includes(id));

  function toggleSelectCurrentPage() {
    setSelectedIds((current) => {
      if (allCurrentPageSelected) {
        return current.filter((id) => !currentPageIds.includes(id));
      }

      return [...new Set([...current, ...currentPageIds])];
    });
  }

  function closeFileAction() {
    if (!sharing) setFileAction(null);
  }

  async function shareFileToWhatsApp() {
    if (!fileAction || sharing) return;

    const { blob, filename, mimeType } = fileAction;

    const file = new File([blob], filename, {
      type: mimeType || blob.type || "application/octet-stream",
    });

    // Jangan menunggu permintaan jaringan di sini: file sudah disiapkan
    // sebelum dialog ditampilkan, sehingga tombol ini langsung memulai share.
    if (
      typeof navigator.share === "function" &&
      typeof navigator.canShare === "function" &&
      navigator.canShare({ files: [file] })
    ) {
      setSharing(true);

      try {
        await navigator.share({
          files: [file],
          title: filename,
          text: "Dokumen Serah Terima Agunan JOSJIS",
        });

        setFileAction(null);
      } catch (err) {
        // Pengguna mungkin sengaja menutup menu berbagi.
        if (err?.name !== "AbortError") {
          setError(
            "Berbagi file gagal. Coba lagi atau simpan file ke perangkat.",
          );
        }
      } finally {
        setSharing(false);
      }

      return;
    }

    // Fallback: browser tidak mendukung pengiriman file melalui Web Share API.
    // File diunduh dan WhatsApp dibuka dengan pesan; lampiran perlu dipilih manual.
    saveBlobToDevice(blob, filename);

    const message = `Dokumen ${filename} sudah diunduh. Silakan lampirkan file tersebut di WhatsApp.`;

    setFileAction(null);

    window.open(
      `https://wa.me/?text=${encodeURIComponent(message)}`,
      "_blank",
      "noopener,noreferrer",
    );
  }

  async function openDetail(id) {
    const row = data.find((item) => item.id === id);
    if (!row) return;

    // Data dasar sudah ada di daftar, jadi detail langsung tampil tanpa menunggu server
    const cachedExtra = extraCache.get(id);
    setDetail({ ...row, ...(cachedExtra || {}) });
    setDetailLoading(false);
    if (cachedExtra) return;

    setDetailExtraLoading(true);
    try {
      const { data: full } = await supabase
        .from("serah_terima_agunan_lunas")
        .select("nomor_bast, nomor_pk, jumlah_foto, data_lengkap")
        .eq("id", id)
        .maybeSingle();
      if (full) {
        extraCache.set(id, full);
        setDetail((current) =>
          current && current.id === id ? { ...current, ...full } : current,
        );
      }
    } catch {
      /* data lama tidak punya data lengkap; abaikan */
    } finally {
      setDetailExtraLoading(false);
    }
  }

  function closePreview() {
    setPreviewUrl("");
    setPreviewName("");
    setPreviewLoading(false);
  }

  async function previewViaApi(item) {
    const response = await fetch(
      `${API_BASE}/${encodeURIComponent(item.id)}/dokumen?inline=1`,
      { method: "GET", cache: "no-store" },
    );

    if (!response.ok) {
      const result = await response.json().catch(() => ({}));
      throw new Error(result.message || "Dokumen PDF gagal dibuka.");
    }

    const blob = await response.blob();
    if (!blob.size) throw new Error("Dokumen PDF kosong.");

    const pdfBlob =
      blob.type === "application/pdf"
        ? blob
        : new Blob([blob], { type: "application/pdf" });

    setPreviewUrl(URL.createObjectURL(pdfBlob));
  }

  async function previewDocument(item) {
    if (!item?.id) return;
    if (!item.dokumen_path) {
      setError("Bukti untuk data ini belum diunggah.");
      return;
    }

    setPreviewUrl("");
    setPreviewName(
      `Serah Terima Agunan - ${safeFilename(item.nama_debitur)}.pdf`,
    );
    setPreviewLoading(true);
    setError("");

    try {
      // Admin: PDF dibaca langsung dari penyimpanan (streaming, halaman 1 tampil lebih dulu)
      if (isAdmin && item.dokumen_path) {
        try {
          const url = await getSignedUrl(item.dokumen_path);
          previewSourceRef.current = { item, mode: "signed" };
          setPreviewUrl(url);
          return;
        } catch {
          /* lanjut ke jalur API */
        }
      }

      previewSourceRef.current = { item, mode: "api" };
      await previewViaApi(item);
    } catch (err) {
      setError(friendlyError(err, "Dokumen PDF gagal dibuka."));
    } finally {
      setPreviewLoading(false);
    }
  }

  // Bila PDF langsung gagal dirender, ulangi lewat jalur API
  function handleViewerError() {
    const source = previewSourceRef.current;
    if (!source || source.mode !== "signed") return;
    previewSourceRef.current = { ...source, mode: "api" };
    previewViaApi(source.item).catch((err) =>
      setError(friendlyError(err, "Dokumen PDF gagal dibuka.")),
    );
  }

  async function downloadDocument(item) {
    if (!item?.id) return;
    if (!item.dokumen_path) {
      setError("Bukti untuk data ini belum diunggah.");
      return;
    }

    setError("");

    try {
      if (isAdmin && item.dokumen_path) {
        try {
          const url = await getSignedUrl(item.dokumen_path);
          const direct = await fetch(url);
          if (direct.ok) {
            const directBlob = await direct.blob();
            if (directBlob.size) {
              setFileAction({
                blob: directBlob,
                filename: `Serah Terima Agunan - ${safeFilename(item.nama_debitur)}.pdf`,
                mimeType: "application/pdf",
              });
              return;
            }
          }
        } catch {
          /* lanjut ke jalur API */
        }
      }

      const response = await fetch(
        `${API_BASE}/${encodeURIComponent(item.id)}/dokumen`,
        { method: "GET", cache: "no-store" },
      );

      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        throw new Error(result.message || "Dokumen PDF gagal diunduh.");
      }

      const blob = await response.blob();

      if (!blob.size) throw new Error("Dokumen PDF kosong.");

      const filename = filenameFromResponse(
        response,
        `Serah Terima Agunan - ${safeFilename(item.nama_debitur)}.pdf`,
      );

      setFileAction({
        blob,
        filename,
        mimeType: "application/pdf",
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Dokumen PDF gagal diunduh.",
      );
    }
  }

  function downloadPreview() {
    if (!previewUrl) return;

    fetch(previewUrl)
      .then((response) => response.blob())
      .then((blob) => saveBlobToDevice(blob, previewName))
      .catch(() => setError("PDF gagal disiapkan untuk diunduh."));
  }

  async function downloadSelectedZip() {
    if (selectedIds.length === 0) {
      setError("Pilih minimal satu data untuk mengunduh ZIP.");
      return;
    }

    setZipLoading(true);
    setError("");

    try {
      const response = await fetch(`${API_BASE}/zip`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: selectedIds }),
      });

      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        throw new Error(result.message || "ZIP dokumen gagal dibuat.");
      }

      const blob = await response.blob();

      if (!blob.size) throw new Error("File ZIP yang diterima kosong.");

      const filename = filenameFromResponse(
        response,
        `Kumpulan-Penyerahan-Agunan-Debitur-${new Date()
          .toISOString()
          .slice(0, 10)}.zip`,
      );

      setFileAction({
        blob,
        filename,
        mimeType: "application/zip",
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "ZIP dokumen gagal dibuat.",
      );
    } finally {
      setZipLoading(false);
    }
  }

  async function deleteRecord(item) {
    if (!isAdmin) {
      setError("Hanya Admin yang dapat menghapus data.");
      return;
    }

    const confirmed = await konfirmasi(
      `Yakin ingin menghapus data serah terima agunan lunas atas nama ${
        item.nama_debitur || "-"
      }?\n\nTindakan ini tidak dapat dibatalkan.`,
    );

    if (!confirmed) return;

    setLoading(true);
    setError("");

    try {
      const response = await fetch(
        `${API_BASE}/${encodeURIComponent(item.id)}`,
        { method: "DELETE", cache: "no-store" },
      );

      const result = await readJsonResponse(response, "Data gagal dihapus.");

      setSelectedIds((current) => current.filter((id) => id !== item.id));

      listCache.clear();
      extraCache.delete(item.id);

      if (result.storageCleanupWarning) {
        showToast(
          "Data dihapus, tetapi file penyimpanan belum berhasil dibersihkan. Hubungi administrator.",
          "error",
        );
      } else {
        showToast(`Data ${item.nama_debitur || ""} berhasil dihapus.`);
      }

      if (data.length === 1 && page > 1) {
        setPage((current) => Math.max(1, current - 1));
      } else {
        await loadData({ force: true });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Data gagal dihapus.");
    } finally {
      setLoading(false);
    }
  }

  async function deleteSelected() {
    if (!isAdmin) {
      setError("Hanya Admin yang dapat menghapus data.");
      return;
    }

    if (!selectedIds.length) {
      setError("Pilih minimal satu data yang ingin dihapus.");
      return;
    }

    const confirmed = await konfirmasi(
      `Anda akan menghapus ${selectedIds.length} data serah terima.\n\nPenghapusan tidak dapat dibatalkan. Lanjutkan?`,
    );

    if (!confirmed) return;

    setBulkDeleteLoading(true);
    setError("");

    const idsToDelete = [...selectedIds];
    const deletedIds = [];
    const failed = [];
    let storageWarningCount = 0;

    try {
      for (const id of idsToDelete) {
        try {
          const response = await fetch(
            `${API_BASE}/${encodeURIComponent(id)}`,
            { method: "DELETE", cache: "no-store" },
          );

          const result = await readJsonResponse(
            response,
            "Data gagal dihapus.",
          );

          deletedIds.push(id);

          if (result.storageCleanupWarning) storageWarningCount += 1;
        } catch (err) {
          failed.push({
            id,
            message: err instanceof Error ? err.message : "Penghapusan gagal.",
          });
        }
      }

      setSelectedIds((current) =>
        current.filter((id) => !deletedIds.includes(id)),
      );

      listCache.clear();

      if (deletedIds.length && data.length <= deletedIds.length && page > 1) {
        setPage((current) => Math.max(1, current - 1));
      } else {
        await loadData({ force: true });
      }

      if (failed.length) {
        setError(
          `${deletedIds.length} data berhasil dihapus, ${failed.length} data gagal. Silakan periksa dan coba kembali.`,
        );
      } else if (storageWarningCount) {
        showToast(
          `${deletedIds.length} data dihapus. Pembersihan penyimpanan perlu diperiksa untuk ${storageWarningCount} data.`,
          "error",
        );
      } else {
        showToast(`${deletedIds.length} data berhasil dihapus.`);
      }
    } finally {
      setBulkDeleteLoading(false);
    }
  }

  const busy = loading || zipLoading || bulkDeleteLoading;

  return (
    <main className="mx-auto w-full min-w-0 max-w-7xl space-y-5 overflow-x-hidden p-3 pb-24 sm:p-6 sm:pb-8 lg:p-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900 sm:text-[28px]">
            Serah Terima Agunan Lunas
          </h1>
        </div>

        <Link
          href={DRAFT_PAGE_PATH}
          className="inline-flex h-11 w-full shrink-0 items-center justify-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 text-sm font-semibold text-amber-900 outline-none transition-colors hover:bg-amber-100 focus-visible:ring-2 focus-visible:ring-amber-400 sm:w-auto"
        >
          <FolderOpen className="h-4 w-4" />
          Draft Penyerahan
        </Link>
      </header>

      <form
        onSubmit={handleSearch}
        className="flex items-center gap-2 rounded-2xl border border-zinc-200 bg-white p-2 shadow-sm"
      >
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-zinc-400" />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Cari nama debitur, rekening, atau nomor BAST"
            aria-label="Cari nama debitur, nomor rekening, atau nomor BAST"
            className="h-11 w-full rounded-xl bg-zinc-50 pl-10 pr-10 text-sm text-zinc-900 outline-none transition placeholder:text-zinc-400 focus:bg-white focus:ring-2 focus:ring-[#174C40]/25"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              aria-label="Hapus pencarian"
              className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-200/70 hover:text-zinc-600"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => loadData({ force: true })}
          disabled={loading}
          title="Muat ulang"
          aria-label="Muat ulang data"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-zinc-200 text-zinc-600 outline-none transition-colors hover:bg-zinc-50 focus-visible:ring-2 focus-visible:ring-[#174C40]/40 disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
        </button>
      </form>

      <div
        role="tablist"
        aria-label="Saring kelengkapan bukti"
        className="flex flex-wrap gap-2"
      >
        {FILTER_STATUS.map((opsi) => {
          const aktif = status === opsi.id;
          const belum = opsi.id === "BELUM";
          return (
            <button
              key={opsi.id}
              type="button"
              role="tab"
              aria-selected={aktif}
              onClick={() => {
                if (aktif) return;
                setSelectedIds([]);
                setPage(1);
                setStatus(opsi.id);
              }}
              className={`inline-flex h-10 shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-semibold transition-colors ${
                aktif
                  ? belum
                    ? "border-amber-500 bg-amber-500 text-white"
                    : "border-[#174C40] bg-[#174C40] text-white"
                  : belum && jumlahBelum > 0
                    ? "border-amber-300 bg-amber-50 text-amber-900"
                    : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
              }`}
            >
              {belum ? <AlertTriangle className="h-4 w-4" /> : null}
              {opsi.label}
              {belum && jumlahBelum > 0 ? (
                <span
                  className={`rounded-full px-1.5 text-xs tabular-nums ${
                    aktif ? "bg-white/25" : "bg-amber-200"
                  }`}
                >
                  {jumlahBelum}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="font-semibold">Terjadi kesalahan</p>
            <p className="mt-1 break-words">{error}</p>
            <button
              type="button"
              onClick={() => {
                setError("");
                loadData({ force: true });
              }}
              className="mt-2 font-semibold underline"
            >
              Coba lagi
            </button>
          </div>
          <button
            type="button"
            onClick={() => setError("")}
            aria-label="Tutup pesan kesalahan"
            className="rounded-lg p-1 hover:bg-red-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <section className="min-w-0 overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm">
        <div className="flex items-center justify-between gap-3 px-4 py-3.5 sm:px-5">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-zinc-900">
              Daftar penyerahan
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500">
              {query
                ? `${pagination.total} hasil untuk “${query}”`
                : `${pagination.total} data`}
              {status === "LENGKAP"
                ? " lengkap"
                : status === "BELUM"
                  ? " belum lengkap"
                  : ""}
              {" · "}
              {activeUnit?.label || labelUnit(activeUnit?.value)}
            </p>
          </div>

          <button
            type="button"
            onClick={toggleSelectCurrentPage}
            disabled={!data.length || busy}
            className="inline-flex h-9 shrink-0 items-center gap-2 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-semibold text-zinc-700 outline-none transition-colors hover:border-[#174C40]/50 hover:text-[#174C40] focus-visible:ring-2 focus-visible:ring-[#174C40]/40 disabled:opacity-50 md:hidden"
          >
            {allCurrentPageSelected ? (
              <CheckSquare className="h-4 w-4" />
            ) : (
              <Square className="h-4 w-4" />
            )}
            {allCurrentPageSelected ? "Batal pilih" : "Pilih semua"}
          </button>
        </div>

        {selectedIds.length > 0 && (
          <div className="fixed inset-x-3 bottom-3 z-40 flex items-center justify-between gap-2 rounded-2xl bg-[#174C40] py-2.5 pl-4 pr-2.5 text-white shadow-2xl sm:static sm:z-auto sm:rounded-none sm:px-5 sm:shadow-none">
            <div className="flex min-w-0 items-center gap-3">
              <span className="text-sm font-semibold">
                {selectedIds.length} dipilih
              </span>
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="text-xs font-medium text-white/75 underline-offset-2 hover:text-white hover:underline"
              >
                Kosongkan
              </button>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={downloadSelectedZip}
                disabled={busy}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-white px-3.5 text-sm font-semibold text-[#174C40] outline-none transition-colors hover:bg-zinc-100 focus-visible:ring-2 focus-visible:ring-white/70 disabled:opacity-60"
              >
                {zipLoading ? (
                  <RefreshCw className="h-4 w-4 animate-spin" />
                ) : (
                  <FolderArchive className="h-4 w-4" />
                )}
                {zipLoading ? "Membuat ZIP..." : "Unduh ZIP"}
              </button>

              {isAdmin && (
                <button
                  type="button"
                  onClick={deleteSelected}
                  disabled={busy}
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-red-600 px-3.5 text-sm font-semibold text-white outline-none transition-colors hover:bg-red-700 focus-visible:ring-2 focus-visible:ring-white/70 disabled:opacity-60"
                >
                  {bulkDeleteLoading ? (
                    <RefreshCw className="h-4 w-4 animate-spin" />
                  ) : (
                    <Trash2 className="h-4 w-4" />
                  )}
                  <span className="hidden sm:inline">
                    {bulkDeleteLoading ? "Menghapus..." : "Hapus"}
                  </span>
                </button>
              )}
            </div>
          </div>
        )}

        {loading && data.length === 0 ? (
          <SkeletonRows />
        ) : data.length === 0 ? (
          <div className="flex flex-col items-center border-t border-zinc-100 px-6 py-14 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-zinc-100 text-zinc-400">
              <FileText className="h-6 w-6" />
            </span>
            <p className="mt-4 font-semibold text-zinc-800">
              {query ? "Data tidak ditemukan" : "Belum ada bukti penyerahan"}
            </p>
            <p className="mt-1 max-w-sm text-sm leading-relaxed text-zinc-500">
              {query
                ? "Coba nama, nomor rekening, atau nomor BAST yang lain."
                : "Data muncul di sini setelah bukti penyerahan diproses dari Draft Penyerahan."}
            </p>
            {!query && (
              <Link
                href={DRAFT_PAGE_PATH}
                className="mt-5 inline-flex h-10 items-center gap-2 rounded-xl bg-[#174C40] px-4 text-sm font-semibold text-white hover:bg-[#10382F]"
              >
                <FolderOpen className="h-4 w-4" />
                Buka Draft Penyerahan
              </Link>
            )}
          </div>
        ) : (
          <>
            {/* MOBILE: kartu */}
            <ul className="divide-y divide-zinc-100 border-t border-zinc-100 md:hidden">
              {data.map((item) => {
                const selected = selectedIds.includes(item.id);
                return (
                  <li
                    key={item.id}
                    className={`px-4 py-4 transition-colors ${selected ? "bg-[#EEF4F1]" : ""}`}
                  >
                    <div className="flex items-start gap-3">
                      <input
                        type="checkbox"
                        checked={selected}
                        onChange={() => toggleSelected(item.id)}
                        aria-label={`Pilih ${item.nama_debitur || ""}`}
                        className="mt-1 h-5 w-5 shrink-0 accent-[#174C40]"
                      />

                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => openDetail(item.id)}
                            className="min-w-0 break-words text-left text-[15px] font-semibold leading-snug text-zinc-900"
                          >
                            {item.nama_debitur || "-"}
                          </button>
                          <span className="shrink-0 rounded-md bg-[#EEF4F1] px-2 py-1 text-xs font-semibold tabular-nums text-[#174C40]">
                            {formatNomorBast(item)}
                          </span>
                        </div>
                        {!item.dokumen_path ? (
                          <TandaBelumBukti className="mt-1.5" />
                        ) : null}

                        <dl className="mt-2 space-y-1 text-[13px] text-zinc-600">
                          <div className="flex items-center gap-2">
                            <CreditCard className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                            <dd className="min-w-0 break-all tabular-nums">
                              {item.nomor_rekening_pinjaman || "-"}
                            </dd>
                          </div>
                          <div className="flex items-center gap-2">
                            <CalendarDays className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                            <dd>{formatTanggal(item.tanggal_penyerahan)}</dd>
                            {item.jumlah_foto ? (
                              <dd className="text-zinc-400">
                                · {item.jumlah_foto} foto
                              </dd>
                            ) : null}
                            {item.ukuran_file_bytes ? (
                              <dd className="text-zinc-400">
                                · {formatUkuran(item.ukuran_file_bytes)}
                              </dd>
                            ) : null}
                          </div>
                        </dl>

                        {!item.dokumen_path ? (
                          <div className="mt-3 flex items-center gap-2">
                            <MobileAction
                              label="Detail"
                              onClick={() => openDetail(item.id)}
                            >
                              <Eye className="h-4 w-4" />
                            </MobileAction>
                            {isAdmin ? (
                              <button
                                type="button"
                                onClick={() => setEditFoto(item)}
                                className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-amber-500 px-3 text-sm font-semibold text-white hover:bg-amber-600"
                              >
                                <ImagePlus className="h-4 w-4" />
                                Unggah bukti
                              </button>
                            ) : (
                              <TandaBelumBukti className="flex-1 justify-center py-2" />
                            )}
                          </div>
                        ) : (
                        <div className="mt-3 grid grid-cols-3 gap-2">
                          <MobileAction
                            label="Detail"
                            onClick={() => openDetail(item.id)}
                          >
                            <Eye className="h-4 w-4" />
                          </MobileAction>
                          <MobileAction
                            label="Preview"
                            onClick={() => previewDocument(item)}
                            disabled={previewLoading}
                          >
                            <FileText className="h-4 w-4" />
                          </MobileAction>
                          <MobileAction
                            label="Unduh"
                            onClick={() => downloadDocument(item)}
                          >
                            <Download className="h-4 w-4" />
                          </MobileAction>
                        </div>
                        )}

                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => deleteRecord(item)}
                            disabled={busy}
                            className="mt-2 inline-flex h-9 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                          >
                            <Trash2 className="h-4 w-4" />
                            Hapus data
                          </button>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>

            {/* DESKTOP: tabel tanpa geser horizontal */}
            <div className="hidden border-t border-zinc-100 md:block">
              <table className="w-full table-fixed text-left text-sm">
                <colgroup>
                  <col className="w-12" />
                  <col className="w-[110px]" />
                  <col />
                  <col className="w-[110px]" />
                  <col className="w-[150px]" />
                  <col className="w-[220px]" />
                </colgroup>
                <thead className="bg-zinc-50/70 text-xs font-medium text-zinc-500">
                  <tr>
                    <th className="py-3 pl-5">
                      <input
                        type="checkbox"
                        checked={allCurrentPageSelected}
                        onChange={toggleSelectCurrentPage}
                        disabled={busy}
                        aria-label="Pilih semua data di halaman ini"
                        className="h-4 w-4 accent-[#174C40]"
                      />
                    </th>
                    <th className="px-3 py-3 font-medium">Nomor BAST</th>
                    <th className="px-3 py-3 font-medium">Debitur</th>
                    <th className="px-3 py-3 font-medium">Tanggal</th>
                    <th className="px-3 py-3 font-medium">Dokumen</th>
                    <th className="py-3 pl-3 pr-5 text-right font-medium">
                      <span className="sr-only">Aksi</span>
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-zinc-100">
                  {data.map((item) => {
                    const selected = selectedIds.includes(item.id);
                    return (
                      <tr
                        key={item.id}
                        className={`transition-colors ${selected ? "bg-[#EEF4F1]" : "hover:bg-zinc-50/80"}`}
                      >
                        <td className="py-3.5 pl-5 align-middle">
                          <input
                            type="checkbox"
                            checked={selected}
                            onChange={() => toggleSelected(item.id)}
                            aria-label={`Pilih ${item.nama_debitur || ""}`}
                            className="h-4 w-4 accent-[#174C40]"
                          />
                        </td>
                        <td className="px-3 py-3.5 align-middle">
                          <span className="inline-block rounded-md bg-[#EEF4F1] px-2 py-1 text-xs font-semibold tabular-nums text-[#174C40]">
                            {formatNomorBast(item)}
                          </span>
                        </td>
                        <td className="px-3 py-3.5 align-middle">
                          <button
                            type="button"
                            onClick={() => openDetail(item.id)}
                            title={item.nama_debitur || ""}
                            className="block max-w-full truncate text-left font-semibold text-zinc-900 outline-none hover:text-[#174C40] focus-visible:underline"
                          >
                            {item.nama_debitur || "-"}
                          </button>
                          <p className="mt-0.5 truncate text-xs tabular-nums text-zinc-500">
                            {item.nomor_rekening_pinjaman || "-"}
                          </p>
                        </td>
                        <td className="whitespace-nowrap px-3 py-3.5 align-middle tabular-nums text-zinc-600">
                          {formatTanggal(item.tanggal_penyerahan)}
                        </td>
                        <td className="px-3 py-3.5 align-middle">
                          {!item.dokumen_path ? (
                            <TandaBelumBukti pendek />
                          ) : (
                          <div
                            className="flex items-center gap-2 text-zinc-600"
                            title={item.nama_file_asli || "Dokumen penyerahan"}
                          >
                            <FileText className="h-4 w-4 shrink-0 text-[#174C40]" />
                            <span className="truncate text-[13px]">
                              {item.jumlah_foto
                                ? `${item.jumlah_foto} foto`
                                : "PDF"}
                              {item.ukuran_file_bytes
                                ? ` · ${formatUkuran(item.ukuran_file_bytes)}`
                                : ""}
                            </span>
                          </div>
                          )}
                        </td>
                        <td className="py-3.5 pl-3 pr-5 align-middle">
                          <div className="flex justify-end gap-1">
                            <IconButton
                              label={`Detail ${item.nama_debitur}`}
                              onClick={() => openDetail(item.id)}
                            >
                              <Eye className="h-4 w-4" />
                            </IconButton>
                            {item.dokumen_path ? (
                              <>
                                <IconButton
                                  label={`Preview ${item.nama_debitur}`}
                                  onClick={() => previewDocument(item)}
                                  disabled={previewLoading}
                                >
                                  <FileText className="h-4 w-4" />
                                </IconButton>
                                <IconButton
                                  label={`Unduh ${item.nama_debitur}`}
                                  onClick={() => downloadDocument(item)}
                                >
                                  <Download className="h-4 w-4" />
                                </IconButton>
                              </>
                            ) : isAdmin ? (
                              <IconButton
                                label={`Unggah bukti ${item.nama_debitur}`}
                                onClick={() => setEditFoto(item)}
                                className="text-amber-700 hover:bg-amber-50"
                              >
                                <ImagePlus className="h-4 w-4" />
                              </IconButton>
                            ) : null}
                            {isAdmin && (
                              <IconButton
                                label={`Hapus ${item.nama_debitur}`}
                                onClick={() => deleteRecord(item)}
                                disabled={busy}
                                className="text-red-700 hover:bg-red-50"
                              >
                                <Trash2 className="h-4 w-4" />
                              </IconButton>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}

        <div className="flex items-center justify-between gap-3 border-t border-zinc-100 px-4 py-3 sm:px-5">
          <p className="text-xs text-zinc-500">
            {data.length
              ? `${(page - 1) * PAGE_SIZE + 1}–${(page - 1) * PAGE_SIZE + data.length} dari ${pagination.total}`
              : "Tidak ada data"}
          </p>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1 || loading}
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              aria-label="Halaman sebelumnya"
              className="inline-flex h-10 items-center gap-1 rounded-xl border border-zinc-200 bg-white px-3 text-sm font-medium text-zinc-700 outline-none transition-colors hover:bg-zinc-50 focus-visible:ring-2 focus-visible:ring-[#174C40]/40 disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
              <span className="hidden sm:inline">Sebelumnya</span>
            </button>

            <span className="min-w-[56px] text-center text-xs tabular-nums text-zinc-500">
              {pagination.totalPages === 0 ? 0 : page} / {pagination.totalPages}
            </span>

            <button
              type="button"
              disabled={
                loading ||
                pagination.totalPages === 0 ||
                page >= pagination.totalPages
              }
              onClick={() =>
                setPage((current) =>
                  Math.min(pagination.totalPages, current + 1),
                )
              }
              aria-label="Halaman berikutnya"
              className="inline-flex h-10 items-center gap-1 rounded-xl border border-zinc-200 bg-white px-3 text-sm font-medium text-zinc-700 outline-none transition-colors hover:bg-zinc-50 focus-visible:ring-2 focus-visible:ring-[#174C40]/40 disabled:opacity-40"
            >
              <span className="hidden sm:inline">Berikutnya</span>
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </section>

      <Toast toast={toast} onClose={() => setToast(null)} />

      {/* DETAIL */}
      {(detailLoading || detail) && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center overflow-y-auto overscroll-contain bg-black/50 sm:items-center sm:p-6"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !detailLoading) {
              setDetail(null);
            }
          }}
        >
          <LapisKembali tutup={() => !detailLoading && setDetail(null)} />
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="detail-title"
            className="max-h-[92dvh] w-full max-w-2xl overflow-y-auto overscroll-contain rounded-t-3xl bg-white shadow-2xl sm:rounded-2xl"
            style={{ WebkitOverflowScrolling: "touch" }}
          >
            <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-zinc-100 bg-white px-4 py-4 sm:px-6">
              <div className="min-w-0">
                <h2
                  id="detail-title"
                  className="break-words text-lg font-bold leading-snug text-zinc-900"
                >
                  {detail?.nama_debitur || "Detail penyerahan"}
                </h2>
                <p className="mt-1 text-xs text-zinc-500">
                  {detail
                    ? `${isPindah(detail) ? "Pindah ke pinjaman lain" : `BAST ${detail.nomor_bast || formatNomorBast(detail)}`} · ${formatTanggal(detail.tanggal_penyerahan)}`
                    : "Memuat..."}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetail(null)}
                disabled={detailLoading}
                aria-label="Tutup detail"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-zinc-200 text-zinc-500 outline-none hover:bg-zinc-50 focus-visible:ring-2 focus-visible:ring-[#174C40]/40"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {detailLoading ? (
              <div className="p-12 text-center text-sm text-zinc-500">
                <RefreshCw className="mx-auto mb-3 h-6 w-6 animate-spin" />
                Memuat detail...
              </div>
            ) : detail ? (
              <>
                {!detail.dokumen_path ? (
                  <div className="mx-4 mt-4 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 sm:mx-6">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <p>
                      <strong>Bukti belum diunggah.</strong>{" "}
                      {isAdmin
                        ? "Tekan “Unggah bukti” untuk menambahkan foto. Tanda ini hilang setelah bukti tersimpan."
                        : "Admin perlu mengunggah foto bukti penyerahan."}
                    </p>
                  </div>
                ) : null}
                <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 sm:p-6">
                  <DetailField
                    label="Nama Debitur"
                    value={detail.nama_debitur}
                  />
                  <DetailField
                    label={isPindah(detail) ? "Jenis" : "Nomor BAST"}
                    value={
                      isPindah(detail)
                        ? "Pindah ke pinjaman lain"
                        : formatNomorBast(detail)
                    }
                  />
                  <DetailField
                    label="Nomor Rekening Pinjaman"
                    value={detail.nomor_rekening_pinjaman}
                  />
                  <DetailField
                    label={
                      isPindah(detail) ? "Tanggal Pindah" : "Tanggal Penyerahan"
                    }
                    value={formatTanggal(detail.tanggal_penyerahan)}
                  />
                  {!isPindah(detail) && (
                    <>
                      <DetailField
                        label="Tahun Surat Keluar"
                        value={detail.tahun_surat}
                      />
                      <DetailField
                        label="Nomor Urut Surat"
                        value={detail.nomor_urut_surat}
                      />
                    </>
                  )}
                  <DetailField
                    label="Nama File"
                    value={detail.nama_file_asli}
                    wide
                  />
                  <DetailField
                    label="Ukuran File"
                    value={formatUkuran(detail.ukuran_file_bytes)}
                  />
                  <DetailField
                    label="Tipe File"
                    value={detail.tipe_file_asli}
                  />
                  <DetailField
                    label="Dibuat Pada"
                    value={formatTanggalWaktu(detail.created_at)}
                  />
                  {detail.nomor_bast ? (
                    <DetailField
                      label="Nomor BAST Lengkap"
                      value={detail.nomor_bast}
                      wide
                    />
                  ) : null}
                  {detail.nomor_pk ? (
                    <DetailField label="Nomor PK" value={detail.nomor_pk} />
                  ) : null}
                  {detail.jumlah_foto ? (
                    <DetailField
                      label="Jumlah Foto Bukti"
                      value={`${detail.jumlah_foto} foto`}
                    />
                  ) : null}
                </div>

                {isAdmin && !isPindah(detail) ? (
                  <UbahNomorSurat
                    key={`${detail.id}-${detail.nomor_urut_surat}`}
                    detail={detail}
                    onTersimpan={(baru, lama) => {
                      listCache.clear();
                      extraCache.delete(baru.id);
                      setData((rows) => rows.map((r) => (r.id === baru.id ? { ...r, ...baru } : r)));
                      setDetail((cur) => (cur && cur.id === baru.id ? { ...cur, ...baru } : cur));
                      showToast(
                        lama !== baru.nomor_urut_surat
                          ? `Nomor surat diubah dari ${lama} ke ${baru.nomor_urut_surat}. Surat Keluar ikut berubah, nomor ${lama} bisa dipakai lagi.`
                          : "Tanggal penyerahan diperbarui. Surat Keluar ikut berubah.",
                      );
                    }}
                  />
                ) : null}

                {detailExtraLoading && !detail.data_lengkap ? (
                  <div
                    className="space-y-2 border-t border-zinc-100 px-4 py-4 sm:px-6"
                    aria-busy="true"
                  >
                    <div className="h-3 w-40 animate-pulse rounded bg-zinc-200" />
                    <div className="h-3 w-full animate-pulse rounded bg-zinc-100" />
                    <div className="h-3 w-2/3 animate-pulse rounded bg-zinc-100" />
                  </div>
                ) : null}

                {detail.data_lengkap?.ringkasan ? (
                  <FullDataSection ringkasan={detail.data_lengkap.ringkasan} />
                ) : null}

                <div className="flex flex-col-reverse gap-2 border-t border-zinc-100 p-4 sm:flex-row sm:justify-end sm:px-6">
                  <button
                    type="button"
                    onClick={() => setDetail(null)}
                    className="inline-flex h-10 items-center justify-center rounded-xl border border-zinc-200 px-4 text-sm font-semibold text-zinc-700"
                  >
                    Tutup
                  </button>
                  {isAdmin && detail.dokumen_path ? (
                    <button
                      type="button"
                      onClick={() => setEditFoto(detail)}
                      className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 text-sm font-semibold text-amber-900"
                    >
                      <ImagePlus className="h-4 w-4" />
                      Edit foto bukti
                    </button>
                  ) : null}
                  {isAdmin && !detail.dokumen_path ? (
                    <button
                      type="button"
                      onClick={() => setEditFoto(detail)}
                      className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 text-sm font-semibold text-white"
                    >
                      <ImagePlus className="h-4 w-4" />
                      Unggah bukti
                    </button>
                  ) : null}
                  {detail.dokumen_path ? (
                  <>
                  <button
                    type="button"
                    onClick={() => previewDocument(detail)}
                    disabled={previewLoading}
                    className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-[#174C40]/30 px-4 text-sm font-semibold text-[#174C40] disabled:opacity-50"
                  >
                    <Eye className="h-4 w-4" />
                    Preview PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadDocument(detail)}
                    className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[#174C40] px-4 text-sm font-semibold text-white"
                  >
                    <Download className="h-4 w-4" />
                    Unduh PDF
                  </button>
                  </>
                  ) : null}
                </div>
              </>
            ) : null}
          </section>
        </div>
      )}

      {editFoto ? (
        <EditFotoBukti
          detail={editFoto}
          ambilUrl={getSignedUrl}
          onClose={() => setEditFoto(null)}
          onTersimpan={(baru, peringatan) => {
            const tadinyaKosong = !editFoto?.dokumen_path;
            if (tadinyaKosong) setJumlahBelum((n) => Math.max(0, n - 1));
            listCache.clear();
            extraCache.delete(baru.id);
            setData((rows) => rows.map((r) => (r.id === baru.id ? { ...r, ...baru } : r)));
            setDetail((cur) => (cur && cur.id === baru.id ? { ...cur, ...baru } : cur));
            setEditFoto(null);
            if (tadinyaKosong) {
              if (status === "BELUM")
                setData((rows) => rows.filter((r) => r.id !== baru.id));
              showToast(`Bukti tersimpan (${baru.jumlah_foto} foto). Data sudah lengkap.`);
              return;
            }
            showToast(
              peringatan
                ? `Foto bukti diperbarui (${baru.jumlah_foto} foto), tapi PDF lama belum terhapus dari penyimpanan.`
                : `Foto bukti diperbarui: ${baru.jumlah_foto} foto.`,
            );
          }}
        />
      ) : null}

      {/* PREVIEW PDF: scroll layar belakang terkunci, area PDF tetap menerima sentuhan */}
      {isPreviewOpen && (
        <div
          className="fixed inset-0 z-[60] overflow-hidden overscroll-none bg-black/75"
          style={{ height: "100dvh" }}
        >
          <LapisKembali tutup={closePreview} />
          <section
            role="dialog"
            aria-modal="true"
            aria-label="Preview dokumen PDF"
            className="absolute inset-0 mx-auto flex h-[100dvh] max-h-[100dvh] w-full flex-col overflow-hidden bg-white shadow-2xl sm:inset-y-3 sm:h-auto sm:max-h-none sm:max-w-6xl sm:rounded-2xl"
          >
            <div className="z-10 flex shrink-0 items-center justify-between gap-2 border-b border-zinc-200 bg-white px-3 py-3 sm:px-5">
              <div className="flex min-w-0 items-center gap-2">
                <FileText className="h-5 w-5 shrink-0 text-[#174C40]" />
                <div className="min-w-0">
                  <p className="font-semibold text-zinc-900">Preview PDF</p>
                  <p className="max-w-[55vw] truncate text-xs text-zinc-500">
                    {previewName}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                {previewUrl && (
                  <button
                    type="button"
                    onClick={downloadPreview}
                    className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#174C40] px-3 text-xs font-semibold text-white"
                  >
                    <Download className="h-4 w-4" />
                    <span className="hidden sm:inline">Unduh</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={closePreview}
                  aria-label="Tutup preview PDF"
                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200 text-zinc-600"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="relative min-h-0 flex-1 overflow-hidden">
              {previewLoading ? (
                <div className="flex h-full items-center justify-center gap-2 bg-slate-100 text-sm text-slate-600">
                  <LoaderCircle size={22} className="animate-spin" />
                  Mengunduh PDF...
                </div>
              ) : previewUrl ? (
                <PdfCanvasViewer
                  key={previewUrl}
                  url={previewUrl}
                  fileName={previewName}
                  onError={handleViewerError}
                />
              ) : (
                <div className="flex h-full items-center justify-center text-sm text-slate-500">
                  Menyiapkan dokumen...
                </div>
              )}
            </div>
          </section>
        </div>
      )}

      {/* PILIH SIMPAN ATAU BAGIKAN PDF/ZIP */}
      {fileAction && (
        <div
          className="fixed inset-0 z-[80] flex items-end justify-center overflow-y-auto overscroll-contain bg-black/60 p-3 sm:items-center sm:p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeFileAction();
          }}
        >
          <LapisKembali tutup={closeFileAction} />
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="file-action-title"
            className="my-auto w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  id="file-action-title"
                  className="text-lg font-bold text-zinc-900"
                >
                  Simpan atau kirim file
                </h2>
              </div>
              <button
                type="button"
                onClick={closeFileAction}
                disabled={sharing}
                aria-label="Tutup pilihan file"
                className="rounded-lg p-1 text-zinc-500 hover:bg-zinc-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 flex items-center gap-3 rounded-xl bg-zinc-50 p-3">
              {fileAction.mimeType === "application/zip" ? (
                <FolderArchive className="h-7 w-7 shrink-0 text-[#174C40]" />
              ) : (
                <FileText className="h-7 w-7 shrink-0 text-red-600" />
              )}
              <p className="break-words text-sm font-medium text-zinc-800">
                {fileAction.filename}
              </p>
            </div>

            <div className="mt-4 grid gap-2">
              <button
                type="button"
                onClick={() => {
                  saveBlobToDevice(fileAction.blob, fileAction.filename);
                  setFileAction(null);
                }}
                disabled={sharing}
                className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#174C40] px-4 py-3 text-sm font-semibold text-white hover:bg-[#10382F] disabled:opacity-50"
              >
                <Download className="h-4 w-4" />
                Simpan ke perangkat
              </button>

              <button
                type="button"
                onClick={shareFileToWhatsApp}
                disabled={sharing}
                className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-green-600 px-4 py-3 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-50"
              >
                {sharing ? (
                  <RefreshCw className="h-4 w-4 animate-spin" />
                ) : (
                  <Share2 className="h-4 w-4" />
                )}
                {sharing ? "Membuka menu berbagi..." : "Kirim melalui WhatsApp"}
              </button>

              <button
                type="button"
                onClick={() => setFileAction(null)}
                disabled={sharing}
                className="min-h-11 rounded-xl border border-zinc-200 px-4 py-2 text-sm font-semibold text-zinc-700 hover:bg-zinc-50"
              >
                Batal
              </button>
            </div>

            <p className="mt-3 text-xs leading-relaxed text-zinc-500">
              Jika perangkat mendukung berbagi file, pilih WhatsApp dari menu
              berbagi yang muncul. Jika tidak, file akan disimpan dan WhatsApp
              dibuka agar kamu dapat melampirkannya secara manual.
            </p>
          </section>
        </div>
      )}
    </main>
  );
}

function IconButton({
  label,
  onClick,
  disabled = false,
  className = "",
  children,
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      className={`inline-flex h-9 w-9 items-center justify-center rounded-lg text-zinc-600 outline-none transition-colors hover:bg-zinc-100 focus-visible:ring-2 focus-visible:ring-[#174C40]/40 disabled:cursor-not-allowed disabled:opacity-40 ${className}`}
    >
      {children}
    </button>
  );
}

function MobileAction({ label, onClick, disabled = false, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-zinc-200 bg-white text-[13px] font-semibold text-zinc-700 outline-none transition-colors active:bg-zinc-100 focus-visible:ring-2 focus-visible:ring-[#174C40]/40 disabled:opacity-40"
    >
      {children}
      {label}
    </button>
  );
}

function FullDataSection({ ringkasan }) {
  const deb = ringkasan.debitur || {};
  const pp = ringkasan.pihak_pertama || {};
  const pihak = Array.isArray(ringkasan.pihak_kedua)
    ? ringkasan.pihak_kedua
    : [];
  const agunan = Array.isArray(ringkasan.agunan) ? ringkasan.agunan : [];

  return (
    <div className="space-y-4 border-t border-zinc-100 px-4 py-4 sm:px-6">
      <p className="text-xs font-semibold uppercase tracking-wider text-[#174C40]">
        Data Lengkap Draft
      </p>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <DetailField label="NIK Debitur" value={deb.nik} />
        <DetailField
          label="Pihak Pertama"
          value={
            pp.nama ? `${pp.nama}${pp.jabatan ? ` - ${pp.jabatan}` : ""}` : ""
          }
        />
        <DetailField label="Alamat Debitur" value={deb.alamat} wide />
      </div>

      {pihak.length > 0 && (
        <div>
          <p className="mb-2 text-xs font-semibold text-zinc-600">
            Pihak Kedua / Terkait ({pihak.length})
          </p>
          <ul className="space-y-2">
            {pihak.map((p, index) => (
              <li
                key={index}
                className="rounded-xl bg-zinc-50 p-3 text-sm text-zinc-800"
              >
                <span className="font-semibold">{p.nama || "-"}</span>
                {p.hubungan ? (
                  <span className="text-zinc-500"> ({p.hubungan})</span>
                ) : null}
                {p.nik ? (
                  <span className="block text-xs text-zinc-600">
                    NIK: {p.nik}
                  </span>
                ) : null}
                {p.alamat ? (
                  <span className="block text-xs text-zinc-600">
                    {p.alamat}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      )}

      {agunan.length > 0 && (
        <div>
          <p className="mb-2 text-xs font-semibold text-zinc-600">
            Agunan ({agunan.length})
          </p>
          <ol className="space-y-1.5">
            {agunan.map((text, index) => (
              <li
                key={index}
                className="flex gap-2 rounded-xl bg-zinc-50 p-3 text-sm text-zinc-800"
              >
                <span className="shrink-0 font-bold">{index + 1}.</span>
                <span className="min-w-0 break-words">{text}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}

/** Ubah nomor urut & tanggal surat keluar dari halaman serah terima (Surat Keluar ikut berubah). */
function UbahNomorSurat({ detail, onTersimpan }) {
  const [buka, setBuka] = useState(false);
  const [nomor, setNomor] = useState(detail.nomor_urut_surat == null ? "" : String(detail.nomor_urut_surat));
  const [tanggal, setTanggal] = useState(detail.tanggal_penyerahan || "");
  const [simpan, setSimpan] = useState(false);
  const [gagal, setGagal] = useState("");
  const tahun = detail.tahun_surat || Number(String(detail.tanggal_penyerahan || "").slice(0, 4)) || null;

  async function kirim(event) {
    event.preventDefault();
    const n = Number(nomor);
    if (!Number.isInteger(n) || n < 1) return setGagal("Nomor surat harus angka bulat minimal 1.");
    if (!tanggal) return setGagal("Tanggal wajib diisi.");
    if (tahun && Number(tanggal.slice(0, 4)) !== tahun && detail.nomor_urut_surat != null)
      return setGagal(`Tanggal harus tetap di tahun ${tahun} (sesuai tahun nomor surat).`);
    setGagal("");
    setSimpan(true);
    try {
      const { error } = await supabase.rpc("ubah_nomor_serah_terima_agunan_lunas", {
        p_id: detail.id,
        p_nomor: n,
        p_tanggal: tanggal,
      });
      if (error) throw error;
      const { data: baru, error: err2 } = await supabase
        .from("serah_terima_agunan_lunas")
        .select(`${LIST_COLUMNS}, data_lengkap`)
        .eq("id", detail.id)
        .maybeSingle();
      if (err2) throw err2;
      setBuka(false);
      onTersimpan(baru || { id: detail.id, nomor_urut_surat: n, tanggal_penyerahan: tanggal }, detail.nomor_urut_surat);
    } catch (err) {
      setGagal(friendlyError(err, "Nomor surat gagal diubah."));
    } finally {
      setSimpan(false);
    }
  }

  if (!buka) {
    return (
      <div className="border-t border-zinc-100 px-4 py-3 sm:px-6">
        <button
          type="button"
          onClick={() => setBuka(true)}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-zinc-300 bg-white px-4 text-sm font-semibold text-zinc-700 hover:bg-zinc-50"
        >
          <Pencil className="h-4 w-4" /> Ubah nomor surat
        </button>
      </div>
    );
  }
  return (
    <form onSubmit={kirim} className="space-y-3 border-t border-zinc-100 px-4 py-4 sm:px-6">
      <p className="text-sm font-semibold text-zinc-900">Ubah nomor surat</p>
      <p className="text-xs leading-relaxed text-zinc-500">
        Nomor di Surat Keluar dan nomor BAST ikut berubah. Nomor lama langsung bisa dipakai lagi.
        File bukti yang sudah diunggah tidak berubah.
      </p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-zinc-700">Nomor urut surat</span>
          <input
            inputMode="numeric"
            value={nomor}
            disabled={simpan}
            onChange={(e) => setNomor(e.target.value.replace(/\D/g, "").slice(0, 7))}
            className="min-h-11 w-full rounded-xl border border-zinc-300 bg-white px-3 text-base outline-none focus:border-[#174C40] focus:ring-2 focus:ring-[#174C40]/20 sm:text-sm"
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-zinc-700">Tanggal penyerahan</span>
          <input
            type="date"
            value={tanggal}
            disabled={simpan}
            min={tahun && detail.nomor_urut_surat != null ? `${tahun}-01-01` : undefined}
            max={tahun && detail.nomor_urut_surat != null ? `${tahun}-12-31` : undefined}
            onChange={(e) => setTanggal(e.target.value)}
            className="min-h-11 w-full rounded-xl border border-zinc-300 bg-white px-3 text-base outline-none focus:border-[#174C40] focus:ring-2 focus:ring-[#174C40]/20 sm:text-sm"
          />
        </label>
      </div>
      {gagal ? (
        <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">
          {gagal}
        </p>
      ) : null}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setBuka(false)}
          disabled={simpan}
          className="min-h-11 flex-1 rounded-xl border border-zinc-300 bg-white px-4 text-sm font-semibold text-zinc-700 hover:bg-zinc-50 sm:flex-none"
        >
          Batal
        </button>
        <button
          type="submit"
          disabled={simpan}
          className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[#174C40] px-5 text-sm font-semibold text-white hover:bg-[#10382F] disabled:opacity-60 sm:flex-none"
        >
          {simpan ? <LoaderCircle className="h-4 w-4 animate-spin" /> : null}
          Simpan nomor
        </button>
      </div>
    </form>
  );
}

function DetailField({ label, value, wide = false }) {
  return (
    <div
      className={`min-w-0 rounded-xl bg-zinc-50 px-3.5 py-3 ${
        wide ? "sm:col-span-2" : ""
      }`}
    >
      <p className="text-xs text-zinc-500">{label}</p>
      <p className="mt-1 break-words text-sm font-semibold text-zinc-900">
        {value == null || value === "" ? "-" : String(value)}
      </p>
    </div>
  );
}
