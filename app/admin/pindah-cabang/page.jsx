"use client";

import { useState } from "react";
import { AlertTriangle, Archive, CheckCircle2, Download, Loader2, RotateCcw, ShieldCheck } from "lucide-react";
import SandiDialog from "@/components/admin/data/SandiDialog";
import { bukaUnduhan, buatBackup, formatUkuran, resetCabang, unduhBackup } from "@/lib/data-klien";

const KONFIRMASI = "RESET CABANG";

const DISIMPAN = [
  "Akun Admin (beserta data pegawai dan unitnya) agar tetap bisa login dan import data di cabang baru",
  "Daftar persyaratan dokumen, master dokumen, aturan biaya PK, asuradur, dan pengaturan dashboard",
  "Audit log dan riwayat backup",
  "File lampiran (foto/PDF) di penyimpanan",
];
const DIHAPUS = [
  "Semua data kerja: PK, agunan, migrasi, pending notaris, Siatomic, blokiran, surat keluar, RaportMU, laporan, dan lainnya",
  "Pegawai, MKS, notaris, unit, dan cabang selain milik Admin",
  "Semua akun login MKS dan Pengawas",
];

export default function PindahCabangPage() {
  const [backup, setBackup] = useState(null);
  const [sudahUnduh, setSudahUnduh] = useState(false);
  const [membuat, setMembuat] = useState(false);
  const [galat, setGalat] = useState("");
  const [dialog, setDialog] = useState(null);
  const [cek, setCek] = useState({ unduh: false, paham: false });
  const [ketik, setKetik] = useState("");
  const [hasil, setHasil] = useState(null);

  async function buat() {
    setMembuat(true);
    setGalat("");
    try {
      const r = await buatBackup("PINDAH_CABANG");
      setBackup(r.backup);
      setSudahUnduh(false);
    } catch (err) {
      setGalat(err.message);
    } finally {
      setMembuat(false);
    }
  }

  const siapReset = backup && sudahUnduh && cek.unduh && cek.paham && ketik.trim().toUpperCase() === KONFIRMASI;

  if (hasil) {
    return (
      <main className="mx-auto w-full min-w-0 max-w-2xl space-y-4 pb-24 md:pb-8">
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-emerald-900">
          <CheckCircle2 size={28} />
          <h1 className="mt-2 text-xl font-bold">Sistem sudah di-reset</h1>
          <p className="mt-1 text-sm">
            {Object.values(hasil.dihapus || {}).reduce((n, v) => n + Number(v || 0), 0).toLocaleString("id-ID")} baris data dan {hasil.akunTerhapus} akun
            non-Admin dihapus. Mulai isi data cabang baru dari Master Data (unit, pegawai) lalu Template & Import.
          </p>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <a href="/admin/master-unit" className="inline-flex min-h-12 items-center justify-center rounded-xl bg-teal-700 text-sm font-semibold text-white">
            Atur unit cabang baru
          </a>
          <a href="/admin/import-data" className="inline-flex min-h-12 items-center justify-center rounded-xl border border-zinc-200 bg-white text-sm font-semibold text-zinc-800">
            Template & Import
          </a>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full min-w-0 max-w-2xl space-y-4 pb-24 md:pb-8">
      <header>
        <h1 className="text-xl font-bold text-zinc-900 sm:text-2xl">Pindah Cabang</h1>
        <p className="text-sm text-zinc-500">Kosongkan JOSJIS untuk dipakai di cabang baru, setelah semua data tersimpan sebagai Excel</p>
      </header>

      <section className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm">
          <h2 className="flex items-center gap-2 text-sm font-bold text-emerald-800">
            <ShieldCheck size={16} /> Tetap ada
          </h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-zinc-700">
            {DISIMPAN.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </div>
        <div className="rounded-2xl border border-red-200 bg-white p-4 shadow-sm">
          <h2 className="flex items-center gap-2 text-sm font-bold text-red-700">
            <AlertTriangle size={16} /> Dihapus
          </h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-zinc-700">
            {DIHAPUS.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </div>
      </section>

      <Langkah nomor="1" judul="Buat backup cabang lama" selesai={Boolean(backup)}>
        <p className="text-sm text-zinc-600">Semua data dikumpulkan menjadi ZIP berisi file Excel per tabel, bisa dibuka tanpa JOSJIS dan bisa di-restore.</p>
        {backup ? (
          <p className="mt-2 rounded-xl bg-zinc-50 p-3 text-sm text-zinc-700">
            {backup.nama_file} · {Number(backup.jumlah_baris || 0).toLocaleString("id-ID")} baris · {formatUkuran(backup.ukuran_bytes)}
          </p>
        ) : null}
        <button
          type="button"
          onClick={buat}
          disabled={membuat}
          className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-zinc-900 px-4 text-sm font-semibold text-white hover:bg-zinc-700 disabled:opacity-60 sm:w-auto"
        >
          {membuat ? <Loader2 size={16} className="animate-spin" /> : <Archive size={16} />}
          {membuat ? "Membuat backup..." : backup ? "Buat ulang backup" : "Buat backup"}
        </button>
      </Langkah>

      <Langkah nomor="2" judul="Unduh dan simpan backup" selesai={sudahUnduh} nonaktif={!backup}>
        <p className="text-sm text-zinc-600">Simpan file di laptop dan tempat lain (Google Drive, flashdisk) sebelum reset. File ini yang dipakai cabang lama.</p>
        <button
          type="button"
          disabled={!backup}
          onClick={() =>
            setDialog({
              judul: "Unduh backup pindah cabang",
              keterangan: backup?.nama_file,
              tombol: "Unduh",
              aksi: async (sandi) => {
                const r = await unduhBackup(backup.id, sandi);
                bukaUnduhan(r.url, r.namaFile);
                setSudahUnduh(true);
              },
            })
          }
          className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 text-sm font-semibold text-white hover:bg-teal-800 disabled:bg-zinc-300 sm:w-auto"
        >
          <Download size={16} /> {sudahUnduh ? "Unduh lagi" : "Unduh backup"}
        </button>
      </Langkah>

      <Langkah nomor="3" judul="Reset sistem" nonaktif={!sudahUnduh} bahaya>
        <div className="space-y-2">
          {[
            ["unduh", "File backup sudah saya simpan dan sudah saya buka untuk memastikan isinya."],
            ["paham", "Saya paham data cabang lama akan dihapus dari JOSJIS dan tidak bisa dibatalkan."],
          ].map(([k, label]) => (
            <label key={k} className="flex min-h-11 items-start gap-3 rounded-xl bg-zinc-50 p-3 text-sm text-zinc-800">
              <input
                type="checkbox"
                checked={cek[k]}
                disabled={!sudahUnduh}
                onChange={(e) => setCek((c) => ({ ...c, [k]: e.target.checked }))}
                className="mt-0.5 h-5 w-5 accent-red-600"
              />
              {label}
            </label>
          ))}
          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold text-zinc-700">
              Ketik <span className="font-mono text-red-700">{KONFIRMASI}</span>
            </span>
            <input
              value={ketik}
              disabled={!sudahUnduh}
              onChange={(e) => setKetik(e.target.value)}
              autoCapitalize="characters"
              className="w-full rounded-xl border border-zinc-300 px-4 py-3 text-base outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100 sm:text-sm"
            />
          </label>
        </div>
        {galat ? <p className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-700">{galat}</p> : null}
        <button
          type="button"
          disabled={!siapReset}
          onClick={() =>
            setDialog({
              judul: "Reset sistem untuk cabang baru",
              keterangan: "Langkah terakhir. Data cabang lama akan dihapus permanen dari JOSJIS.",
              tombol: "Reset sekarang",
              bahaya: true,
              aksi: async (sandi) => {
                const r = await resetCabang({ sandi, konfirmasi: KONFIRMASI, backup_id: backup.id });
                setHasil(r);
              },
            })
          }
          className="mt-3 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-red-600 text-sm font-semibold text-white hover:bg-red-700 disabled:bg-zinc-300"
        >
          <RotateCcw size={16} /> Reset sistem
        </button>
      </Langkah>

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

function Langkah({ nomor, judul, selesai = false, nonaktif = false, bahaya = false, children }) {
  return (
    <section className={`rounded-2xl border bg-white p-4 shadow-sm ${bahaya ? "border-red-200" : "border-zinc-200"} ${nonaktif ? "opacity-60" : ""}`}>
      <div className="flex items-start gap-3">
        <span
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
            selesai ? "bg-emerald-600 text-white" : bahaya ? "bg-red-600 text-white" : "bg-zinc-900 text-white"
          }`}
        >
          {selesai ? <CheckCircle2 size={16} /> : nomor}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="mb-1 font-bold text-zinc-900">{judul}</h2>
          {children}
        </div>
      </div>
    </section>
  );
}
