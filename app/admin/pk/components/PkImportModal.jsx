"use client";

import { useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Download, FileSpreadsheet, Upload } from "lucide-react";
import { Dialog, btnGhost, btnPrimary } from "./ui";
import { bacaBuku, unduhTemplatePk } from "./pkExcel";
import { MAKS_BARIS_IMPOR, periksaBuku, pkLamaDirujuk } from "./pkExcelPeriksa";
import { fetchAnakPk, fetchKunciDuplikat, fetchPkUnit, fetchRefsExcel, friendlyError } from "./pkData";
import { simpanImpor } from "./pkImpor";

const TAMPIL_MAKS = 100;

const angka = (n) => n.toLocaleString("id-ID");

/** Jumlah tiap sheet: siap, duplikat, dan salah. */
function TabelRingkas({ ringkas }) {
  const isi = ringkas.filter((r) => r.siap + r.duplikat + r.salah > 0);
  return (
    <div className="overflow-hidden rounded-lg border border-zinc-200">
      <table className="w-full text-sm">
        <thead className="bg-zinc-50 text-xs text-zinc-500">
          <tr>
            <th className="px-3 py-2 text-left font-semibold">Sheet</th>
            <th className="px-2 py-2 text-right font-semibold">Siap</th>
            <th className="px-2 py-2 text-right font-semibold">Belum lengkap</th>
            <th className="px-2 py-2 text-right font-semibold">Duplikat</th>
            <th className="px-3 py-2 text-right font-semibold">Dilewati</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-100 tabular-nums">
          {isi.map((r) => (
            <tr key={r.id}>
              <td className="px-3 py-2 font-medium text-zinc-800">{r.nama}</td>
              <td className={`px-2 py-2 text-right font-bold ${r.siap ? "text-emerald-700" : "text-zinc-400"}`}>{angka(r.siap)}</td>
              <td className={`px-2 py-2 text-right ${r.kurang ? "text-sky-800" : "text-zinc-400"}`}>{angka(r.kurang)}</td>
              <td className={`px-2 py-2 text-right ${r.duplikat ? "text-amber-800" : "text-zinc-400"}`}>{angka(r.duplikat)}</td>
              <td className={`px-3 py-2 text-right ${r.salah ? "font-bold text-red-700" : "text-zinc-400"}`}>{angka(r.salah)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function DaftarBaris({ daftar, tinggi, merah }) {
  return (
    <>
      <ul className={`${tinggi} divide-y divide-zinc-100 overflow-y-auto rounded-lg border bg-white ${merah ? "border-red-200" : "border-zinc-200"}`}>
        {daftar.slice(0, TAMPIL_MAKS).map((m, i) => (
          <li key={i} className="px-3 py-2 text-xs sm:flex sm:gap-3">
            <span className="block shrink-0 font-semibold text-zinc-700 sm:w-40">
              {m.sheet}, baris {m.baris}
            </span>
            <span className={`block min-w-0 break-words ${m.jenis === "catatan" ? "text-zinc-600" : m.jenis === "duplikat" ? "text-amber-800" : "text-red-700"}`}>{m.pesan}</span>
          </li>
        ))}
      </ul>
      {daftar.length > TAMPIL_MAKS ? (
        <p className="mt-1 text-xs text-zinc-500">
          Menampilkan {TAMPIL_MAKS} dari {angka(daftar.length)} baris.
        </p>
      ) : null}
    </>
  );
}

export default function PkImportModal({ unit, mksOptions, onClose, onDone, toast }) {
  const inputRef = useRef(null);
  const [fase, setFase] = useState("pilih"); // pilih, membaca, periksa, mengimpor, selesai
  const [namaFile, setNamaFile] = useState("");
  const [hasil, setHasil] = useState(null);
  const [error, setError] = useState("");
  const [progres, setProgres] = useState({ selesai: 0, total: 0 });
  const [akhir, setAkhir] = useState(null);

  const sibuk = fase === "membaca" || fase === "mengimpor";

  const jumlahSiap = hasil ? hasil.ringkas.reduce((n, r) => n + r.siap, 0) : 0;

  async function pilihFile(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError("");
    if (!/\.(xlsx|xls)$/i.test(file.name)) {
      setError("File harus berformat .xlsx atau .xls. Unduh template lalu isi datanya.");
      return;
    }
    setNamaFile(file.name);
    setFase("membaca");
    try {
      const [isiFile, refs, kunciAda, pkLama] = await Promise.all([
        file.arrayBuffer(),
        fetchRefsExcel(mksOptions),
        fetchKunciDuplikat(),
        fetchPkUnit(unit.id),
      ]);
      const buku = await bacaBuku(isiFile, refs);
      const anakLama = await fetchAnakPk(pkLamaDirujuk(buku, pkLama, refs));
      const out = periksaBuku(buku, { unitId: unit.id, refs, kunciAda, pkLama, anakLama });
      if (out.fatal) {
        setError(out.fatal);
        setFase("pilih");
        return;
      }
      if (out.total === 0) {
        setError("Tidak ada baris data di file ini. Isi data mulai baris ke-2.");
        setFase("pilih");
        return;
      }
      setHasil(out);
      setFase("periksa");
    } catch (err) {
      setError(friendlyError(err, "File tidak bisa dibaca. Pastikan file Excel valid."));
      setFase("pilih");
    }
  }

  async function mulaiImpor() {
    if (!jumlahSiap) return;
    setFase("mengimpor");
    setProgres({ selesai: 0, total: jumlahSiap });
    try {
      const res = await simpanImpor(hasil.siap, (selesai, total) => setProgres({ selesai, total }));
      setAkhir(res);
      setFase("selesai");
      const masuk = Object.values(res.sukses).reduce((n, x) => n + x, 0);
      if (masuk > 0) {
        toast(`${angka(masuk)} baris data berhasil diimpor.`);
        onDone();
      }
    } catch (err) {
      setError(friendlyError(err, "Impor gagal."));
      setFase("periksa");
    }
  }

  const footer =
    fase === "selesai" ? (
      <button type="button" onClick={onClose} className={btnPrimary}>
        Selesai
      </button>
    ) : (
      <>
        <button type="button" onClick={onClose} disabled={sibuk} className={btnGhost}>
          Batal
        </button>
        {fase === "periksa" ? (
          <>
            <button type="button" onClick={() => setFase("pilih")} className={btnGhost}>
              Pilih file lain
            </button>
            <button type="button" onClick={mulaiImpor} disabled={!jumlahSiap} className={btnPrimary}>
              Impor {angka(jumlahSiap)} baris
            </button>
          </>
        ) : null}
      </>
    );

  return (
    <Dialog
      title="Import Excel"
      subtitle={`Tambah PK dan data pendukungnya untuk ${unit.kode_unit}.`}
      onClose={onClose}
      busy={sibuk}
      width="sm:max-w-2xl"
      footer={footer}
    >
      <div className="space-y-4">
        {error ? (
          <div role="alert" className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700">
            <AlertCircle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
            <p className="min-w-0 break-words">{error}</p>
          </div>
        ) : null}

        {fase === "pilih" || fase === "membaca" ? (
          <>
            <ol className="space-y-2 text-sm text-zinc-600">
              <li>
                <span className="font-semibold text-zinc-800">1. Unduh template.</span> Sheet Petunjuk berisi aturan tiap kolom.
              </li>
              <li>
                <span className="font-semibold text-zinc-800">2. Isi data</span> di sheet Data PK, maksimal {angka(MAKS_BARIS_IMPOR)} PK. Sheet lain diisi bila datanya ada.
              </li>
              <li>
                <span className="font-semibold text-zinc-800">3. Pilih file</span>. Data diperiksa dulu sebelum disimpan.
              </li>
            </ol>

            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => fetchRefsExcel(mksOptions).then(unduhTemplatePk).catch((e) => setError(friendlyError(e, "Template gagal dibuat.")))} className={btnGhost}>
                <Download size={15} />
                Unduh template
              </button>
              <button type="button" onClick={() => inputRef.current?.click()} disabled={fase === "membaca"} className={btnPrimary}>
                <Upload size={15} />
                {fase === "membaca" ? "Memeriksa..." : "Pilih file Excel"}
              </button>
              <input ref={inputRef} type="file" accept=".xlsx,.xls" onChange={pilihFile} className="hidden" />
            </div>

            <p className="rounded-lg bg-zinc-50 px-3 py-2 text-xs leading-5 text-zinc-600 ring-1 ring-zinc-200">
              Data yang belum lengkap tetap diterima. PK ditolak bila nomor PK dan rekening pinjamannya sudah ada, kecuali adendumnya berbeda.
              Baris kosong dilewati. Data yang sudah ada di aplikasi tidak diubah.
            </p>
          </>
        ) : null}

        {fase === "periksa" && hasil ? (
          <>
            <p className="flex items-center gap-2 text-sm text-zinc-600">
              <FileSpreadsheet size={16} aria-hidden="true" />
              <span className="min-w-0 break-all">{namaFile}</span>
            </p>
            <TabelRingkas ringkas={hasil.ringkas} />

            {hasil.masalah.length ? (
              <div>
                <h3 className="mb-1.5 text-xs font-bold text-zinc-500">Baris yang dilewati</h3>
                <DaftarBaris daftar={hasil.masalah} tinggi="max-h-64" />
              </div>
            ) : (
              <p className="flex items-center gap-2 text-sm text-emerald-700">
                <CheckCircle2 size={16} aria-hidden="true" />
                Tidak ada baris yang dilewati.
              </p>
            )}

            {hasil.catatan.length ? (
              <div>
                <h3 className="mb-1.5 text-xs font-bold text-zinc-500">Tetap diimpor, tetapi belum lengkap</h3>
                <DaftarBaris daftar={hasil.catatan} tinggi="max-h-48" />
              </div>
            ) : null}
          </>
        ) : null}

        {fase === "mengimpor" ? (
          <div className="space-y-2 py-4">
            <p className="text-sm font-semibold text-zinc-800">
              Menyimpan {progres.selesai.toLocaleString("id-ID")} dari {progres.total.toLocaleString("id-ID")} data...
            </p>
            <div className="h-2 overflow-hidden rounded-full bg-zinc-100">
              <div
                className="h-full rounded-full bg-emerald-600 transition-all"
                style={{ width: `${progres.total ? Math.round((progres.selesai / progres.total) * 100) : 0}%` }}
              />
            </div>
          </div>
        ) : null}

        {fase === "selesai" && akhir ? (
          <div className="space-y-3">
            <p className="flex items-center gap-2 text-sm font-semibold text-emerald-700">
              <CheckCircle2 size={17} aria-hidden="true" />
              Import selesai.
            </p>
            <ul className="divide-y divide-zinc-100 rounded-lg border border-zinc-200 text-sm">
              {hasil.ringkas
                .filter((x) => x.siap > 0)
                .map((x) => (
                  <li key={x.id} className="flex justify-between px-3 py-2">
                    <span className="text-zinc-700">{x.nama}</span>
                    <span className="font-semibold tabular-nums text-zinc-900">
                      {angka(akhir.sukses[x.id])} dari {angka(x.siap)} baris
                    </span>
                  </li>
                ))}
            </ul>
            {hasil.masalah.length ? (
              <p className="text-xs text-zinc-500">{angka(hasil.masalah.length)} baris dilewati karena duplikat atau tidak bisa dipakai.</p>
            ) : null}
            {akhir.gagal.length ? (
              <div>
                <h3 className="mb-1.5 text-xs font-bold text-red-700">Perlu diperiksa ({akhir.gagal.length})</h3>
                <DaftarBaris daftar={akhir.gagal} tinggi="max-h-48" merah />
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </Dialog>
  );
}
