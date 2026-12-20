"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";

const LEBAR_ASLI = 794; // A4 pada 96 dpi

/** Pratinjau halaman pertama PDF: pas layar (kecil) atau ukuran asli yang bisa digeser. */
export default function PratinjauMagi({ blob, galat }) {
  const bingkai = useRef(null);
  const kanvas = useRef(null);
  const [asli, setAsli] = useState(false);
  const [lebar, setLebar] = useState(0);
  const [gagal, setGagal] = useState("");
  const [siap, setSiap] = useState(false);

  useEffect(() => {
    const el = bingkai.current;
    if (!el) return undefined;
    const amati = new ResizeObserver(([e]) => setLebar(Math.floor(e.contentRect.width)));
    amati.observe(el);
    return () => amati.disconnect();
  }, []);

  const tampil = asli ? LEBAR_ASLI : Math.min(lebar, LEBAR_ASLI);
  useEffect(() => {
    if (!blob || !tampil) return undefined;
    let batal = false;
    let tugas;
    let gambar;
    (async () => {
      try {
        const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
        pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.mjs";
        tugas = pdfjs.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) });
        const halaman = await (await tugas.promise).getPage(1);
        if (batal) return;
        const tajam = Math.min(Math.max(window.devicePixelRatio || 1, 1.5), 3);
        const pandang = halaman.getViewport({ scale: (tampil / halaman.getViewport({ scale: 1 }).width) * tajam });
        // digambar di kanvas terpisah dulu supaya tidak berkedip saat mengetik
        const lembar = document.createElement("canvas");
        lembar.width = Math.round(pandang.width);
        lembar.height = Math.round(pandang.height);
        gambar = halaman.render({ canvasContext: lembar.getContext("2d"), viewport: pandang });
        await gambar.promise;
        const k = kanvas.current;
        if (batal || !k) return;
        k.width = lembar.width;
        k.height = lembar.height;
        k.getContext("2d").drawImage(lembar, 0, 0);
        setGagal("");
        setSiap(true);
      } catch (err) {
        if (batal) return;
        console.error("Pratinjau MAGI:", err);
        setGagal("Pratinjau gagal ditampilkan. PDF tetap bisa diunduh.");
      }
    })();
    return () => {
      batal = true;
      gambar?.cancel?.();
      tugas?.destroy?.();
    };
  }, [blob, tampil]);

  return (
    <section aria-label="Pratinjau formulir" className="rounded-xl border border-zinc-200 bg-white p-3 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold text-zinc-900">Pratinjau formulir</h3>
        <div role="group" aria-label="Ukuran pratinjau" className="grid grid-cols-2 gap-1 rounded-xl bg-zinc-100 p-1">
          {[
            [false, "Pas layar"],
            [true, "Ukuran asli"],
          ].map(([nilai, teks]) => (
            <button
              key={teks}
              type="button"
              aria-pressed={asli === nilai}
              onClick={() => setAsli(nilai)}
              className={`h-11 rounded-lg px-4 text-sm font-semibold ${asli === nilai ? "bg-white text-zinc-900 shadow-sm" : "text-zinc-600"}`}
            >
              {teks}
            </button>
          ))}
        </div>
      </div>
      {galat || gagal ? (
        <p role="alert" className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {galat || gagal}
        </p>
      ) : null}
      <div ref={bingkai} className="overflow-auto rounded-lg border border-zinc-200 bg-zinc-100" style={asli ? { maxHeight: "80dvh" } : undefined}>
        {siap ? null : (
          <p className="flex items-center justify-center gap-2 py-16 text-sm text-zinc-500">
            <Loader2 size={18} className="animate-spin" /> Menyiapkan pratinjau...
          </p>
        )}
        <canvas
          ref={kanvas}
          role="img"
          aria-label="Formulir AII MAGI yang sudah terisi"
          className={siap ? "mx-auto block max-w-none bg-white" : "hidden"}
          style={{ width: tampil, height: (tampil * 297) / 210 }}
        />
      </div>
    </section>
  );
}
