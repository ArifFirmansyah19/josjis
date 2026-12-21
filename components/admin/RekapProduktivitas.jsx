"use client";

import { useEffect, useRef, useState } from "react";
import { AlertTriangle, Loader2, Upload } from "lucide-react";
import { useUnit } from "@/components/UnitContext";
import { TARGET_BOOKING, bacaRekap, bulanIni, geserBulan, namaBulan, tanggalTeks } from "@/lib/rekap-produktivitas";
import { gabungLabelUnit } from "@/lib/unit";

const API = "/api/admin/raportmu/rekap";
const juta = (n) => Math.round(n).toLocaleString("id-ID");
const persen = (n) => `${(n * 100).toLocaleString("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;
const BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

async function panggil(url, opsi) {
  const res = await fetch(url, { credentials: "same-origin", cache: "no-store", ...opsi }).catch(() => {
    throw new Error("Tidak dapat terhubung ke server.");
  });
  const hasil = await res.json().catch(() => null);
  if (!res.ok || !hasil) throw new Error(hasil?.error || "Server JOSJIS tidak merespons.");
  return hasil; // { tersedia: ["2026-11"], rekap }
}

/** Pilih tahun lalu bulan; bulan yang sudah ada rekapnya diberi titik hijau. */
function PilihBulan({ bulan, tersedia, terakhir, onPilih }) {
  const tahun = bulan.slice(0, 4);
  const tahunKini = Number(terakhir.slice(0, 4));
  const daftarTahun = [...new Set([tahun, ...[0, 1, 2].map((n) => String(tahunKini - n)), ...tersedia.map((b) => b.slice(0, 4))])].sort().reverse();

  function gantiTahun(baru) {
    // buka rekap terbaru di tahun itu bila ada
    const ada = tersedia.filter((b) => b.startsWith(baru)).at(-1);
    const sama = `${baru}${bulan.slice(4)}`;
    onPilih(ada || (sama > terakhir ? terakhir : sama));
  }

  return (
    <section aria-label="Pilih bulan rekap" className="rounded-xl border border-zinc-200 bg-white p-3">
      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <select
          value={tahun}
          onChange={(e) => gantiTahun(e.target.value)}
          aria-label="Tahun"
          className="h-11 w-full rounded-lg border border-zinc-300 bg-white px-3 text-base font-semibold outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100 md:w-28 md:text-sm"
        >
          {daftarTahun.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        <div className="grid flex-1 grid-cols-6 gap-1.5 md:grid-cols-12">
          {BULAN.map((nama, i) => {
            const b = `${tahun}-${String(i + 1).padStart(2, "0")}`;
            const ada = tersedia.includes(b);
            const aktif = b === bulan;
            return (
              <button
                key={b}
                type="button"
                aria-pressed={aktif}
                aria-label={`${namaBulan(b)}, ${ada ? "ada rekap" : "belum ada rekap"}`}
                disabled={b > terakhir && !ada}
                onClick={() => onPilih(b)}
                className={`flex h-12 flex-col items-center justify-center gap-1 rounded-lg border text-sm font-semibold disabled:opacity-35 ${
                  aktif
                    ? "border-[#174C40] bg-[#174C40] text-white"
                    : ada
                      ? "border-zinc-300 bg-white text-zinc-900 hover:bg-zinc-50"
                      : "border-transparent text-zinc-500 hover:bg-zinc-50"
                }`}
              >
                {nama}
                <span className={`h-1.5 w-1.5 rounded-full ${ada ? (aktif ? "bg-emerald-300" : "bg-emerald-600") : "bg-transparent"}`} />
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/** Booking dibanding target; garisnya penuh bila target tercapai. */
function Booking({ nilai }) {
  const tercapai = nilai >= TARGET_BOOKING;
  return (
    <div>
      <p className="flex items-baseline justify-between gap-3 text-sm tabular-nums">
        <span className={`text-base font-bold ${tercapai ? "text-emerald-700" : "text-zinc-900"}`}>{juta(nilai)}</span>
        <span className="text-xs text-zinc-500">Target {juta(TARGET_BOOKING)}</span>
      </p>
      <div className="mt-1 h-2 overflow-hidden rounded-full bg-zinc-200" aria-hidden="true">
        <div
          className={`h-full rounded-full ${tercapai ? "bg-emerald-600" : "bg-amber-500"}`}
          style={{ width: `${Math.min(100, (nilai / TARGET_BOOKING) * 100)}%` }}
        />
      </div>
    </div>
  );
}

function DataUnit({ unit }) {
  return (
    <section className="space-y-2.5">
      <h2 className="text-base font-bold text-zinc-900">Data Unit</h2>
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-zinc-200 bg-zinc-200 lg:grid-cols-4">
        {[
          ["Baki Debet Total", juta(unit.bakiDebet)],
          ["Total Booking", juta(unit.booking)],
          ["% Kol Lancar", persen(unit.lancar)],
          ["% NPL", persen(unit.npl)],
        ].map(([label, isi]) => (
          <div key={label} className="min-w-0 bg-white px-4 py-3.5">
            <dt className="text-xs text-zinc-500 sm:text-sm">{label}</dt>
            <dd className="mt-0.5 text-xl font-bold tabular-nums text-zinc-900 sm:text-2xl">{isi}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function DataSgp({ sgp }) {
  return (
    <section className="space-y-2.5">
      <h2 className="text-base font-bold text-zinc-900">Data SGP/MKS</h2>

      {/* HP: kartu */}
      <ul className="space-y-2.5 md:hidden">
        {sgp.map((s) => (
          <li key={s.nama} className="rounded-xl border border-zinc-200 bg-white px-4 py-3.5">
            <p className="break-words text-sm font-bold text-zinc-900">{s.nama}</p>
            <p className="mt-2 text-xs text-zinc-500">Booking</p>
            <Booking nilai={s.booking} />
            <dl className="mt-3 grid grid-cols-3 gap-2 border-t border-zinc-100 pt-3">
              {[
                ["Baki Debet", juta(s.bakiDebet)],
                ["% Kol Lancar", persen(s.lancar)],
                ["% NPL", persen(s.npl)],
              ].map(([label, isi]) => (
                <div key={label}>
                  <dt className="text-xs text-zinc-500">{label}</dt>
                  <dd className="text-sm font-semibold tabular-nums text-zinc-900">{isi}</dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>

      {/* tablet dan laptop: tabel */}
      <div className="hidden overflow-hidden rounded-xl border border-zinc-200 bg-white md:block">
        <table className="w-full table-fixed text-sm tabular-nums">
          <thead className="bg-zinc-50 text-xs text-zinc-600">
            <tr>
              <th className="px-4 py-3 text-left font-semibold">Nama SGP/MKS</th>
              <th className="w-[15%] px-3 py-3 text-right font-semibold">Target Booking</th>
              <th className="w-[12%] px-3 py-3 text-right font-semibold">Booking</th>
              <th className="w-[14%] px-3 py-3 text-right font-semibold">Baki Debet</th>
              <th className="w-[14%] px-3 py-3 text-right font-semibold">% Kol Lancar</th>
              <th className="w-[12%] px-4 py-3 text-right font-semibold">% NPL</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100 text-right text-zinc-900">
            {sgp.map((s) => (
              <tr key={s.nama}>
                <td className="break-words px-4 py-3.5 text-left font-semibold">{s.nama}</td>
                <td className="px-3 py-3.5 text-zinc-500">{juta(TARGET_BOOKING)}</td>
                <td className={`px-3 py-3.5 font-bold ${s.booking >= TARGET_BOOKING ? "text-emerald-700" : ""}`}>{juta(s.booking)}</td>
                <td className="px-3 py-3.5">{juta(s.bakiDebet)}</td>
                <td className="px-3 py-3.5">{persen(s.lancar)}</td>
                <td className="px-4 py-3.5">{persen(s.npl)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/** lihatSaja: akun Pengawas, tanpa unggah. Datanya dibatasi server ke unitnya sendiri. */
export default function RekapProduktivitas({ lihatSaja = false }) {
  const { activeUnit } = useUnit();
  const input = useRef(null);
  // bulan terakhir yang sudah bisa dinilai: bulan lalu (RaportMU tanggal 1 bulan ini)
  const terakhir = geserBulan(bulanIni(), -1);
  const [bulan, setBulan] = useState(""); // kosong selama rekap terbaru belum diketahui
  const [tersedia, setTersedia] = useState([]);
  const [simpanan, setSimpanan] = useState({}); // rekap yang sudah dibuka, per bulan
  const [unggah, setUnggah] = useState(false);
  const [pesan, setPesan] = useState(null); // { teks, peringatan }

  const rekap = simpanan[bulan];
  const memuat = !bulan || (rekap === undefined && tersedia.includes(bulan) && !pesan);

  // pertama dibuka: rekap terbaru
  useEffect(() => {
    let aktif = true;
    panggil(API)
      .then((hasil) => {
        if (!aktif) return;
        setTersedia(hasil.tersedia);
        if (hasil.rekap) setSimpanan({ [hasil.rekap.bulan]: hasil.rekap });
        setBulan(hasil.rekap?.bulan || terakhir);
      })
      .catch((err) => {
        if (!aktif) return;
        setPesan({ teks: err.message });
        setBulan(terakhir);
      });
    return () => {
      aktif = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function pilihBulan(b) {
    setPesan(null);
    setBulan(b);
    if (simpanan[b] || !tersedia.includes(b)) return;
    try {
      const hasil = await panggil(`${API}?bulan=${b}`);
      setSimpanan((s) => ({ ...s, [b]: hasil.rekap }));
    } catch (err) {
      setPesan({ teks: err.message });
    }
  }

  async function pilih(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setPesan(null);
    setUnggah(true);
    try {
      const isi = await bacaRekap(file);
      const hasil = await panggil(API, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(isi) });
      setTersedia(hasil.tersedia);
      setSimpanan((s) => ({ ...s, [isi.bulan]: hasil.rekap }));
      setBulan(isi.bulan); // bulannya dibaca dari file
    } catch (err) {
      setPesan({ teks: err?.message || "File gagal dibaca.", peringatan: err?.peringatan });
    } finally {
      setUnggah(false);
    }
  }

  // hanya unit yang aktif di bar atas
  const unit = rekap?.unit.find((u) => u.kode === activeUnit.value);

  const tombol = lihatSaja ? null : (
    <button
      type="button"
      onClick={() => input.current?.click()}
      disabled={unggah}
      className={`inline-flex h-11 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold disabled:opacity-60 ${
        rekap ? "border border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50" : "bg-[#174C40] text-white hover:bg-[#123d33]"
      }`}
    >
      {unggah ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />}
      {unggah ? "Membaca file..." : "Unggah RaportMU"}
    </button>
  );

  return (
    <div className="mx-auto w-full max-w-5xl space-y-5">
      <input ref={input} type="file" className="hidden" onChange={pilih} aria-label="File RaportMU tanggal 1" />

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 basis-56">
          <h1 className="text-lg font-bold tracking-tight text-zinc-900 sm:text-xl">Rekap Produktivitas Mikro</h1>
          <p className="mt-0.5 text-sm text-zinc-500">
            {activeUnit.name}
          </p>
        </div>
        {rekap ? tombol : null}
      </div>

      {bulan ? <PilihBulan bulan={bulan} tersedia={tersedia} terakhir={terakhir} onPilih={pilihBulan} /> : null}

      {pesan ? (
        <p
          role="alert"
          className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm ${
            pesan.peringatan ? "border-amber-300 bg-amber-50 text-amber-950" : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          <AlertTriangle size={18} className="mt-0.5 shrink-0" />
          <span>
            {pesan.teks}
            {pesan.peringatan ? " File ini tidak disimpan." : ""}
          </span>
        </p>
      ) : null}

      {memuat ? (
        <div className="space-y-3" aria-busy="true">
          <div className="h-32 animate-pulse rounded-xl bg-zinc-200/70" />
          <div className="h-48 animate-pulse rounded-xl bg-zinc-200/70" />
        </div>
      ) : !rekap ? (
        <div className="flex flex-col items-center rounded-2xl border-2 border-dashed border-zinc-300 bg-white px-6 py-10 text-center">
          <p className="text-sm font-bold text-zinc-900">Belum ada rekap {namaBulan(bulan)}</p>
          <p className="mb-4 mt-1 max-w-md text-sm text-zinc-500">
            {lihatSaja
              ? "Rekap muncul setelah Admin mengunggah RaportMU tanggal 1."
              : `Unggah RaportMU 1 ${namaBulan(geserBulan(bulan, 1))} yang berisi data akhir ${namaBulan(bulan)}. Sekali unggah untuk ${gabungLabelUnit()}, terpisah dari RaportMU harian.`}
          </p>
          {tombol}
        </div>
      ) : (
        <>
          <p className="text-sm text-zinc-600">
            Hasil kerja <b className="text-zinc-900">{namaBulan(rekap.bulan)}</b>, data {tanggalTeks(rekap.posisi)}. Nominal dalam juta rupiah.
          </p>
          {unit ? (
            <>
              <DataUnit unit={unit} />
              <DataSgp sgp={unit.sgp} />
            </>
          ) : null}
        </>
      )}
    </div>
  );
}
