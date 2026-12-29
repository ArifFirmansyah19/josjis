"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Download, FileSpreadsheet, Loader2, Save, Search, Upload } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useUnit } from "@/components/UnitContext";
import { STATUS, bacaFile, buatExcel, posisi, tampilan } from "./komitmenDg2a";
import { teksJumlahPerUnit } from "@/components/agf-kurang/agfKurang";

const isian =
  "h-11 w-full min-w-0 rounded-lg border border-zinc-300 bg-white px-3 text-base text-zinc-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100 sm:text-sm";
const hariIni = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
const tanggalPanjang = (iso) =>
  new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));
const WARNA = { UPGRADE: "bg-emerald-100 text-emerald-900", "STAY DOWNGRADE": "bg-amber-100 text-amber-900" };
const TABEL = "komitmen_dg2a";
const KOLOM_SINKRON = "id, status";
const SERVER = (b) => ({ status: b.status });

const angkaId = (n) => Number(n || 0).toLocaleString("id-ID", { maximumFractionDigits: 2 });

/**
 * Rek AGF, bade, dan tunggakan tidak ada di file DG to 2A; diambil dari file RaportMU terakhir
 * (hanya untuk Admin) berdasarkan nomor rekening pinjaman.
 */
function useRinciRaport(aktif) {
  const [peta, setPeta] = useState(null);
  useEffect(() => {
    if (!aktif) return undefined;
    let hidup = true;
    (async () => {
      try {
        const res = await fetch("/api/admin/raportmu", { credentials: "same-origin", cache: "no-store" });
        const { file } = (await res.json().catch(() => ({}))) || {};
        if (!res.ok || !file?.id) return;
        const r2 = await fetch(`/api/admin/raportmu?id=${encodeURIComponent(file.id)}`, { credentials: "same-origin", cache: "no-store" });
        const isi = await r2.json().catch(() => null);
        if (!hidup || !r2.ok || !Array.isArray(isi?.baris)) return;
        const m = new Map();
        isi.baris.forEach((r) => {
          const rek = String(r?.[5] ?? "").replace(/\.0+$/, "").replace(/\D/g, "");
          if (rek)
            m.set(rek, {
              agf: String(r?.[25] ?? "").replace(/\.0+$/, "").trim(),
              bade: Number(r?.[8]) || 0,
              tunggakan: Number(r?.[24]) || 0,
            });
        });
        setPeta(m);
      } catch {
        // tanpa RaportMU, kolom tambahan tampil "-"
      }
    })();
    return () => {
      hidup = false;
    };
  }, [aktif]);
  return peta;
}

function Status({ nilai }) {
  return (
    <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${WARNA[nilai] || "bg-red-50 text-red-700"}`}>{nilai || "Belum diisi"}</span>
  );
}

/** Satu debitur: data dari file dan pilihan kolom W. */
function Kartu({ b, isi, onUbah, rinci }) {
  const t = b.t;
  const r = rinci?.get(String(t.rekening || "").replace(/\D/g, ""));
  return (
    <li className={`min-w-0 rounded-xl border bg-white ${isi.ubah ? "border-amber-300 ring-1 ring-amber-200" : "border-zinc-200"}`}>
      <div className="flex items-start justify-between gap-3 px-4 pt-3">
        <p className="min-w-0 break-words text-sm font-bold text-zinc-900">{t.nama || "-"}</p>
        <span className="shrink-0 rounded-full bg-zinc-100 px-2.5 py-0.5 text-xs font-semibold text-zinc-700">
          {t.produk} · Kol {t.kol || "-"}
        </span>
      </div>
      <dl className="grid grid-cols-2 gap-x-3 gap-y-2 px-4 py-3">
        <div className="min-w-0">
          <dt className="text-xs text-zinc-500">Rek pinjaman</dt>
          <dd className="break-all text-sm font-medium tabular-nums text-zinc-900">{t.rekening}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-xs text-zinc-500">CIF</dt>
          <dd className="break-all text-sm font-medium tabular-nums text-zinc-900">{t.cif || "-"}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-xs text-zinc-500">Rek AGF</dt>
          <dd className="break-all text-sm font-medium tabular-nums text-zinc-900">{r?.agf || "-"}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-xs text-zinc-500">Bade</dt>
          <dd className="text-sm font-medium tabular-nums text-zinc-900">{r ? `${angkaId(r.bade)} jt` : "-"}</dd>
        </div>
        <div className="col-span-2 min-w-0">
          <dt className="text-xs text-zinc-500">Total tunggakan</dt>
          <dd className={`text-sm font-medium tabular-nums ${r?.tunggakan ? "font-bold text-red-700" : "text-zinc-900"}`}>
            {r ? `Rp ${angkaId(Math.round(r.tunggakan))}` : "-"}
          </dd>
        </div>
      </dl>
      <label className="block border-t border-zinc-100 bg-zinc-50/70 px-4 py-3">
        <span className="mb-1 block text-xs font-semibold text-zinc-700">Upgrade Kol 1 / Stay Downgrade</span>
        <select value={isi.status || ""} onChange={(e) => onUbah(e.target.value || null)} className={isian}>
          <option value="">Belum diisi</option>
          {STATUS.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </label>
    </li>
  );
}

/** Pratinjau isi Excel: tabel di layar lebar, daftar ringkas di HP. */
function Pratinjau({ daftar, isian: isi }) {
  return (
    <>
      <ol className="divide-y divide-zinc-100 md:hidden">
        {daftar.map((b, n) => (
          <li key={b.id} className="flex items-start gap-3 py-3">
            <span className="w-6 shrink-0 text-right text-sm tabular-nums text-zinc-500">{n + 1}</span>
            <div className="min-w-0 flex-1">
              <p className="break-words text-sm font-semibold text-zinc-900">{b.t.nama}</p>
              <p className="text-xs tabular-nums text-zinc-600">
                {b.t.rekening} · CIF {b.t.cif} · {b.t.produk} · Kol {b.t.kol}
              </p>
              <div className="mt-1">
                <Status nilai={isi[b.id].status} />
              </div>
            </div>
          </li>
        ))}
      </ol>
      <table className="hidden w-full border-collapse text-sm tabular-nums text-zinc-900 md:table">
        <thead>
          <tr>
            {["No", "cifno", "acctno", "lnacn1", "Produk_2", "bikole", "UPGRADE KOL 1 / STAY DOWNGRADE"].map((k) => (
              <th key={k} className="border border-zinc-400 bg-zinc-100 px-2 py-1.5 text-left font-semibold">
                {k}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {daftar.map((b, n) => (
            <tr key={b.id}>
              <td className="border border-zinc-300 px-2 py-1.5 text-center">{n + 1}</td>
              <td className="border border-zinc-300 px-2 py-1.5">{b.t.cif}</td>
              <td className="border border-zinc-300 px-2 py-1.5">{b.t.rekening}</td>
              <td className="border border-zinc-300 px-2 py-1.5">{b.t.nama}</td>
              <td className="border border-zinc-300 px-2 py-1.5 text-center">{b.t.produk}</td>
              <td className="border border-zinc-300 px-2 py-1.5 text-center">{b.t.kol}</td>
              <td className={`border border-zinc-300 px-2 py-1.5 font-semibold ${isi[b.id].status ? "" : "bg-amber-50 text-amber-800"}`}>
                {isi[b.id].status || "belum diisi"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

/** peran ADMIN: unggah, isi, unduh. PENGAWAS: isi dan unduh unitnya. */
export default function LaporanKomitmenDg2a({ peran = "ADMIN" }) {
  const bisaImpor = peran === "ADMIN";
  const { activeUnit, units } = useUnit();
  const unit = activeUnit.value;
  const input = useRef(null);
  const [data, setData] = useState(null); // { unit, baris }
  const [isi, setIsi] = useState({}); // id -> { status, ubah }
  const [galat, setGalat] = useState("");
  const [pesan, setPesan] = useState(null);
  const [proses, setProses] = useState("");
  const [tab, setTab] = useState("isi");
  const [cari, setCari] = useState("");
  const [saring, setSaring] = useState("");
  const rinci = useRinciRaport(peran === "ADMIN");

  const muat = useCallback(async () => {
    setGalat("");
    const { data: baris, error } = await supabase
      .from("komitmen_dg2a")
      .select("id, urut, rekening, data, status")
      .eq("unit_kode", unit)
      .order("urut");
    if (error) {
      console.error("Komitmen DG 2A:", error);
      setGalat("Data gagal dimuat. Periksa koneksi internet, lalu coba lagi.");
      return;
    }
    setData({ unit, baris: baris.map((b) => ({ ...b, t: tampilan(b.data) })) });
    setIsi(Object.fromEntries(baris.map((b) => [b.id, { status: b.status, ubah: false }])));
  }, [unit]);

  useEffect(() => {
    setData(null);
    setPesan(null);
    muat();
  }, [muat]);


  // perubahan dari Admin atau Pengawas lain ikut tampil: diperiksa tiap 30 detik dan saat halaman dibuka lagi
  const isiRef = useRef(isi);
  isiRef.current = isi;
  useEffect(() => {
    const periksa = async () => {
      if (document.visibilityState !== "visible") return;
      const { data: kini, error } = await supabase.from(TABEL).select(KOLOM_SINKRON).eq("unit_kode", unit);
      if (error) return;
      const lama = isiRef.current;
      const adaUbah = Object.values(lama).some((s) => s.ubah);
      const idSama = kini.length === Object.keys(lama).length && kini.every((b) => lama[b.id]);
      if (!idSama) {
        if (!adaUbah) muat(); // Admin mengunggah file baru
        return;
      }
      setIsi((cur) => {
        let beda = false;
        const baru = { ...cur };
        kini.forEach((b) => {
          const s = cur[b.id];
          if (s.ubah) return;
          const server = SERVER(b);
          if (Object.keys(server).some((k) => (server[k] || "") !== (s[k] || ""))) {
            baru[b.id] = { ...s, ...server };
            beda = true;
          }
        });
        return beda ? baru : cur;
      });
    };
    const jam = window.setInterval(periksa, 30000);
    document.addEventListener("visibilitychange", periksa);
    window.addEventListener("focus", periksa);
    return () => {
      window.clearInterval(jam);
      document.removeEventListener("visibilitychange", periksa);
      window.removeEventListener("focus", periksa);
    };
  }, [unit, muat]);

  const baris = data?.unit === unit ? data.baris : null;
  const jumlahUbah = Object.values(isi).filter((s) => s.ubah).length;

  useEffect(() => {
    if (!jumlahUbah) return undefined;
    const tahan = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", tahan);
    return () => window.removeEventListener("beforeunload", tahan);
  }, [jumlahUbah]);

  const tampil = useMemo(() => {
    const kata = cari.trim().toLowerCase();
    return (baris || []).filter((b) => {
      const s = isi[b.id]?.status || "";
      return (!saring || (saring === "BELUM" ? !s : s === saring)) && (!kata || [b.t.nama, b.t.rekening, b.t.cif].some((v) => v.toLowerCase().includes(kata)));
    });
  }, [baris, isi, saring, cari]);
  const hitung = (s) => (baris || []).filter((b) => (isi[b.id]?.status || "") === s).length;

  async function simpan({ diam = false } = {}) {
    const ubahan = Object.entries(isi).filter(([, s]) => s.ubah);
    if (!ubahan.length) return true;
    setProses("simpan");
    setPesan(null);
    try {
      for (let i = 0; i < ubahan.length; i += 10) {
        const bagian = ubahan.slice(i, i + 10);
        const hasil = await Promise.all(bagian.map(([id, s]) => supabase.from("komitmen_dg2a").update({ status: s.status || null }).eq("id", id).select("id")));
        const gagal = hasil.find((h) => h.error || !h.data?.length);
        if (gagal) throw gagal.error || new Error("kosong");
        setIsi((cur) => {
          const baru = { ...cur };
          bagian.forEach(([id]) => (baru[id] = { ...baru[id], ubah: false }));
          return baru;
        });
      }
      if (!diam) setPesan({ teks: `${ubahan.length} isian tersimpan.` });
      return true;
    } catch (err) {
      console.error("Simpan Komitmen DG 2A:", err);
      setPesan({ teks: "Sebagian isian gagal disimpan. Bila sudah lewat pukul 00.00, data kemarin sudah dikosongkan; impor file hari ini. Bila belum, coba simpan lagi.", galat: true });
      return false;
    } finally {
      setProses("");
    }
  }

  async function impor(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (jumlahUbah && !(await simpan({ diam: true }))) return;
    setProses("impor");
    setPesan(null);
    try {
      const hasil = await bacaFile(file);
      const { error } = await supabase.rpc("komitmen_dg2a_impor", { p_nama_file: file.name, p_baris: hasil.baris });
      if (error) throw Object.assign(new Error("Data gagal disimpan ke database."), { asal: error });
      await muat();
      setPesan({ teks: `File terbaca: ${teksJumlahPerUnit(hasil.jumlah)}. Isian yang sudah ada tetap dipakai.` });
    } catch (err) {
      console.error("Impor Komitmen DG 2A:", err?.asal || err);
      setPesan({ teks: err.message || "File gagal dibaca.", galat: true });
    } finally {
      setProses("");
    }
  }

  async function unduh() {
    if (!(await simpan({ diam: true }))) return;
    setProses("unduh");
    try {
      const [{ saveAs }, blob] = await Promise.all([import("file-saver"), buatExcel(baris.map((b) => ({ data: b.data, status: isi[b.id].status })))]);
      saveAs(blob, `Komitmen Debitur Downgrade to 2A ${activeUnit.name} ${hariIni().split("-").reverse().join("-")}.xlsx`);
    } catch (err) {
      console.error("Unduh Komitmen DG 2A:", err);
      setPesan({ teks: "File Excel gagal dibuat. Periksa koneksi internet, lalu coba lagi.", galat: true });
    } finally {
      setProses("");
    }
  }

  const tombolImpor = (
    <button
      type="button"
      onClick={() => input.current?.click()}
      disabled={!!proses}
      className={`inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold disabled:opacity-60 sm:flex-none ${
        baris?.length ? "border border-zinc-300 bg-white text-zinc-800 hover:bg-zinc-50" : "bg-[#174C40] text-white hover:bg-[#123d33]"
      }`}
    >
      {proses === "impor" ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />}
      {proses === "impor" ? "Membaca file..." : "Unggah Excel"}
    </button>
  );

  return (
    <div className={`mx-auto w-full max-w-5xl space-y-4 ${jumlahUbah ? "pb-24" : ""}`}>
      <input ref={input} type="file" accept=".xlsx,.xls,.xlsb" className="hidden" onChange={impor} aria-label="File Komitmen DG to 2A" />

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-lg font-bold tracking-tight text-zinc-900 sm:text-xl">Komitmen Debitur DG to 2A</h1>
          <p className="mt-0.5 text-sm text-zinc-600">
            {activeUnit.name}, {tanggalPanjang(hariIni())}
            {baris?.[0] ? `. Data posisi ${posisi(baris[0].data)}` : ""}
          </p>
        </div>
        {baris?.length ? (
          <div className="flex w-full gap-2 sm:w-auto">
            {bisaImpor ? tombolImpor : null}
            <button
              type="button"
              onClick={unduh}
              disabled={!!proses}
              className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-[#174C40] px-4 text-sm font-semibold text-white hover:bg-[#123d33] disabled:opacity-60 sm:flex-none"
            >
              {proses === "unduh" ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />} Unduh Excel
            </button>
          </div>
        ) : null}
      </div>

      {pesan ? (
        <p
          role={pesan.galat ? "alert" : "status"}
          className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm ${
            pesan.galat ? "border-red-200 bg-red-50 text-red-700" : "border-emerald-200 bg-emerald-50 text-emerald-900"
          }`}
        >
          {pesan.galat ? <AlertTriangle size={18} className="mt-0.5 shrink-0" /> : <CheckCircle2 size={18} className="mt-0.5 shrink-0" />}
          <span className="min-w-0 break-words">{pesan.teks}</span>
        </p>
      ) : null}

      {galat ? (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <p>{galat}</p>
          <button type="button" onClick={muat} className="mt-3 h-11 rounded-lg border border-red-300 bg-white px-4 font-semibold">
            Coba lagi
          </button>
        </div>
      ) : !baris ? (
        <p className="flex items-center justify-center gap-2 py-16 text-sm text-zinc-600">
          <Loader2 size={18} className="animate-spin" /> Memuat data...
        </p>
      ) : !baris.length ? (
        <div className="flex flex-col items-center rounded-2xl border-2 border-dashed border-zinc-300 bg-white px-6 py-10 text-center">
          <FileSpreadsheet size={28} className="text-zinc-400" />
          <p className="mt-2 text-sm font-bold text-zinc-900">Belum ada data Komitmen DG to 2A hari ini</p>
          <p className="mb-4 mt-1 max-w-md text-sm text-zinc-600">
            {bisaImpor
              ? `Unggah file dari cluster. Kolom mbu disaring otomatis ke unit ${units.map((u) => u.shortName).join(" / ")}. Data dikosongkan setiap pukul 00.00.`
              : "Data muncul setelah Admin mengunggah file hari ini. Data dikosongkan setiap pukul 00.00."}
          </p>
          {bisaImpor ? tombolImpor : null}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {[
              ["Debitur", baris.length, ""],
              ["Upgrade", hitung("UPGRADE"), "text-emerald-800"],
              ["Stay downgrade", hitung("STAY DOWNGRADE"), "text-amber-800"],
              ["Belum diisi", hitung(""), hitung("") ? "text-red-700" : ""],
            ].map(([label, n, warna]) => (
              <div key={label} className="rounded-xl border border-zinc-200 bg-white px-3.5 py-3">
                <p className="text-sm text-zinc-600">{label}</p>
                <p className={`text-xl font-bold tabular-nums ${warna || "text-zinc-900"}`}>{n}</p>
              </div>
            ))}
          </div>

          <div role="group" aria-label="Tampilan" className="grid grid-cols-2 gap-1 rounded-xl bg-zinc-200/70 p-1 sm:inline-grid">
            {[
              ["isi", "Isi data"],
              ["pratinjau", "Pratinjau hasil"],
            ].map(([id, teks]) => (
              <button
                key={id}
                type="button"
                aria-pressed={tab === id}
                onClick={() => setTab(id)}
                className={`h-11 rounded-lg px-5 text-sm font-semibold ${tab === id ? "bg-white text-zinc-900 shadow-sm" : "text-zinc-600"}`}
              >
                {teks}
              </button>
            ))}
          </div>

          {tab === "pratinjau" ? (
            <section aria-label="Pratinjau hasil" className="rounded-xl border border-zinc-200 bg-white px-4 py-3">
              <p className="mb-2 text-sm text-zinc-600">Sebagian kolom saja yang ditampilkan. File Excel berisi kolom A sampai W seperti file cluster, dengan isian di kolom W.</p>
              <Pratinjau daftar={baris} isian={isi} />
            </section>
          ) : (
            <>
              <div className="flex flex-col gap-2 sm:flex-row">
                <select value={saring} onChange={(e) => setSaring(e.target.value)} aria-label="Saring isian" className={`${isian} sm:w-52`}>
                  <option value="">Semua isian</option>
                  <option value="BELUM">Belum diisi</option>
                  {STATUS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
                <div className="relative min-w-0 flex-1">
                  <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
                  <input type="search" value={cari} onChange={(e) => setCari(e.target.value)} placeholder="Cari nama, rekening, CIF" aria-label="Cari debitur" className={`${isian} pl-9`} />
                </div>
              </div>
              {tampil.length ? (
                <ul className="grid gap-3 md:grid-cols-2">
                  {tampil.map((b) => (
                    <Kartu
                      key={b.id}
                      b={b}
                      rinci={rinci}
                      isi={isi[b.id]}
                      onUbah={(status) => setIsi((cur) => ({ ...cur, [b.id]: { status, ubah: true } }))}
                    />
                  ))}
                </ul>
              ) : (
                <p className="rounded-xl border border-dashed border-zinc-300 bg-white px-6 py-12 text-center text-sm text-zinc-600">Tidak ada debitur yang cocok.</p>
              )}
            </>
          )}
        </>
      )}

      {jumlahUbah ? (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-zinc-200 bg-white/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 shadow-lg backdrop-blur lg:left-[var(--lebar-menu,260px)]">
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
            <p className="min-w-0 text-sm font-semibold text-amber-900">{jumlahUbah} isian belum disimpan</p>
            <button
              type="button"
              onClick={() => simpan()}
              disabled={!!proses}
              className="inline-flex h-11 shrink-0 items-center gap-2 rounded-lg bg-[#174C40] px-5 text-sm font-bold text-white hover:bg-[#123d33] disabled:opacity-60"
            >
              {proses === "simpan" ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} Simpan data
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
