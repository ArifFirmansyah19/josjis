"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowLeft, CheckCircle2, ChevronRight, Loader2, RefreshCw, Search } from "lucide-react";
import { useUnit } from "@/components/UnitContext";
import { kirimBlokir } from "@/components/admin/BukaBlokir";
import { useKembali } from "@/lib/kembali";
import { useKerjaan } from "@/lib/kerjaan";
import { cariHalaman } from "@/components/Sidebar";
import CeklisDebitur from "../pemeriksaan/components/CeklisDebitur";
import Progres from "../pemeriksaan/components/Progres";
import { konfirmasi } from "@/lib/konfirmasi";

const RINGKAS = 5;
const PER_HALAMAN = 25;

const teksUmur = (hari) => (hari === null || hari === undefined ? "" : hari === 0 ? "hari ini" : `${hari.toLocaleString("id-ID")} hari`);
const TITIK = { merah: "bg-red-600", kuning: "bg-amber-500", biasa: "bg-zinc-300" };
const WARNA_UMUR = { merah: "text-red-700 font-semibold", kuning: "text-amber-800 font-medium", biasa: "text-zinc-500" };
const ARTI = { merah: "Mendesak", kuning: "Perlu perhatian", biasa: "Dipantau" };

/** Warna dan ikon modul pekerjaan, sama dengan menu samping. */
function modul(href) {
  const h = cariHalaman(href);
  return { warna: h?.section?.warna || "#6EE7B7", Ikon: h?.item?.icon || null, nama: h?.section?.label || h?.item?.label || "" };
}

function IkonModul({ href, besar = false }) {
  const { warna, Ikon } = modul(href);
  return (
    <span
      className={`flex shrink-0 items-center justify-center rounded-xl text-[#123B32] ${besar ? "h-10 w-10" : "h-9 w-9"}`}
      style={{ backgroundColor: `${warna}45` }}
      aria-hidden
    >
      {Ikon ? <Ikon size={besar ? 19 : 17} strokeWidth={2.1} /> : null}
    </span>
  );
}

export default function MyWorkPage() {
  const { activeUnit } = useUnit();
  // ganti unit = mulai lagi dari ringkasan
  return <Kerjaan key={activeUnit.value} activeUnit={activeUnit} />;
}

function Kerjaan({ activeUnit }) {
  const { data, memuat, galat, ulang } = useKerjaan(activeUnit.value, 30_000);
  const [pilih, setPilih] = useState("");
  const [ceklis, setCeklis] = useState(null);
  const [beres, setBeres] = useState(() => new Set()); // dibereskan dari sini, sebelum daftar dimuat ulang
  const [progresKini, setProgresKini] = useState({}); // ceklis yang diisi dari sini: { pkId: jumlah }
  const [pesan, setPesan] = useState("");
  const atas = useRef(null);
  useKembali(() => setPilih(""), Boolean(pilih));

  useEffect(() => {
    if (pilih) atas.current?.scrollIntoView({ block: "start" });
  }, [pilih]);

  const kategori = (data?.kategori || []).map((k) => {
    const item = k.item
      .filter((i) => !beres.has(i.id))
      .map((i) => (i.progres && i.id in progresKini ? { ...i, progres: { ...i.progres, jumlah: progresKini[i.id] } } : i))
      .filter((i) => !i.progres || i.progres.jumlah < i.progres.total);
    return { ...k, item, merah: item.filter((i) => i.tingkat === "merah").length };
  });
  const ada = kategori.filter((k) => k.item.length || k.galat);
  const mendesak = [...kategori].filter((k) => k.merah).sort((a, b) => b.merah - a.merah);
  const jumlahMerah = mendesak.reduce((n, k) => n + k.merah, 0);
  const dibuka = kategori.find((k) => k.id === pilih);

  async function tutupBlokir(item) {
    if (!await konfirmasi(`Blokiran ${item.nama} sudah ditutup dan kembali ke nilai awal?`)) return;
    setPesan("");
    try {
      await kirimBlokir("PATCH", { id: item.id, unit_kode: activeUnit.code, action: "tutup", ditutup: true });
      setBeres((s) => new Set(s).add(item.id));
      ulang();
    } catch (err) {
      setPesan(err.message);
    }
  }

  const aksi = { onCeklis: setCeklis, onTutup: tutupBlokir };

  return (
    <div ref={atas} className="mx-auto w-full max-w-6xl scroll-mt-24 space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold tracking-tight text-zinc-900 sm:text-xl">My Work</h1>
          <p className="mt-0.5 text-sm text-zinc-500">{activeUnit.name}</p>
        </div>
        <button
          type="button"
          onClick={ulang}
          disabled={memuat}
          aria-label="Muat ulang"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50 disabled:opacity-60 sm:h-10 sm:w-10"
        >
          <RefreshCw size={16} className={memuat ? "animate-spin" : ""} />
        </button>
      </div>

      {galat || pesan ? (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {pesan || galat}
        </p>
      ) : null}

      {!data ? (
        galat ? null : (
          <div className="space-y-3" aria-busy="true">
            <div className="h-20 animate-pulse rounded-xl bg-zinc-200/70" />
            <div className="h-44 animate-pulse rounded-xl bg-zinc-200/70" />
            <div className="h-64 animate-pulse rounded-xl bg-zinc-200/70" />
          </div>
        )
      ) : dibuka ? (
        <Rinci key={dibuka.id} k={dibuka} onKembali={() => setPilih("")} {...aksi} />
      ) : (
        <>
          {jumlahMerah ? (
            <div role="status" className="flex items-start gap-3 rounded-xl border border-red-300 bg-red-50 px-4 py-3.5 text-red-900">
              <AlertTriangle size={20} className="mt-0.5 shrink-0 text-red-700" />
              <div className="min-w-0">
                <p className="text-base font-bold">{jumlahMerah.toLocaleString("id-ID")} pekerjaan mendesak</p>
                <p className="mt-0.5 text-sm">
                  {mendesak
                    .slice(0, 3)
                    .map((k) => `${k.judul} ${k.merah}`)
                    .join(", ")}
                  {mendesak.length > 3 ? `, dan ${mendesak.length - 3} jenis lainnya` : ""}.
                </p>
              </div>
            </div>
          ) : ada.length ? (
            <div role="status" className="flex items-center gap-3 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3.5 text-sm font-semibold text-emerald-900">
              <CheckCircle2 size={20} className="shrink-0 text-emerald-700" /> Tidak ada pekerjaan yang mendesak.
            </div>
          ) : null}

          <section aria-label="Ringkasan pekerjaan" className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
            {kategori.map((k) => (
              <button
                key={k.id}
                type="button"
                onClick={() => setPilih(k.id)}
                disabled={!k.item.length}
                style={{ borderTopColor: modul(k.halaman).warna }}
                className={`flex min-h-28 flex-col justify-between rounded-2xl border border-t-4 bg-white px-3.5 py-3 text-left shadow-sm disabled:opacity-60 ${
                  k.merah ? "border-x-red-200 border-b-red-200 enabled:hover:bg-red-50/40" : "border-x-zinc-200 border-b-zinc-200 enabled:hover:bg-zinc-50"
                }`}
              >
                <span className="flex items-start justify-between gap-2">
                  <span className="text-sm font-semibold leading-snug text-zinc-800">{k.judul}</span>
                  <IkonModul href={k.halaman} />
                </span>
                <span className="mt-2 flex items-baseline justify-between gap-2">
                  <span className={`text-2xl font-bold tabular-nums ${k.item.length ? "text-zinc-900" : "text-zinc-400"}`}>
                    {k.galat ? "-" : k.item.length.toLocaleString("id-ID")}
                  </span>
                  {k.merah ? <span className="text-xs font-semibold text-red-700">{k.merah} mendesak</span> : null}
                  {k.galat ? <span className="text-xs text-red-700">Gagal dimuat</span> : null}
                </span>
              </button>
            ))}
          </section>

          {ada.length === 0 ? (
            <div className="rounded-xl border border-dashed border-zinc-300 bg-white px-6 py-12 text-center">
              <CheckCircle2 size={28} className="mx-auto text-emerald-700" />
              <p className="mt-3 text-sm font-semibold text-zinc-900">Semua pekerjaan di unit ini sudah beres</p>
            </div>
          ) : (
            <div className="space-y-4">
              {ada
                .filter((k) => k.item.length)
                .sort((a, b) => Boolean(b.merah) - Boolean(a.merah))
                .map((k) => (
                  <section key={k.id} className="overflow-hidden rounded-2xl border border-zinc-200 bg-white">
                    <Judul k={k} />
                    <Daftar item={k.item.slice(0, RINGKAS)} {...aksi} />
                    {k.item.length > RINGKAS ? (
                      <button
                        type="button"
                        onClick={() => setPilih(k.id)}
                        className="h-12 w-full border-t border-zinc-200 text-sm font-semibold text-[#174C40] hover:bg-zinc-50"
                      >
                        Lihat semua ({k.item.length.toLocaleString("id-ID")})
                      </button>
                    ) : null}
                  </section>
                ))}
            </div>
          )}
        </>
      )}

      {ceklis ? (
        <CeklisDebitur
          key={ceklis.pk.id}
          pk={ceklis.pk}
          namaMks={ceklis.namaMks}
          grup={ceklis.grup}
          unit={data.unit}
          onProgres={(pkId, ids) => setProgresKini((p) => ({ ...p, [pkId]: ids.size }))}
          onClose={() => {
            setCeklis(null);
            ulang();
          }}
        />
      ) : null}
    </div>
  );
}

function Judul({ k }) {
  const { warna, nama } = modul(k.halaman);
  return (
    <header className="flex items-center gap-3 border-b border-zinc-200 px-4 py-3" style={{ boxShadow: `inset 4px 0 0 ${warna}` }}>
      <IkonModul href={k.halaman} besar />
      <div className="min-w-0 flex-1">
        <h2 className="text-[15px] font-bold text-zinc-900">{k.judul}</h2>
        <p className="mt-0.5 text-xs text-zinc-500">
          {nama ? `${nama}. ` : ""}
          {k.aturan}
        </p>
      </div>
      {k.merah ? (
        <span className="shrink-0 rounded-full bg-red-100 px-2.5 py-1 text-xs font-bold text-red-800">{k.merah} mendesak</span>
      ) : (
        <span className="shrink-0 rounded-full bg-zinc-100 px-2.5 py-1 text-xs font-semibold text-zinc-700">{k.item.length}</span>
      )}
    </header>
  );
}

function Rinci({ k, onKembali, ...aksi }) {
  const [cari, setCari] = useState("");
  const [tingkat, setTingkat] = useState("");
  const [tampil, setTampil] = useState(PER_HALAMAN);
  const kata = cari.trim().toLowerCase();
  const item = k.item.filter((i) => (!tingkat || i.tingkat === tingkat) && (!kata || `${i.nama} ${i.info}`.toLowerCase().includes(kata)));

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="button" onClick={onKembali} className="inline-flex h-11 items-center gap-2 text-sm font-semibold text-zinc-700 hover:text-zinc-950">
          <ArrowLeft size={17} /> Semua pekerjaan
        </button>
        <Link href={k.halaman} className="inline-flex h-11 items-center gap-1 text-sm font-semibold text-[#174C40] hover:underline">
          Buka halamannya <ChevronRight size={16} />
        </Link>
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_13rem]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <input
            type="search"
            value={cari}
            onChange={(e) => {
              setCari(e.target.value);
              setTampil(PER_HALAMAN);
            }}
            placeholder="Cari nama atau keterangan"
            aria-label="Cari pekerjaan"
            className="h-11 w-full rounded-lg border border-zinc-300 bg-white pl-9 pr-3 text-base outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100 sm:text-sm"
          />
        </div>
        <select
          value={tingkat}
          onChange={(e) => {
            setTingkat(e.target.value);
            setTampil(PER_HALAMAN);
          }}
          aria-label="Tingkat"
          className="h-11 w-full rounded-lg border border-zinc-300 bg-white px-3 text-base outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100 sm:text-sm"
        >
          <option value="">Semua tingkat</option>
          {Object.entries(ARTI).map(([v, teks]) => (
            <option key={v} value={v}>
              {teks} ({k.item.filter((i) => i.tingkat === v).length})
            </option>
          ))}
        </select>
      </div>
      <section className="overflow-hidden rounded-xl border border-zinc-200 bg-white">
        <Judul k={k} />
        {item.length ? (
          <Daftar item={item.slice(0, tampil)} {...aksi} />
        ) : (
          <p className="px-4 py-10 text-center text-sm text-zinc-500">
            {k.item.length ? "Tidak ada yang cocok." : "Semua sudah beres."}
          </p>
        )}
        {item.length > tampil ? (
          <button
            type="button"
            onClick={() => setTampil((n) => n + PER_HALAMAN)}
            className="h-12 w-full border-t border-zinc-200 text-sm font-semibold text-[#174C40] hover:bg-zinc-50"
          >
            Tampilkan lagi ({(item.length - tampil).toLocaleString("id-ID")})
          </button>
        ) : null}
      </section>
    </div>
  );
}

function Daftar({ item, onCeklis, onTutup }) {
  const [sibuk, setSibuk] = useState("");

  return (
    <ul className="divide-y divide-zinc-100">
      {item.map((i) => {
        const isi = (
          <>
            <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${TITIK[i.tingkat]}`} aria-label={ARTI[i.tingkat]} role="img" />
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 break-words text-sm font-semibold text-zinc-900">{i.nama || "Tanpa nama"}</span>
                <span className={`shrink-0 text-xs tabular-nums ${WARNA_UMUR[i.tingkat]}`}>{teksUmur(i.umur)}</span>
              </span>
              {i.info ? <span className="mt-0.5 block break-words text-xs leading-5 text-zinc-600">{i.info}</span> : null}
              {i.progres ? (
                <span className="mt-1.5 block sm:max-w-xs">
                  <Progres {...i.progres} />
                </span>
              ) : null}
            </span>
          </>
        );
        const kelas = "flex min-w-0 flex-1 items-start gap-3 px-4 py-3 text-left hover:bg-zinc-50 focus-visible:bg-zinc-50 focus-visible:outline-none";
        return (
          <li key={i.id} className="flex items-stretch">
            {i.ceklis ? (
              <button type="button" onClick={() => onCeklis(i.ceklis)} className={kelas}>
                {isi}
                <ChevronRight size={17} className="mt-0.5 shrink-0 text-zinc-400" />
              </button>
            ) : (
              <Link href={i.href} className={kelas}>
                {isi}
                <ChevronRight size={17} className="mt-0.5 shrink-0 text-zinc-400" />
              </Link>
            )}
            {i.bisaDitutup ? (
              <span className="flex shrink-0 items-center pr-3">
                <button
                  type="button"
                  disabled={Boolean(sibuk)}
                  onClick={async () => {
                    setSibuk(i.id);
                    await onTutup(i);
                    setSibuk("");
                  }}
                  aria-label={`Tutup blokiran ${i.nama}`}
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#174C40] px-3 text-xs font-semibold text-[#174C40] hover:bg-emerald-50 disabled:opacity-60"
                >
                  {sibuk === i.id ? <Loader2 size={14} className="animate-spin" /> : null} Sudah ditutup
                </button>
              </span>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
