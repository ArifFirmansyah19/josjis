"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2, TrendingUp, X } from "lucide-react";
import { LapisKembali } from "@/lib/kembali";
import { JENIS_ADVIS, dataAdvis, simpanTitipanAdvis } from "@/lib/advis-titipan";
import { konfirmasi } from "@/lib/konfirmasi";

const tombolBar =
  "h-11 min-w-0 rounded-lg border border-emerald-300/60 px-1.5 text-xs font-bold text-white hover:bg-emerald-800 sm:shrink-0 sm:px-3 sm:text-sm";
const rp = (n) => `Rp ${Math.round(n || 0).toLocaleString("id-ID")}`;

/**
 * Bilah "n dipilih" dan jendela proses untuk beberapa debitur sekaligus:
 * ubah status, buat advis, atau keduanya.
 *
 * Ceklis di tabel tidak hilang setelah diproses; debitur yang sudah punya status
 * (statusKini) tidak ikut terproses lagi kecuali diceklis di jendela.
 *
 * items: [{ key, statusKini, nama, norekPinjaman, norekTabungan, tunggakan, bade, badeJuta, mbu }]
 * opsiStatus (boleh kosong bila status diatur langsung di tabel): [{ label, options: [{ value, label }] }]
 * cekStatus(value, daftar) -> pesan kesalahan atau ""
 * simpanStatus(value, keys) -> Promise (melempar error bila gagal)
 * tanpaAdvis: hanya ubah status (akun Pengawas)
 * jenisAdvis: daftar jenis advis (bawaan milik Admin; akun MKS memakai JENIS_ADVIS_MKS)
 * aksiLain: { label, judul, onClick } atau daftarnya: tombol tambahan di bar (mis. Buka blokir, LMAP)
 * tombolUpgrade: tombol "Upgrade" yang langsung membuka pilihan status saja (tanpa advis)
 */
export default function ProsesTerpilih({
  items,
  opsiStatus = [],
  cekStatus,
  simpanStatus,
  onKosongkan,
  onAdvisDibuat,
  labelTombol = "Proses",
  teksHapus = "Status yang sudah disimpan tidak berubah.",
  tanpaAdvis = false,
  jenisAdvis = JENIS_ADVIS,
  aksiLain = null,
  tombolUpgrade = false,
}) {
  const [buka, setBuka] = useState(false); // false | "proses" | "upgrade"
  const daftarAksi = (Array.isArray(aksiLain) ? aksiLain : aksiLain ? [aksiLain] : []).filter(Boolean);
  const ringkas = daftarAksi.length > 0 || tombolUpgrade;
  const [pesan, setPesan] = useState("");

  useEffect(() => {
    if (!pesan) return undefined;
    const t = window.setTimeout(() => setPesan(""), 4500);
    return () => window.clearTimeout(t);
  }, [pesan]);

  const total = items.reduce((s, i) => s + (dataAdvis(i).nominal || 0), 0);

  return (
    <>
      {items.length ? (
        <div className={`sticky bottom-3 z-40 flex flex-wrap items-center gap-2 rounded-xl border border-emerald-800 bg-emerald-900 p-2 pl-4 text-white shadow-lg ${ringkas ? "sm:flex-nowrap" : ""}`}>
          <div className="min-w-0 flex-1" aria-live="polite">
            <p className="text-sm font-bold">{items.length} dipilih</p>
            <p className="truncate text-xs text-emerald-100">Tunggakan {rp(total)}</p>
          </div>
          <button
            type="button"
            onClick={async () => (await konfirmasi(`Hapus ceklis ${items.length} debitur? ${teksHapus}`)) && onKosongkan()}
            className="h-11 shrink-0 rounded-lg px-2.5 text-sm font-semibold text-emerald-50 hover:bg-emerald-800"
          >
            Hapus ceklis
          </button>
          {ringkas ? (
            /* HP: tombol aksi di baris sendiri, sama lebar */
            <div className="grid w-full auto-cols-fr grid-flow-col gap-1.5 sm:flex sm:w-auto sm:gap-2">
              {daftarAksi.map((aksi) => (
                <button
                  key={aksi.judul}
                  type="button"
                  onClick={aksi.onClick}
                  title={aksi.judul}
                  className={tombolBar}
                >
                  {aksi.label}
                </button>
              ))}
              {tombolUpgrade && opsiStatus.length ? (
                <button type="button" onClick={() => setBuka("upgrade")} title="Upgrade debitur yang dipilih" className={tombolBar}>
                  <span className="inline-flex items-center gap-1.5">
                    <TrendingUp size={15} /> Upgrade
                  </span>
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => setBuka("proses")}
                className="h-11 min-w-0 rounded-lg bg-white px-2 text-xs font-bold text-emerald-900 hover:bg-emerald-50 sm:shrink-0 sm:px-5 sm:text-sm"
              >
                {labelTombol}
              </button>
            </div>
          ) : (
            <button type="button" onClick={() => setBuka("proses")} className="h-11 shrink-0 rounded-lg bg-white px-5 text-sm font-bold text-emerald-900 hover:bg-emerald-50">
              {labelTombol}
            </button>
          )}
        </div>
      ) : null}

      {buka && items.length ? (
        <Jendela
          items={items}
          opsiStatus={opsiStatus}
          cekStatus={cekStatus}
          simpanStatus={simpanStatus}
          onAdvisDibuat={onAdvisDibuat}
          tanpaAdvis={tanpaAdvis || buka === "upgrade"}
          judul={buka === "upgrade" ? "Upgrade" : "Proses"}
          jenisAdvis={jenisAdvis}
          onClose={() => setBuka(false)}
          onSelesai={(teks) => {
            setBuka(false);
            setPesan(teks);
          }}
        />
      ) : null}

      {pesan ? (
        <div role="status" className="fixed inset-x-3 bottom-4 z-[300] mx-auto flex max-w-md items-start gap-2.5 rounded-xl bg-emerald-800 px-4 py-3 text-sm font-medium text-white shadow-lg">
          <CheckCircle2 size={18} className="mt-0.5 shrink-0" />
          <span className="min-w-0 break-words">{pesan}</span>
        </div>
      ) : null}
    </>
  );
}

export function JendelaProses(props) {
  return <Jendela {...props} />;
}

function Jendela({ judul = "Proses", items: semua, opsiStatus, cekStatus, simpanStatus, onAdvisDibuat, tanpaAdvis, jenisAdvis = JENIS_ADVIS, onClose, onSelesai }) {
  const router = useRouter();
  const [status, setStatus] = useState("");
  const [advis, setAdvis] = useState("");
  const [proses, setProses] = useState(false);
  const [gagal, setGagal] = useState("");
  const [ikut, setIkut] = useState(() => {
    const baru = semua.filter((i) => !i.statusKini);
    return new Set((baru.length ? baru : semua).map((i) => i.key));
  });

  const items = semua.filter((i) => ikut.has(i.key));
  const semuaIkut = items.length === semua.length;
  const ubahIkut = (key) =>
    setIkut((cur) => {
      const baru = new Set(cur);
      if (!baru.delete(key)) baru.add(key);
      return baru;
    });

  const daftar = items.map(dataAdvis);
  // debitur yang sama bisa tercentang dua kali (Data 2A dan Easycall): advisnya cukup satu
  const daftarAdvis = daftar.filter(
    (d, i) => !d.norekPinjaman || daftar.findIndex((x) => x.norekPinjaman === d.norekPinjaman) === i,
  );
  const belumLengkap = daftarAdvis.filter((d) => d.kurang.length);

  const larangAdvis = {
    ec: belumLengkap.length ? `Data belum lengkap: ${belumLengkap.map((d) => d.nama || "-").join(", ")}` : "",
    pelunasan: daftarAdvis.length > 1 ? "Hanya untuk satu debitur, karena nominalnya diisi manual" : "",
  };
  const salahStatus = status ? cekStatus?.(status, daftar) || "" : "";
  const jenis = jenisAdvis.find((j) => j.id === advis);
  const labelStatus = opsiStatus.flatMap((g) => g.options).find((o) => o.value === status)?.label;

  const tutup = () => !proses && onClose();

  async function jalankan() {
    setGagal("");
    setProses(true);
    try {
      // status disimpan dulu; bila gagal, halaman advis tidak dibuka
      if (status) await simpanStatus(status, items.map((i) => i.key));
      if (jenis) {
        simpanTitipanAdvis(daftarAdvis);
        onAdvisDibuat?.(items.map((i) => i.key));
      }
      onSelesai(status ? `${items.length} debitur disimpan sebagai ${labelStatus}.` : "");
      if (jenis) router.push(`${jenis.href}?dari=laporan`);
    } catch (err) {
      setGagal(`Status gagal disimpan. ${err?.message || ""}`.trim());
      setProses(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[250] flex items-end justify-center bg-zinc-950/50 sm:items-center sm:p-4" onMouseDown={tutup}>
      <LapisKembali tutup={tutup} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Proses data terpilih"
        onMouseDown={(e) => e.stopPropagation()}
        className="flex max-h-[92dvh] w-full flex-col rounded-t-2xl bg-white shadow-2xl sm:max-w-lg sm:rounded-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-zinc-200 px-4 py-3.5">
          <div>
            <h3 className="text-base font-bold text-zinc-900">{judul} {items.length} debitur</h3>
            <p className="mt-0.5 text-xs text-zinc-500">{tanpaAdvis ? "Pilih jenis update." : opsiStatus.length ? "Pilih status, advis, atau keduanya." : "Pilih jenis advis."}</p>
          </div>
          <button type="button" onClick={tutup} disabled={proses} aria-label="Tutup" className="-mr-1 rounded-lg p-2 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700">
            <X size={18} />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4">
          <div>
          <div className="mb-1.5 flex items-center justify-between gap-3">
            <p className="text-xs text-zinc-500">{items.length} dari {semua.length} ikut diproses kali ini</p>
            <button
              type="button"
              onClick={() => setIkut(new Set(semuaIkut ? [] : semua.map((i) => i.key)))}
              disabled={proses}
              className="min-h-11 px-1 text-xs font-semibold text-emerald-800"
            >
              {semuaIkut ? "Lepas semua" : "Ikutkan semua"}
            </button>
          </div>
          <ul className="max-h-52 divide-y divide-zinc-100 overflow-y-auto rounded-xl border border-zinc-200">
            {semua.map((i) => {
              const d = dataAdvis(i);
              return (
              <li key={i.key}>
                <label className="flex min-h-11 cursor-pointer items-start gap-3 px-3 py-2.5 text-sm">
                <input
                  type="checkbox"
                  checked={ikut.has(i.key)}
                  onChange={() => ubahIkut(i.key)}
                  disabled={proses}
                  aria-label={`Ikutkan ${d.nama || "debitur"}`}
                  className="mt-0.5 size-4 shrink-0 accent-emerald-700"
                />
                <span className="min-w-0 flex-1 break-words font-semibold text-zinc-800">
                  {d.nama || "-"}
                  {i.statusKini ? <span className="block text-xs font-normal text-emerald-700">Sudah: {i.statusKini}</span> : null}
                  {d.kurang.length ? <span className="block text-xs font-normal text-amber-700">Belum ada {d.kurang.join(", ")}</span> : null}
                </span>
                <span className="shrink-0 tabular-nums text-zinc-600">{d.nominal ? rp(d.nominal) : "-"}</span>
                </label>
              </li>
              );
            })}
          </ul>
          </div>

          {opsiStatus.length ? (
          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold text-zinc-800">Ubah status menjadi</span>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              disabled={proses}
              className="h-12 w-full rounded-xl border border-zinc-300 bg-white px-3 text-base font-medium text-zinc-800 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100 sm:text-sm"
            >
              <option value="">Tidak diubah</option>
              {opsiStatus.map((g) => (
                <optgroup key={g.label} label={g.label}>
                  {g.options.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            {salahStatus ? <span className="mt-1.5 block text-xs font-medium text-red-700">{salahStatus}</span> : null}
          </label>
          ) : null}

          {tanpaAdvis ? null : (
          <fieldset>
            <legend className="mb-1.5 text-sm font-semibold text-zinc-800">Buat advis</legend>
            <div className="space-y-2">
              {[{ id: "", nama: "Tidak membuat advis" }, ...jenisAdvis].map((j) => {
                const larang = larangAdvis[j.id] || "";
                return (
                  <label
                    key={j.id}
                    className={`flex min-h-12 items-center gap-3 rounded-xl border px-3 py-2 ${
                      advis === j.id ? "border-emerald-600 bg-emerald-50" : "border-zinc-200"
                    } ${larang ? "opacity-60" : "cursor-pointer"}`}
                  >
                    <input
                      type="radio"
                      name="jenis-advis"
                      checked={advis === j.id}
                      onChange={() => setAdvis(j.id)}
                      disabled={proses || Boolean(larang)}
                      className="size-4 shrink-0 accent-emerald-700"
                    />
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-zinc-900">{j.nama}</span>
                      {larang ? <span className="block break-words text-xs text-zinc-600">{larang}</span> : null}
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>
          )}

          {gagal ? (
            <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {gagal}
            </p>
          ) : null}
        </div>

        <div className="border-t border-zinc-200 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
          <button
            type="button"
            onClick={jalankan}
            disabled={proses || !items.length || (!status && !jenis) || Boolean(larangAdvis[advis]) || Boolean(salahStatus)}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-800 text-sm font-bold text-white hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {proses ? <Loader2 size={17} className="animate-spin" /> : null}
            {status && jenis ? `Simpan status dan buat ${jenis.nama}` : jenis ? `Buat ${jenis.nama}` : opsiStatus.length ? "Simpan status" : "Buat advis"}
          </button>
        </div>
      </div>
    </div>
  );
}
