"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ZoomIn, ZoomOut } from "lucide-react";
import { identitas } from "./pdfCeklis";

const LEBAR = 794; // A4 pada 96 dpi
const sel = "border border-black px-1.5 py-[2px] align-top";

/** Preview lembar ceklis. Di layar sempit lembar diperkecil agar satu halaman terlihat utuh. */
export default function LembarA4({ pk, namaMks, unit, grup, ada, keterangan }) {
  const wadah = useRef(null);
  const kertas = useRef(null);
  const [ukuran, setUkuran] = useState({ lebar: LEBAR, tinggi: 1123 });
  const [besar, setBesar] = useState(false);

  useEffect(() => {
    const ukur = () =>
      setUkuran({ lebar: wadah.current?.clientWidth || LEBAR, tinggi: kertas.current?.offsetHeight || 1123 });
    const pengamat = new ResizeObserver(ukur);
    pengamat.observe(wadah.current);
    pengamat.observe(kertas.current);
    return () => pengamat.disconnect();
  }, []);

  const pas = Math.min(1, ukuran.lebar / LEBAR);
  const skala = besar ? 1 : pas;
  const semua = grup.flatMap((g) => g.dokumen);
  const nomor = new Map(semua.map((d, i) => [d.id, i + 1]));

  return (
    <div>
      {pas < 1 ? (
        <button
          type="button"
          onClick={() => setBesar((v) => !v)}
          className="mb-2 inline-flex h-10 items-center gap-2 rounded-lg border border-zinc-300 bg-white px-3 text-sm font-medium text-zinc-700"
        >
          {besar ? <ZoomOut size={16} /> : <ZoomIn size={16} />}
          {besar ? "Paskan ke layar" : "Perbesar"}
        </button>
      ) : null}
      <div ref={wadah} className={besar ? "overflow-x-auto" : "overflow-hidden"}>
        <div style={{ width: LEBAR * skala, height: ukuran.tinggi * skala }} className="mx-auto">
          <div
            ref={kertas}
            data-lembar
            style={{ width: LEBAR, minHeight: 1123, transform: `scale(${skala})`, transformOrigin: "top left" }}
            className="border border-zinc-300 bg-white px-[53px] py-[36px] font-sans text-[11.5px] leading-[1.35] text-black"
          >
            <h2 className="mb-3 text-center text-[15px] font-bold">CEKLIS KELENGKAPAN DOKUMEN PERJANJIAN KREDIT (PK)</h2>
            <table className="mb-3 w-full table-fixed border-collapse">
              <colgroup>
                <col style={{ width: 95 }} />
                <col />
                <col style={{ width: 87 }} />
                <col style={{ width: 208 }} />
              </colgroup>
              <tbody>
                {identitas(pk, namaMks, unit).map((b) => (
                  <tr key={b[0]}>
                    {b.map((isi, i) => (
                      <td key={i} className={`${sel} break-words ${i % 2 ? "" : "font-bold"}`}>
                        {isi}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>

            <table className="w-full table-fixed border-collapse">
              <colgroup>
                <col style={{ width: 34 }} />
                <col />
                <col style={{ width: 45 }} />
                <col style={{ width: 227 }} />
              </colgroup>
              <thead>
                <tr className="bg-zinc-200 text-left">
                  <th className={`${sel} text-center`}>No</th>
                  <th className={sel}>Dokumen</th>
                  <th className={`${sel} text-center`}>Ada</th>
                  <th className={sel}>Keterangan</th>
                </tr>
              </thead>
              {grup.map((g) => (
                <tbody key={g.judul}>
                  <tr className="bg-zinc-100">
                    <td colSpan={4} className={`${sel} font-bold`}>
                      {g.judul}
                    </td>
                  </tr>
                  {g.dokumen.map((d) => (
                    <tr key={d.id}>
                      <td className={`${sel} text-center`}>{nomor.get(d.id)}</td>
                      <td className={sel}>{d.nama}</td>
                      <td className={sel}>
                        {ada(d.id) ? <Check size={14} strokeWidth={3} className="mx-auto" aria-label="Ada" /> : null}
                      </td>
                      <td className={`${sel} break-words`}>{keterangan(d.id)}</td>
                    </tr>
                  ))}
                </tbody>
              ))}
            </table>

            <p className="mt-3 font-bold">
              Kelengkapan dokumen: {semua.filter((d) => ada(d.id)).length} dari {semua.length}
            </p>
            <div className="mt-3 grid grid-cols-2 text-center">
              {["Petugas Pemeriksa", "Mengetahui / Menyetujui"].map((t) => (
                <div key={t}>
                  <p>{t}</p>
                  <p className="mt-16">(........................................)</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
