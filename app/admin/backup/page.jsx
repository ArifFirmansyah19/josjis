"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Clock3,
  Database,
  Download,
  FileSpreadsheet,
  FolderArchive,
  Loader2,
  RefreshCw,
  RotateCcw,
  Upload,
} from "lucide-react";
import SandiDialog from "@/components/admin/data/SandiDialog";
import HasilImpor from "@/components/admin/data/HasilImpor";
import { PAKET } from "@/lib/data-paket";
import {
  bukaUnduhan,
  buatBackup,
  daftarBackup,
  eksporData,
  formatUkuran,
  periksaImpor,
  simpanImpor,
  unduhBackup,
  unggahUntukImpor,
} from "@/lib/data-klien";

const TAB = [
  { id: "backup", label: "Backup", icon: Archive },
  { id: "export", label: "Export", icon: Download },
  { id: "restore", label: "Restore", icon: RotateCcw },
];

const LABEL_JENIS = {
  MANUAL: ["Manual", "bg-sky-50 text-sky-800"],
  OTOMATIS: ["Otomatis", "bg-emerald-50 text-emerald-800"],
  PINDAH_CABANG: ["Pindah cabang", "bg-amber-50 text-amber-800"],
};

const waktu = (v) =>
  new Date(v).toLocaleString("id-ID", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

export default function BackupPage() {
  const [tab, setTab] = useState("backup");
  const [daftar, setDaftar] = useState([]);
  const [otomatisAktif, setOtomatisAktif] = useState(null);
  const [memuat, setMemuat] = useState(true);
  const [membuat, setMembuat] = useState(false);
  const [pesan, setPesan] = useState(null);
  const [dialog, setDialog] = useState(null); // { judul, keterangan, tombol, bahaya, aksi }
  const [restoreDari, setRestoreDari] = useState(null);

  const muat = useCallback(async () => {
    setMemuat(true);
    try {
      const d = await daftarBackup();
      setDaftar(d.backup || []);
      setOtomatisAktif(Boolean(d.otomatisAktif));
    } catch (err) {
      setPesan({ galat: true, teks: err.message });
    } finally {
      setMemuat(false);
    }
  }, []);

  useEffect(() => {
    muat();
  }, [muat]);

  useEffect(() => {
    if (!pesan) return undefined;
    const t = window.setTimeout(() => setPesan(null), pesan.galat ? 7000 : 3500);
    return () => window.clearTimeout(t);
  }, [pesan]);

  async function backupSekarang() {
    setMembuat(true);
    try {
      const { backup } = await buatBackup();
      setPesan({ teks: `Backup ${backup.nama_file} tersimpan.` });
      await muat();
    } catch (err) {
      setPesan({ galat: true, teks: err.message });
    } finally {
      setMembuat(false);
    }
  }

  const terakhir = daftar[0];

  return (
    <main className="mx-auto w-full min-w-0 max-w-4xl space-y-4 pb-24 md:pb-8">
      <header className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-bold text-zinc-900 sm:text-2xl">Backup & Export</h1>
          <p className="text-sm text-zinc-500">Salinan seluruh data JOSJIS dalam bentuk Excel</p>
        </div>
        <button
          type="button"
          onClick={muat}
          aria-label="Muat ulang"
          className="flex h-11 w-11 items-center justify-center rounded-xl border border-zinc-200 bg-white text-zinc-600 shadow-sm hover:bg-zinc-50"
        >
          <RefreshCw size={17} className={memuat ? "animate-spin" : ""} />
        </button>
      </header>

      <div className="flex rounded-xl border border-zinc-200 bg-white p-1 shadow-sm" role="tablist">
        {TAB.map(({ id, label, icon: Ikon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-lg text-sm font-semibold ${
              tab === id ? "bg-zinc-900 text-white" : "text-zinc-600 hover:bg-zinc-50"
            }`}
          >
            <Ikon size={16} />
            {label}
          </button>
        ))}
      </div>

      {tab === "backup" ? (
        <>
          <section className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm">
              <div className="flex items-center gap-2 text-sm font-semibold text-zinc-500">
                <Clock3 size={16} /> Backup otomatis
              </div>
              {otomatisAktif === null ? (
                <p className="mt-2 text-sm text-zinc-500">Memeriksa...</p>
              ) : otomatisAktif ? (
                <>
                  <p className="mt-2 flex items-center gap-1.5 text-base font-bold text-emerald-800">
                    <CheckCircle2 size={18} /> Aktif setiap hari 01.00 WIB
                  </p>
                  <p className="mt-1 text-xs text-zinc-500">14 backup otomatis terakhir disimpan, yang lebih lama dihapus.</p>
                </>
              ) : (
                <>
                  <p className="mt-2 flex items-center gap-1.5 text-base font-bold text-amber-800">
                    <AlertTriangle size={18} /> Belum aktif
                  </p>
                  <p className="mt-1 text-xs text-zinc-600">Tambahkan pengaturan CRON_SECRET di Vercel agar backup harian berjalan.</p>
                </>
              )}
            </div>
            <div className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm">
              <div className="flex items-center gap-2 text-sm font-semibold text-zinc-500">
                <Database size={16} /> Backup terakhir
              </div>
              {terakhir ? (
                <>
                  <p className="mt-2 text-base font-bold text-zinc-900">{waktu(terakhir.created_at)}</p>
                  <p className="mt-1 text-xs text-zinc-500">
                    {Number(terakhir.jumlah_baris || 0).toLocaleString("id-ID")} baris · {formatUkuran(terakhir.ukuran_bytes)}
                  </p>
                </>
              ) : (
                <p className="mt-2 text-base font-bold text-zinc-400">{memuat ? "Memuat..." : "Belum ada"}</p>
              )}
            </div>
          </section>

          <button
            type="button"
            onClick={backupSekarang}
            disabled={membuat}
            className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-teal-700 text-sm font-semibold text-white shadow-sm hover:bg-teal-800 disabled:opacity-60"
          >
            {membuat ? <Loader2 size={17} className="animate-spin" /> : <Archive size={17} />}
            {membuat ? "Membuat backup, mohon tunggu..." : "Buat backup sekarang"}
          </button>

          <section>
            <h2 className="mb-2 px-1 text-sm font-bold text-zinc-900">Riwayat backup</h2>
            {memuat && !daftar.length ? (
              <p className="flex items-center justify-center gap-2 py-10 text-sm text-zinc-500">
                <Loader2 size={16} className="animate-spin" /> Memuat...
              </p>
            ) : !daftar.length ? (
              <p className="rounded-2xl border border-dashed border-zinc-300 bg-white p-8 text-center text-sm text-zinc-500">
                Belum ada backup. Tekan Buat backup sekarang.
              </p>
            ) : (
              <ul className="divide-y divide-zinc-100 overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm">
                {daftar.map((b) => {
                  const [label, warna] = LABEL_JENIS[b.jenis] || LABEL_JENIS.MANUAL;
                  return (
                    <li key={b.id} className="flex flex-wrap items-center gap-3 p-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-zinc-100 text-zinc-600">
                        <FolderArchive size={18} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-zinc-900">{waktu(b.created_at)}</p>
                        <p className="flex flex-wrap items-center gap-1.5 text-xs text-zinc-500">
                          <span className={`rounded-md px-1.5 py-0.5 text-[11px] font-bold ${warna}`}>{label}</span>
                          {Number(b.jumlah_baris || 0).toLocaleString("id-ID")} baris · {formatUkuran(b.ukuran_bytes)} · {b.dibuat_oleh || "-"}
                        </p>
                      </div>
                      <div className="flex w-full gap-2 sm:w-auto">
                        <button
                          type="button"
                          onClick={() => {
                            setRestoreDari(b);
                            setTab("restore");
                          }}
                          className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-lg border border-zinc-200 px-3 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 sm:flex-none"
                        >
                          <RotateCcw size={14} /> Restore
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDialog({
                              judul: "Unduh backup",
                              keterangan: `${b.nama_file} berisi file Excel semua data. Masukkan sandi login untuk mengunduh.`,
                              tombol: "Unduh",
                              aksi: async (sandi) => {
                                const r = await unduhBackup(b.id, sandi);
                                bukaUnduhan(r.url, r.namaFile);
                              },
                            })
                          }
                          className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-lg bg-zinc-900 px-3 text-xs font-semibold text-white hover:bg-zinc-700 sm:flex-none"
                        >
                          <Download size={14} /> Unduh
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </>
      ) : null}

      {tab === "export" ? (
        <section className="space-y-3">
          <p className="px-1 text-sm text-zinc-600">
            Pilih data yang ingin diunduh. Hasil Excel bisa diubah lalu diunggah lagi lewat Template & Import. Setiap export meminta sandi login.
          </p>
          <button
            type="button"
            onClick={() =>
              setDialog({
                judul: "Export semua data",
                keterangan: "File ZIP berisi Excel semua tabel (kecuali akun pengguna). Bisa makan waktu beberapa menit.",
                tombol: "Export",
                aksi: async (sandi) => {
                  const r = await eksporData("semua", sandi);
                  bukaUnduhan(r.url, r.namaFile);
                  setPesan({ teks: `${r.namaFile} (${formatUkuran(r.ukuran)}) diunduh.` });
                },
              })
            }
            className="flex w-full items-center gap-3 rounded-2xl bg-zinc-900 p-4 text-left text-white shadow-sm hover:bg-zinc-800"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/10">
              <FolderArchive size={20} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-bold">Semua data (ZIP)</span>
              <span className="block text-xs text-white/70">Kumpulan Excel seluruh database, kecuali akun pengguna</span>
            </span>
            <Download size={18} className="shrink-0" />
          </button>
          <ul className="grid gap-2 sm:grid-cols-2">
            {PAKET.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() =>
                    setDialog({
                      judul: `Export ${p.nama}`,
                      keterangan: `${p.keterangan}. Satu file Excel, satu sheet per bagian.`,
                      tombol: "Export",
                      aksi: async (sandi) => {
                        const r = await eksporData(p.id, sandi);
                        bukaUnduhan(r.url, r.namaFile);
                        setPesan({ teks: `${r.namaFile} diunduh.` });
                      },
                    })
                  }
                  className="flex min-h-16 w-full items-center gap-3 rounded-2xl border border-zinc-200 bg-white p-3 text-left shadow-sm hover:bg-zinc-50"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                    <FileSpreadsheet size={18} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold text-zinc-900">{p.nama}</span>
                    <span className="line-clamp-2 block text-xs text-zinc-500">{p.keterangan}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {tab === "restore" ? <Restore daftar={daftar} awal={restoreDari} onPesan={setPesan} /> : null}

      {pesan ? (
        <div
          role={pesan.galat ? "alert" : "status"}
          className={`fixed inset-x-3 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-[120] mx-auto max-w-md rounded-xl px-4 py-3 text-sm font-medium text-white shadow-xl md:bottom-6 ${
            pesan.galat ? "bg-red-700" : "bg-zinc-900"
          }`}
        >
          {pesan.teks}
        </div>
      ) : null}

      {dialog ? (
        <SandiDialog
          judul={dialog.judul}
          keterangan={dialog.keterangan}
          tombol={dialog.tombol}
          bahaya={dialog.bahaya}
          onKonfirmasi={dialog.aksi}
          onClose={() => setDialog(null)}
        />
      ) : null}
    </main>
  );
}

function Restore({ daftar, awal, onPesan }) {
  const [sumber, setSumber] = useState(awal ? "tersimpan" : "unggah");
  const [backupId, setBackupId] = useState(awal?.id || "");
  const [file, setFile] = useState(null);
  const [path, setPath] = useState("");
  const [proses, setProses] = useState("");
  const [hasil, setHasil] = useState(null);
  const [tersimpan, setTersimpan] = useState(false);
  const [minta, setMinta] = useState(false);
  const [yakin, setYakin] = useState(false);
  const input = useRef(null);

  const isiSumber = () => (sumber === "tersimpan" ? { backup_id: backupId } : { path });
  const siapPeriksa = sumber === "tersimpan" ? Boolean(backupId) : Boolean(file);

  async function periksa() {
    setProses("periksa");
    setHasil(null);
    setTersimpan(false);
    try {
      let p = path;
      if (sumber === "unggah" && !p) {
        p = await unggahUntukImpor(file);
        setPath(p);
      }
      const r = await periksaImpor(sumber === "tersimpan" ? { backup_id: backupId } : { path: p });
      setHasil(r);
    } catch (err) {
      onPesan({ galat: true, teks: err.message });
    } finally {
      setProses("");
    }
  }

  return (
    <section className="space-y-3">
      <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-amber-900">
        <AlertTriangle size={20} className="mt-0.5 shrink-0" />
        <p className="text-sm">
          Restore mengembalikan data dari backup: data dengan id yang sama ditimpa isi backup, data yang hilang ditambahkan kembali. Data yang dibuat
          setelah backup tidak dihapus. Akun pengguna tidak ikut di-restore.
        </p>
      </div>

      <div className="flex rounded-xl border border-zinc-200 bg-white p-1" role="tablist">
        {[
          ["tersimpan", "Backup tersimpan"],
          ["unggah", "Unggah file"],
        ].map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={sumber === id}
            onClick={() => {
              setSumber(id);
              setHasil(null);
            }}
            className={`min-h-10 flex-1 rounded-lg text-sm font-semibold ${sumber === id ? "bg-teal-700 text-white" : "text-zinc-600 hover:bg-zinc-50"}`}
          >
            {label}
          </button>
        ))}
      </div>

      {sumber === "tersimpan" ? (
        <select
          value={backupId}
          onChange={(e) => {
            setBackupId(e.target.value);
            setHasil(null);
          }}
          aria-label="Pilih backup"
          className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-3 text-base outline-none focus:border-teal-600 sm:text-sm"
        >
          <option value="">Pilih backup</option>
          {daftar.map((b) => (
            <option key={b.id} value={b.id}>
              {waktu(b.created_at)} · {LABEL_JENIS[b.jenis]?.[0] || b.jenis} · {formatUkuran(b.ukuran_bytes)}
            </option>
          ))}
        </select>
      ) : (
        <button
          type="button"
          onClick={() => input.current?.click()}
          className="flex w-full flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-zinc-300 bg-white p-6 text-center hover:border-teal-600"
        >
          <Upload size={22} className="text-zinc-500" />
          <span className="text-sm font-semibold text-zinc-800">{file ? file.name : "Pilih file backup (.zip) atau Excel (.xlsx)"}</span>
          <span className="text-xs text-zinc-500">{file ? formatUkuran(file.size) : "File dari menu Backup atau Export JOSJIS"}</span>
          <input
            ref={input}
            type="file"
            accept=".zip,.xlsx"
            className="hidden"
            onChange={(e) => {
              setFile(e.target.files?.[0] || null);
              setPath("");
              setHasil(null);
              e.target.value = "";
            }}
          />
        </button>
      )}

      <button
        type="button"
        onClick={periksa}
        disabled={!siapPeriksa || Boolean(proses)}
        className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-zinc-300 bg-white text-sm font-semibold text-zinc-800 hover:bg-zinc-50 disabled:opacity-50"
      >
        {proses === "periksa" ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />}
        {proses === "periksa" ? "Memeriksa isi file..." : "Periksa isi backup"}
      </button>

      <HasilImpor hasil={hasil} sudahSimpan={tersimpan} />

      {hasil && !tersimpan && hasil.totalSiap > 0 ? (
        <button
          type="button"
          onClick={() => {
            setYakin(false);
            setMinta(true);
          }}
          className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-red-600 text-sm font-semibold text-white hover:bg-red-700"
        >
          <RotateCcw size={16} /> Restore {hasil.totalSiap.toLocaleString("id-ID")} baris
        </button>
      ) : null}

      {minta ? (
        <SandiDialog
          judul="Restore data"
          keterangan="Data dengan id yang sama akan ditimpa isi backup."
          tombol="Restore sekarang"
          bahaya
          siap={yakin}
          tambahan={
            <label className="mb-3 flex items-start gap-3 rounded-xl bg-red-50 p-3 text-sm text-red-900">
              <input type="checkbox" checked={yakin} onChange={(e) => setYakin(e.target.checked)} className="mt-0.5 h-5 w-5 accent-red-600" />
              Saya paham data saat ini bisa tertimpa isi backup.
            </label>
          }
          onKonfirmasi={async (sandi) => {
            const r = await simpanImpor(isiSumber(), sandi);
            setHasil(r);
            setTersimpan(true);
            onPesan({ teks: `${r.totalTersimpan.toLocaleString("id-ID")} baris berhasil di-restore.` });
          }}
          onClose={() => setMinta(false)}
        />
      ) : null}
    </section>
  );
}
