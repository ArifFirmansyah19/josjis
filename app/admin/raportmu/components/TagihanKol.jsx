/* eslint-disable react-hooks/set-state-in-effect */

"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { Loader2, MessageCircle } from "lucide-react";
import { useUnit } from "@/components/UnitContext";
import { KOL_LEBIH_1, prosesKol } from "@/lib/raportmu-lokal";
import { kirimGambarWa, namaFileSgp, TANPA_GAMBAR } from "./kirimGambar";
import { cariUnit, labelUnit } from "@/lib/unit";

const DISPLAY_COLUMNS = [
  { excel: "F", index: 5, label: "acctno" },
  { excel: "G", index: 6, label: "nama" },
  { excel: "H", index: 7, label: "limit" },
  { excel: "I", index: 8, label: "bade" },
  { excel: "O", index: 14, label: "produk" },
  { excel: "L", index: 11, label: "kol" },
  { excel: "T", index: 19, label: "angsuran" },
  { excel: "Y", index: 24, label: "total_tgg" },
  { excel: "Z", index: 25, label: "AGF1" },
  { excel: "AA", index: 26, label: "Saldo_AGF1" },
  { excel: "AB", index: 27, label: "Kecukupan_Saldo" },
  { excel: "AC", index: 28, label: "Easy_Coll" },
  { excel: "AE", index: 30, label: "nama_mks" },
];

const SGP_COLUMN_INDEX = 30;
const EASY_COLUMN_INDEX = 28;

function normalize(value) {
  return String(value ?? "")
    .trim()
    .toLowerCase();
}

// "JKK 1" → nama unit di Master Data > Unit (sama dengan nama di file RaportMU)
function getUnitName(unit) {
  return cariUnit(unit)?.name || "";
}

function formatDecimalI(value) {
  if (value === null || value === undefined || value === "") {
    return "";
  }

  const number = Number(value);

  if (Number.isNaN(number)) {
    return String(value);
  }

  return number.toFixed(2);
}

function formatRupiah(value) {
  if (value === null || value === undefined || value === "") {
    return "";
  }

  const number = Number(value);

  if (Number.isNaN(number)) {
    return String(value);
  }

  return new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 0,
  }).format(number);
}

function formatY(value) {
  if (value === null || value === undefined || value === "") {
    return "";
  }

  const number = Number(value);

  if (Number.isNaN(number)) {
    return String(value);
  }

  return new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 0,
  }).format(number);
}

function formatCell(column, value) {
  if (value === null || value === undefined) {
    return "";
  }

  if (column.excel === "F" || column.excel === "Z") {
    return String(value);
  }

  if (column.excel === "I") {
    return formatDecimalI(value);
  }

  if (column.excel === "T" || column.excel === "AA") {
    return formatRupiah(value);
  }

  if (column.excel === "Y") {
    return formatY(value);
  }

  return String(value);
}

function isEasyRow(row) {
  const value = normalize(row?.[EASY_COLUMN_INDEX]);

  return value.includes("easy 50k") || value.includes("easy 200k");
}

function getUniqueSgp(rows) {
  const values = [];

  for (const row of rows) {
    const value = String(row?.[SGP_COLUMN_INDEX] ?? "").trim();

    if (!value) {
      continue;
    }

    if (!values.some((item) => normalize(item) === normalize(value))) {
      values.push(value);
    }
  }

  return values;
}

function getRowKey(row, index) {
  const values = DISPLAY_COLUMNS.map((column) => row?.[column.index]);

  return `${index}-${JSON.stringify(values)}`;
}

// file: hasil bacaRaport (data RaportMU yang sudah dibaca)
export default function TagihanKol({ file }) {
  const captureRef = useRef(null);

  const { activeUnit, units } = useUnit();
  const unitTopbar = activeUnit.label || labelUnit(activeUnit.value);
  const [unit, setUnit] = useState(unitTopbar);
  // mengikuti unit aktif di bar atas
  useEffect(() => setUnit(unitTopbar), [unitTopbar]);
  const [selectedSgp, setSelectedSgp] = useState("");
  const [kol, setKol] = useState("");
  const [capturing, setCapturing] = useState(false);
  const [error, setError] = useState("");

  const dataRows = useMemo(
    () => prosesKol(file, getUnitName(unit)).data.filter((row) => !kol || String(row[11]).trim().toUpperCase() === kol),
    [file, unit, kol],
  );
  const sgpOptions = useMemo(() => getUniqueSgp(prosesKol(file, getUnitName(unit)).data), [file, unit]);

  // tagihan dikirim per SGP: mulai dari SGP pertama di unit itu
  useEffect(() => setSelectedSgp(sgpOptions[0] || "ALL"), [sgpOptions]);

  const filteredRows = useMemo(
    () =>
      selectedSgp === "ALL"
        ? dataRows
        : dataRows.filter((row) => normalize(row?.[SGP_COLUMN_INDEX]) === normalize(selectedSgp)),
    [dataRows, selectedSgp],
  );

  /**
   * Gambar tabel dikirim lewat WhatsApp.
   */
  async function handleWhatsApp() {
    if (!captureRef.current) {
      setError("Area laporan belum tersedia.");
      return;
    }

    if (filteredRows.length === 0) {
      setError("Tidak ada data untuk SGP yang dipilih.");
      return;
    }

    setCapturing(true);
    setError("");

    try {
      const sgp = selectedSgp === "ALL" ? "Semua SGP" : selectedSgp;

      const message = [
        `*TAGIHAN KOL ${kol || "> 1"}*`,
        "",
        `*Unit:* ${unit}`,
        `*SGP:* ${sgp}`,
        `*Jumlah Data:* ${filteredRows.length} baris`,
      ].join("\n");

      const terkirim = await kirimGambarWa({
        elemen: captureRef.current,
        namaFile: `Tagihan-Kol-${namaFileSgp(selectedSgp)}.png`,
        judul: `Tagihan Kol - ${sgp}`,
        teks: `${unit} • ${sgp}`,
        pesan: message,
      });
      if (!terkirim) setError(TANPA_GAMBAR);
    } catch (shareError) {
      console.error("Gagal membuat atau mengirim capture:", shareError);

      if (shareError?.name === "AbortError") {
        return;
      }

      setError(
        shareError?.message ||
          "Screenshot gagal dibuat atau dikirim ke WhatsApp.",
      );
    } finally {
      setCapturing(false);
    }
  }

  return (
    <div>
      <div className="flex w-full flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm">
        <div className="space-y-3 border-b border-zinc-200 p-3 sm:px-5 sm:py-4">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-[9rem_9rem_minmax(0,16rem)_auto] sm:justify-start">
            {[
              ["Unit", unit, setUnit, units.map((u) => [u.label, u.label])],
              ["Kol", kol, setKol, [["", "Semua kol"], ...KOL_LEBIH_1.map((k) => [k, `Kol ${k}`])]],
              ["SGP/MKS", selectedSgp, setSelectedSgp, [["ALL", "Semua SGP/MKS"], ...sgpOptions.map((n) => [n, n])]],
            ].map(([label, nilai, ubah, opsi]) => (
              <select
                key={label}
                aria-label={label}
                value={nilai}
                onChange={(event) => ubah(event.target.value)}
                className={`h-11 w-full min-w-0 rounded-lg border border-zinc-300 bg-white px-2.5 text-base outline-none focus:border-emerald-600 sm:text-sm ${label === "SGP/MKS" ? "col-span-2 sm:col-span-1" : ""}`}
              >
                {opsi.map(([v, teks]) => (
                  <option key={v} value={v}>
                    {teks}
                  </option>
                ))}
              </select>
            ))}
            <button
              type="button"
              onClick={handleWhatsApp}
              disabled={capturing || filteredRows.length === 0}
              className="col-span-2 flex h-11 items-center justify-center gap-2 rounded-lg bg-[#174C40] px-4 text-sm font-semibold text-white hover:bg-[#123d33] disabled:opacity-50 sm:col-span-1"
            >
              {capturing ? <Loader2 className="h-4 w-4 animate-spin" /> : <MessageCircle className="h-4 w-4" />}
              {capturing ? "Membuat gambar..." : "Kirim WhatsApp"}
            </button>
          </div>
          {error ? (
            <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </p>
          ) : null}
        </div>

        {/* LAPORAN YANG DICAPTURE */}
        <div className="min-h-0 flex-1 overflow-auto bg-white p-4 sm:p-5">
          {filteredRows.length === 0 ? (
            <div className="flex min-h-[300px] items-center justify-center text-sm text-zinc-500">
              Tidak ada debitur untuk pilihan ini.
            </div>
          ) : (
            <div
              ref={captureRef}
              className="inline-block min-w-full bg-white p-3"
            >
              <div className="mb-3 flex items-center justify-between border-b border-zinc-200 pb-3">
                <div>
                  <div className="text-sm font-semibold text-zinc-900">
                    {`Tagihan Kol ${kol || "> 1"}`}
                  </div>

                  <div className="mt-0.5 text-xs text-zinc-500">
                    {unit} • {selectedSgp === "ALL" ? "Semua SGP" : selectedSgp}
                  </div>
                </div>

                <div className="text-xs text-zinc-500">
                  {filteredRows.length} baris
                </div>
              </div>

              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-zinc-100">
                    {DISPLAY_COLUMNS.map((column) => (
                      <th
                        key={column.excel}
                        className="whitespace-nowrap border border-zinc-300 px-3 py-2 text-left font-semibold text-zinc-700"
                      >
                        {column.label}
                      </th>
                    ))}
                  </tr>
                </thead>

                <tbody>
                  {filteredRows.map((row, rowIndex) => {
                    const easy = isEasyRow(row);

                    return (
                      <tr
                        key={getRowKey(row, rowIndex)}
                        className="bg-white"
                        data-easy={easy ? "true" : "false"}
                      >
                        {DISPLAY_COLUMNS.map((column) => (
                          <td
                            key={column.excel}
                            className="whitespace-nowrap border border-zinc-200 px-3 py-2 text-zinc-700"
                          >
                            {formatCell(column, row?.[column.index])}
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
