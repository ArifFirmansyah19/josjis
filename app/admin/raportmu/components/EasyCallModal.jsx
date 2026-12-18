/* eslint-disable react-hooks/set-state-in-effect */

"use client";

import { BukaBlokirProvider, TombolBukaBlokir } from "@/components/admin/BukaBlokir";
import { prosesEasyCall } from "@/lib/raportmu-lokal";
import { useRaport } from "./RaportProvider";
import TombolProses from "./TombolProses";

import {
  Download,
  Loader2,
  MessageCircle,
} from "lucide-react";

import { useEffect, useMemo, useState } from "react";
import * as XLSX from "xlsx";
import { useRouter } from "next/navigation";

const BRANCH_1 = "Jambi Kuamang Kuning 1";
const BRANCH_2 = "Jambi Kuamang Kuning 2";

const DISPLAY_COLUMNS = [
  { excel: "F", index: 5, header: "acctno" },
  { excel: "Z", index: 25, header: "AGF1" },
  { excel: "G", index: 6, header: "nama" },
  { excel: "Y", index: 24, header: "total_tgg" },
  { excel: "D", index: 3, header: "mbu" },
  { excel: "AE", index: 30, header: "nama_mks" },
];

function normalize(value) {
  if (value === null || value === undefined) return "";

  return String(value)
    .replace(/\u00a0/g, " ")
    .replace(/\r/g, " ")
    .replace(/\n/g, " ")
    .replace(/\t/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function parseNumber(value) {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  if (typeof value === "number") return value;

  let text = String(value).trim();

  if (!text) return null;

  text = text.replace(/\s/g, "");

  if (text.includes(".") && text.includes(",")) {
    text = text.replace(/\./g, "").replace(",", ".");
  } else if (text.includes(",")) {
    text = text.replace(",", ".");
  }

  const number = Number(text);

  return Number.isFinite(number) ? number : null;
}

function formatY(value) {
  const number = parseNumber(value);

  if (number === null) return "";

  const rounded = Math.ceil(number / 1000) * 1000;

  return rounded.toLocaleString("id-ID", {
    maximumFractionDigits: 0,
  });
}

function getYNumber(value) {
  const number = parseNumber(value);

  if (number === null) return "";

  return Math.ceil(number / 1000) * 1000;
}

function formatCell(value, excelColumn) {
  if (value === null || value === undefined) return "";

  if (excelColumn === "F") return String(value);

  if (excelColumn === "Y") return formatY(value);

  return String(value);
}

function getBranch(row) {
  if (!Array.isArray(row)) return "";

  const mbu = normalize(row[3]);

  if (mbu === normalize(BRANCH_1)) return BRANCH_1;

  if (mbu === normalize(BRANCH_2)) return BRANCH_2;

  return "";
}

function isBranch1(row) {
  return getBranch(row) === BRANCH_1;
}

function isBranch2(row) {
  return getBranch(row) === BRANCH_2;
}

function getFileName() {
  const now = new Date();

  const day = String(now.getDate()).padStart(2, "0");
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const year = String(now.getFullYear());

  return `EasyColl_JKK_${day}${month}${year}.xlsx`;
}

/**
 * EXPORT EXCEL
 */
function buildExcelFile(rows) {
  if (!Array.isArray(rows)) {
    throw new Error("Data Easy Call tidak valid.");
  }

  const excelRows = rows.map((row, index) => [
    index + 1,
    String(row?.[5] ?? ""),
    String(row?.[25] ?? ""),
    String(row?.[6] ?? ""),
    getYNumber(row?.[24]),
    String(row?.[3] ?? ""),
    String(row?.[30] ?? ""),
  ]);

  const workbook = XLSX.utils.book_new();

  const headers = [
    "No.",
    "acctno",
    "AGF1",
    "nama",
    "total_tgg",
    "mbu",
    "nama_mks",
  ];

  const worksheet = XLSX.utils.aoa_to_sheet([headers, ...excelRows]);

  worksheet["!cols"] = [
    { wch: 6 },
    { wch: 18 },
    { wch: 16 },
    { wch: 32 },
    { wch: 16 },
    { wch: 30 },
    { wch: 30 },
  ];

  XLSX.utils.book_append_sheet(workbook, worksheet, "Easy Call");

  const arrayBuffer = XLSX.write(workbook, {
    bookType: "xlsx",
    type: "array",
  });

  return new Blob([arrayBuffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}

// file: hasil bacaRaport (data RaportMU yang sudah dibaca)
export default function EasyCallModal({ file }) {
  return (
    <BukaBlokirProvider>
      <IsiEasyCall file={file} />
    </BukaBlokirProvider>
  );
}

function IsiEasyCall({ file }) {
  const router = useRouter();

  const { proses } = useRaport();
  const processed = Boolean(proses.ec);
  const [error, setError] = useState("");

  const [exporting, setExporting] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    function checkMobile() {
      setIsMobile(window.matchMedia("(max-width: 767px)").matches);
    }

    checkMobile();

    const mediaQuery = window.matchMedia("(max-width: 767px)");

    mediaQuery.addEventListener("change", checkMobile);

    return () => {
      mediaQuery.removeEventListener("change", checkMobile);
    };
  }, []);

  const filteredRows = useMemo(() => (processed ? prosesEasyCall(file).data : []), [processed, file]);

  const branch1Rows = useMemo(() => {
    return filteredRows.filter(isBranch1);
  }, [filteredRows]);

  const branch2Rows = useMemo(() => {
    return filteredRows.filter(isBranch2);
  }, [filteredRows]);

  const branch1Count = branch1Rows.length;
  const branch2Count = branch2Rows.length;
  const totalCount = filteredRows.length;

  /**
   * PROSES ADVIS
   */
  function handleProcessAdvis() {
    setError("");

    if (!processed) {
      setError("Proses Easy Call terlebih dahulu.");
      return;
    }

    if (!Array.isArray(filteredRows) || filteredRows.length === 0) {
      setError("Tidak ada data Easy Call untuk dibuatkan Advis.");
      return;
    }

    try {
      const advisData = filteredRows
        .map((row, index) => ({
          id: `${String(row?.[5] ?? "").trim()}-${index}`,
          acctno: String(row?.[5] ?? "").trim(),
          norekPinjaman: String(row?.[5] ?? "").trim(),
          norekTabungan: String(row?.[25] ?? "").trim(),
          agf1: String(row?.[25] ?? "").trim(),
          nama: String(row?.[6] ?? "").trim(),
          total_tgg: getYNumber(row?.[24]),
          mbu: getBranch(row),
          nama_mks: String(row?.[30] ?? "").trim(),
        }))
        .filter(
          (item) =>
            item.nama &&
            item.norekPinjaman &&
            (item.mbu === BRANCH_1 || item.mbu === BRANCH_2),
        );

      if (!advisData.length) {
        setError("Tidak ada data Advis yang valid.");
        return;
      }

      sessionStorage.setItem(
        "raportmu_advis_easycoll_source",
        JSON.stringify(advisData),
      );

      router.push("/admin/advis/easycoll");
    } catch (processError) {
      console.error("Gagal menyiapkan data Advis:", processError);

      setError(
        "Data Advis gagal disiapkan. Periksa penyimpanan browser dan coba kembali.",
      );
    }
  }

  /**
   * DOWNLOAD EXCEL
   */
  function handleDownloadExcel() {
    if (!filteredRows.length) {
      setError("Tidak ada data Easy Call yang dapat diexport.");
      return;
    }

    setExporting(true);
    setError("");

    try {
      const blob = buildExcelFile(filteredRows);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");

      anchor.href = url;
      anchor.download = getFileName();

      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();

      URL.revokeObjectURL(url);
    } catch (exportError) {
      console.error("Export Easy Call error:", exportError);

      setError(exportError?.message || "File Excel gagal dibuat.");
    } finally {
      setExporting(false);
    }
  }

  /**
   * SHARE WHATSAPP
   */
  async function handleShareWhatsApp() {
    if (!filteredRows.length) {
      setError("Tidak ada data Easy Call yang dapat dikirim.");
      return;
    }

    setSharing(true);
    setError("");

    try {
      const blob = buildExcelFile(filteredRows);
      const fileName = getFileName();

      const shareFile = new File([blob], fileName, {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });

      if (!navigator.share) {
        throw new Error(
          "Perangkat atau browser ini belum mendukung berbagi file langsung.",
        );
      }

      if (
        navigator.canShare &&
        !navigator.canShare({
          files: [shareFile],
        })
      ) {
        throw new Error(
          "Perangkat atau browser ini belum mendukung berbagi file Excel langsung.",
        );
      }

      await navigator.share({
        files: [shareFile],
        title: fileName,
        text: `EasyColl JKK - ${fileName}`,
      });
    } catch (shareError) {
      if (shareError?.name === "AbortError") return;

      console.error("Share WhatsApp error:", shareError);

      setError(shareError?.message || "File Excel gagal dibagikan.");
    } finally {
      setSharing(false);
    }
  }

  return (
    <div>
      <div className="flex w-full flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm">
        {/* HEADER */}
        <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4">
          <div>
            <h2 className="text-lg font-semibold text-zinc-900">Easy Call</h2>

            <p className="mt-1 text-sm text-zinc-500">
              Data Easy Call JKK 1 dan JKK 2 dari file RaportMU.
            </p>
          </div>

        </div>

        {/* TOOLBAR */}
        <div className="flex flex-wrap items-center gap-3 border-b border-zinc-200 bg-zinc-50 px-5 py-3">
          <TombolProses jenis="ec" />

          {processed && (
            <>
              <button
                type="button"
                onClick={handleDownloadExcel}
                disabled={
                  exporting || sharing || !filteredRows.length
                }
                className="inline-flex items-center gap-2 rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 transition hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {exporting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Download className="h-4 w-4" />
                )}
                Unduh Excel
              </button>

              <button
                type="button"
                onClick={handleProcessAdvis}
                disabled={
                  !filteredRows.length || exporting || sharing
                }
                className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Proses Advis
              </button>

              {isMobile && (
                <button
                  type="button"
                  onClick={handleShareWhatsApp}
                  disabled={
                    exporting || sharing || !filteredRows.length
                  }
                  className="inline-flex items-center gap-2 rounded-lg bg-[#25D366] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#20bd5a] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {sharing ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <MessageCircle className="h-4 w-4" />
                  )}
                  Kirim ke WhatsApp
                </button>
              )}
            </>
          )}

          {processed && (
            <div className="ml-auto flex flex-wrap items-center gap-4 text-xs text-zinc-500">
              <span>
                JKK 1:
                <strong className="ml-1 text-zinc-900">{branch1Count}</strong>
              </span>

              <span>
                JKK 2:
                <strong className="ml-1 text-zinc-900">{branch2Count}</strong>
              </span>

              <span>
                Total:
                <strong className="ml-1 text-zinc-900">{totalCount}</strong>
              </span>
            </div>
          )}
        </div>

        {/* ERROR */}
        {error && (
          <div className="mx-5 mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {/* CONTENT */}
        <div className="min-h-0 flex-1 overflow-auto p-4">
          {!processed && (
            <p className="rounded-xl border border-dashed border-zinc-300 bg-zinc-50 px-6 py-12 text-center text-sm text-zinc-500">
              Easy Call dari file ini belum diproses. Klik Proses Easy Call untuk JKK 1 dan JKK 2 sekaligus.
            </p>
          )}

          {processed && (
            <>
              {/* SUMMARY */}
              <div className="mb-4 grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-zinc-200 bg-white p-4">
                  <div className="text-xs text-zinc-500">JKK 1</div>
                  <div className="mt-1 text-xl font-semibold text-zinc-900">
                    {branch1Count}
                  </div>
                </div>

                <div className="rounded-xl border border-zinc-200 bg-white p-4">
                  <div className="text-xs text-zinc-500">JKK 2</div>
                  <div className="mt-1 text-xl font-semibold text-zinc-900">
                    {branch2Count}
                  </div>
                </div>

                <div className="rounded-xl border border-zinc-200 bg-white p-4">
                  <div className="text-xs text-zinc-500">Total Data</div>
                  <div className="mt-1 text-xl font-semibold text-zinc-900">
                    {totalCount}
                  </div>
                </div>
              </div>

              {/* TABLE */}
              <div className="overflow-x-auto rounded-xl border border-zinc-200">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="bg-zinc-50">
                      <th className="whitespace-nowrap border-b border-zinc-200 px-3 py-3 text-center font-semibold text-zinc-700">
                        No.
                      </th>

                      {DISPLAY_COLUMNS.map((column) => (
                        <th
                          key={column.excel}
                          className="whitespace-nowrap border-b border-zinc-200 px-3 py-3 text-left font-semibold text-zinc-700"
                        >
                          {column.header}
                        </th>
                      ))}
                      <th className="border-b border-zinc-200 px-3 py-3 text-left font-semibold text-zinc-700">
                        Blokir
                      </th>
                    </tr>
                  </thead>

                  <tbody>
                    {filteredRows.map((row, rowIndex) => (
                      <tr
                        key={`${getBranch(row)}-${rowIndex}`}
                        className="bg-white"
                      >
                        <td className="whitespace-nowrap border-b border-zinc-100 px-3 py-2 text-center font-medium text-zinc-700">
                          {rowIndex + 1}
                        </td>

                        {DISPLAY_COLUMNS.map((column) => (
                          <td
                            key={column.excel}
                            className="whitespace-nowrap border-b border-zinc-100 px-3 py-2 text-zinc-700"
                          >
                            {formatCell(row?.[column.index], column.excel)}
                          </td>
                        ))}
                        <td className="border-b border-zinc-100 px-3 py-2">
                          <TombolBukaBlokir
                            data={{
                              nama: row?.[6],
                              norekPinjaman: row?.[5],
                              norekTabungan: row?.[25],
                              tunggakan: getYNumber(row?.[24]),
                              mks: row?.[30],
                              unit: isBranch2(row) ? "JKK2" : "JKK1",
                              sumber: "Easy Call",
                            }}
                          />
                        </td>
                      </tr>
                    ))}

                    {!filteredRows.length && (
                      <tr>
                        <td
                          colSpan={DISPLAY_COLUMNS.length + 2}
                          className="px-4 py-12 text-center text-sm text-zinc-500"
                        >
                          Tidak ditemukan data untuk Jambi Kuamang Kuning 1 atau
                          2.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>

        {/* FOOTER */}
        <div className="flex items-center justify-between border-t border-zinc-200 bg-zinc-50 px-5 py-3">
          <div className="text-xs text-zinc-500">
            Data ditemukan:{" "}
            <strong className="text-zinc-800">{totalCount}</strong>
            {" | "}JKK 1:{" "}
            <strong className="text-zinc-800">{branch1Count}</strong>
            {" | "}JKK 2:{" "}
            <strong className="text-zinc-800">{branch2Count}</strong>
          </div>

        </div>
      </div>
    </div>
  );
}
