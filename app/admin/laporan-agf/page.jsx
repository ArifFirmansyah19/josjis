"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import PilihKelompok from "@/components/PilihKelompok";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
  RefreshCw,
  Search,
  Send,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useUnit } from "@/components/UnitContext";
import { supabase } from "@/lib/supabase";
import {
  NAMA_UNIT,
  bacaBaris,
  buatLaporan,
  juta,
  rupiah2,
  rupiahBulat,
  tanggalPanjang,
  tanggalPendek,
} from "./agfParser";
import { LapisKembali } from "@/lib/kembali";
import { BukaBlokirProvider, TombolBukaBlokir } from "@/components/admin/BukaBlokir";
import PilihAdvis, { TombolAdvis } from "@/components/admin/PilihAdvis";
import ProsesTerpilih from "@/components/admin/ProsesTerpilih";
import { useCeklis } from "@/lib/ceklis";
import { daftarUnit, labelUnit } from "@/lib/unit";
import { BATAS_EASYCALL, simpanUpgradeTerpadu } from "@/lib/upgrade-terpadu";
import { CATEGORY_LABEL } from "@/lib/upgrade-kategori";
import { unduhDokumenAgf } from "./unduhAgf";
import { useRouter } from "next/navigation";
import { KIRIM_LMAP, simpanKiriman } from "@/lib/agunan-teks";

const PAGE_SIZE = 15;
const KOLOM_DB =
  "id, unit_id, rekening_pinjaman, cif, nama_debitur, bade, total_tunggakan, tunggakan_bulat, tanggal_jatuh_tempo, kol, produk, jenis_kredit, rek_agf, mks, status, kategori_upgrade, status_diubah_at";

const UNIT_PENDEK = new Proxy({}, { get: (_, kode) => (kode ? labelUnit(kode) : undefined) });

const STATUS = {
  BELUM_UPGRADE: "Belum upgrade",
  PENDEBETAN_AGF: "Pendebetan AGF",
  EASYCALL: "Easy Call",
  UPGRADE_LAIN: "Sudah upgrade",
};
const sudahUpgrade = (r) => r.status !== "BELUM_UPGRADE";
// tunggakan sampai Rp200.000 boleh Easy Call, jadi jenis upgradenya dipilih dulu
const bisaEasyCall = (r) => Number(r.tunggakan_bulat || 0) <= BATAS_EASYCALL;
const KATEGORI_STATUS = { PENDEBETAN_AGF: "DEBET_AGF", EASYCALL: "EASYCALL", BELUM_UPGRADE: null };

const hariIni = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());

const btnBase =
  "inline-flex h-10 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-60";
const btnPrimary = `${btnBase} bg-emerald-800 text-white hover:bg-emerald-900 focus-visible:outline-emerald-700`;
const btnGhost = `${btnBase} border border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50 focus-visible:outline-zinc-400`;
const btnDanger = `${btnBase} bg-red-700 text-white hover:bg-red-800 focus-visible:outline-red-600`;
const selectCls =
  "h-10 w-full rounded-lg border border-zinc-300 bg-white px-2.5 text-base text-zinc-800 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100 sm:text-sm";

/* ---------- komponen kecil ---------- */

function useToast() {
  const [item, setItem] = useState(null);
  const timer = useRef(null);
  const show = useCallback((text, tone = "ok") => {
    window.clearTimeout(timer.current);
    setItem({ text, tone });
    timer.current = window.setTimeout(() => setItem(null), 4200);
  }, []);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const node = item ? (
    <div
      role="status"
      aria-live="polite"
      className={`fixed inset-x-3 bottom-4 z-[300] mx-auto flex max-w-md items-start gap-2.5 rounded-xl px-4 py-3 text-sm font-medium shadow-lg sm:inset-x-auto sm:right-5 sm:mx-0 ${
        item.tone === "error" ? "bg-red-700 text-white" : "bg-emerald-800 text-white"
      }`}
    >
      {item.tone === "error" ? (
        <AlertTriangle size={18} className="mt-0.5 shrink-0" />
      ) : (
        <CheckCircle2 size={18} className="mt-0.5 shrink-0" />
      )}
      <span className="min-w-0 break-words">{item.text}</span>
    </div>
  ) : null;
  return [node, show];
}

function Modal({ title, subtitle, onClose, busy, footer, children, wide }) {
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e) => e.key === "Escape" && !busy && onClose?.();
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [busy, onClose]);
  return (
    <div
      className="fixed inset-0 z-[200] flex items-end justify-center bg-zinc-950/50 sm:items-center sm:p-4"
      onMouseDown={() => !busy && onClose?.()}
    >
      <LapisKembali tutup={() => !busy && onClose?.()} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onMouseDown={(e) => e.stopPropagation()}
        style={{ maxHeight: "92dvh" }}
        className={`flex w-full flex-col rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl ${wide ? "sm:max-w-3xl" : "sm:max-w-lg"}`}
      >
        <div className="flex items-start justify-between gap-3 border-b border-zinc-200 px-4 py-3.5 sm:px-5">
          <div className="min-w-0">
            <h3 className="text-base font-bold text-zinc-900">{title}</h3>
            {subtitle ? <p className="mt-0.5 text-xs text-zinc-500">{subtitle}</p> : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label="Tutup"
            className="-mr-1 rounded-lg p-2 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 disabled:opacity-40"
          >
            <X size={18} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5">{children}</div>
        {footer ? (
          <div className="flex flex-col-reverse gap-2 border-t border-zinc-200 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 sm:flex-row sm:justify-end sm:px-5 sm:pb-3">
            {footer}
          </div>
        ) : null}
      </div>
    </div>
  );
}

function Stat({ label, value, note, tone = "", className = "" }) {
  return (
    <div className={`min-w-0 rounded-xl border px-3.5 py-3 ${tone || "border-zinc-200 bg-white"} ${className}`}>
      <p className="text-xs text-zinc-500">{label}</p>
      <p className="mt-0.5 break-words text-base font-bold tabular-nums text-zinc-900 sm:text-lg">{value}</p>
      {note ? <p className="mt-0.5 truncate text-xs text-zinc-500">{note}</p> : null}
    </div>
  );
}

function StatusBadge({ status, kategori }) {
  const warna =
    status === "PENDEBETAN_AGF"
      ? "bg-emerald-100 text-emerald-800"
      : status === "EASYCALL"
        ? "bg-sky-100 text-sky-800"
        : status === "UPGRADE_LAIN"
          ? "bg-violet-100 text-violet-800"
          : "bg-zinc-100 text-zinc-600";
  return (
    <span className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${warna}`}>
      {status === "UPGRADE_LAIN" && CATEGORY_LABEL[kategori] ? CATEGORY_LABEL[kategori] : STATUS[status] || status}
    </span>
  );
}

/** Pilih jenis upgrade untuk debitur yang tunggakannya sampai Rp200.000. */
function PilihJenisUpgrade({ pilih, onPilih, onClose, busy }) {
  const { baris } = pilih;
  const kecil = baris.filter(bisaEasyCall);
  const satu = baris.length === 1;
  return (
    <Modal
      title="Pilih jenis upgrade"
      subtitle={satu ? baris[0].nama_debitur || baris[0].rekening_pinjaman : `${baris.length} debitur`}
      onClose={onClose}
      busy={busy}
    >
      <p className="text-sm leading-relaxed text-zinc-700">
        {satu
          ? `Tunggakan ${rupiahBulat(baris[0].tunggakan_bulat)}, masih bisa Easy Call.`
          : `${kecil.length} dari ${baris.length} debitur bertunggakan sampai Rp 200.000 dan bisa Easy Call.`}
      </p>
      <div className="mt-4 grid gap-2">
        <button type="button" disabled={busy} onClick={() => onPilih("EASYCALL")} className={`${btnPrimary} !h-12 w-full !bg-sky-700 hover:!bg-sky-800`}>
          {satu ? "Easy Call" : `Easy Call untuk ${kecil.length} debitur itu`}
        </button>
        <button type="button" disabled={busy} onClick={() => onPilih("PENDEBETAN_AGF")} className={`${btnPrimary} !h-12 w-full`}>
          {satu ? "Pendebetan AGF" : "Semua Pendebetan AGF"}
        </button>
        {!satu && kecil.length < baris.length ? (
          <p className="text-xs text-zinc-500">Debitur lain dengan tunggakan di atas Rp 200.000 tetap Pendebetan AGF.</p>
        ) : null}
      </div>
    </Modal>
  );
}

/* ---------- akses data ---------- */

async function ambilSemua(unitId) {
  const hasil = [];
  for (let dari = 0; ; dari += 1000) {
    const { data, error } = await supabase
      .from("laporan_agf")
      .select(KOLOM_DB)
      .eq("unit_id", unitId)
      .order("bade", { ascending: false })
      .range(dari, dari + 999);
    if (error) throw error;
    hasil.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return hasil;
}

const pesanError = (err, cadangan) => {
  const m = String(err?.message || "");
  if (/row-level security|permission denied|42501/i.test(m + String(err?.code || ""))) {
    return "Akses ditolak. Hanya Admin yang dapat mengelola laporan ini.";
  }
  return m || cadangan;
};

/* ---------- halaman ---------- */

export default function Page() {
  return (
    <BukaBlokirProvider>
      <LaporanAgfPage />
    </BukaBlokirProvider>
  );
}

function LaporanAgfPage() {
  const { activeUnit } = useUnit();
  const [toastNode, toast] = useToast();
  const fileRef = useRef(null);

  const kandidat = [activeUnit?.value, activeUnit?.code, activeUnit?.kode]
    .map((v) => String(v || "").trim())
    .filter(Boolean);
  const unitKey = kandidat[0] || "";

  const [unit, setUnit] = useState(null);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const [q, setQ] = useState("");
  const [jenis, setJenis] = useState("");
  const [kol, setKol] = useState("");
  const [statusF, setStatusF] = useState("");
  const [kelompok, setKelompok] = useState("SEMUA");
  const [urut, setUrut] = useState("bade");
  const [page, setPage] = useState(1);

  const [imp, setImp] = useState(null); // {fase, nama, hasil, error, simpan}
  const [showHapus, setShowHapus] = useState(false);
  const [menghapus, setMenghapus] = useState(false);
  const [showLaporan, setShowLaporan] = useState(false);
  const [mengunduh, setMengunduh] = useState(false);
  const [pilihUnduh, setPilihUnduh] = useState(false);
  const router = useRouter();
  const [advis, setAdvis] = useState(null);
  const dataBlokir = (r) => ({
    nama: r.nama_debitur,
    norekPinjaman: r.rekening_pinjaman,
    norekTabungan: r.rek_agf,
    tunggakan: r.tunggakan_bulat,
    mks: r.mks,
    unit: unit?.kode_unit,
    sumber: "AGF cukup belum posting",
  });
  // Ceklis = status Pendebetan AGF di database. Ceklis lama yang sempat hanya tersimpan
  // di browser dipindahkan sekali ke status itu.
  const [ceklisLama, ubahCeklisLama] = useCeklis("agf");
  // debitur yang advisnya sudah dibuat hari ini tidak ikut otomatis di advis berikutnya
  const [sudahAdvis, tandaiAdvis] = useCeklis("agf_advis", hariIni());

  /* ----- unit aktif ----- */
  useEffect(() => {
    let alive = true;
    (async () => {
      if (!kandidat.length) {
        setLoading(false);
        setError("Unit kerja belum ditentukan.");
        return;
      }
      const { data, error: e } = await supabase
        .from("unit")
        .select("id, kode_unit, nama_unit")
        .in("kode_unit", kandidat)
        .limit(1);
      if (!alive) return;
      if (e || !data?.[0]) {
        setLoading(false);
        setError(e ? pesanError(e, "Unit gagal dimuat.") : "Unit kerja tidak ditemukan.");
        return;
      }
      setError("");
      setUnit(data[0]);
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unitKey]);

  const muat = useCallback(
    async (diam = false) => {
      if (!unit?.id) return;
      if (diam) setRefreshing(true);
      else setLoading(true);
      try {
        const data = await ambilSemua(unit.id);
        setRows(data);
        setError("");
      } catch (err) {
        setError(pesanError(err, "Data gagal dimuat."));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [unit?.id],
  );

  useEffect(() => {
    setRows([]);
    setPage(1);
    muat();
  }, [muat]);

  useEffect(() => {
    setPage(1);
  }, [q, jenis, kol, statusF, urut, kelompok]);

  /* ----- turunan ----- */
  const daftarKol = useMemo(
    () => [...new Set(rows.map((r) => r.kol).filter(Boolean))].sort((a, b) => String(a).localeCompare(String(b), "id", { numeric: true })),
    [rows],
  );

  const tampil = useMemo(() => {
    const kata = q.trim().toLowerCase();
    let hasil = rows.filter((r) => {
      if (jenis && r.jenis_kredit !== jenis) return false;
      if (kol && r.kol !== kol) return false;
      if (statusF && r.status !== statusF) return false;
      if (kelompok === "SUDAH" && !sudahUpgrade(r)) return false;
      if (kelompok === "BELUM" && sudahUpgrade(r)) return false;
      if (!kata) return true;
      return [r.nama_debitur, r.rekening_pinjaman, r.rek_agf, r.mks, r.produk].some((v) =>
        String(v || "").toLowerCase().includes(kata),
      );
    });
    hasil = [...hasil].sort((a, b) => {
      // yang terceklis selalu di atas, mulai halaman 1
      const ceklis = sudahUpgrade(b) - sudahUpgrade(a);
      if (ceklis) return ceklis;
      if (urut === "nama") return String(a.nama_debitur || "").localeCompare(String(b.nama_debitur || ""), "id");
      if (urut === "jt") return String(a.tanggal_jatuh_tempo || "9999").localeCompare(String(b.tanggal_jatuh_tempo || "9999"));
      return Number(b.bade) - Number(a.bade);
    });
    return hasil;
  }, [rows, q, jenis, kol, statusF, urut, kelompok]);

  const totalHal = Math.max(1, Math.ceil(tampil.length / PAGE_SIZE));
  const halaman = Math.min(page, totalHal);
  const potong = tampil.slice((halaman - 1) * PAGE_SIZE, halaman * PAGE_SIZE);
  const dari = tampil.length ? (halaman - 1) * PAGE_SIZE + 1 : 0;
  const sampai = Math.min(halaman * PAGE_SIZE, tampil.length);

  const ringkas = useMemo(() => {
    const agf = rows.filter((r) => r.status === "PENDEBETAN_AGF");
    const jumlah = (arr) => ({ noa: arr.length, bade: arr.reduce((s, r) => s + Number(r.bade || 0), 0) });
    return {
      total: rows.length,
      bade: rows.reduce((s, r) => s + Number(r.bade || 0), 0),
      tunggakan: rows.reduce((s, r) => s + Number(r.tunggakan_bulat || 0), 0),
      agf: jumlah(agf),
      kum: jumlah(agf.filter((r) => r.jenis_kredit === "KUM")),
      kur: jumlah(agf.filter((r) => r.jenis_kredit === "KUR")),
      lain: agf.filter((r) => r.jenis_kredit === "LAINNYA").length,
      easycall: jumlah(rows.filter((r) => r.status === "EASYCALL")),
      upgradeLain: rows.filter((r) => r.status === "UPGRADE_LAIN").length,
    };
  }, [rows]);

  const semuaTercentang = potong.length > 0 && potong.every(sudahUpgrade);

  /* ----- ubah status ----- */
  /**
   * Ubah status. Upgrade ikut tersimpan di Laporan Upgrade (Kol > 1, Easy Call, Potensi DG) dan AGF Kurang
   * untuk nomor rekening yang sama.
   */
  async function setStatus(ids, status) {
    if (!ids.length) return true;
    const ikut = rows.filter((r) => ids.includes(r.id));
    const lama = new Map(ikut.map((r) => [r.id, { status: r.status, kategori_upgrade: r.kategori_upgrade }]));
    setRows((cur) => cur.map((r) => (lama.has(r.id) ? { ...r, status, kategori_upgrade: null } : r)));
    try {
      try {
        await simpanUpgradeTerpadu({ unitId: unit.id, rekening: ikut.map((r) => r.rekening_pinjaman), kategori: KATEGORI_STATUS[status] });
      } catch (e) {
        // database belum diperbarui: simpan di AGF Cukup saja
        if (e?.code !== "PGRST202" && !/upgrade_terpadu/.test(e?.message || "")) throw e;
        const { error: e2 } = await supabase.from("laporan_agf").update({ status }).in("id", ids);
        if (e2) throw e2;
      }
    } catch (e) {
      setRows((cur) => cur.map((r) => (lama.has(r.id) ? { ...r, ...lama.get(r.id) } : r)));
      toast(pesanError(e, "Status gagal diubah."), "error");
      return false;
    }
    return true;
  }

  // debitur bertunggakan sampai Rp200.000 menunggu pilihan Easy Call / Pendebetan AGF
  const [pilihJenis, setPilihJenis] = useState(null); // { baris }
  const [simpanJenis, setSimpanJenis] = useState(false);
  async function tandaiUpgrade(baris) {
    const belum = baris.filter((r) => !sudahUpgrade(r));
    if (!belum.length) return;
    if (belum.some(bisaEasyCall)) {
      setPilihJenis({ baris: belum });
      return;
    }
    await setStatus(belum.map((r) => r.id), "PENDEBETAN_AGF");
  }
  async function pilihUpgrade(jenis) {
    const { baris } = pilihJenis;
    setSimpanJenis(true);
    const ec = jenis === "EASYCALL" ? baris.filter(bisaEasyCall) : [];
    const debet = baris.filter((r) => !ec.includes(r));
    const ok = (await setStatus(ec.map((r) => r.id), "EASYCALL")) && (await setStatus(debet.map((r) => r.id), "PENDEBETAN_AGF"));
    setSimpanJenis(false);
    if (ok) setPilihJenis(null);
  }

  useEffect(() => {
    if (!ceklisLama.size || !rows.length) return;
    const ikut = rows.filter((r) => ceklisLama.has(r.rekening_pinjaman));
    if (!ikut.length) return;
    const belum = ikut.filter((r) => !sudahUpgrade(r)).map((r) => r.id);
    ubahCeklisLama(ikut.map((r) => r.rekening_pinjaman), false);
    setStatus(belum, "PENDEBETAN_AGF").then((berhasil) => {
      if (!berhasil) ubahCeklisLama(ikut.map((r) => r.rekening_pinjaman), true);
      else if (belum.length) toast(`${belum.length} ceklis disimpan sebagai Pendebetan AGF.`);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows.length, ceklisLama.size]);

  const toggleBaris = (r) => (sudahUpgrade(r) ? setStatus([r.id], "BELUM_UPGRADE") : tandaiUpgrade([r]));

  const toggleHalaman = () => (semuaTercentang ? setStatus(potong.map((r) => r.id), "BELUM_UPGRADE") : tandaiUpgrade(potong));
  const terpilih = rows.filter(sudahUpgrade);

  /* ----- unggah dan simpan ----- */
  async function pilihFile(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setImp({ fase: "membaca", nama: file.name });
    try {
      const XLSX = await import("xlsx");
      const wb = XLSX.read(await file.arrayBuffer(), { type: "array" });
      const cocok = (n) => String(n).toLowerCase().replace(/[^a-z0-9]/g, "") === "sudahjt";
      const namaSheet = wb.SheetNames.find(cocok);
      const catatan = namaSheet ? "" : `Sheet "Sudah JT" tidak ditemukan, memakai sheet pertama: "${wb.SheetNames[0]}".`;
      const ws = wb.Sheets[namaSheet || wb.SheetNames[0]];
      if (!ws) throw new Error("Sheet tidak ditemukan di file ini.");
      const baris = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: "" });
      const hasil = bacaBaris(baris);
      if (hasil.error) throw new Error(hasil.error);
      if (!hasil.records.length) {
        throw new Error(`Tidak ada data ${daftarUnit().map((u) => u.name).join(" / ")} pada kolom mbu_new.`);
      }
      setImp({ fase: "siap", nama: file.name, hasil, catatan });
    } catch (err) {
      setImp({ fase: "gagal", nama: file.name, error: err?.message || "File tidak bisa dibaca." });
    }
  }

  async function simpanImport() {
    const hasil = imp?.hasil;
    if (!hasil) return;
    setImp((cur) => ({ ...cur, fase: "menyimpan", maju: 0 }));
    try {
      const { data: units, error: eu } = await supabase
        .from("unit")
        .select("id, kode_unit")
        .in("kode_unit", daftarUnit().map((u) => u.value));
      if (eu) throw eu;
      const idUnit = Object.fromEntries((units || []).map((u) => [u.kode_unit, u.id]));
      const payload = hasil.records
        .filter((r) => idUnit[r.unitCode])
        .map(({ unitCode, ...r }) => ({ ...r, unit_id: idUnit[unitCode], cif: r.cif || null, kol: r.kol || null, produk: r.produk || null, rek_agf: r.rek_agf || null, mks: r.mks || null }));
      // status tidak ikut dikirim: data yang sudah ada tetap memakai status terakhirnya
      for (let i = 0; i < payload.length; i += 300) {
        const { error: e } = await supabase
          .from("laporan_agf")
          .upsert(payload.slice(i, i + 300), { onConflict: "unit_id,rekening_pinjaman" });
        if (e) throw e;
        setImp((cur) => ({ ...cur, maju: Math.min(payload.length, i + 300) }));
      }
      setImp(null);
      toast(`${payload.length.toLocaleString("id-ID")} data tersimpan.`);
      await muat(true);
    } catch (err) {
      setImp((cur) => ({ ...cur, fase: "gagal", error: pesanError(err, "Data gagal disimpan.") }));
    }
  }

  async function hapusSemua() {
    setMenghapus(true);
    try {
      // hanya unit yang sedang aktif
      const { data, error: e } = await supabase.from("laporan_agf").delete().eq("unit_id", unit.id).select("id");
      if (e) throw e;
      setShowHapus(false);
      setRows([]);
      toast(`${(data?.length || 0).toLocaleString("id-ID")} data ${unit.nama_unit} dihapus.`);
    } catch (err) {
      toast(pesanError(err, "Data gagal dihapus."), "error");
    } finally {
      setMenghapus(false);
    }
  }

  const kodeUnit = unit?.kode_unit || "";

  async function unduhDokumen(format) {
    if (!unit || !rows.length) return;
    setPilihUnduh(false);
    setMengunduh(true);
    try {
      const h = await unduhDokumenAgf({ rows, unit, format });
      toast(`Dokumen diunduh: ${h.total} debitur, ${h.sudah} sudah update.`);
    } catch (e) {
      toast(pesanError(e, "Dokumen gagal dibuat."), "error");
    } finally {
      setMengunduh(false);
    }
  }

  const untukAdvis = (r) => ({
    key: r.id,
    statusKini: sudahAdvis.has(r.rekening_pinjaman) ? "advis dibuat hari ini" : "",
    nama: r.nama_debitur,
    norekPinjaman: r.rekening_pinjaman,
    norekTabungan: r.rek_agf,
    tunggakan: r.total_tunggakan,
    bade: r.bade,
    mbu: NAMA_UNIT[kodeUnit],
  });
  const bukaAdvis = (r) => setAdvis(untukAdvis(r));

  return (
    <div className="w-full space-y-4">
      {/* judul dan aksi */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <h1 className="text-lg font-bold tracking-tight text-zinc-900 sm:text-xl">Laporan AGF Cukup Belum Posting</h1>
          <p className="mt-0.5 text-xs text-zinc-500">
            {unit ? `${unit.kode_unit} · ${unit.nama_unit}` : "Unggah file Excel harian, lalu tandai debitur yang didebet AGF."}
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
          <input ref={fileRef} type="file" accept=".xlsx,.xls" className="sr-only" onChange={pilihFile} tabIndex={-1} aria-hidden="true" />
          <button type="button" onClick={() => fileRef.current?.click()} className={`${btnPrimary} order-first col-span-2 !h-11 sm:order-none sm:col-span-1 sm:!h-10`}>
            <Upload size={16} />
            Unggah Excel
          </button>
          <button type="button" onClick={() => setShowLaporan(true)} disabled={!unit} className={btnGhost}>
            <Send size={15} />
            Laporan WA
          </button>
          <div className="relative">
            <button
              type="button"
              onClick={() => setPilihUnduh((v) => !v)}
              disabled={!unit || !rows.length || mengunduh}
              aria-expanded={pilihUnduh}
              className={`${btnGhost} w-full`}
            >
              {mengunduh ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}
              Unduh dokumen
            </button>
            {pilihUnduh ? (
              <>
                <button type="button" aria-label="Tutup pilihan" className="fixed inset-0 z-40 cursor-default" onClick={() => setPilihUnduh(false)} />
                <div className="absolute right-0 top-full z-50 mt-1 w-56 overflow-hidden rounded-xl border border-zinc-200 bg-white p-1 shadow-lg">
                  <button type="button" onClick={() => unduhDokumen("pdf")} className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-sm font-semibold text-zinc-800 hover:bg-zinc-50">
                    <FileText size={16} className="text-red-600" />
                    <span>
                      PDF
                      <span className="block text-[11px] font-normal text-zinc-500">A4 mendatar, siap cetak</span>
                    </span>
                  </button>
                  <button type="button" onClick={() => unduhDokumen("excel")} className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-sm font-semibold text-zinc-800 hover:bg-zinc-50">
                    <FileSpreadsheet size={16} className="text-emerald-700" />
                    <span>
                      Excel
                      <span className="block text-[11px] font-normal text-zinc-500">Bisa diolah lagi</span>
                    </span>
                  </button>
                </div>
              </>
            ) : null}
          </div>
          <button type="button" onClick={() => muat(true)} disabled={!unit || refreshing} className={`${btnGhost} col-span-2 sm:col-span-1`}>
            <RefreshCw size={15} className={refreshing ? "animate-spin" : ""} />
            Muat ulang
          </button>
          <button
            type="button"
            onClick={() => setShowHapus(true)}
            disabled={!unit || !rows.length}
            className={`${btnGhost} col-span-2 !text-red-700 hover:!bg-red-50 sm:col-span-1`}
          >
            <Trash2 size={15} />
            Hapus data {UNIT_PENDEK[unit?.kode_unit] || ""}
          </button>
        </div>
      </div>

      {/* ringkasan */}
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <Stat label="Jumlah debitur" value={ringkas.total.toLocaleString("id-ID")} note="di unit ini" />
        <Stat label="Total bade" value={`Rp ${rupiah2(ringkas.bade)}`} />
        <Stat label="Total tunggakan" value={`Rp ${rupiahBulat(ringkas.tunggakan)}`} note="dibulatkan ke ribuan atas" className="col-span-2 lg:col-span-1" />
        <div className="col-span-2 min-w-0 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 lg:col-span-1">
          <div className="flex flex-wrap items-baseline justify-between gap-x-2">
            <p className="text-xs font-semibold text-emerald-900">Pendebetan AGF</p>
            <p className="text-sm font-bold tabular-nums text-zinc-900">
              {ringkas.agf.noa} NoA · Rp {juta(ringkas.agf.bade)} jt
            </p>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {[
              ["KUM", ringkas.kum],
              ["KUR", ringkas.kur],
            ].map(([nama, d]) => (
              <div key={nama} className="min-w-0 rounded-lg bg-white px-2.5 py-2">
                <p className="text-xs text-zinc-500">{nama}</p>
                <p className="text-base font-bold tabular-nums text-zinc-900">{d.noa} NoA</p>
                <p className="break-words text-xs tabular-nums text-zinc-600">Rp {juta(d.bade)} jt</p>
              </div>
            ))}
          </div>
          {ringkas.lain ? <p className="mt-1.5 text-xs text-zinc-600">{ringkas.lain} NoA produk lain</p> : null}
          {ringkas.easycall.noa || ringkas.upgradeLain ? (
            <p className="mt-1.5 text-xs text-zinc-700">
              {ringkas.easycall.noa ? `Easy Call ${ringkas.easycall.noa} NoA · Rp ${juta(ringkas.easycall.bade)} jt` : ""}
              {ringkas.easycall.noa && ringkas.upgradeLain ? " · " : ""}
              {ringkas.upgradeLain ? `Upgrade lain ${ringkas.upgradeLain} NoA` : ""}
            </p>
          ) : null}
        </div>
      </div>

      {/* saring cepat: di AGF Cukup, centang = sudah update */}
      <PilihKelompok
        nilai={kelompok}
        onUbah={setKelompok}
        opsi={[
          ["SEMUA", "Semua", rows.length],
          ["SUDAH", "Sudah update / dicentang", rows.filter(sudahUpgrade).length],
          ["BELUM", "Belum update", rows.filter((r) => !sudahUpgrade(r)).length],
        ]}
      />

      {/* filter */}
      <div className="rounded-xl border border-zinc-200 bg-white p-3">
        <div className="relative">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Cari nama, rekening pinjaman, rekening AGF, MKS"
            aria-label="Cari data"
            className="h-10 w-full rounded-lg border border-zinc-300 bg-white pl-9 pr-3 text-base outline-none placeholder:text-zinc-400 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100 sm:text-sm"
          />
        </div>
        <div className="mt-2 grid grid-cols-2 gap-2 md:grid-cols-4">
          <select value={statusF} onChange={(e) => setStatusF(e.target.value)} aria-label="Status" className={selectCls}>
            <option value="">Semua status</option>
            <option value="BELUM_UPGRADE">Belum upgrade</option>
            <option value="PENDEBETAN_AGF">Pendebetan AGF</option>
            <option value="EASYCALL">Easy Call</option>
            <option value="UPGRADE_LAIN">Upgrade lain</option>
          </select>
          <select value={jenis} onChange={(e) => setJenis(e.target.value)} aria-label="Jenis kredit" className={selectCls}>
            <option value="">KUM dan KUR</option>
            <option value="KUM">KUM</option>
            <option value="KUR">KUR</option>
            <option value="LAINNYA">Produk lain</option>
          </select>
          <select value={kol} onChange={(e) => setKol(e.target.value)} aria-label="Kolektibilitas" className={selectCls}>
            <option value="">Semua kol</option>
            {daftarKol.map((k) => (
              <option key={k} value={k}>
                Kol {k}
              </option>
            ))}
          </select>
          <select value={urut} onChange={(e) => setUrut(e.target.value)} aria-label="Urutkan" className={selectCls}>
            <option value="bade">Bade terbesar</option>
            <option value="jt">Jatuh tempo terdekat</option>
            <option value="nama">Nama A-Z</option>
          </select>
        </div>
      </div>

      {error ? <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700">{error}</div> : null}

      {/* daftar */}
      <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white">
        {loading ? (
          <ul aria-busy="true" className="divide-y divide-zinc-100">
            {Array.from({ length: 6 }).map((_, i) => (
              <li key={i} className="px-4 py-4">
                <div className="h-4 w-1/2 animate-pulse rounded bg-zinc-200" />
                <div className="mt-2 h-3 w-3/4 animate-pulse rounded bg-zinc-100" />
              </li>
            ))}
          </ul>
        ) : tampil.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <FileSpreadsheet size={30} className="mx-auto text-zinc-300" aria-hidden="true" />
            <p className="mt-3 text-sm font-semibold text-zinc-800">
              {rows.length ? "Tidak ada data yang cocok" : "Belum ada data"}
            </p>
            <p className="mx-auto mt-1 max-w-sm text-xs text-zinc-500">
              {rows.length
                ? "Ubah kata kunci atau atur ulang filter."
                : "Unggah file Excel dengan sheet Sudah JT. Data tiap unit dipisah otomatis."}
            </p>
            {!rows.length ? (
              <button type="button" onClick={() => fileRef.current?.click()} className={`${btnPrimary} mt-4`}>
                <Upload size={16} />
                Unggah Excel
              </button>
            ) : null}
          </div>
        ) : (
          <>
            {/* tabel desktop */}
            <table className="hidden w-full table-fixed text-sm lg:table">
              <colgroup>
                <col style={{ width: "5%" }} />
                <col style={{ width: "27%" }} />
                <col style={{ width: "19%" }} />
                <col style={{ width: "17%" }} />
                <col style={{ width: "19%" }} />
                <col style={{ width: "13%" }} />
              </colgroup>
              <thead className="bg-zinc-50 text-left text-xs font-semibold text-zinc-500">
                <tr>
                  <th scope="col" className="px-4 py-2.5">
                    <input
                      type="checkbox"
                      checked={semuaTercentang}
                      onChange={toggleHalaman}
                      aria-label="Tandai semua di halaman ini sudah upgrade"
                      className="size-4 accent-emerald-700"
                    />
                  </th>
                  <th scope="col" className="px-2 py-2.5">Debitur</th>
                  <th scope="col" className="px-2 py-2.5 text-right">Bade / Tunggakan</th>
                  <th scope="col" className="px-2 py-2.5">Jatuh tempo</th>
                  <th scope="col" className="px-2 py-2.5">Rek AGF / MKS</th>
                  <th scope="col" className="px-2 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {potong.map((r) => {
                  const agf = sudahUpgrade(r);
                  return (
                    <tr key={r.id} className={agf ? "bg-emerald-50" : "hover:bg-zinc-50"}>
                      <td className="px-4 py-3 align-top">
                        <input
                          type="checkbox"
                          checked={agf}
                          onChange={() => toggleBaris(r)}
                          aria-label={`Sudah upgrade ${r.nama_debitur || r.rekening_pinjaman}`}
                          className="size-4 accent-emerald-700"
                        />
                      </td>
                      <td className="min-w-0 px-2 py-3 align-top">
                        <p className="break-words font-semibold text-zinc-900">{r.nama_debitur || "-"}</p>
                        <p className="mt-0.5 font-mono text-xs text-zinc-500">{r.rekening_pinjaman}</p>
                        <p className="mt-0.5 font-mono text-xs text-zinc-500">CIF {r.cif || "-"}</p>
                      </td>
                      <td className="px-2 py-3 text-right align-top">
                        <p className="font-semibold text-zinc-900">{rupiah2(r.bade)}</p>
                        <p className="mt-0.5 text-xs text-zinc-500">Tunggakan {rupiahBulat(r.tunggakan_bulat)}</p>
                      </td>
                      <td className="px-2 py-3 align-top">
                        <p className="text-zinc-800">{tanggalPendek(r.tanggal_jatuh_tempo)}</p>
                        <p className="mt-0.5 text-xs text-zinc-500">
                          Kol {r.kol || "-"} · {r.produk || "-"}
                        </p>
                      </td>
                      <td className="min-w-0 px-2 py-3 align-top">
                        <p className="break-all font-mono text-xs text-zinc-700">{r.rek_agf || "-"}</p>
                        <p className="mt-0.5 break-words text-xs text-zinc-500">{r.mks || "-"}</p>
                      </td>
                      <td className="px-2 py-3 align-top">
                        <StatusBadge status={r.status} kategori={r.kategori_upgrade} />
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          <TombolAdvis nama={r.nama_debitur} onClick={() => bukaAdvis(r)} />
                          <TombolBukaBlokir data={dataBlokir(r)} />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {/* kartu mobile */}
            <label className="flex min-h-11 items-center gap-3 border-b border-zinc-100 px-4 text-sm font-semibold text-zinc-700 lg:hidden">
              <input type="checkbox" checked={semuaTercentang} onChange={toggleHalaman} className="size-5 accent-emerald-700" />
              Tandai semua di halaman ini
            </label>
            <ul className="divide-y divide-zinc-100 lg:hidden">
              {potong.map((r) => {
                const agf = sudahUpgrade(r);
                return (
                  <li key={r.id} className={agf ? "bg-emerald-50" : ""}>
                    <label className="flex cursor-pointer items-start gap-3 px-4 py-3.5">
                      <input
                        type="checkbox"
                        checked={agf}
                        onChange={() => toggleBaris(r)}
                        aria-label={`Sudah upgrade ${r.nama_debitur || r.rekening_pinjaman}`}
                        className="mt-1 size-5 shrink-0 accent-emerald-700"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-start justify-between gap-2">
                          <span className="min-w-0 break-words text-sm font-bold text-zinc-900">{r.nama_debitur || "-"}</span>
                          <StatusBadge status={r.status} kategori={r.kategori_upgrade} />
                        </span>
                        <span className="mt-0.5 block font-mono text-xs text-zinc-500">{r.rekening_pinjaman}</span>
                        <span className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-xs text-zinc-600">
                          <span>
                            Bade <b className="text-zinc-900">{rupiah2(r.bade)}</b>
                          </span>
                          <span>
                            Tunggakan <b className="text-zinc-900">{rupiahBulat(r.tunggakan_bulat)}</b>
                          </span>
                          <span>JT {tanggalPendek(r.tanggal_jatuh_tempo)}</span>
                          <span>
                            Kol {r.kol || "-"} · {r.produk || "-"}
                          </span>
                          <span className="col-span-2 break-all">Rek AGF {r.rek_agf || "-"}</span>
                          <span className="col-span-2 break-all">CIF {r.cif || "-"}</span>
                          <span className="col-span-2 break-words">MKS {r.mks || "-"}</span>
                        </span>
                      </span>
                    </label>
                    <div className="grid grid-cols-2 gap-2 px-4 pb-3.5">
                      <TombolAdvis nama={r.nama_debitur} onClick={() => bukaAdvis(r)} className="!h-11 w-full" />
                      <TombolBukaBlokir data={dataBlokir(r)} className="!h-11 w-full" />
                    </div>
                  </li>
                );
              })}
            </ul>

            <div className="flex flex-col gap-2.5 border-t border-zinc-200 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-center text-xs text-zinc-500 sm:text-left">
                {dari}–{sampai} dari {tampil.length.toLocaleString("id-ID")} data
              </p>
              <div className="flex w-full items-center gap-2 sm:w-auto">
                <button type="button" onClick={() => setPage(Math.max(1, halaman - 1))} disabled={halaman <= 1} className={`${btnGhost} !h-11 flex-1 !px-3 sm:!h-9 sm:flex-none`}>
                  Sebelumnya
                </button>
                <span className="shrink-0 px-1 text-center text-xs font-semibold text-zinc-600 sm:min-w-20">
                  {halaman} / {totalHal}
                </span>
                <button type="button" onClick={() => setPage(Math.min(totalHal, halaman + 1))} disabled={halaman >= totalHal} className={`${btnGhost} !h-11 flex-1 !px-3 sm:!h-9 sm:flex-none`}>
                  Berikutnya
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* dialog unggah */}
      <ProsesTerpilih
        items={terpilih.map(untukAdvis)}
        labelTombol="Buat advis"
        teksHapus="Statusnya kembali menjadi Belum upgrade."
        onAdvisDibuat={(ids) => tandaiAdvis(rows.filter((r) => ids.includes(r.id)).map((r) => r.rekening_pinjaman), true)}
        onKosongkan={() => setStatus(terpilih.map((r) => r.id), "BELUM_UPGRADE")}
        aksiLain={{
          label: (
            <span className="inline-flex items-center gap-1.5">
              <FileText size={15} /> LMAP
            </span>
          ),
          judul: "Masukkan debitur yang diceklis ke template Underlying LMAP",
          onClick: () => {
            const kirim = terpilih.map((r) => ({
              id: r.id,
              rekening_pinjaman: r.rekening_pinjaman,
              nama_debitur: r.nama_debitur,
              cif: r.cif,
              rek_agf: r.rek_agf,
              total_tunggakan: r.total_tunggakan,
              tunggakan_bulat: r.tunggakan_bulat,
            }));
            if (!simpanKiriman(KIRIM_LMAP, { unit_id: unit?.id, rows: kirim })) {
              toast("Browser menolak menyimpan data sementara. Coba lagi.", "error");
              return;
            }
            router.push("/admin/surat/underlying-lmap");
          },
        }}
      />

      {pilihJenis ? (
        <PilihJenisUpgrade pilih={pilihJenis} busy={simpanJenis} onPilih={pilihUpgrade} onClose={() => !simpanJenis && setPilihJenis(null)} />
      ) : null}

      {imp ? (
        <Modal
          title="Unggah laporan"
          subtitle={imp.nama}
          busy={imp.fase === "membaca" || imp.fase === "menyimpan"}
          onClose={() => setImp(null)}
          footer={
            imp.fase === "siap" ? (
              <>
                <button type="button" onClick={() => setImp(null)} className={btnGhost}>
                  Batal
                </button>
                <button type="button" onClick={simpanImport} className={btnPrimary}>
                  Simpan {imp.hasil.records.length.toLocaleString("id-ID")} data
                </button>
              </>
            ) : imp.fase === "gagal" ? (
              <button type="button" onClick={() => setImp(null)} className={btnGhost}>
                Tutup
              </button>
            ) : null
          }
        >
          {imp.fase === "membaca" ? (
            <p className="flex items-center gap-2 text-sm text-zinc-600">
              <Loader2 size={16} className="animate-spin" /> Membaca file...
            </p>
          ) : null}

          {imp.fase === "menyimpan" ? (
            <div className="space-y-2">
              <p className="flex items-center gap-2 text-sm text-zinc-600">
                <Loader2 size={16} className="animate-spin" /> Menyimpan ke database...
              </p>
              <div className="h-2 overflow-hidden rounded-full bg-zinc-100">
                <div
                  className="h-full bg-emerald-700 transition-all"
                  style={{ width: `${Math.round(((imp.maju || 0) / imp.hasil.records.length) * 100)}%` }}
                />
              </div>
            </div>
          ) : null}

          {imp.fase === "gagal" ? (
            <div role="alert" className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700">
              <AlertTriangle size={17} className="mt-0.5 shrink-0" />
              <p className="min-w-0 break-words">{imp.error}</p>
            </div>
          ) : null}

          {imp.fase === "siap" ? (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                {daftarUnit().map((u) => (
                  <Stat key={u.value} label={u.shortName} value={`${(imp.hasil.stats.perUnit[u.value] || 0).toLocaleString("id-ID")} data`} />
                ))}
              </div>
              <ul className="space-y-1.5 text-xs text-zinc-600">
                <li>
                  {imp.hasil.stats.unitLain.toLocaleString("id-ID")} baris unit lain dilewati. Hanya unit {daftarUnit().map((u) => u.shortName).join(", ")} yang disimpan.
                </li>
                {imp.hasil.stats.tanpaRekening ? <li>{imp.hasil.stats.tanpaRekening} baris tanpa nomor rekening dilewati.</li> : null}
                {imp.hasil.stats.duplikat ? <li>{imp.hasil.stats.duplikat} rekening dobel di file, yang terakhir dipakai.</li> : null}
                <li>Debitur yang sudah ada diperbarui angkanya. Status pendebetan AGF yang sudah ditandai tidak berubah.</li>
              </ul>
              {imp.catatan ? <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900 ring-1 ring-amber-200">{imp.catatan}</p> : null}
              {imp.hasil.stats.kolomHuruf.length ? (
                <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900 ring-1 ring-amber-200">
                  Judul kolom tidak ditemukan, memakai posisi kolom: {imp.hasil.stats.kolomHuruf.join(", ")}.
                </p>
              ) : null}
              {imp.hasil.stats.produkLainnya.length ? (
                <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900 ring-1 ring-amber-200">
                  Produk selain KUR dan KUM: {imp.hasil.stats.produkLainnya.join(", ")}. Data ini tersimpan, tetapi tidak ikut dihitung di laporan.
                </p>
              ) : null}
            </div>
          ) : null}
        </Modal>
      ) : null}

      {/* dialog hapus semua */}
      {showHapus ? (
        <Modal
          title={`Hapus data ${UNIT_PENDEK[kodeUnit] || kodeUnit}?`}
          onClose={() => !menghapus && setShowHapus(false)}
          busy={menghapus}
          footer={
            <>
              <button type="button" onClick={() => setShowHapus(false)} disabled={menghapus} className={btnGhost}>
                Batal
              </button>
              <button type="button" onClick={hapusSemua} disabled={menghapus} className={btnDanger}>
                {menghapus ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />}
                {menghapus ? "Menghapus..." : "Hapus semua"}
              </button>
            </>
          }
        >
          <p className="text-sm text-zinc-700">
            {rows.length.toLocaleString("id-ID")} data laporan AGF <b>{unit?.nama_unit}</b>, termasuk status Pendebetan AGF, akan dihapus
            permanen dan tidak bisa dikembalikan.
          </p>
          <p className="mt-2 text-xs text-zinc-500">Data unit lain tidak ikut terhapus.</p>
        </Modal>
      ) : null}

      {/* dialog laporan */}
      {showLaporan && unit ? (
        <LaporanDialog unit={unit} ringkas={ringkas} onClose={() => setShowLaporan(false)} toast={toast} />
      ) : null}

      <PilihAdvis data={advis} onClose={() => setAdvis(null)} />

      {toastNode}
    </div>
  );
}

/* ---------- laporan WhatsApp ---------- */

function LaporanDialog({ unit, ringkas, onClose, toast }) {
  const [template, setTemplate] = useState(1);
  const [npl, setNpl] = useState(true);
  const [diedit, setDiedit] = useState(null);
  const [tersalin, setTersalin] = useState(false);

  const otomatis = useMemo(
    () =>
      buatLaporan({
        template,
        kodeUnit: unit.kode_unit,
        tanggalTeks: tanggalPanjang(),
        kum: ringkas.kum,
        kur: ringkas.kur,
        sertakanNpl: npl,
      }),
    [template, unit.kode_unit, ringkas.kum, ringkas.kur, npl],
  );

  useEffect(() => {
    setDiedit(null);
  }, [otomatis]);

  const teks = diedit ?? otomatis;
  const linkWa = `https://wa.me/?text=${encodeURIComponent(teks)}`;

  async function salin() {
    try {
      await navigator.clipboard.writeText(teks);
      setTersalin(true);
      window.setTimeout(() => setTersalin(false), 1800);
    } catch {
      toast("Teks tidak bisa disalin otomatis. Salin manual dari kotak teks.", "error");
    }
  }

  return (
    <Modal
      wide
      title="Laporan WhatsApp"
      subtitle={`${unit.kode_unit} · hanya bagian Pendebetan AGF yang terisi otomatis`}
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={salin} className={btnGhost}>
            {tersalin ? <Check size={16} /> : <Copy size={16} />}
            {tersalin ? "Tersalin" : "Salin teks"}
          </button>
          <a href={linkWa} target="_blank" rel="noopener noreferrer" className={btnPrimary}>
            <Send size={16} />
            Bagikan ke WhatsApp
          </a>
        </>
      }
    >
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-2" role="group" aria-label="Pilih template">
          {[1, 2].map((n) => (
            <button
              key={n}
              type="button"
              aria-pressed={template === n}
              onClick={() => setTemplate(n)}
              className={`rounded-lg border px-3 py-2.5 text-left text-sm transition ${
                template === n ? "border-emerald-700 bg-emerald-50 text-emerald-900" : "border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50"
              }`}
            >
              <span className="block font-semibold">Template {n}</span>
              <span className="block text-xs text-zinc-500">{n === 1 ? "Semangat Pagi, urgent" : "Update Kualitas hari ini"}</span>
            </button>
          ))}
        </div>

        <dl className="grid grid-cols-2 gap-2 text-sm">
          <div className="rounded-lg bg-zinc-50 px-3 py-2">
            <dt className="text-xs text-zinc-500">Pendebetan AGF KUM</dt>
            <dd className="font-semibold text-zinc-900">
              {ringkas.kum.noa} NoA · {juta(ringkas.kum.bade)} jt
            </dd>
          </div>
          <div className="rounded-lg bg-zinc-50 px-3 py-2">
            <dt className="text-xs text-zinc-500">Pendebetan AGF KUR</dt>
            <dd className="font-semibold text-zinc-900">
              {ringkas.kur.noa} NoA · {juta(ringkas.kur.bade)} jt
            </dd>
          </div>
        </dl>

        {ringkas.lain ? (
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900 ring-1 ring-amber-200">
            {ringkas.lain} data pendebetan AGF berproduk selain KUR dan KUM tidak ikut dihitung.
          </p>
        ) : null}

        {template === 2 ? (
          <label className="flex items-center gap-2 text-sm text-zinc-700">
            <input type="checkbox" checked={npl} onChange={(e) => setNpl(e.target.checked)} className="size-4 accent-emerald-700" />
            Sertakan bagian Upgrade NPL (tidak terisi otomatis)
          </label>
        ) : null}

        <div>
          <div className="mb-1 flex items-center justify-between">
            <label htmlFor="teks-laporan" className="text-xs font-medium text-zinc-500">
              Teks laporan (bisa diedit sebelum dikirim)
            </label>
            {diedit !== null ? (
              <button type="button" onClick={() => setDiedit(null)} className="text-xs font-semibold text-emerald-800 hover:underline">
                Kembalikan
              </button>
            ) : null}
          </div>
          <textarea
            id="teks-laporan"
            value={teks}
            onChange={(e) => setDiedit(e.target.value)}
            rows={16}
            className="w-full rounded-lg border border-zinc-300 bg-zinc-50 p-3 font-mono text-[13px] leading-5 text-zinc-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100"
          />
        </div>
      </div>
    </Modal>
  );
}
