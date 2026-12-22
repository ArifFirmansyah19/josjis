"use client";

import { Building2, Eye, FileText, Trash2, Undo2, X } from "lucide-react";
import { LapisKembali } from "@/lib/kembali";
import { TUJUAN, tujuanOrder } from "./ProsesCabang";

function Baris({ label, children }) {
  return (
    <div className="grid grid-cols-[9rem_1fr] gap-3 px-4 py-2.5">
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="min-w-0 whitespace-pre-line break-words text-sm font-medium text-slate-900">{children || "-"}</dd>
    </div>
  );
}

/** Detail satu data agunan di History Order, lengkap dengan aksinya. */
export default function DetailOrder({
  item,
  lokasi,
  files,
  formatWaktu,
  bisaProses,
  bisaRollback,
  bisaHapus,
  busy,
  onClose,
  onProses,
  onRollback,
  onHapus,
  onLihatFile,
}) {
  const tujuan = tujuanOrder(item.keterangan);
  const suratBeda = item.agunan_surat && item.agunan_surat !== item.agunan_utama;

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/60 md:items-center md:p-4" onClick={onClose}>
      <LapisKembali tutup={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Detail ${item.debitur}`}
        onClick={(event) => event.stopPropagation()}
        className="flex max-h-[92dvh] w-full flex-col rounded-t-2xl bg-white shadow-2xl md:max-w-xl md:rounded-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-4 py-3.5">
          <div className="min-w-0">
            <h3 className="break-words text-base font-bold text-slate-900">{item.debitur}</h3>
            <p className="mt-0.5 break-all font-mono text-xs text-slate-600">{item.rekening_pinjaman}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Tutup" className="shrink-0 rounded-full bg-slate-100 p-2 text-slate-600 hover:bg-slate-200">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">
          <dl className="divide-y divide-slate-100">
            <Baris label="Keterangan order">
              {item.keterangan || "Tanpa keterangan"}
              <span className="block text-xs font-normal text-slate-500">
                {tujuan ? `Jika diproses, masuk ke ${TUJUAN[tujuan]}` : "Tujuan dipilih saat diproses"}
              </span>
            </Baris>
            <Baris label="Agunan utama">{item.agunan_utama}</Baris>
            {suratBeda ? <Baris label="Agunan di surat">{item.agunan_surat}</Baris> : null}
            <Baris label="Moral obligation">{item.moral_obligation}</Baris>
            <Baris label="Nomor label">{item.label}</Baris>
            <Baris label="Order via">
              {item.siklus?.jenis_migrasi === "DMS" ? "DMS" : item.siklus?.jenis_migrasi === "MANUAL" ? "Manual" : "-"}
            </Baris>
            <Baris label="Status dokumen">{item.status_dokumen}</Baris>
            <Baris label="Unit / MBU">{item.mbu}</Baris>
            <Baris label="Tanggal order">{formatWaktu(item.tanggal_order)}</Baris>
            <Baris label="Surat dibuat oleh">{item.moved_by_name}</Baris>
            <Baris label="Dikunci oleh">
              {item.locked_by_name ? `${item.locked_by_name} · ${formatWaktu(item.locked_at)}` : ""}
            </Baris>
            <Baris label="Sumber data">{item.sumber}</Baris>
            <Baris label="Lokasi folder">{lokasi}</Baris>
          </dl>

          <div className="border-t border-slate-200 px-4 py-3">
            <p className="text-xs text-slate-500">PDF di folder ini</p>
            {files.length ? (
              <ul className="mt-1.5 space-y-1.5">
                {files.map((file) => (
                  <li key={file.id}>
                    <button
                      type="button"
                      onClick={() => onLihatFile(file)}
                      className="flex min-h-11 w-full items-center gap-2.5 rounded-lg border border-slate-200 px-3 py-2 text-left hover:bg-slate-50"
                    >
                      <FileText className="h-4 w-4 shrink-0 text-red-500" />
                      <span className="min-w-0 flex-1 break-words text-xs font-semibold text-slate-800">{file.file_name}</span>
                      <Eye className="h-4 w-4 shrink-0 text-slate-500" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-sm text-slate-700">Belum ada PDF.</p>
            )}
          </div>
        </div>

        {bisaProses || bisaRollback || bisaHapus ? (
          <div className="space-y-2 border-t border-slate-200 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
            {bisaProses ? (
              <button
                type="button"
                disabled={busy}
                onClick={onProses}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#003d79] text-sm font-bold text-white hover:bg-[#002b57] disabled:opacity-60"
              >
                <Building2 className="h-4 w-4" />
                {tujuan ? `Pindahkan ke ${TUJUAN[tujuan]}` : "Proses data di cabang"}
              </button>
            ) : null}
            <div className="flex gap-2">
              {bisaRollback ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={onRollback}
                  className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-60"
                >
                  <Undo2 className="h-4 w-4" /> Rollback
                </button>
              ) : null}
              {bisaHapus ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={onHapus}
                  className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-red-200 text-xs font-bold text-red-700 hover:bg-red-50 disabled:opacity-60"
                >
                  <Trash2 className="h-4 w-4" /> Hapus
                </button>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
