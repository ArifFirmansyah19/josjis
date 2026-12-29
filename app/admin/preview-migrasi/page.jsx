"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowRight, ChevronDown, FileStack, Pencil, Plus, RefreshCw, Search, Trash2, Undo2, X } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useUnit } from "@/components/UnitContext";
import { ConfirmDialog, EmptyState, Skeleton, btnGhost, btnPrimary, useToast } from "../pk/components/ui";
import { friendlyError, resolveUnit, rupiah, tanggal, unitCandidates } from "../pk/components/pkData";
import { POSISI_LABEL, STATUS_AGUNAN, ddmmyyyy, titleName } from "./migrasiDocs";
import DokumenModal from "./DokumenModal";
import ManualForm from "./ManualForm";
import ProsesMigrasiModal, { JENIS_MIGRASI } from "./ProsesMigrasiModal";
import { KIRIM_PREVIEW, ambilKiriman } from "@/lib/agunan-teks";
import { daftarUnit } from "@/lib/unit";

const PAGE_SIZE = 20;
const PENGGUNAAN = ["KI", "KMK"];

const COLUMNS = [
  { key: "nama_mks", label: "Nama MKS" },
  { key: "nama_debitur", label: "Nama debitur", strong: true },
  { key: "rekening_kredit", label: "No. rekening pinjaman", mono: true },
  { key: "cif", label: "CIF", mono: true },
  { key: "tanggal_aplikasi", label: "Tgl aplikasi", date: true },
  { key: "tanggal_pk", label: "Tgl PK", date: true },
  { key: "nomor_pk", label: "Nomor PK", mono: true },
  { key: "nomor_aplikasi", label: "Nomor aplikasi", mono: true },
  { key: "jenis_kredit", label: "Jenis kredit" },
  { key: "limit_kredit", label: "Limit", money: true },
  { key: "tenor", label: "Tenor", suffix: " bln" },
  { key: "jenis_penggunaan", label: "Jenis penggunaan", select: true },
  { key: "asuradur_penjaminan", label: "Asuradur penjaminan", kurOnly: true },
  { key: "nomor_polis_penjaminan", label: "No. polis penjaminan", kurOnly: true, mono: true },
  { key: "UTAMA", label: "Agunan utama", agunan: true },
  { key: "MORAL", label: "Agunan moral", agunan: true },
  { key: "jenis_pengikatan", label: "Pengikatan" },
  { key: "notaris", label: "Notaris", ikatOnly: true },
  { key: "nomor_covernote", label: "No. CN / cover note", ikatOnly: true, mono: true },
  { key: "nomor_apht", label: "Nomor APHT", aphtOnly: true, mono: true },
];

function tampil(col, row) {
  if (col.kurOnly && row.jenis_kredit !== "KUR") return "-";
  if (col.ikatOnly && !row.jenis_pengikatan) return "-";
  if (col.aphtOnly && !String(row.jenis_pengikatan || "").includes("APHT")) return "-";
  const v = row[col.key];
  if (v === null || v === undefined || v === "") return "-";
  if (col.date) return tanggal(v);
  if (col.money) return rupiah(v);
  return `${v}${col.suffix || ""}`;
}

function AgunanCell({ row, peran }) {
  const list = (Array.isArray(row.agunan_detail) ? row.agunan_detail : []).filter((a) => a.peran === peran);
  if (!list.length) return <span>-</span>;
  return (
    <div className="space-y-2">
      {list.map((a, i) => {
        const st = STATUS_AGUNAN[a.status] || { label: a.status || "-", tone: "bg-zinc-100 text-zinc-600" };
        const posisi = a.posisi === "LAINNYA" ? a.posisi_keterangan || "Lainnya" : POSISI_LABEL[a.posisi] || a.posisi || "-";
        return (
          <div key={i}>
            <p className="font-medium text-zinc-800">{a.teks || "-"}</p>
            <p className="mt-0.5 text-[11px] text-zinc-500">Terbit {ddmmyyyy(a.tanggal_terbit)}</p>
            <div className="mt-1 flex flex-wrap gap-1">
              <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[10px] font-semibold text-zinc-700">{posisi}</span>
              <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${st.tone}`}>{st.label}</span>
              {a.pengikatan ? (
                <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-semibold text-violet-800">
                  {a.pengikatan}
                  {a.pengikatan === "APHT" ? ` · ${a.nomor_apht || "belum selesai"}` : ""}
                  {a.pengikatan === "APHT" && a.tanggal_apht ? ` · ${ddmmyyyy(a.tanggal_apht)}` : ""}
                  {a.pengikatan === "APHT" && a.peringkat_apht ? ` · Peringkat ${a.peringkat_apht}` : ""}
                </span>
              ) : null}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function Baris({ label, children }) {
  return (
    <div className="flex items-start justify-between gap-3 py-1">
      <span className="shrink-0 text-[11px] text-zinc-500">{label}</span>
      <span className="min-w-0 break-words text-right text-xs text-zinc-800">{children}</span>
    </div>
  );
}

function TandaMigrasi({ row }) {
  return (
    <span className="inline-block rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
      {JENIS_MIGRASI[row.jenis_migrasi]} {tanggal(String(row.dimigrasi_at).slice(0, 10))}
    </span>
  );
}

function KartuMobile({ row, no, dipilih, onPilih, onPenggunaan, saving, onEdit, onHapus, onBatal }) {
  const [detail, setDetail] = useState(false);
  const kur = row.jenis_kredit === "KUR";
  const ikat = Boolean(row.jenis_pengikatan);
  return (
    <li className={`overflow-hidden rounded-2xl border bg-white shadow-sm ${dipilih ? "border-teal-600 ring-2 ring-teal-100" : "border-zinc-200"}`}>
      <label className="flex cursor-pointer items-start gap-3 p-4 pb-2">
        <input
          type="checkbox"
          checked={dipilih}
          onChange={onPilih}
          aria-label={`Pilih ${row.nama_debitur}`}
          className="mt-0.5 h-5 w-5 shrink-0 accent-teal-700"
        />
        <span className="min-w-0 flex-1">
          <span className="flex items-start justify-between gap-2">
            <span className="min-w-0 break-words text-base font-bold text-zinc-900">
              <span className="mr-1 text-sm font-normal text-zinc-400">{no}.</span>
              {row.nama_debitur || "-"}
            </span>
            {row.sumber === "MANUAL" ? (
              <span className="shrink-0 rounded-md bg-sky-100 px-1.5 py-0.5 text-[11px] font-bold text-sky-800">Input sendiri</span>
            ) : row.isian_manual ? (
              <span className="shrink-0 rounded-md bg-amber-100 px-1.5 py-0.5 text-[11px] font-bold text-amber-800">Diisi manual</span>
            ) : null}
          </span>
          <span className="mt-0.5 block break-all text-xs tabular-nums text-zinc-500">
            {row.rekening_kredit || "-"} · CIF {row.cif || "-"}
          </span>
          <span className="mt-1.5 flex flex-wrap gap-1.5 text-xs">
            <span className="rounded-md bg-zinc-100 px-1.5 py-0.5 font-bold text-zinc-800">{rupiah(row.limit_kredit)}</span>
            <span className="rounded-md bg-zinc-100 px-1.5 py-0.5 text-zinc-700">{row.jenis_kredit || "-"}</span>
            <span className="rounded-md bg-zinc-100 px-1.5 py-0.5 text-zinc-700">{row.tenor ? `${row.tenor} bln` : "-"}</span>
            {row.dimigrasi_at ? <TandaMigrasi row={row} /> : null}
          </span>
          {row.nama_mks ? <span className="mt-1 block truncate text-xs text-zinc-500">MKS {row.nama_mks}</span> : null}
        </span>
      </label>

      <div className="space-y-2 px-4">
        <div className="rounded-xl bg-zinc-50 px-3 py-2 text-xs">
          <p className="mb-1 text-[11px] font-semibold text-zinc-500">Agunan utama</p>
          <AgunanCell row={row} peran="UTAMA" />
        </div>
        <div className="rounded-xl bg-zinc-50 px-3 py-2 text-xs">
          <p className="mb-1 text-[11px] font-semibold text-zinc-500">Agunan moral</p>
          <AgunanCell row={row} peran="MORAL" />
        </div>
      </div>

      {detail ? (
        <div className="mx-4 mt-2 divide-y divide-zinc-100 rounded-xl border border-zinc-100 px-3">
          <Baris label="Nomor PK"><span className="tabular-nums">{row.nomor_pk || "-"}</span></Baris>
          <Baris label="Tgl PK / aplikasi">
            {tanggal(row.tanggal_pk)} / {tanggal(row.tanggal_aplikasi)}
          </Baris>
          <Baris label="No. aplikasi"><span className="tabular-nums">{row.nomor_aplikasi || "-"}</span></Baris>
          {kur ? (
            <Baris label="Penjaminan">
              {row.asuradur_penjaminan || "-"}
              {row.nomor_polis_penjaminan ? <span className="block tabular-nums">{row.nomor_polis_penjaminan}</span> : null}
            </Baris>
          ) : null}
          {ikat ? (
            <>
              <Baris label="Pengikatan">{row.jenis_pengikatan}</Baris>
              <Baris label="Notaris">{row.notaris || "-"}</Baris>
              <Baris label="No. CN"><span className="tabular-nums">{row.nomor_covernote || "-"}</span></Baris>
              {String(row.jenis_pengikatan).includes("APHT") ? (
                <Baris label="Nomor APHT"><span className="tabular-nums">{row.nomor_apht || "-"}</span></Baris>
              ) : null}
            </>
          ) : null}
        </div>
      ) : null}
      <button
        type="button"
        onClick={() => setDetail((v) => !v)}
        aria-expanded={detail}
        className="mx-4 inline-flex h-10 items-center gap-1 text-xs font-semibold text-teal-700"
      >
        {detail ? "Sembunyikan detail PK" : `Detail PK${row.nomor_pk ? ` · ${row.nomor_pk}` : ""}`}
        <ChevronDown size={14} className={detail ? "rotate-180" : ""} />
      </button>

      <div className="flex items-center gap-2 border-t border-zinc-100 p-3">
        <label className="min-w-0 flex-1">
          <span className="sr-only">Jenis penggunaan</span>
          <select
            value={row.jenis_penggunaan || ""}
            disabled={saving}
            onChange={(e) => onPenggunaan(e.target.value)}
            aria-label={`Jenis penggunaan ${row.nama_debitur}`}
            className={`h-11 w-full rounded-xl border bg-white px-3 text-sm outline-none focus:border-teal-600 disabled:opacity-60 ${
              row.jenis_penggunaan ? "border-zinc-300" : "border-amber-300 text-amber-800"
            }`}
          >
            <option value="">Pilih jenis penggunaan</option>
            {PENGGUNAAN.map((o) => (
              <option key={o} value={o}>
                Penggunaan: {o}
              </option>
            ))}
          </select>
        </label>
        {!row.dimigrasi_at ? (
          <button
            type="button"
            onClick={onEdit}
            aria-label={`Ubah ${row.nama_debitur}`}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50"
          >
            <Pencil size={16} />
          </button>
        ) : null}
        {row.dimigrasi_at ? (
          <button type="button" onClick={onBatal} className={`${btnGhost} !h-11 shrink-0 !px-3`}>
            <Undo2 size={15} />
            Batalkan
          </button>
        ) : (
          <button
            type="button"
            onClick={onHapus}
            aria-label={`Hapus ${row.nama_debitur}`}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-zinc-200 bg-white text-zinc-600 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
          >
            <Trash2 size={16} />
          </button>
        )}
      </div>
    </li>
  );
}

function urutTanggalPk(a, b) {
  const x = a.tanggal_pk || "9999";
  const y = b.tanggal_pk || "9999";
  return x.localeCompare(y) || String(a.nama_debitur || "").localeCompare(String(b.nama_debitur || ""));
}

export default function PreviewMigrasiPage() {
  const { activeUnit } = useUnit();
  const unitKey = unitCandidates(activeUnit)[0] || "";
  const [toastNode, toast] = useToast();

  const [unit, setUnit] = useState(null);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [savingId, setSavingId] = useState(null);
  const [hapus, setHapus] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [pilih, setPilih] = useState(() => new Set());
  const [manual, setManual] = useState(null); // { row } atau { row: null }
  const [dokumen, setDokumen] = useState(false);
  const [tab, setTab] = useState("BELUM"); // BELUM | SUDAH dimigrasi
  const [prosesMigrasi, setProsesMigrasi] = useState(null); // baris yang diproses
  const [batal, setBatal] = useState(null);
  const [pengawas, setPengawas] = useState(null);
  const [mbcm, setMbcm] = useState(null);

  const load = useCallback(async (u) => {
    if (!u) return;
    setLoading(true);
    const { data, error: err } = await supabase
      .from("preview_migrasi")
      .select("*")
      .eq("unit_id", u.id)
      .order("tanggal_pk", { ascending: false, nullsFirst: true })
      .order("dikirim_at", { ascending: false });
    if (err) setError(friendlyError(err, "Data Preview Migrasi gagal dimuat."));
    else {
      setError("");
      setRows(data || []);
      setPilih((cur) => new Set([...cur].filter((id) => (data || []).some((r) => r.id === id))));
    }
    setLoading(false);
  }, []);

  const loadPejabat = useCallback(async (u) => {
    const [pRes, mRes] = await Promise.all([
      supabase
        .from("pegawai")
        .select("nama, nip, jabatan")
        .eq("unit_id", u.id)
        .eq("jenis_pegawai", "PENGAWAS")
        .eq("aktif", true)
        .order("nama")
        .limit(1),
      supabase
        .from("josjis_pegawai_pengawas")
        .select("nama, nip, jabatan, status")
        .ilike("jabatan", "%MBCM%")
        .eq("status", "Aktif")
        .order("updated_at", { ascending: false })
        .limit(1),
    ]);
    const p = pRes.data?.[0];
    const m = mRes.data?.[0];
    setPengawas(p ? { nama: titleName(p.nama), nip: p.nip || "", jabatan: p.jabatan || "" } : null);
    setMbcm(m ? { nama: m.nama, nip: m.nip || "", jabatan: m.jabatan || "MBCM" } : null);
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const u = await resolveUnit(activeUnit);
        if (!alive) return;
        setUnit(u);
        setPilih(new Set());
        if (!u) {
          setError("Unit kerja belum ditentukan.");
          setLoading(false);
          return;
        }
        await Promise.all([load(u), loadPejabat(u)]);
      } catch (err) {
        if (alive) {
          setError(friendlyError(err, "Data unit gagal dimuat."));
          setLoading(false);
        }
      }
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unitKey, load, loadPejabat]);

  // kiriman dari Agunan Aktif (migrasi ulang): buka formulir tambah yang sudah terisi
  useEffect(() => {
    if (!unit) return;
    const kiriman = ambilKiriman(KIRIM_PREVIEW);
    if (kiriman) setManual({ row: { ...kiriman, sumber: "MANUAL", dari_agunan_aktif: true } });
  }, [unit]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const isi = rows.filter((r) => Boolean(r.dimigrasi_at) === (tab === "SUDAH"));
    if (!q) return isi;
    return isi.filter((r) =>
      [r.nama_debitur, r.nama_mks, r.rekening_kredit, r.cif, r.nomor_pk, r.nomor_aplikasi, r.agunan_utama, r.agunan_moral, r.notaris]
        .some((v) => String(v || "").toLowerCase().includes(q)),
    );
  }, [rows, search, tab]);

  const jumlahSudah = rows.filter((r) => r.dimigrasi_at).length;
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const curPage = Math.min(page, totalPages);
  const visible = filtered.slice((curPage - 1) * PAGE_SIZE, curPage * PAGE_SIZE);
  const semuaTerpilih = filtered.length > 0 && filtered.every((r) => pilih.has(r.id));
  const terpilih = useMemo(() => rows.filter((r) => pilih.has(r.id)).sort(urutTanggalPk), [rows, pilih]);

  function togglePilih(id) {
    setPilih((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function togglePilihSemua() {
    setPilih((cur) => {
      const next = new Set(cur);
      if (semuaTerpilih) filtered.forEach((r) => next.delete(r.id));
      else filtered.forEach((r) => next.add(r.id));
      return next;
    });
  }

  async function ubahPenggunaan(row, value) {
    const nilai = value || null;
    setSavingId(row.id);
    const { error: err } = await supabase
      .from("preview_migrasi")
      .update({ jenis_penggunaan: nilai, updated_at: new Date().toISOString() })
      .eq("id", row.id);
    setSavingId(null);
    if (err) {
      toast(friendlyError(err, "Jenis penggunaan gagal disimpan."), "error");
      return;
    }
    setRows((cur) => cur.map((r) => (r.id === row.id ? { ...r, jenis_penggunaan: nilai } : r)));
  }

  async function simpanManual(data) {
    const editId = manual?.row?.id;
    // data dari PK: hanya kolom yang diubah, disimpan juga sebagai isian manual
    if (manual?.row?.sumber === "PK") {
      const beda = data.beda || {};
      if (!Object.keys(beda).length) {
        toast("Tidak ada isian yang berubah.");
        setManual(null);
        return;
      }
      const isian = { ...(manual.row.isian_manual || {}), ...beda };
      const { data: saved, error: err } = await supabase
        .from("preview_migrasi")
        .update({ ...beda, isian_manual: isian, updated_at: new Date().toISOString() })
        .eq("id", editId)
        .select("*")
        .single();
      if (err) throw new Error(friendlyError(err, "Data gagal disimpan."));
      setRows((cur) => cur.map((r) => (r.id === editId ? saved : r)));
      toast(`Isian manual ${saved.nama_debitur || "debitur"} disimpan.`);
      setManual(null);
      return;
    }
    const q = editId
      ? supabase.from("preview_migrasi").update(data).eq("id", editId).select("*").single()
      : supabase.from("preview_migrasi").insert(data).select("*").single();
    const { data: saved, error: err } = await q;
    if (err) throw new Error(friendlyError(err, "Data gagal disimpan."));
    const nama = saved.nama_debitur || "tanpa nama";
    // data manual yang dipindah ke unit lain keluar dari daftar unit ini
    if (saved.unit_id && unit?.id && saved.unit_id !== unit.id) {
      setRows((cur) => cur.filter((r) => r.id !== saved.id));
      const tujuan = daftarUnit().find((u) => u.id === saved.unit_id);
      toast(`Data ${nama} ${editId ? "dipindah" : "disimpan"} ke unit ${tujuan?.label || "lain"}.`);
      setManual(null);
      return;
    }
    setRows((cur) => (editId ? cur.map((r) => (r.id === editId ? saved : r)) : [saved, ...cur]));
    toast(editId ? `Data ${nama} diperbarui.` : `Data ${nama} ditambahkan.`);
    setManual(null);
  }

  /** Buang isian manual, ambil lagi dari Data PK. */
  async function kembalikanPk(row) {
    const { error: err } = await supabase
      .from("preview_migrasi")
      .update({ isian_manual: null, updated_at: new Date().toISOString() })
      .eq("id", row.id);
    if (err) throw new Error(friendlyError(err, "Isian manual gagal dibuang."));
    const { error: err2 } = await supabase.rpc("kirim_pk_ke_preview_migrasi", { p_pk_id: row.pk_id });
    if (err2) throw new Error(friendlyError(err2, "Data PK gagal dimuat ulang."));
    const { data: saved } = await supabase.from("preview_migrasi").select("*").eq("id", row.id).single();
    if (saved) setRows((cur) => cur.map((r) => (r.id === row.id ? saved : r)));
    toast(`${row.nama_debitur} kembali memakai data PK.`);
    setManual(null);
  }

  async function konfirmasiHapus() {
    if (!hapus) return;
    setDeleting(true);
    const { error: err } = await supabase.from("preview_migrasi").delete().eq("id", hapus.id);
    setDeleting(false);
    if (err) {
      toast(friendlyError(err, "Data gagal dihapus."), "error");
      return;
    }
    setRows((cur) => cur.filter((r) => r.id !== hapus.id));
    setPilih((cur) => {
      const next = new Set(cur);
      next.delete(hapus.id);
      return next;
    });
    toast(`Data ${hapus.nama_debitur} dihapus dari Preview Migrasi.`);
    setHapus(null);
  }

  function gantiTab(nilai) {
    setTab(nilai);
    setPage(1);
    setPilih(new Set());
  }

  async function konfirmasiBatal() {
    setDeleting(true);
    const { error: err } = await supabase.rpc("batalkan_migrasi", { p_preview: batal.id });
    setDeleting(false);
    if (err) toast(err.message || "Migrasi gagal dibatalkan.", "error");
    else {
      toast(`Migrasi ${batal.nama_debitur} dibatalkan.`);
      await load(unit);
    }
    setBatal(null);
  }

  return (
    <div className="mx-auto w-full max-w-[1500px] space-y-3 pb-24">
      <header className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-bold tracking-tight text-zinc-900 sm:text-2xl">Preview Migrasi</h1>
          <p className="truncate text-sm text-zinc-500">Cek data PK sebelum dimigrasi, lalu buat dokumen migrasinya</p>
        </div>
        <button
          type="button"
          onClick={() => load(unit)}
          disabled={loading || !unit}
          aria-label="Muat ulang"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-zinc-200 bg-white text-zinc-600 shadow-sm hover:bg-zinc-50 disabled:opacity-50"
        >
          <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
        </button>
        <button
          type="button"
          onClick={() => setManual({ row: null })}
          disabled={!unit}
          className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl bg-teal-700 px-4 text-sm font-semibold text-white shadow-sm hover:bg-teal-800 disabled:opacity-50"
        >
          <Plus size={16} />
          <span className="hidden sm:inline">Tambah manual</span>
          <span className="sm:hidden">Tambah</span>
        </button>
      </header>

      <div role="group" aria-label="Status migrasi" className="grid grid-cols-2 gap-1 rounded-xl border border-zinc-200 bg-white p-1 shadow-sm sm:inline-grid">
        {[
          ["BELUM", "Belum dimigrasi", rows.length - jumlahSudah],
          ["SUDAH", "Sudah dimigrasi", jumlahSudah],
        ].map(([id, label, jumlah]) => (
          <button
            key={id}
            type="button"
            aria-pressed={tab === id}
            onClick={() => gantiTab(id)}
            className={`h-11 rounded-lg px-4 text-sm font-semibold sm:h-10 ${tab === id ? "bg-zinc-900 text-white" : "text-zinc-600 hover:bg-zinc-50"}`}
          >
            {label} ({jumlah})
          </button>
        ))}
      </div>

      <div className="sticky top-0 z-20 -mx-1 bg-[#eef3f0]/90 px-1 py-2 backdrop-blur">
      <div className="relative">
        <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400" />
        <input
          type="search"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          placeholder="Cari nama, MKS, rekening, CIF, nomor PK, agunan"
          aria-label="Cari data migrasi"
          className="h-12 w-full rounded-xl border border-zinc-200 bg-white pl-10 pr-3 text-base shadow-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100 sm:text-sm"
        />
      </div>
      </div>

      {error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700">{error}</div>
      ) : null}

      <div className="overflow-hidden md:rounded-xl md:border md:border-zinc-200 md:bg-white">
        {loading && rows.length === 0 ? (
          <div className="space-y-2 p-4">
            {[1, 2, 3, 4].map((n) => (
              <Skeleton key={n} className="h-12" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-4">
            <EmptyState
              title={search ? "Tidak ada data yang cocok" : tab === "SUDAH" ? "Belum ada yang dimigrasi" : "Belum ada data"}
              text={search ? "Coba kata kunci lain." : tab === "SUDAH" ? "Data yang sudah diproses akan pindah ke sini." : "Kirim data dari halaman Data PK, atau tambahkan data manual."}
            />
          </div>
        ) : (
          <>
          <div className="mb-2 flex items-center justify-between rounded-xl border border-zinc-200 bg-white px-4 py-2 md:hidden">
            <label className="flex items-center gap-2 text-xs font-semibold text-zinc-600">
              <input type="checkbox" checked={semuaTerpilih} onChange={togglePilihSemua} className="h-5 w-5 accent-teal-700" />
              Pilih semua ({filtered.length})
            </label>
            <span className="text-[11px] text-zinc-400">Hal. {curPage}/{totalPages}</span>
          </div>
          <ul className="space-y-3 md:hidden">
            {visible.map((row, i) => (
              <KartuMobile
                key={row.id}
                row={row}
                no={(curPage - 1) * PAGE_SIZE + i + 1}
                dipilih={pilih.has(row.id)}
                onPilih={() => togglePilih(row.id)}
                onPenggunaan={(v) => ubahPenggunaan(row, v)}
                saving={savingId === row.id}
                onEdit={() => setManual({ row })}
                onHapus={() => setHapus(row)}
                onBatal={() => setBatal(row)}
              />
            ))}
          </ul>
          <div className="relative hidden overflow-x-auto md:block">
            <table className="min-w-max text-left text-xs">
              <thead className="bg-zinc-50 font-semibold text-zinc-500">
                <tr className="border-b border-zinc-200">
                  <th className="px-3 py-2.5">
                    <input
                      type="checkbox"
                      checked={semuaTerpilih}
                      onChange={togglePilihSemua}
                      aria-label="Pilih semua data"
                      className="h-4 w-4 accent-emerald-700"
                    />
                  </th>
                  <th className="px-3 py-2.5">No</th>
                  {COLUMNS.map((c) => (
                    <th key={c.key} className="whitespace-nowrap px-3 py-2.5">
                      {c.label}
                    </th>
                  ))}
                  <th className="px-3 py-2.5">
                    <span className="sr-only">Aksi</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 text-zinc-700">
                {visible.map((row, i) => (
                  <tr key={row.id} className={`align-top ${pilih.has(row.id) ? "bg-emerald-50/60" : "hover:bg-zinc-50"}`}>
                    <td className="px-3 py-2.5">
                      <input
                        type="checkbox"
                        checked={pilih.has(row.id)}
                        onChange={() => togglePilih(row.id)}
                        aria-label={`Pilih ${row.nama_debitur}`}
                        className="h-4 w-4 accent-emerald-700"
                      />
                    </td>
                    <td className="px-3 py-2.5 text-zinc-400">
                      {(curPage - 1) * PAGE_SIZE + i + 1}
                      {row.sumber === "MANUAL" ? (
                        <span className="mt-1 block rounded bg-sky-100 px-1 text-[10px] font-semibold text-sky-800">Input sendiri</span>
                      ) : row.isian_manual ? (
                        <span className="mt-1 block rounded bg-amber-100 px-1 text-[10px] font-semibold text-amber-800">Diisi manual</span>
                      ) : null}
                      {row.dimigrasi_at ? <div className="mt-1"><TandaMigrasi row={row} /></div> : null}
                    </td>
                    {COLUMNS.map((c) => (
                      <td
                        key={c.key}
                        className={`px-3 py-2.5 ${c.mono ? "font-mono" : ""} ${c.strong ? "font-semibold text-zinc-900" : ""} ${
                          c.agunan ? "min-w-[16rem] max-w-[22rem] whitespace-normal" : "whitespace-nowrap"
                        }`}
                      >
                        {c.select ? (
                          <select
                            value={row.jenis_penggunaan || ""}
                            disabled={savingId === row.id}
                            onChange={(e) => ubahPenggunaan(row, e.target.value)}
                            aria-label={`Jenis penggunaan ${row.nama_debitur}`}
                            className="h-8 rounded-md border border-zinc-300 bg-white px-2 text-xs outline-none focus:border-emerald-600 disabled:opacity-60"
                          >
                            <option value="">Pilih...</option>
                            {PENGGUNAAN.map((o) => (
                              <option key={o} value={o}>
                                {o}
                              </option>
                            ))}
                          </select>
                        ) : c.agunan ? (
                          <AgunanCell row={row} peran={c.key} />
                        ) : (
                          tampil(c, row)
                        )}
                      </td>
                    ))}
                    <td className="px-3 py-2.5">
                      <div className="flex justify-end gap-1.5">
                        {!row.dimigrasi_at ? (
                          <button
                            type="button"
                            onClick={() => setManual({ row })}
                            aria-label={`Ubah ${row.nama_debitur}`}
                            title={row.sumber === "PK" ? "Isi data manual" : "Ubah data manual"}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-500 transition hover:bg-zinc-50 hover:text-zinc-800"
                          >
                            <Pencil size={15} />
                          </button>
                        ) : null}
                        {row.dimigrasi_at ? (
                          <button type="button" onClick={() => setBatal(row)} className={`${btnGhost} !h-8 !px-2.5 !text-xs`}>
                            <Undo2 size={14} />
                            Batalkan migrasi
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setHapus(row)}
                            aria-label={`Hapus ${row.nama_debitur}`}
                            title="Hapus dari Preview Migrasi"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-500 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 size={15} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}

        {filtered.length > 0 ? (
          <div className="mt-3 flex flex-col gap-2 rounded-xl border border-zinc-200 bg-white px-4 py-3 sm:flex-row sm:items-center sm:justify-between md:mt-0 md:rounded-none md:border-0 md:border-t">
            <p className="text-center text-xs text-zinc-500 sm:text-left">{filtered.length.toLocaleString("id-ID")} data</p>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => setPage(Math.max(1, curPage - 1))} disabled={curPage <= 1} className={`${btnGhost} !h-10 flex-1 !px-3 sm:!h-9 sm:flex-none`}>
                Sebelumnya
              </button>
              <span className="shrink-0 text-xs font-semibold text-zinc-600">
                {curPage} / {totalPages}
              </span>
              <button
                type="button"
                onClick={() => setPage(Math.min(totalPages, curPage + 1))}
                disabled={curPage >= totalPages}
                className={`${btnGhost} !h-10 flex-1 !px-3 sm:!h-9 sm:flex-none`}
              >
                Berikutnya
              </button>
            </div>
          </div>
        ) : null}
      </div>

      {pilih.size > 0 ? (
        <div className="fixed inset-x-0 bottom-0 z-[120] border-t border-zinc-200 bg-white/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 shadow-[0_-4px_16px_rgba(0,0,0,0.06)] backdrop-blur sm:bottom-4 sm:left-auto sm:right-4 sm:rounded-xl sm:border">
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <p className="min-w-0 flex-1 text-sm font-semibold text-zinc-800 sm:flex-none">{pilih.size} dicentang</p>
            <button type="button" onClick={() => setPilih(new Set())} className={`${btnGhost} !px-3`}>
              <X size={15} />
              Batal
            </button>
            <div className={`grid w-full gap-2 sm:flex sm:w-auto ${tab === "BELUM" ? "grid-cols-2" : ""}`}>
              <button type="button" onClick={() => setDokumen(true)} className={`${tab === "BELUM" ? btnGhost : btnPrimary} !px-3`}>
                <FileStack size={15} />
                Buat dokumen
              </button>
              {tab === "BELUM" ? (
                <button type="button" onClick={() => setProsesMigrasi(terpilih)} className={`${btnPrimary} !px-3`}>
                  Proses migrasi
                  <ArrowRight size={15} />
                </button>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      {dokumen && unit ? (
        <DokumenModal rows={terpilih} unit={unit} pengawas={pengawas} mbcm={mbcm} onClose={() => setDokumen(false)} toast={toast} />
      ) : null}

      {prosesMigrasi ? (
        <ProsesMigrasiModal rows={prosesMigrasi} unit={unit} onClose={() => setProsesMigrasi(null)} onSelesai={() => load(unit)} />
      ) : null}

      {batal ? (
        <ConfirmDialog
          title="Batalkan migrasi"
          text={`Data ${batal.nama_debitur} dikeluarkan dari Siatomic ${JENIS_MIGRASI[batal.jenis_migrasi]} dan Migrasi Legal, lalu kembali ke Belum dimigrasi. Nomor notasi, folder, dan raknya ikut hilang.`}
          confirmLabel="Batalkan migrasi"
          busy={deleting}
          onCancel={() => !deleting && setBatal(null)}
          onConfirm={konfirmasiBatal}
        />
      ) : null}

      {manual && unit ? (
        <ManualForm row={manual.row} unit={unit} onClose={() => setManual(null)} onSave={simpanManual} onKembalikan={kembalikanPk} />
      ) : null}

      {hapus ? (
        <ConfirmDialog
          title="Hapus dari Preview Migrasi"
          text={`Data ${hapus.nama_debitur} akan dihapus dari Preview Data Migrasi.${
            hapus.sumber === "MANUAL" ? " Data manual ini hilang permanen." : " Data PK aslinya tidak ikut terhapus dan bisa dikirim lagi dari Data PK."
          }`}
          confirmLabel="Hapus"
          busy={deleting}
          onCancel={() => !deleting && setHapus(null)}
          onConfirm={konfirmasiHapus}
        />
      ) : null}

      {toastNode}
    </div>
  );
}
