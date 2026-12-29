"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Download, Loader2, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { useUnit } from "@/components/UnitContext";
import { fetchMksOptions, resolveUnit } from "@/app/admin/pk/components/pkData";
import FormPipeline from "./FormPipeline";
import { AREA, CLUSTER, ambilPipeline, bulanKini, bulanLama, hapusPipeline, hitungPipeline, juta, namaBulan, tanggalTeks, titik } from "./pipelineData";
import { konfirmasi } from "@/lib/konfirmasi";

const isian =
  "h-11 w-full min-w-0 rounded-lg border border-zinc-300 bg-white px-3 text-base text-zinc-800 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100 sm:text-sm";
const KEPALA = ["Area", "Cluster", "Kode Cabang", "Nama SGP", "Nama Cadeb", "NIK Cadeb", "Produk", "Limit", "Tanggal Rencana Booking", "Segmen", "Progress", "Ket"];

const WARNA = {
  Booking: "bg-emerald-100 text-emerald-900",
  Batal: "bg-red-100 text-red-800",
};

function Ringkas({ label, data, utama }) {
  return (
    <div className={`min-w-0 rounded-xl border px-3.5 py-3 ${utama ? "col-span-2 border-emerald-200 bg-emerald-50 sm:col-span-1" : "border-zinc-200 bg-white"}`}>
      <p className="text-sm text-zinc-600">{label}</p>
      <p className="mt-0.5 break-words text-lg font-bold tabular-nums text-zinc-900">Rp {juta(data.limit)} juta</p>
      <p className="text-sm text-zinc-600">{data.noa} calon debitur</p>
    </div>
  );
}

/** Layar kecil: satu kartu tiap calon debitur. */
function Kartu({ baris, denganSgp, bisaUbah, onUbah, onHapus }) {
  return (
    <ul className="divide-y divide-zinc-100">
      {baris.map((b) => (
        <li key={b.id} className="px-4 py-3.5">
          <div className="flex items-start justify-between gap-3">
            <p className="min-w-0 break-words text-sm font-bold text-zinc-900">{b.nama_cadeb}</p>
            <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${WARNA[b.progress] || "bg-zinc-100 text-zinc-700"}`}>{b.progress}</span>
          </div>
          <p className="mt-0.5 text-sm font-semibold tabular-nums text-zinc-800">
            {b.produk} Rp {titik(b.limit_kredit)}
          </p>
          <p className="mt-1 text-sm text-zinc-600">
            Rencana booking {tanggalTeks(b.tanggal_rencana)}, {b.keterangan}
          </p>
          <p className="text-sm text-zinc-600">{b.segmen}</p>
          <p className="text-sm tabular-nums text-zinc-600">NIK {b.nik_cadeb}</p>
          {denganSgp ? <p className="break-words text-sm text-zinc-600">SGP {b.nama_sgp}</p> : null}
          {bisaUbah ? (
            <div className="mt-2 flex gap-2">
              <button
                type="button"
                onClick={() => onUbah(b)}
                aria-label={`Ubah ${b.nama_cadeb}`}
                className="inline-flex h-11 items-center gap-2 rounded-lg border border-zinc-300 px-4 text-sm font-semibold text-zinc-700 hover:bg-zinc-50"
              >
                <Pencil size={15} /> Ubah
              </button>
              <button
                type="button"
                onClick={() => onHapus(b)}
                aria-label={`Hapus ${b.nama_cadeb}`}
                className="inline-flex h-11 items-center gap-2 rounded-lg px-3 text-sm font-semibold text-red-700 hover:bg-red-50"
              >
                <Trash2 size={15} /> Hapus
              </button>
            </div>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

/** Layar asli: susunan yang sama dengan sheet Excel. */
function Lembar({ baris, kodeCabang, bisaUbah, onUbah, onHapus }) {
  return (
    <div className="overflow-x-auto p-3" tabIndex={0} role="region" aria-label="Pratinjau lembar Excel, geser ke samping">
      <table className="w-full min-w-[1320px] border-collapse text-[13px] text-black">
        <caption className="pb-3 text-left text-lg font-bold">Detail Pipeline KUM KUR</caption>
        <thead>
          <tr>
            {KEPALA.map((k, i) => (
              <th key={k} className={`border border-zinc-500 px-2 py-2 text-center font-bold ${i < 10 ? "bg-[#002060] text-white" : "bg-[#FFC000]"}`}>
                {k}
              </th>
            ))}
            {bisaUbah ? <th className="w-24 px-2 text-xs font-semibold text-zinc-500">Tidak ikut di Excel</th> : null}
          </tr>
        </thead>
        <tbody>
          {baris.map((b) => (
            <tr key={b.id} className="hover:bg-zinc-50">
              {[AREA, CLUSTER, kodeCabang, b.nama_sgp, b.nama_cadeb, b.nik_cadeb, b.produk, titik(b.limit_kredit), tanggalTeks(b.tanggal_rencana), b.segmen, b.progress, b.keterangan].map(
                (isi, i) => (
                  <td key={KEPALA[i]} className={`border border-zinc-500 px-2 py-1.5 tabular-nums ${[2, 6, 7, 8].includes(i) ? "text-center" : ""}`}>
                    {isi}
                  </td>
                ),
              )}
              {bisaUbah ? (
                <td className="whitespace-nowrap px-1">
                  <button type="button" onClick={() => onUbah(b)} aria-label={`Ubah ${b.nama_cadeb}`} className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-zinc-600 hover:bg-zinc-200">
                    <Pencil size={16} />
                  </button>
                  <button type="button" onClick={() => onHapus(b)} aria-label={`Hapus ${b.nama_cadeb}`} className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-red-700 hover:bg-red-50">
                    <Trash2 size={16} />
                  </button>
                </td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * Rencana Pipeline, dipakai Admin, Pengawas, dan MKS.
 * kodeUnit: unit tetap milik akun (Pengawas dan MKS); kosong mengikuti unit di bar atas (Admin).
 * namaMks: diisi untuk akun MKS, datanya otomatis atas namanya.
 */
export default function RencanaPipeline({ judul = "Rencana Pipeline", kodeUnit, namaMks }) {
  const { activeUnit, units } = useUnit();
  const unit = units.find((u) => u.value === kodeUnit) || activeUnit;
  const kini = bulanKini();

  const [bulan, setBulan] = useState(kini);
  const [data, setData] = useState(null); // { kunci, baris }
  const [lama, setLama] = useState([]);
  const [daftarSgp, setDaftarSgp] = useState([]);
  const [sgp, setSgp] = useState("");
  const [cari, setCari] = useState("");
  const [asli, setAsli] = useState(false);
  const [form, setForm] = useState(null); // { baris }
  const [unduh, setUnduh] = useState(false);
  const [pesan, setPesan] = useState(null); // { teks, galat }

  const kunci = `${unit.value}|${bulan}`;
  const baris = data?.kunci === kunci ? data.baris : null;

  const muat = useCallback(async () => {
    setPesan(null);
    try {
      const u = await resolveUnit({ value: unit.value });
      if (!u) throw new Error("Unit tidak ditemukan.");
      const [isi, bulanAda, sgpUnit] = await Promise.all([ambilPipeline(u.id, bulan), bulanLama(u.id), namaMks ? [] : fetchMksOptions(u.id)]);
      return { isi, bulanAda, sgpUnit };
    } catch (err) {
      return { galat: err.message || "Data gagal dimuat. Periksa koneksi internet." };
    }
  }, [unit.value, bulan, namaMks]);

  const terapkan = useCallback(
    (hasil) => {
      if (hasil.galat) return setPesan({ teks: hasil.galat, galat: true });
      setData({ kunci: `${unit.value}|${bulan}`, baris: hasil.isi });
      setLama(hasil.bulanAda);
      return setDaftarSgp(hasil.sgpUnit);
    },
    [unit.value, bulan],
  );

  useEffect(() => {
    let aktif = true;
    muat().then((hasil) => aktif && terapkan(hasil));
    return () => {
      aktif = false;
    };
  }, [muat, terapkan]);

  useEffect(() => {
    setSgp("");
    setBulan(bulanKini());
  }, [unit.value]);

  // komputer langsung melihat bentuk aslinya, HP melihat kartu
  useEffect(() => setAsli(window.matchMedia("(min-width: 1024px)").matches), []);

  const tampil = useMemo(() => {
    const kata = cari.trim().toLowerCase();
    return (baris || []).filter(
      (b) => (!sgp || b.nama_sgp === sgp) && (!kata || [b.nama_cadeb, b.nik_cadeb, b.nama_sgp].some((v) => v.toLowerCase().includes(kata))),
    );
  }, [baris, sgp, cari]);
  const jumlah = hitungPipeline(tampil);
  const namaSgp = [...new Set([...daftarSgp.map((d) => d.label.toUpperCase()), ...(baris || []).map((b) => b.nama_sgp)])].sort();
  const bisaUbah = bulan === kini;
  const pilihanBulan = [kini, ...lama.filter((b) => b !== kini)];

  function tersimpan(b) {
    const baru = !form.baris;
    setData((cur) => ({
      ...cur,
      baris: (baru ? [...cur.baris, b] : cur.baris.map((x) => (x.id === b.id ? b : x))).sort((x, y) => x.nama_sgp.localeCompare(y.nama_sgp, "id")),
    }));
    setForm(null);
    setPesan({ teks: `${b.nama_cadeb} ${baru ? "ditambahkan" : "diperbarui"}.` });
  }

  async function hapus(b) {
    if (!await konfirmasi(`Hapus ${b.nama_cadeb} dari rencana pipeline? Data yang dihapus tidak bisa dikembalikan.`)) return;
    try {
      await hapusPipeline(b.id);
      setData((cur) => ({ ...cur, baris: cur.baris.filter((x) => x.id !== b.id) }));
      setPesan({ teks: `${b.nama_cadeb} dihapus.` });
    } catch (err) {
      setPesan({ teks: err.message, galat: true });
    }
  }

  async function unduhExcel() {
    setUnduh(true);
    setPesan(null);
    try {
      const [{ buatExcelPipeline, namaFilePipeline }, { saveAs }] = await Promise.all([import("./pipelineExcel"), import("file-saver")]);
      saveAs(await buatExcelPipeline(tampil, unit.code), namaFilePipeline(bulan, unit.code, namaMks || sgp));
    } catch (err) {
      console.error("Unduh pipeline:", err);
      setPesan({ teks: "File Excel gagal dibuat. Periksa koneksi internet, lalu coba lagi.", galat: true });
    } finally {
      setUnduh(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-lg font-bold tracking-tight text-zinc-900 sm:text-xl">{judul}</h1>
          <p className="mt-0.5 text-sm text-zinc-600">
            {unit.name} ({unit.code}), {namaBulan(bulan)}
          </p>
        </div>
        <div className="flex w-full gap-2 sm:w-auto">
          <button
            type="button"
            onClick={unduhExcel}
            disabled={unduh || !tampil.length}
            className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-lg border border-zinc-300 bg-white px-4 text-sm font-semibold text-zinc-800 hover:bg-zinc-50 disabled:opacity-50 sm:flex-none"
          >
            {unduh ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />} Unduh Excel
          </button>
          {bisaUbah ? (
            <button
              type="button"
              onClick={() => setForm({ baris: null })}
              disabled={!baris}
              className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-[#174C40] px-4 text-sm font-semibold text-white hover:bg-[#123d33] disabled:opacity-50 sm:flex-none"
            >
              <Plus size={16} /> Tambah
            </button>
          ) : null}
        </div>
      </div>

      {pesan ? (
        <div
          role={pesan.galat ? "alert" : "status"}
          className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
            pesan.galat ? "border-red-200 bg-red-50 text-red-700" : "border-emerald-200 bg-emerald-50 text-emerald-900"
          }`}
        >
          <span className="min-w-0 break-words">{pesan.teks}</span>
          {pesan.galat && !baris ? (
            <button type="button" onClick={() => muat().then(terapkan)} className="h-11 rounded-lg border border-red-300 bg-white px-4 font-semibold">
              Coba lagi
            </button>
          ) : null}
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        <Ringkas label="Total pipeline" data={jumlah.total} utama />
        <Ringkas label="KUM" data={jumlah.KUM} />
        <Ringkas label="KUR" data={jumlah.KUR} />
      </div>
      {jumlah.batal ? <p className="text-sm text-zinc-600">{jumlah.batal} data berstatus Batal tidak dihitung.</p> : null}

      <div className="flex flex-col gap-2 sm:flex-row">
        {pilihanBulan.length > 1 ? (
          <select value={bulan} onChange={(e) => setBulan(e.target.value)} aria-label="Bulan" className={`${isian} sm:w-44`}>
            {pilihanBulan.map((b) => (
              <option key={b} value={b}>
                {namaBulan(b)}
              </option>
            ))}
          </select>
        ) : null}
        {namaMks ? null : (
          <select value={sgp} onChange={(e) => setSgp(e.target.value)} aria-label="Saring SGP" className={`${isian} sm:w-64`}>
            <option value="">Semua SGP</option>
            {namaSgp.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        )}
        <div className="relative min-w-0 flex-1">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
          <input type="search" value={cari} onChange={(e) => setCari(e.target.value)} placeholder="Cari nama atau NIK" aria-label="Cari calon debitur" className={`${isian} pl-9`} />
        </div>
      </div>

      <section aria-label="Daftar pipeline" className="rounded-xl border border-zinc-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 px-3 py-2">
          <h2 className="px-1 text-sm font-bold text-zinc-900">{baris ? `${tampil.length} calon debitur` : "Memuat"}</h2>
          <div role="group" aria-label="Ukuran tampilan" className="grid grid-cols-2 gap-1 rounded-xl bg-zinc-100 p-1">
            {[
              [false, "Layar kecil"],
              [true, "Layar asli"],
            ].map(([nilai, teks]) => (
              <button
                key={teks}
                type="button"
                aria-pressed={asli === nilai}
                onClick={() => setAsli(nilai)}
                className={`h-11 rounded-lg px-3 text-sm font-semibold ${asli === nilai ? "bg-white text-zinc-900 shadow-sm" : "text-zinc-600"}`}
              >
                {teks}
              </button>
            ))}
          </div>
        </div>
        {!baris ? (
          pesan?.galat ? null : (
            <p className="flex items-center justify-center gap-2 py-16 text-sm text-zinc-600">
              <Loader2 size={18} className="animate-spin" /> Memuat data...
            </p>
          )
        ) : !tampil.length ? (
          <p className="px-6 py-12 text-center text-sm text-zinc-600">
            {baris.length ? "Tidak ada yang cocok. Ganti SGP atau kosongkan pencarian." : `Belum ada rencana pipeline ${namaBulan(bulan)}. Ketuk Tambah untuk mengisi.`}
          </p>
        ) : asli ? (
          <Lembar baris={tampil} kodeCabang={unit.code} bisaUbah={bisaUbah} onUbah={(b) => setForm({ baris: b })} onHapus={hapus} />
        ) : (
          <Kartu baris={tampil} denganSgp={!namaMks} bisaUbah={bisaUbah} onUbah={(b) => setForm({ baris: b })} onHapus={hapus} />
        )}
      </section>

      {form ? (
        <FormPipeline
          baris={form.baris}
          kodeCabang={unit.code}
          daftarSgp={daftarSgp}
          namaSgp={namaMks}
          sgpAwal={daftarSgp.find((d) => d.label.toUpperCase() === sgp)?.value}
          onClose={() => setForm(null)}
          onTersimpan={tersimpan}
        />
      ) : null}
    </div>
  );
}
