"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, Download, FileSpreadsheet, History, Loader2, Save, Upload } from "lucide-react";
import SandiDialog from "@/components/admin/data/SandiDialog";
import HasilImpor from "@/components/admin/data/HasilImpor";
import { PAKET } from "@/lib/data-paket";
import { supabase } from "@/lib/supabase";
import { bukaUnduhan, eksporData, formatUkuran, periksaImpor, simpanImpor, unggahUntukImpor } from "@/lib/data-klien";

const waktu = (v) =>
  new Date(v).toLocaleString("id-ID", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

export default function ImportDataPage() {
  const awal = useSearchParams().get("paket");
  const [paket, setPaket] = useState(PAKET.some((x) => x.id === awal) ? awal : PAKET[0].id);
  const [file, setFile] = useState(null);
  const [path, setPath] = useState("");
  const [proses, setProses] = useState("");
  const [hasil, setHasil] = useState(null);
  const [tersimpan, setTersimpan] = useState(false);
  const [galat, setGalat] = useState("");
  const [minta, setMinta] = useState(false);
  const [riwayat, setRiwayat] = useState([]);
  const input = useRef(null);
  const p = PAKET.find((x) => x.id === paket);

  const muatRiwayat = useCallback(async () => {
    const { data } = await supabase
      .from("audit_log")
      .select("id, aksi, deskripsi, status, created_at, nama_pengguna")
      .in("aksi", ["IMPOR", "RESTORE"])
      .order("created_at", { ascending: false })
      .limit(10);
    setRiwayat(data || []);
  }, []);

  useEffect(() => {
    muatRiwayat();
  }, [muatRiwayat]);

  function pilihFile(f) {
    setFile(f);
    setPath("");
    setHasil(null);
    setTersimpan(false);
    setGalat("");
  }

  async function periksa() {
    if (!file) return;
    setProses("periksa");
    setGalat("");
    setHasil(null);
    setTersimpan(false);
    try {
      let pth = path;
      if (!pth) {
        pth = await unggahUntukImpor(file);
        setPath(pth);
      }
      setHasil(await periksaImpor({ path: pth }));
    } catch (err) {
      setGalat(err.message);
    } finally {
      setProses("");
    }
  }

  async function simpan() {
    setProses("simpan");
    setGalat("");
    try {
      const r = await simpanImpor({ path });
      setHasil(r);
      setTersimpan(true);
      setPath("");
      muatRiwayat();
    } catch (err) {
      setGalat(err.message);
    } finally {
      setProses("");
    }
  }

  return (
    <main className="mx-auto w-full min-w-0 max-w-4xl space-y-4 pb-24 md:pb-8">
      <header>
        <h1 className="text-xl font-bold text-zinc-900 sm:text-2xl">Template & Import</h1>
        <p className="text-sm text-zinc-500">Isi data lewat Excel, lalu unggah ke JOSJIS</p>
      </header>

      <section>
        <h2 className="mb-2 px-1 text-sm font-bold text-zinc-900">Jenis data</h2>
        <div className="flex gap-2 overflow-x-auto pb-1" role="tablist">
          {PAKET.map((x) => (
            <button
              key={x.id}
              type="button"
              role="tab"
              aria-selected={paket === x.id}
              onClick={() => setPaket(x.id)}
              className={`min-h-10 shrink-0 rounded-full border px-4 text-sm font-semibold ${
                paket === x.id ? "border-teal-700 bg-teal-700 text-white" : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
              }`}
            >
              {x.nama}
            </button>
          ))}
        </div>
        <p className="mt-1 px-1 text-xs text-zinc-500">{p.keterangan}</p>
      </section>

      <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm">
        <div className="flex items-start gap-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-zinc-900 text-sm font-bold text-white">1</span>
          <div className="min-w-0 flex-1">
            <h3 className="font-bold text-zinc-900">Unduh template {p.nama}</h3>
            <p className="mt-0.5 text-sm text-zinc-600">
              Satu sheet per bagian. Kolom merah wajib, kolom unit/MKS/notaris tinggal pilih dari daftar, dan kolom id diisi kunci bebas (PK1, AG1) supaya
              sheet lain bisa merujuk.
            </p>
            <div className="mt-3 grid gap-2 sm:flex">
              <a
                href={`/api/admin/data/template?paket=${p.id}`}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 text-sm font-semibold text-white hover:bg-teal-800"
              >
                <Download size={16} /> Template kosong
              </a>
              <button
                type="button"
                onClick={() => setMinta(true)}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-zinc-200 px-4 text-sm font-semibold text-zinc-800 hover:bg-zinc-50"
              >
                <FileSpreadsheet size={16} /> Template berisi data saat ini
              </button>
            </div>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm">
        <div className="flex items-start gap-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-zinc-900 text-sm font-bold text-white">2</span>
          <div className="min-w-0 flex-1 space-y-3">
            <div>
              <h3 className="font-bold text-zinc-900">Unggah file yang sudah diisi</h3>
              <p className="mt-0.5 text-sm text-zinc-600">Periksa dulu. Data baru belum masuk sampai Anda menekan Simpan.</p>
            </div>
            <button
              type="button"
              onClick={() => input.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const f = e.dataTransfer.files?.[0];
                if (f) pilihFile(f);
              }}
              className="flex w-full flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-zinc-300 p-6 text-center hover:border-teal-600"
            >
              <Upload size={22} className="text-zinc-500" />
              <span className="text-sm font-semibold text-zinc-800">{file ? file.name : "Pilih atau tarik file Excel ke sini"}</span>
              <span className="text-xs text-zinc-500">{file ? formatUkuran(file.size) : "Format .xlsx dari template JOSJIS"}</span>
            </button>
            <input
              ref={input}
              type="file"
              accept=".xlsx"
              className="hidden"
              onChange={(e) => {
                pilihFile(e.target.files?.[0] || null);
                e.target.value = "";
              }}
            />

            <div className="grid gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={periksa}
                disabled={!file || Boolean(proses)}
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-zinc-300 bg-white text-sm font-semibold text-zinc-800 hover:bg-zinc-50 disabled:opacity-50"
              >
                {proses === "periksa" ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />}
                {proses === "periksa" ? "Memeriksa..." : "Periksa"}
              </button>
              <button
                type="button"
                onClick={simpan}
                disabled={!hasil || tersimpan || !hasil.totalSiap || Boolean(proses)}
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-teal-700 text-sm font-semibold text-white hover:bg-teal-800 disabled:bg-zinc-300"
              >
                {proses === "simpan" ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
                {proses === "simpan" ? "Menyimpan..." : hasil?.totalSiap ? `Simpan ${hasil.totalSiap.toLocaleString("id-ID")} baris` : "Simpan"}
              </button>
            </div>

            {galat ? <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{galat}</p> : null}
            <HasilImpor hasil={hasil} sudahSimpan={tersimpan} />
          </div>
        </div>
      </section>

      <section>
        <h2 className="mb-2 flex items-center gap-2 px-1 text-sm font-bold text-zinc-900">
          <History size={16} /> Riwayat import
        </h2>
        {!riwayat.length ? (
          <p className="rounded-2xl border border-dashed border-zinc-300 bg-white p-6 text-center text-sm text-zinc-500">Belum ada import.</p>
        ) : (
          <ul className="divide-y divide-zinc-100 overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm">
            {riwayat.map((r) => (
              <li key={r.id} className="flex items-start gap-3 p-3">
                <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${r.status === "GAGAL" ? "bg-red-500" : "bg-emerald-500"}`} aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-zinc-800">{r.deskripsi}</p>
                  <p className="text-xs text-zinc-500">
                    {waktu(r.created_at)} · {r.nama_pengguna || "-"}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {minta ? (
        <SandiDialog
          judul={`Unduh ${p.nama} saat ini`}
          keterangan="Template berisi data yang sudah ada, bisa diubah lalu diunggah lagi. Masukkan sandi login."
          tombol="Unduh"
          onKonfirmasi={async (sandi) => {
            const r = await eksporData(p.id, sandi);
            bukaUnduhan(r.url, r.namaFile);
          }}
          onClose={() => setMinta(false)}
        />
      ) : null}
    </main>
  );
}
