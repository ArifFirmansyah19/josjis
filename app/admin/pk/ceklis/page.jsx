"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, ChevronLeft, ChevronRight, Loader2, MessageCircle, RefreshCw, Save, Search, X } from "lucide-react";
import { useUnit } from "@/components/UnitContext";
import PilihKelompok from "@/components/PilihKelompok";
import { friendlyError, resolveUnit } from "../components/pkData";
import { ITEM, kekurangan, muatCeklis, nilaiCeklis, simpanCeklis, tagihanNotaris } from "./data";

const isian =
  "h-11 w-full min-w-0 rounded-lg border border-zinc-300 bg-white px-3 text-base text-zinc-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100 sm:text-sm";
const rupiah = (n) => `Rp ${Math.round(Number(n) || 0).toLocaleString("id-ID")}`;
const tanggalId = (iso) =>
  iso ? new Date(`${String(iso).slice(0, 10)}T00:00:00`).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" }) : "";
const hariIni = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
const PER_HALAMAN = 30;

export default function CeklisDataPkPage() {
  const { activeUnit } = useUnit();
  return <CeklisUnit key={activeUnit.value} activeUnit={activeUnit} />;
}

function CeklisUnit({ activeUnit }) {
  const [data, setData] = useState(null);
  const [memuat, setMemuat] = useState(true);
  const [galat, setGalat] = useState("");
  const [cari, setCari] = useState("");
  const [kelompok, setKelompok] = useState("SEMUA");
  const [tampil, setTampil] = useState(PER_HALAMAN);
  const [buka, setBuka] = useState(null); // { daftar: [pkId], i }

  const muat = useCallback(async () => {
    setMemuat(true);
    setGalat("");
    try {
      // unit dari pilihan di bar atas (sama seperti Kelengkapan Dokumen PK)
      const unit = activeUnit.id ? { id: activeUnit.id } : await resolveUnit(activeUnit);
      if (!unit?.id) throw new Error("Unit aktif tidak ditemukan. Pilih unit di bar atas.");
      setData(await muatCeklis(unit.id));
    } catch (err) {
      console.error("Ceklis Data PK:", err);
      setGalat(friendlyError(err, "Data PK gagal dimuat."));
    } finally {
      setMemuat(false);
    }
  }, [activeUnit]);

  useEffect(() => {
    muat();
  }, [muat]);

  const baris = useMemo(
    () =>
      (data || []).map((d) => {
        const v = nilaiCeklis(d);
        const kurang = kekurangan(v);
        const berlaku = ITEM.filter(([k]) => !v.tidakBerlaku[k]);
        return { d, v, kurang, selesai: berlaku.filter(([k]) => v.nilai[k]).length, total: berlaku.length };
      }),
    [data],
  );

  const tersaring = useMemo(() => {
    const kata = cari.trim().toLowerCase();
    return baris.filter(
      (b) =>
        (kelompok === "SEMUA" || (kelompok === "LENGKAP" ? !b.kurang.length : b.kurang.length > 0)) &&
        (!kata || [b.d.pk.nama_debitur, b.d.pk.nomor_pk, b.d.pk.rekening_kredit].some((x) => String(x || "").toLowerCase().includes(kata))),
    );
  }, [baris, cari, kelompok]);

  useEffect(() => setTampil(PER_HALAMAN), [cari, kelompok]);

  const petaBaris = useMemo(() => new Map(baris.map((b) => [b.d.pk.id, b])), [baris]);
  const lengkap = baris.filter((b) => !b.kurang.length).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold tracking-tight text-zinc-900 sm:text-xl">Ceklis Data PK</h1>
          <p className="text-sm text-zinc-600">{activeUnit.label || activeUnit.name}. Ketuk debitur untuk mengisi ceklis.</p>
        </div>
        <button
          type="button"
          onClick={muat}
          disabled={memuat}
          className="inline-flex h-11 items-center gap-2 rounded-lg border border-zinc-300 bg-white px-4 text-sm font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-50"
        >
          <RefreshCw size={15} className={memuat ? "animate-spin" : ""} /> Muat ulang
        </button>
      </div>

      {galat ? (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {galat}
        </p>
      ) : null}

      <PilihKelompok
        nilai={kelompok}
        onUbah={setKelompok}
        opsi={[
          ["SEMUA", "Semua", baris.length],
          ["BELUM", "Belum lengkap", baris.length - lengkap],
          ["LENGKAP", "Lengkap", lengkap],
        ]}
      />
      <div className="relative">
        <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
        <input
          type="search"
          value={cari}
          onChange={(e) => setCari(e.target.value)}
          placeholder="Cari nama, nomor PK, rekening"
          aria-label="Cari debitur"
          className={`${isian} pl-9`}
        />
      </div>

      {memuat && !data ? (
        <p className="flex items-center justify-center gap-2 rounded-xl border border-zinc-200 bg-white px-6 py-12 text-sm text-zinc-600">
          <Loader2 size={16} className="animate-spin" /> Memuat data PK...
        </p>
      ) : tersaring.length ? (
        <>
          <ul className="grid gap-2 lg:grid-cols-2">
            {tersaring.slice(0, tampil).map((b, n) => (
              <li key={b.d.pk.id} className="min-w-0">
                <button
                  type="button"
                  onClick={() => setBuka({ daftar: tersaring.map((x) => x.d.pk.id), i: n })}
                  className={`flex w-full min-w-0 items-center gap-3 rounded-xl border bg-white px-3.5 py-2.5 text-left hover:bg-zinc-50 ${
                    b.kurang.length ? "border-amber-200" : "border-emerald-200"
                  }`}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold text-zinc-900">{b.d.pk.nama_debitur || "-"}</span>
                    <span className="mt-0.5 block truncate text-xs text-zinc-500">
                      {b.v.kredit || "-"} · {b.d.pk.nomor_pk || "Nomor PK belum ada"}
                    </span>
                    <span
                      className={`mt-1 flex w-fit max-w-full items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        b.kurang.length ? "bg-amber-100 text-amber-900" : "bg-emerald-100 text-emerald-900"
                      }`}
                    >
                      {b.kurang.length ? <AlertTriangle size={12} className="shrink-0" aria-hidden /> : <CheckCircle2 size={12} className="shrink-0" aria-hidden />}
                      <span className="min-w-0 truncate">{b.kurang.length ? `Belum: ${b.kurang.join(", ")}` : "Lengkap"}</span>
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block text-base font-bold tabular-nums text-zinc-900">
                      {b.selesai}/{b.total}
                    </span>
                    <span className="block text-[11px] text-zinc-500">selesai</span>
                  </span>
                  <ChevronRight size={16} className="shrink-0 text-zinc-400" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
          {tersaring.length > tampil ? (
            <button
              type="button"
              onClick={() => setTampil((t) => t + PER_HALAMAN)}
              className="h-11 w-full rounded-lg border border-zinc-300 bg-white text-sm font-semibold text-zinc-700 hover:bg-zinc-50"
            >
              Tampilkan lagi ({tersaring.length - tampil} tersisa)
            </button>
          ) : null}
        </>
      ) : (
        <p className="rounded-xl border border-dashed border-zinc-300 bg-white px-6 py-12 text-center text-sm text-zinc-600">
          {data && !data.length ? "Belum ada data PK di unit ini." : "Tidak ada debitur yang cocok."}
        </p>
      )}

      {buka ? (
        <ModalCeklis
          daftar={buka.daftar}
          indeks={buka.i}
          setIndeks={(i) => setBuka((cur) => (i === null || !cur ? null : { ...cur, i }))}
          petaBaris={petaBaris}
          unitNama={activeUnit.name || activeUnit.label}
          onTersimpan={muat}
        />
      ) : null}
    </div>
  );
}

function BarisCeklis({ label, centang, onUbah, terkunci, catatan, tidakBerlaku, isiTetap, children }) {
  return (
    <div className={`border-b border-zinc-200 last:border-b-0 ${tidakBerlaku ? "bg-zinc-50" : ""}`}>
      <label className={`flex min-h-12 items-center gap-3 px-4 py-2 ${terkunci || tidakBerlaku ? "" : "cursor-pointer"}`}>
        <span className="min-w-0 flex-1">
          <span className={`block text-sm font-bold uppercase tracking-wide ${tidakBerlaku ? "text-zinc-400" : "text-zinc-900"}`}>{label}</span>
          {tidakBerlaku ? <span className="block text-xs text-zinc-500">Tidak berlaku: {tidakBerlaku}</span> : null}
          {!tidakBerlaku && catatan ? <span className="block text-xs text-zinc-500">{catatan}</span> : null}
        </span>
        {tidakBerlaku ? (
          <span className="shrink-0 rounded-md bg-zinc-200 px-2 py-1 text-[11px] font-semibold text-zinc-600">N/A</span>
        ) : (
          <input
            type="checkbox"
            checked={Boolean(centang)}
            disabled={terkunci}
            onChange={(e) => onUbah?.(e.target.checked)}
            aria-label={label}
            className="h-6 w-6 shrink-0 accent-emerald-700 disabled:opacity-70"
          />
        )}
      </label>
      {(!tidakBerlaku || isiTetap) && children ? <div className="px-4 pb-3">{children}</div> : null}
    </div>
  );
}

function ModalCeklis({ daftar, indeks, setIndeks, petaBaris, unitNama, onTersimpan }) {
  const id = daftar[indeks];
  const b = petaBaris.get(id);
  const [ubah, setUbah] = useState({});
  const [menyimpan, setMenyimpan] = useState(false);
  const [galat, setGalat] = useState("");
  const [info, setInfo] = useState("");
  const sentuh = useRef(null);
  const isiRef = useRef(null);
  const tagihanRef = useRef(null);
  const [kirimWa, setKirimWa] = useState(false);
  const adaUbah = Object.keys(ubah).length > 0;

  useEffect(() => {
    setUbah({});
    setGalat("");
    setInfo("");
    isiRef.current?.scrollTo?.({ top: 0 });
  }, [id]);

  useEffect(() => {
    const lama = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = lama;
    };
  }, []);

  const simpan = useCallback(async () => {
    if (!b || !Object.keys(ubah).length) return true;
    setMenyimpan(true);
    setGalat("");
    try {
      await simpanCeklis(b.d, ubah);
      setUbah({});
      setInfo("Ceklis tersimpan.");
      await onTersimpan();
      return true;
    } catch (err) {
      console.error("Simpan ceklis PK:", err);
      setGalat(friendlyError(err, "Ceklis gagal disimpan."));
      return false;
    } finally {
      setMenyimpan(false);
    }
  }, [b, ubah, onTersimpan]);

  const pindah = async (arah) => {
    const ke = indeks + arah;
    if (ke < 0 || ke >= daftar.length) return;
    if (adaUbah && !(await simpan())) return;
    setIndeks(ke);
  };
  const tutup = async () => {
    if (adaUbah && !(await simpan())) return;
    setIndeks(null);
  };

  useEffect(() => {
    const tombol = (e) => {
      if (e.key === "Escape") tutup();
      const tag = e.target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "ArrowLeft") pindah(-1);
      if (e.key === "ArrowRight") pindah(1);
    };
    window.addEventListener("keydown", tombol);
    return () => window.removeEventListener("keydown", tombol);
  });

  if (!b) return null;
  const d = b.d;
  const p = d.pk;
  const dasar = b.v;
  // tampilan dengan perubahan yang belum disimpan
  const nilai = { ...dasar.nilai };
  ["kelengkapan", "cleansing", "materai", "jiwa", "notaris", "kebakaran", "agunan", "migrasi"].forEach((k) => {
    if (k in ubah) nilai[k] = ubah[k];
  });
  const objek = "objek" in ubah ? ubah.objek : dasar.objek;
  const migrasiJenis = "migrasiJenis" in ubah ? ubah.migrasiJenis : dasar.migrasiJenis;
  const tanggalSerah = "tanggalSerah" in ubah ? ubah.tanggalSerah : dasar.tanggalSerah;
  nilai.serah = Boolean(tanggalSerah);
  const tidakBerlaku = {
    ...dasar.tidakBerlaku,
    kebakaran: !dasar.adaIkat ? dasar.tidakBerlaku.kebakaran : objek === "KEBUN" ? "Agunan kebun / tanah, tidak kena" : "",
  };
  const v = { ...dasar, nilai, objek, tidakBerlaku };
  const kurang = kekurangan(v);
  const set = (patch) => {
    setInfo("");
    setUbah((cur) => ({ ...cur, ...patch }));
  };
  const tagihan = tagihanNotaris(d);

  async function kirimTagihan() {
    if (!tagihanRef.current) return;
    setKirimWa(true);
    setGalat("");
    try {
      const { kirimGambarWa, TANPA_GAMBAR } = await import("@/app/admin/raportmu/components/kirimGambar");
      const teks = [
        "*PEMBAYARAN ADVIS NOTARIS*",
        "",
        `*Debitur:* ${p.nama_debitur || "-"}`,
        `*No. PK:* ${p.nomor_pk || "-"}`,
        ...tagihan.flatMap((t) => ["", `*Notaris:* ${t.notaris}`, `*Nominal:* ${rupiah(t.total)}`, `*Rek tujuan:* ${t.rekening || "-"}${t.va ? " (VA)" : ""}`]),
      ].join("\n");
      const ok = await kirimGambarWa({
        elemen: tagihanRef.current,
        namaFile: `Advis-Notaris-${String(p.nama_debitur || "debitur").replace(/[^\w]+/g, "-")}.png`,
        judul: `Advis notaris ${p.nama_debitur || ""}`,
        teks,
        pesan: teks,
      });
      if (!ok) setGalat(TANPA_GAMBAR);
    } catch (err) {
      if (err?.name !== "AbortError") setGalat(err?.message || "Gambar gagal dibuat atau dikirim ke WhatsApp.");
    } finally {
      setKirimWa(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/40 sm:items-center sm:p-4" onClick={tutup}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Ceklis ${p.nama_debitur || "PK"}`}
        onClick={(e) => e.stopPropagation()}
        onTouchStart={(e) => {
          const t = e.touches[0];
          sentuh.current = { x: t.clientX, y: t.clientY };
        }}
        onTouchEnd={(e) => {
          const awal = sentuh.current;
          sentuh.current = null;
          const tag = e.target?.tagName;
          if (!awal || tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
          const t = e.changedTouches[0];
          const dx = t.clientX - awal.x;
          if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(t.clientY - awal.y) * 1.5) pindah(dx < 0 ? 1 : -1);
        }}
        className="flex max-h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-xl sm:rounded-2xl"
      >
        <div className="flex items-start gap-2 border-b border-zinc-200 px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium text-zinc-500">
              PK {indeks + 1} dari {daftar.length}
            </p>
            <h2 className="break-words text-base font-bold text-zinc-900">{p.nama_debitur || "-"}</h2>
            <p className="mt-0.5 break-words text-xs text-zinc-600">
              {v.kredit || "-"} · {p.nomor_pk || "Nomor PK belum ada"}
              {p.rekening_kredit ? ` · ${p.rekening_kredit}` : ""}
            </p>
          </div>
          <button type="button" onClick={tutup} aria-label="Tutup" className="-mr-1 flex h-11 w-11 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100">
            <X size={20} />
          </button>
        </div>

        <div ref={isiRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
          {kurang.length ? (
            <div role="status" className="flex gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2.5 text-sm text-amber-900">
              <AlertTriangle size={18} className="mt-0.5 shrink-0" aria-hidden />
              <span>
                <b>Belum lengkap.</b> Masih kurang: {kurang.join(", ")}.
              </span>
            </div>
          ) : (
            <div role="status" className="flex items-center gap-2 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2.5 text-sm font-semibold text-emerald-900">
              <CheckCircle2 size={18} aria-hidden /> Semua ceklis sudah lengkap.
            </div>
          )}

          <div className="overflow-hidden rounded-xl border border-zinc-300">
            <BarisCeklis
              label="Kelengkapan dok"
              centang={nilai.kelengkapan}
              onUbah={(x) => set({ kelengkapan: x })}
              catatan={`${d.dok.ada} dari ${d.dok.total} dokumen tercentang di Kelengkapan Dokumen PK`}
            />
            <BarisCeklis label="Cleansing" centang={nilai.cleansing} onUbah={(x) => set({ cleansing: x })} catatan="Sama dengan status cleansing agunan di Data PK" />
            <BarisCeklis label="Materai" centang={nilai.materai} onUbah={(x) => set({ materai: x })} catatan="Sama dengan isian materai di Data PK" />
            <BarisCeklis
              label="Advis jiwa"
              centang={nilai.jiwa}
              terkunci={v.kredit === "KUM"}
              onUbah={(x) => set({ jiwa: x })}
              catatan={v.kredit === "KUM" ? "KUM: dibayar otomatis oleh sistem" : "Centang bila advis asuransi jiwa sudah dibayar"}
            />
            <BarisCeklis
              label="Advis notaris"
              centang={nilai.notaris}
              onUbah={(x) => set({ notaris: x })}
              tidakBerlaku={tidakBerlaku.notaris}
              catatan="Sama dengan status bayar pengikatan di Data PK"
            >
              {tagihan.length ? (
                <div className="space-y-2">
                  <div ref={tagihanRef} className="space-y-2 rounded-lg border border-zinc-200 bg-white p-3 text-sm">
                    <p className="font-bold text-zinc-900">Pembayaran Advis Notaris</p>
                    <p className="text-xs text-zinc-600">
                      {p.nama_debitur} · {p.nomor_pk || "-"} · {unitNama}
                    </p>
                    {tagihan.map((t, n) => (
                      <dl key={n} className="grid grid-cols-[7.5rem_1fr] gap-x-2 gap-y-1 border-t border-zinc-100 pt-2">
                        <dt className="text-zinc-500">Notaris</dt>
                        <dd className="font-semibold text-zinc-900">{t.notaris}</dd>
                        <dt className="text-zinc-500">Nominal</dt>
                        <dd className="font-bold tabular-nums text-zinc-900">{rupiah(t.total)}</dd>
                        <dt className="text-zinc-500">Rek tujuan</dt>
                        <dd className="break-all font-mono text-zinc-900">
                          {t.rekening || "-"}
                          {t.va ? " (Virtual Account)" : ""}
                        </dd>
                        {t.rincian.map((r, k) => (
                          <dd key={k} className="col-span-2 text-xs text-zinc-600">
                            {r.jenis || "Pengikatan"}: {r.agunan || "-"} · {rupiah(r.biaya)}
                          </dd>
                        ))}
                      </dl>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={kirimTagihan}
                    disabled={kirimWa}
                    className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#174C40] px-4 text-sm font-semibold text-white hover:bg-[#123d33] disabled:opacity-50"
                  >
                    {kirimWa ? <Loader2 size={16} className="animate-spin" /> : <MessageCircle size={16} />} Kirim data bayar ke WhatsApp
                  </button>
                </div>
              ) : (
                <p className="text-xs text-amber-800">Biaya dan notaris belum diisi di Data PK.</p>
              )}
            </BarisCeklis>
            <BarisCeklis
              label="Advis kebakaran"
              centang={nilai.kebakaran}
              onUbah={(x) => set({ kebakaran: x })}
              tidakBerlaku={tidakBerlaku.kebakaran}
              isiTetap={dasar.adaIkat}
              catatan="Hanya untuk agunan rumah / bangunan"
            >
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-zinc-700">Jenis agunan utama yang diikat</span>
                <select value={objek || ""} onChange={(e) => set({ objek: e.target.value })} className={isian}>
                  <option value="">Pilih jenis agunan</option>
                  <option value="BANGUNAN">Rumah / bangunan (kena advis kebakaran)</option>
                  <option value="KEBUN">Kebun / tanah kosong (tidak kena)</option>
                </select>
              </label>
            </BarisCeklis>
            <BarisCeklis label="Agunan" centang={nilai.agunan} onUbah={(x) => set({ agunan: x })} catatan="Centang bila agunan sudah diterima dan dicek" />
            <BarisCeklis
              label="Migrasi"
              centang={nilai.migrasi}
              onUbah={(x) => set({ migrasi: x, ...(x && !migrasiJenis ? { migrasiJenis: "LENGKAP" } : {}) })}
              catatan={nilai.migrasi ? "Sudah dimigrasi" : "Belum dimigrasi"}
            >
              {nilai.migrasi ? (
                <div role="radiogroup" aria-label="Jenis migrasi" className="grid grid-cols-2 gap-2">
                  {[
                    ["LENGKAP", "Migrasi lengkap"],
                    ["LEGAL", "Hanya legal"],
                  ].map(([k, teks]) => (
                    <label
                      key={k}
                      className={`flex h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border text-sm font-semibold ${
                        migrasiJenis === k ? "border-emerald-700 bg-emerald-50 text-emerald-900" : "border-zinc-300 text-zinc-700"
                      }`}
                    >
                      <input type="radio" name="jenis-migrasi" checked={migrasiJenis === k} onChange={() => set({ migrasiJenis: k })} className="accent-emerald-700" />
                      {teks}
                    </label>
                  ))}
                </div>
              ) : null}
            </BarisCeklis>
            <BarisCeklis
              label="Penyerahan notaris"
              centang={nilai.serah}
              onUbah={(x) => set({ tanggalSerah: x ? tanggalSerah || hariIni() : "" })}
              tidakBerlaku={tidakBerlaku.serah}
              catatan={tanggalSerah ? `Sertifikat diserahkan ke notaris ${tanggalId(tanggalSerah)}` : "Sertifikat belum diserahkan ke notaris"}
            >
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-zinc-700">Tanggal penyerahan sertifikat</span>
                <input type="date" value={tanggalSerah || ""} onChange={(e) => set({ tanggalSerah: e.target.value })} className={isian} />
              </label>
            </BarisCeklis>
          </div>

          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-zinc-700">Catatan</span>
            <textarea
              value={"catatan" in ubah ? ubah.catatan : d.ceklis?.catatan || ""}
              onChange={(e) => set({ catatan: e.target.value })}
              rows={2}
              maxLength={500}
              className="w-full resize-y rounded-lg border border-zinc-300 px-3 py-2 text-base outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100 sm:text-sm"
            />
          </label>
          {galat ? (
            <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              {galat}
            </p>
          ) : null}
          {info ? <p className="text-sm font-semibold text-emerald-800">{info}</p> : null}
        </div>

        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 border-t border-zinc-200 px-3 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))]">
          <button
            type="button"
            onClick={() => pindah(-1)}
            disabled={indeks === 0 || menyimpan}
            className="inline-flex h-11 min-w-0 items-center justify-center gap-1 whitespace-nowrap rounded-lg border border-zinc-300 bg-white px-2 text-sm font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-40"
          >
            <ChevronLeft size={16} /> Sebelumnya
          </button>
          <button
            type="button"
            onClick={simpan}
            disabled={!adaUbah || menyimpan}
            className="inline-flex h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-emerald-700 px-3 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-40"
          >
            {menyimpan ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />} Simpan
          </button>
          <button
            type="button"
            onClick={() => pindah(1)}
            disabled={indeks >= daftar.length - 1 || menyimpan}
            className="inline-flex h-11 min-w-0 items-center justify-center gap-1 whitespace-nowrap rounded-lg border border-zinc-300 bg-white px-2 text-sm font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-40"
          >
            Berikutnya <ChevronRight size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}
