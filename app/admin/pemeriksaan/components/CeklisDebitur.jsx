"use client";

import { useEffect, useRef, useState } from "react";
import { CheckSquare, Download, Loader2, Square, X } from "lucide-react";
import { LapisKembali } from "@/lib/kembali";
import { friendlyError } from "../../pk/components/pkData";
import { SELESAI, ambilCeklis, simpanCeklis } from "./data";
import LembarA4 from "./LembarA4";
import Progres from "./Progres";
import { unduhPdf } from "./pdfCeklis";
import { konfirmasi } from "@/lib/konfirmasi";

const CATATAN_STATUS = { DITOLAK: "Ditolak", EXPIRED: "Kedaluwarsa", DIVERIFIKASI: "Sudah diverifikasi" };

function Item({ nomor, dokumen, status, keterangan, onCentang, onKeterangan }) {
  const ada = SELESAI.includes(status);
  const [teks, setTeks] = useState(keterangan);
  const tunda = useRef(null); // isian yang belum disimpan
  const simpanRef = useRef(onKeterangan);
  useEffect(() => {
    simpanRef.current = onKeterangan;
  });

  function simpanSekarang() {
    if (!tunda.current) return;
    window.clearTimeout(tunda.current.jam);
    const isi = tunda.current.isi;
    tunda.current = null;
    simpanRef.current(isi);
  }

  // ditutup sebelum jeda selesai (mis. tombol back HP): tetap disimpan
  useEffect(() => () => simpanSekarang(), []);

  return (
    <li className={`rounded-xl border p-3 ${ada ? "border-emerald-300 bg-emerald-50/60" : "border-zinc-200 bg-white"}`}>
      <button
        type="button"
        role="checkbox"
        aria-checked={ada}
        onClick={onCentang}
        className="flex min-h-11 w-full items-center gap-3 text-left"
      >
        {ada ? (
          <CheckSquare className="h-6 w-6 shrink-0 text-emerald-600" />
        ) : (
          <Square className="h-6 w-6 shrink-0 text-zinc-400" />
        )}
        <span className="min-w-0 flex-1 text-sm font-semibold leading-snug text-zinc-900">
          {nomor}. {dokumen.nama}
        </span>
        {CATATAN_STATUS[status] ? (
          <span className={`shrink-0 text-xs font-medium ${ada ? "text-emerald-700" : "text-red-700"}`}>
            {CATATAN_STATUS[status]}
          </span>
        ) : null}
      </button>
      <input
        type="text"
        value={teks}
        maxLength={200}
        onChange={(e) => {
          const isi = e.target.value;
          setTeks(isi);
          window.clearTimeout(tunda.current?.jam);
          tunda.current = { isi, jam: window.setTimeout(simpanSekarang, 700) };
        }}
        onBlur={simpanSekarang}
        placeholder="Keterangan (opsional)"
        aria-label={`Keterangan ${dokumen.nama}`}
        className="mt-2 h-10 w-full rounded-lg border border-zinc-300 bg-white px-3 text-base outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100 sm:h-9 sm:text-sm"
      />
    </li>
  );
}

/** Ceklis satu debitur. Setiap centang dan keterangan langsung tersimpan. */
export default function CeklisDebitur({ pk, namaMks, unit, grup, onProgres, onClose }) {
  const [ceklis, setCeklis] = useState(null);
  const [pesan, setPesan] = useState("");
  const [menyimpan, setMenyimpan] = useState(0);
  const [tampil, setTampil] = useState("ceklis"); // HP: ceklis atau preview
  const [unduh, setUnduh] = useState(false);
  const kini = useRef({});
  const antrean = useRef(Promise.resolve());

  const semua = grup.flatMap((g) => g.dokumen);
  const status = (id) => ceklis?.[id]?.status || "BELUM";
  const ada = (id) => SELESAI.includes(status(id));
  const keterangan = (id) => ceklis?.[id]?.metadata?.keterangan || "";
  const jumlah = semua.filter((d) => ada(d.id)).length;

  function pasang(baru) {
    kini.current = baru;
    setCeklis(baru);
  }

  useEffect(() => {
    let aktif = true;
    ambilCeklis(pk.id)
      .then((data) => aktif && pasang(data))
      .catch((err) => aktif && setPesan(friendlyError(err, "Ceklis gagal dimuat.")));
    return () => {
      aktif = false;
    };
  }, [pk.id]);

  // tampilan berubah dulu, penyimpanan berurutan di belakang
  function ubah(perubahan) {
    const baru = { ...kini.current };
    perubahan.forEach(({ id, ...isi }) => {
      baru[id] = { status: "BELUM", metadata: {}, ...baru[id], ...isi };
    });
    pasang(baru);
    onProgres(pk.id, new Set(semua.filter((d) => SELESAI.includes(baru[d.id]?.status)).map((d) => d.id)));
    setPesan("");
    setMenyimpan((n) => n + 1);
    const baris = perubahan.map(({ id }) => ({ document_id: id, status: baru[id].status, metadata: baru[id].metadata }));
    antrean.current = antrean.current.then(async () => {
      try {
        await simpanCeklis(pk.id, baris);
      } catch (err) {
        setPesan(`${friendlyError(err, "Ceklis gagal disimpan.")} Perubahan terakhir dibatalkan.`);
        const asli = await ambilCeklis(pk.id).catch(() => null);
        if (asli) {
          pasang(asli);
          onProgres(pk.id, new Set(semua.filter((d) => SELESAI.includes(asli[d.id]?.status)).map((d) => d.id)));
        }
      } finally {
        setMenyimpan((n) => n - 1);
      }
    });
  }

  const centangSemua = () => ubah(semua.filter((d) => !ada(d.id)).map((d) => ({ id: d.id, status: "ADA" })));
  async function kosongkan() {
    if (!await konfirmasi(`Kosongkan ${jumlah} centang milik ${pk.nama_debitur}? Keterangan tetap tersimpan.`)) return;
    ubah(semua.filter((d) => ada(d.id)).map((d) => ({ id: d.id, status: "BELUM" })));
  }

  async function buatPdf() {
    setUnduh(true);
    try {
      await unduhPdf({ pk, namaMks, unit, grup, ada, keterangan });
    } catch (err) {
      console.error("PDF ceklis:", err);
      setPesan("PDF gagal dibuat. Coba lagi.");
    } finally {
      setUnduh(false);
    }
  }

  let nomor = 0;
  const lembar = { pk, namaMks, unit, grup, ada, keterangan };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 lg:p-6">
      <LapisKembali tutup={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Ceklis ${pk.nama_debitur}`}
        className="flex h-dvh w-full flex-col bg-zinc-50 lg:h-full lg:max-w-7xl lg:rounded-2xl"
      >
        <header className="shrink-0 space-y-2.5 border-b border-zinc-200 bg-white px-4 py-3 lg:rounded-t-2xl">
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <h2 className="truncate text-base font-bold text-zinc-900">{pk.nama_debitur}</h2>
              <p className="truncate text-xs text-zinc-500">{[pk.nomor_pk, namaMks].filter(Boolean).join(" · ")}</p>
            </div>
            <button
              type="button"
              onClick={buatPdf}
              disabled={!ceklis || unduh}
              className="inline-flex h-10 shrink-0 items-center gap-2 rounded-lg bg-[#174C40] px-3 text-sm font-semibold text-white hover:bg-[#123d33] disabled:opacity-50"
            >
              {unduh ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />} PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-zinc-600 hover:bg-zinc-100"
            >
              <X size={20} />
            </button>
          </div>
          <Progres jumlah={jumlah} total={semua.length} />
          {pesan ? <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{pesan}</p> : null}
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-zinc-100 p-1 lg:hidden">
            {[
              ["ceklis", "Isi ceklis"],
              ["preview", "Preview"],
            ].map(([id, teks]) => (
              <button
                key={id}
                type="button"
                aria-pressed={tampil === id}
                onClick={() => setTampil(id)}
                className={`h-10 rounded-lg text-sm font-semibold ${tampil === id ? "bg-white text-zinc-900 shadow-sm" : "text-zinc-600"}`}
              >
                {teks}
              </button>
            ))}
          </div>
        </header>

        {!ceklis ? (
          <div className="flex flex-1 items-center justify-center text-sm text-zinc-500">
            {pesan ? null : <Loader2 size={20} className="animate-spin" aria-label="Memuat ceklis" />}
          </div>
        ) : (
          <div className="min-h-0 flex-1 lg:grid lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
            <div className={`h-full overflow-y-auto overscroll-contain p-4 lg:block lg:border-r lg:border-zinc-200 ${tampil === "ceklis" ? "" : "hidden"}`}>
              <div className="mb-3 flex items-center gap-2">
                <p className="min-w-0 flex-1 text-xs text-zinc-500">{menyimpan ? "Menyimpan..." : "Tersimpan otomatis"}</p>
                <button
                  type="button"
                  onClick={kosongkan}
                  disabled={!jumlah}
                  className="h-10 rounded-lg px-3 text-sm font-medium text-zinc-600 hover:bg-zinc-100 disabled:opacity-40"
                >
                  Kosongkan
                </button>
                <button
                  type="button"
                  onClick={centangSemua}
                  disabled={jumlah === semua.length}
                  className="h-10 rounded-lg border border-zinc-300 bg-white px-3 text-sm font-semibold text-zinc-800 hover:bg-zinc-50 disabled:opacity-40"
                >
                  Centang semua
                </button>
              </div>
              {grup.map((g) => (
                <section key={g.judul} className="mb-5">
                  <h3 className="mb-2 flex justify-between text-sm font-bold text-[#174C40]">
                    {g.judul}
                    <span className="font-medium tabular-nums text-zinc-500">
                      {g.dokumen.filter((d) => ada(d.id)).length}/{g.dokumen.length}
                    </span>
                  </h3>
                  <ul className="space-y-2">
                    {g.dokumen.map((d) => (
                      <Item
                        key={d.id}
                        nomor={++nomor}
                        dokumen={d}
                        status={status(d.id)}
                        keterangan={keterangan(d.id)}
                        onCentang={() => ubah([{ id: d.id, status: ada(d.id) ? "BELUM" : "ADA" }])}
                        onKeterangan={(isi) =>
                          ubah([{ id: d.id, metadata: { ...kini.current[d.id]?.metadata, keterangan: isi.trim() } }])
                        }
                      />
                    ))}
                  </ul>
                </section>
              ))}
            </div>
            <div className={`h-full overflow-y-auto overscroll-contain bg-zinc-200/60 p-3 lg:block lg:p-5 ${tampil === "preview" ? "" : "hidden"}`}>
              <LembarA4 {...lembar} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
