"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, GitMerge, Lock, LockOpen, Trash2, X } from "lucide-react";
import { Badge, Skeleton, btnGhost } from "./ui";
import {
  bukaDetail,
  fetchAsuradur,
  fetchMasterDokumen,
  fetchNotaris,
  fetchPkDetail,
  intipDetail,
  lupakanDetail,
  friendlyError,
  hapusPk,
  kunciPk,
  rupiah,
  tanggal,
  bayarOlehSistem,
  setBayarSistem,
  statusBayarSetelahGantiJenis,
} from "./pkData";
import HapusPkDialog from "./HapusPkDialog";
import KirimPreview from "./KirimPreview";
import SectionDebitur from "./SectionDebitur";
import SectionPinjaman from "./SectionPinjaman";
import SectionPasangan from "./SectionPasangan";
import SectionPihakKetiga from "./SectionPihakKetiga";
import SectionAgunan from "./SectionAgunan";
import SectionPengikatan from "./SectionPengikatan";
import SectionAsuransi from "./SectionAsuransi";
import SectionPembayaran from "./SectionPembayaran";
import SectionMigrasi from "./SectionMigrasi";
import SectionDokumen from "./SectionDokumen";
import SectionBlokir from "./SectionBlokir";
import SinkronRaportmu from "./SinkronRaportmu";
import { sinkronPremiKalkulator } from "./premiKalkulator";
import { useKembali } from "@/lib/kembali";

const DONE = new Set(["ADA", "DIVERIFIKASI"]);

/**
 * Panel detail PK. Setiap tab adalah satu komponen section dan hanya
 * tab yang aktif yang dirender, jadi panel tetap ringan.
 */
export default function PkDetail({ pkId, initial, isAdmin, mksOptions, onClose, onListChange, onDeleted, onKirim, kirimId, preview, toast }) {
  // sudah disiapkan saat daftar tampil: langsung penuh, dan bisa diubah bila masih segar
  const [siap] = useState(() => intipDetail(pkId));
  const [data, setData] = useState(() => (siap ? { ...siap.data, full: siap.segar } : { pk: initial || null }));
  const [refs, setRefs] = useState({ notaris: [], master: [], asuradur: [] });
  const [loading, setLoading] = useState(!siap);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("debitur");
  useKembali(onClose);
  const tabNavRef = useRef(null);

  // tab aktif selalu terlihat di bar tab yang bisa digeser (penting di HP)
  useEffect(() => {
    const el = tabNavRef.current?.querySelector('[aria-selected="true"]');
    if (el && el.scrollIntoView) el.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
  }, [tab]);
  const [hapus, setHapus] = useState(false);
  const [sinkron, setSinkron] = useState(false);
  const [busy, setBusy] = useState(false);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      alive.current = false;
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  // isinya bisa berubah selama dibuka, jadi salinannya tidak dipakai lagi setelah ditutup
  useEffect(() => () => lupakanDetail(pkId), [pkId]);

  const load = useCallback(async () => {
    const disiapkan = intipDetail(pkId);
    if (!disiapkan) setLoading(true);
    setError("");
    try {
      const detail = disiapkan?.segar ? disiapkan.data : await bukaDetail(pkId);
      // pilihan notaris dan lainnya ikut terbawa bersama detail, jadi ini tidak menambah permintaan
      const [notaris, master, asuradur] = await Promise.all([fetchNotaris(), fetchMasterDokumen(), fetchAsuradur()]);
      if (!alive.current) return;
      setData({ ...detail, full: true });
      setRefs({ notaris, master, asuradur });
    } catch (err) {
      if (alive.current) setError(friendlyError(err, "Detail PK gagal dimuat."));
    } finally {
      if (alive.current) setLoading(false);
    }
  }, [pkId]);

  useEffect(() => {
    load();
  }, [load]);

  // muat ulang hanya bagian yang berubah
  const reload = useCallback(
    async (parts) => {
      const next = await fetchPkDetail(pkId, parts);
      if (alive.current) setData((cur) => ({ ...cur, ...next }));
    },
    [pkId],
  );

  const jenisKreditRef = useRef(null);
  useEffect(() => {
    if (data.full) jenisKreditRef.current = data.pk?.jenis_pengajuan_kredit ?? null;
  }, [data.full, data.pk?.jenis_pengajuan_kredit]);

  const onPkChange = useCallback(
    (row) => {
      const status = statusBayarSetelahGantiJenis(jenisKreditRef.current, row.jenis_pengajuan_kredit);
      jenisKreditRef.current = row.jenis_pengajuan_kredit;
      setData((cur) => ({ ...cur, pk: row }));
      onListChange?.(row);
      // jenis kredit berpindah KUM <-> KUR: status bayar asuransi jiwa dan kebakaran ikut
      if (status) {
        setBayarSistem(pkId, status)
          .then((berubah) => berubah && reload(["asuransi"]))
          .catch((err) => toast(friendlyError(err, "Status bayar asuransi gagal disesuaikan."), "error"));
      }
    },
    [onListChange, pkId, reload, toast],
  );

  const pk = data.pk;
  // Admin selalu bisa mengubah. MKS hanya selama data belum dikunci.
  const dikunci = pk?.dikunci === true;
  const canEdit = Boolean(isAdmin) || !dikunci;
  const related = data.related || [];
  const agunan = data.agunan || [];
  const asuransi = data.asuransi || [];
  const dokumen = data.dokumen || [];

  const docDone = useMemo(() => {
    const byDoc = new Map(dokumen.map((d) => [d.document_id, d.status]));
    return refs.master.filter((m) => DONE.has(byDoc.get(m.id))).length;
  }, [dokumen, refs.master]);

  // data pasangan hanya relevan bila debitur menikah
  const menikah = /menikah/i.test(pk?.status_debitur || "");
  // pengikatan hanya ada bila ada agunan Utama dengan SKMHT atau APHT
  const adaPengikatan = agunan.some(
    (a) => a.peran_agunan === "UTAMA" && (a.status_pengikatan === "SKMHT" || a.status_pengikatan === "APHT"),
  );

  const tabs = [
    { key: "debitur", label: "Debitur" },
    { key: "pinjaman", label: "Pinjaman" },
    ...(menikah ? [{ key: "pasangan", label: "Pasangan" }] : []),
    { key: "pihak", label: "Pihak ketiga", count: loading ? null : related.length },
    { key: "agunan", label: "Agunan", count: loading ? null : agunan.length },
    { key: "pengikatan", label: "Pengikatan", count: loading ? null : adaPengikatan ? agunan.filter((a) => a.peran_agunan === "UTAMA" && (a.status_pengikatan === "SKMHT" || a.status_pengikatan === "APHT")).length : 0 },
    { key: "asuransi", label: "Asuransi" },
    { key: "pembayaran", label: "Pembayaran" },
    { key: "migrasi", label: "Migrasi" },
    { key: "dokumen", label: "Dokumen", count: loading || !refs.master.length ? null : `${docDone}/${refs.master.length}` },
    { key: "blokir", label: "Blokir & Cleansing" },
  ];

  // tab pasangan hilang bila status debitur bukan menikah
  useEffect(() => {
    if (tab === "pasangan" && !menikah) setTab("debitur");
  }, [tab, menikah]);

  // formulir baru boleh diedit setelah data lengkap termuat, supaya data
  // yang belum sampai tidak tersimpan sebagai kosong
  const editable = canEdit && data.full === true;

  // premi asuransi jiwa menurut kalkulator ikut diperbarui begitu tanggal lahir, tanggal PK,
  // jangka waktu, limit, atau pilihan asuransi jiwa berubah (tanpa perlu membuka kartu asuransi)
  const kunciPremi = pk
    ? [
        pk.tanggal_lahir,
        pk.tanggal_pk,
        pk.jangka_waktu,
        pk.limit_kredit,
        ...asuransi
          .filter((r) => r.jenis_asuransi === "MAGI" || r.jenis_asuransi === "AFMS")
          .map((r) => `${r.id}:${r.jenis_asuransi}:${r.jenis_kredit_kalkulator || ""}:${r.premi_kalkulator ?? ""}`),
      ].join("|")
    : "";
  useEffect(() => {
    if (!editable || !pk) return;
    let batal = false;
    sinkronPremiKalkulator(pk, asuransi)
      .then((berubah) => {
        if (berubah && !batal) reload(["asuransi"]);
      })
      .catch(() => {});
    return () => {
      batal = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kunciPremi, editable]);

  // KUM: asuransi jiwa dan kebakaran yang belum berstatus "Sudah" (mis. data lama) disamakan
  const perluBayarSistem = asuransi.some((r) => bayarOlehSistem(pk, r.jenis_asuransi) && r.payment_status !== "SUDAH");
  useEffect(() => {
    if (!editable || !perluBayarSistem) return;
    setBayarSistem(pkId, "SUDAH")
      .then((berubah) => berubah && reload(["asuransi"]))
      .catch(() => {});
  }, [editable, perluBayarSistem, pkId, reload]);

  const common = { canEdit: editable, toast, reload };
  const refsAll = { ...refs, mks: mksOptions, isAdmin: Boolean(isAdmin) };

  async function toggleKunci() {
    if (!pk) return;
    setBusy(true);
    try {
      await kunciPk(pk.id, !dikunci);
      onPkChange({ ...pk, dikunci: !dikunci });
      toast(!dikunci ? "Data dikunci. Hanya Admin yang bisa mengubahnya." : "Kunci data dibuka.");
    } catch (err) {
      toast(friendlyError(err, "Kunci data gagal diubah."), "error");
    } finally {
      setBusy(false);
    }
  }

  async function konfirmasiHapus() {
    setBusy(true);
    try {
      const catatan = await hapusPk(pk.id);
      toast(`PK ${pk.nama_debitur} dihapus.${catatan}`);
      onDeleted?.(pk);
      onClose();
    } catch (err) {
      toast(friendlyError(err, "PK gagal dihapus."), "error");
      setBusy(false);
      setHapus(false);
    }
  }

  function body() {
    if (!pk) return <Skeleton className="h-64" />;
    const needsData = !["debitur", "pinjaman", "pasangan", "blokir"].includes(tab);
    if (loading && needsData) {
      return (
        <div className="space-y-3">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
      );
    }
    switch (tab) {
      case "debitur":
        return <SectionDebitur pk={pk} refs={refsAll} {...common} onPkChange={onPkChange} />;
      case "pinjaman":
        return <SectionPinjaman pk={pk} refs={refsAll} {...common} onPkChange={onPkChange} />;
      case "pasangan":
        return <SectionPasangan pk={pk} {...common} onPkChange={onPkChange} />;
      case "pihak":
        return <SectionPihakKetiga pk={pk} rows={related} {...common} />;
      case "agunan":
        return <SectionAgunan pk={pk} rows={agunan} related={related} {...common} onPkChange={onPkChange} />;
      case "pengikatan":
        return <SectionPengikatan pk={pk} rows={agunan} refs={refsAll} {...common} />;
      case "asuransi":
        return <SectionAsuransi pk={pk} rows={asuransi} agunan={agunan} refs={refsAll} {...common} />;
      case "pembayaran":
        return <SectionPembayaran pk={pk} rows={asuransi} agunan={agunan} refs={refsAll} {...common} />;
      case "migrasi":
        return <SectionMigrasi rows={agunan} {...common} />;
      case "dokumen":
        return <SectionDokumen pk={pk} master={refs.master} rows={dokumen} {...common} />;
      case "blokir":
        return <SectionBlokir pk={pk} {...common} onPkChange={onPkChange} />;
      default:
        return null;
    }
  }

  return (
    <div className="fixed inset-x-0 top-0 z-[100] flex justify-end bg-zinc-950/50" style={{ height: "100dvh" }} onMouseDown={onClose}>
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Detail PK"
        onMouseDown={(e) => e.stopPropagation()}
        className="flex h-full w-full flex-col bg-zinc-50 shadow-2xl sm:max-w-4xl"
      >
        <header className="border-b border-zinc-200 bg-white">
          <div className="flex items-start justify-between gap-3 px-4 pt-4 sm:px-6">
            <div className="min-w-0">
              <h2 className="break-words text-base font-bold text-zinc-900 sm:text-lg">
                {pk?.nama_debitur || "Memuat..."}
              </h2>
              <p className="mt-0.5 break-words text-xs text-zinc-500">
                {pk?.nomor_pk || "Nomor PK belum ada"}
              </p>
              <p className="mt-0.5 text-xs text-zinc-500">
                {tanggal(pk?.tanggal_pk)} · {pk?.jenis_pengajuan_kredit || "-"} · {rupiah(pk?.limit_kredit)}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <Badge value={pk?.status_pk} />
                {dikunci ? <Badge value="TERKUNCI" tone="bg-amber-50 text-amber-700" /> : null}
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup detail"
              className="-mr-1 -mt-1 shrink-0 rounded-lg p-2.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
            >
              <X size={22} />
            </button>
          </div>

          {canEdit && pk ? (
            <div className="mt-3 grid grid-cols-2 gap-2 px-4 sm:flex sm:flex-wrap sm:items-center sm:px-6">
              {onKirim ? (
                <KirimPreview pk={pk} status={preview} proses={kirimId === pk.id} onKirim={onKirim} className="col-span-2 h-11 sm:h-9" />
              ) : null}
              <button
                type="button"
                onClick={() => setSinkron(true)}
                disabled={busy || !editable}
                className={`${btnGhost} col-span-2 !h-10 !px-3 !text-xs sm:!h-9`}
              >
                <GitMerge size={14} />
                Sinkronkan dengan RaportMU
              </button>
              {isAdmin ? (
                <>
                  <button type="button" onClick={toggleKunci} disabled={busy} className={`${btnGhost} !h-10 !px-3 !text-xs sm:!h-9`}>
                    {dikunci ? <LockOpen size={14} /> : <Lock size={14} />}
                    {dikunci ? "Buka kunci data" : "Kunci data"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setHapus(true)}
                    disabled={busy}
                    className={`${btnGhost} !h-10 !px-3 !text-xs !text-red-600 hover:!bg-red-50 sm:!h-9`}
                  >
                    <Trash2 size={14} />
                    Hapus PK
                  </button>
                </>
              ) : null}
            </div>
          ) : null}

          <nav
            ref={tabNavRef}
            role="tablist"
            aria-label="Bagian data PK"
            className="mt-3 flex gap-1 overflow-x-auto overscroll-x-contain px-3 [scrollbar-width:none] sm:px-5 [&::-webkit-scrollbar]:hidden"
          >
            {tabs.map((t) => {
              const active = tab === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTab(t.key)}
                  className={`flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-emerald-600 ${
                    active
                      ? "border-emerald-700 text-emerald-800"
                      : "border-transparent text-zinc-500 hover:text-zinc-800"
                  }`}
                >
                  {t.label}
                  {t.count !== undefined && t.count !== null ? (
                    <span className="rounded-full bg-zinc-100 px-1.5 text-[11px] font-bold text-zinc-600">{t.count}</span>
                  ) : null}
                </button>
              );
            })}
          </nav>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6">
          {canEdit && !editable && !error ? (
            <p className="mb-4 rounded-lg bg-white px-3 py-2 text-xs text-zinc-500 ring-1 ring-zinc-200">
              Memuat data lengkap. Tombol Ubah aktif sebentar lagi.
            </p>
          ) : null}

          {!canEdit ? (
            <p className="mb-4 flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900 ring-1 ring-amber-200">
              <Lock size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
              <span>Data ini terkunci. Anda hanya bisa melihatnya. Perubahan hanya dapat dilakukan Admin.</span>
            </p>
          ) : null}

          {error ? (
            <div className="mb-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              <AlertCircle size={17} className="mt-0.5 shrink-0" />
              <div className="min-w-0 flex-1">
                <p>{error}</p>
                <button type="button" onClick={load} className={`${btnGhost} mt-2 !h-8 !px-3 !text-xs`}>
                  Coba lagi
                </button>
              </div>
            </div>
          ) : null}

          {body()}
        </div>
      </aside>

      {sinkron && pk ? (
        <SinkronRaportmu
          pk={pk}
          onClose={() => setSinkron(false)}
          onSelesai={async () => {
            const { pk: baru } = await fetchPkDetail(pk.id, ["pk"]);
            if (baru && alive.current) onPkChange(baru);
          }}
          toast={toast}
        />
      ) : null}

      {hapus && pk ? (
        <HapusPkDialog
          pk={pk}
          busy={busy}
          onCancel={() => !busy && setHapus(false)}
          onConfirm={konfirmasiHapus}
        />
      ) : null}
    </div>
  );
}
