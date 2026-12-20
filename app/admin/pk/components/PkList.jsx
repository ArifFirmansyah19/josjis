"use client";

import { memo } from "react";
import { ChevronRight, Lock, LockOpen, Trash2 } from "lucide-react";
import KirimPreview from "./KirimPreview";
import { Badge, EmptyState, Skeleton } from "./ui";
import { rupiah, tanggal } from "./pkData";

function Aksi({ pk, isAdmin, onToggleLock, onDelete, compact }) {
  if (!isAdmin) return null;
  const btn =
    `inline-flex items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-white text-zinc-500 transition hover:bg-zinc-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-600 ${
      compact ? "h-10 flex-1 text-xs font-semibold" : "h-9 w-9"
    }`;
  return (
    <div className={`flex items-center gap-2 ${compact ? "w-full" : "justify-end"}`} onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        onClick={() => onToggleLock(pk)}
        aria-label={pk.dikunci ? "Buka kunci data" : "Kunci data"}
        title={pk.dikunci ? "Buka kunci data" : "Kunci data"}
        className={`${btn} ${pk.dikunci ? "!border-amber-300 !bg-amber-50 !text-amber-700" : ""}`}
      >
        {pk.dikunci ? <Lock size={16} /> : <LockOpen size={16} />}
        {compact ? (pk.dikunci ? "Buka kunci" : "Kunci") : null}
      </button>
      <button
        type="button"
        onClick={() => onDelete(pk)}
        aria-label="Hapus PK"
        title="Hapus PK"
        className={`${btn} hover:!border-red-200 hover:!bg-red-50 hover:!text-red-600`}
      >
        <Trash2 size={16} />
        {compact ? "Hapus" : null}
      </button>
    </div>
  );
}

const KunciBadge = ({ pk }) =>
  pk.dikunci ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700">
      <Lock size={11} aria-hidden="true" />
      Terkunci
    </span>
  ) : null;

const Row = memo(function Row({ pk, mks, onOpen, isAdmin, onToggleLock, onDelete, onKirim, kirimId, preview }) {
  return (
    <tr
      onClick={() => onOpen(pk)}
      className="cursor-pointer transition hover:bg-zinc-50"
    >
      <td className="px-4 py-3">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpen(pk);
          }}
          className="break-words text-left text-sm font-semibold text-zinc-900 hover:text-emerald-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-600"
        >
          {pk.nama_debitur}
        </button>
        <p className="mt-0.5 break-all text-xs text-zinc-500">{pk.nomor_aplikasi || pk.rekening_kredit || "-"}</p>
      </td>
      <td className="px-4 py-3">
        <p className="break-all font-mono text-xs text-zinc-700">{pk.nomor_pk || "Belum ada"}</p>
        <p className="mt-0.5 text-xs text-zinc-500">{tanggal(pk.tanggal_pk)}</p>
      </td>
      <td className="px-4 py-3">
        <p className="text-sm font-semibold text-zinc-800">{rupiah(pk.limit_kredit)}</p>
        <p className="mt-0.5 text-xs text-zinc-500">{pk.jenis_pengajuan_kredit || "-"}</p>
      </td>
      <td className="px-4 py-3 text-sm text-zinc-700">{mks || "-"}</td>
      <td className="px-4 py-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge value={pk.status_pk} />
          <KunciBadge pk={pk} />
        </div>
        {onKirim ? <KirimPreview pk={pk} status={preview} proses={kirimId === pk.id} onKirim={onKirim} className="mt-1.5 min-h-11 py-1 !px-2 text-left" /> : null}
      </td>
      <td className="px-3 py-3 text-right text-zinc-300">
        {isAdmin ? (
          <Aksi pk={pk} isAdmin={isAdmin} onToggleLock={onToggleLock} onDelete={onDelete} />
        ) : (
          <ChevronRight size={18} className="ml-auto" />
        )}
      </td>
    </tr>
  );
});

const Card = memo(function Card({ pk, mks, onOpen, isAdmin, onToggleLock, onDelete, onKirim, kirimId, preview }) {
  return (
    <li className="relative">
      <button
        type="button"
        onClick={() => onOpen(pk)}
        className="block w-full px-4 py-3.5 text-left transition active:bg-zinc-50"
      >
        <div className="flex items-start justify-between gap-3">
          <p className="min-w-0 break-words text-sm font-bold text-zinc-900">{pk.nama_debitur}</p>
          <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
            <Badge value={pk.status_pk} />
            <KunciBadge pk={pk} />
          </div>
        </div>
        <p className="mt-1 break-all font-mono text-xs text-zinc-500">{pk.nomor_pk || "Nomor PK belum ada"}</p>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-600">
          <span className="font-semibold text-zinc-800">{rupiah(pk.limit_kredit)}</span>
          <span>{pk.jenis_pengajuan_kredit || "-"}</span>
          <span>{tanggal(pk.tanggal_pk)}</span>
          {mks ? <span>MKS {mks}</span> : null}
        </div>
      </button>
      {isAdmin ? (
        <div className="space-y-2 px-4 pb-3.5">
          {onKirim ? (
            <KirimPreview pk={pk} status={preview} proses={kirimId === pk.id} onKirim={onKirim} className="h-11 w-full !text-sm" />
          ) : null}
          <Aksi pk={pk} isAdmin={isAdmin} onToggleLock={onToggleLock} onDelete={onDelete} compact />
        </div>
      ) : null}
    </li>
  );
});

export default function PkList({ rows, loading, mksNames, onOpen, filtered, isAdmin, onToggleLock, onDelete, onKirim, kirimId, preview = {} }) {
  if (loading && rows.length === 0) {
    return (
      <div className="space-y-2 p-4">
        {[1, 2, 3, 4, 5].map((n) => (
          <Skeleton key={n} className="h-14" />
        ))}
      </div>
    );
  }

  if (rows.length === 0) {
    return (
      <div className="p-4">
        <EmptyState
          title={filtered ? "Tidak ada PK yang cocok" : "Belum ada data PK"}
          text={
            filtered
              ? "Coba ubah kata kunci atau atur ulang filter."
              : "PK yang ditambahkan untuk unit ini akan muncul di sini."
          }
        />
      </div>
    );
  }

  return (
    <>
      <table className="hidden w-full table-fixed text-left md:table">
        <thead className="bg-zinc-50 text-xs font-semibold text-zinc-500">
          <tr className="border-b border-zinc-200">
            <th className="w-[24%] px-4 py-2.5">Debitur</th>
            <th className="w-[18%] px-4 py-2.5">Nomor PK</th>
            <th className="w-[16%] px-4 py-2.5">Limit dan jenis</th>
            <th className="w-[12%] px-4 py-2.5">MKS</th>
            <th className="w-[19%] px-4 py-2.5">Status</th>
            <th className={`${isAdmin ? "w-[11%]" : "w-[6%]"} px-3 py-2.5`}>
              <span className="sr-only">Aksi</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-100">
          {rows.map((pk) => (
            <Row key={pk.id} pk={pk} mks={mksNames[pk.mks_id]} onOpen={onOpen} isAdmin={isAdmin} onToggleLock={onToggleLock} onDelete={onDelete} onKirim={onKirim} kirimId={kirimId} preview={preview[pk.id]} />
          ))}
        </tbody>
      </table>

      <ul className="divide-y divide-zinc-100 md:hidden">
        {rows.map((pk) => (
          <Card key={pk.id} pk={pk} mks={mksNames[pk.mks_id]} onOpen={onOpen} isAdmin={isAdmin} onToggleLock={onToggleLock} onDelete={onDelete} onKirim={onKirim} kirimId={kirimId} preview={preview[pk.id]} />
        ))}
      </ul>
    </>
  );
}
