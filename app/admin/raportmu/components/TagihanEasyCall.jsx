/* eslint-disable react-hooks/set-state-in-effect */

"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Loader2, MessageCircle } from "lucide-react";
import { useUnit } from "@/components/UnitContext";
import { cariUnit, labelUnit } from "@/lib/unit";
import { kirimGambarWa, namaFileSgp, TANPA_GAMBAR } from "./kirimGambar";

const rapikan = (v) => String(v ?? "").replace(/\s+/g, " ").trim().toLowerCase();
// "JKK 1" → nama unit di file (Master Data > Unit)
const UNIT = new Proxy({}, { get: (_, label) => cariUnit(label)?.name || "" });

/** Gambar tagihan Easy Call per SGP untuk WhatsApp, dari RaportMU maupun Detail Rek. */
export default function TagihanEasyCall({ rows, columns, formatCell, judul = "Tagihan Easy Call" }) {
  const gambarRef = useRef(null);
  const { activeUnit, units } = useUnit();
  const unitTopbar = activeUnit.label || labelUnit(activeUnit.value);
  const [unit, setUnit] = useState(unitTopbar);
  const [sgp, setSgp] = useState("ALL");
  const [mengirim, setMengirim] = useState(false);
  const [galat, setGalat] = useState("");
  // mengikuti unit aktif di bar atas
  useEffect(() => setUnit(unitTopbar), [unitTopbar]);

  const milikUnit = useMemo(() => rows.filter((r) => rapikan(r[3]) === rapikan(UNIT[unit])), [rows, unit]);
  const daftarSgp = useMemo(() => {
    const nama = new Map();
    milikUnit.forEach((r) => {
      const kunci = rapikan(r[30]);
      if (kunci && !nama.has(kunci)) nama.set(kunci, String(r[30]).trim());
    });
    return [...nama.values()].sort((a, b) => a.localeCompare(b, "id"));
  }, [milikUnit]);
  // tagihan dikirim per SGP: mulai dari SGP pertama di unit itu
  useEffect(() => setSgp(daftarSgp[0] || "ALL"), [daftarSgp]);

  const tampil = useMemo(
    () => (sgp === "ALL" ? milikUnit : milikUnit.filter((r) => rapikan(r[30]) === rapikan(sgp))),
    [milikUnit, sgp],
  );
  const namaSgp = sgp === "ALL" ? "Semua SGP" : sgp;

  async function kirim() {
    if (!gambarRef.current) return;
    setMengirim(true);
    setGalat("");
    try {
      const terkirim = await kirimGambarWa({
        elemen: gambarRef.current,
        namaFile: `${namaFileSgp(judul)}-${namaFileSgp(sgp)}.png`,
        judul: `${judul} - ${namaSgp}`,
        teks: `${unit} • ${namaSgp}`,
        pesan: [`*${judul.toUpperCase()}*`, "", `*Unit:* ${unit}`, `*SGP:* ${namaSgp}`, `*Jumlah Data:* ${tampil.length} baris`].join("\n"),
      });
      if (!terkirim) setGalat(TANPA_GAMBAR);
    } catch (err) {
      console.error("Kirim tagihan Easy Call:", err);
      setGalat(err?.message || "Screenshot gagal dibuat atau dikirim ke WhatsApp.");
    } finally {
      setMengirim(false);
    }
  }

  const pilihan = "h-11 w-full min-w-0 rounded-lg border border-zinc-300 bg-white px-2.5 text-base outline-none focus:border-emerald-600 sm:text-sm";
  return (
    <div className="space-y-3">
      <div className="grid gap-2 sm:grid-cols-[9rem_minmax(0,16rem)_auto] sm:justify-start">
        <select aria-label="Unit" value={unit} onChange={(e) => setUnit(e.target.value)} className={pilihan}>
          {units.map((x) => x.label).map((u) => (
            <option key={u} value={u}>{u}</option>
          ))}
        </select>
        <select aria-label="SGP/MKS" value={sgp} onChange={(e) => setSgp(e.target.value)} className={pilihan}>
          <option value="ALL">Semua SGP/MKS</option>
          {daftarSgp.map((n) => (
            <option key={n} value={n}>{n}</option>
          ))}
        </select>
        <button
          type="button"
          onClick={kirim}
          disabled={mengirim || !tampil.length}
          className="flex h-11 items-center justify-center gap-2 rounded-lg bg-[#174C40] px-4 text-sm font-semibold text-white hover:bg-[#123d33] disabled:opacity-50"
        >
          {mengirim ? <Loader2 className="h-4 w-4 animate-spin" /> : <MessageCircle className="h-4 w-4" />}
          {mengirim ? "Membuat gambar..." : "Kirim WhatsApp"}
        </button>
      </div>
      {galat ? <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{galat}</p> : null}

      {tampil.length ? (
        <div className="overflow-auto">
          <div ref={gambarRef} className="inline-block min-w-full bg-white p-3">
            <div className="mb-3 flex items-center justify-between gap-4 border-b border-zinc-200 pb-3">
              <div>
                <div className="text-sm font-semibold text-zinc-900">{judul}</div>
                <div className="mt-0.5 text-xs text-zinc-500">{unit} • {namaSgp}</div>
              </div>
              <div className="text-xs text-zinc-500">{tampil.length} baris</div>
            </div>
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="bg-zinc-100">
                  {["No.", ...columns.map((c) => c.header)].map((kolom) => (
                    <th key={kolom} className="whitespace-nowrap border border-zinc-300 px-3 py-2 text-left font-semibold text-zinc-700">{kolom}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {tampil.map((r, i) => (
                  <tr key={`${r[5]}-${i}`}>
                    <td className="whitespace-nowrap border border-zinc-200 px-3 py-2 text-zinc-700">{i + 1}</td>
                    {columns.map((c) => (
                      <td key={c.excel} className="whitespace-nowrap border border-zinc-200 px-3 py-2 text-zinc-700">{formatCell(r[c.index], c.excel)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <p className="py-12 text-center text-sm text-zinc-500">Tidak ada debitur untuk pilihan ini.</p>
      )}
    </div>
  );
}
