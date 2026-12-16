"use client";

import { useState } from "react";
import { AddButton, Badge, EmptyState, FormSection } from "./ui";
import { CheckCircle2, Clock } from "lucide-react";
import {
  STATUS_MIGRASI,
  STATUS_MIGRASI_PK,
  STATUS_RIWAYAT,
  deleteMigrasi,
  saveMigrasi,
  statusMigrasiPk,
  updatePkAgunan,
} from "./pkData";
import { agunanTitle } from "./SectionAgunan";

const STATUS_FIELDS = [{ key: "status_migrasi", label: "Status migrasi agunan", type: "select", options: STATUS_MIGRASI }];

const RIWAYAT_FIELDS = [
  { key: "tanggal_migrasi", label: "Tanggal migrasi", type: "date" },
  { key: "status", label: "Status", type: "select", options: STATUS_RIWAYAT, required: true },
  { key: "tanggal_selesai", label: "Tanggal selesai", type: "date" },
  { key: "asal", label: "Asal" },
  { key: "tujuan", label: "Tujuan" },
  { key: "nomor_surat_keluar", label: "Nomor surat keluar" },
  { key: "keterangan", label: "Keterangan", type: "textarea", span: "full" },
];

function AgunanMigrasi({ row, index, canEdit, toast, reload }) {
  const [drafts, setDrafts] = useState([]);

  return (
    <div className="space-y-3 rounded-xl border border-zinc-200 bg-zinc-50 p-3">
      <FormSection
        title={agunanTitle(row, index)}
        badge={<Badge value={row.status_migrasi} />}
        fields={STATUS_FIELDS}
        source={row}
        canEdit={canEdit}
        toast={toast}
        onSave={async (patch) => {
          await updatePkAgunan(row.id, patch);
          await reload(["agunan"]);
          toast("Status migrasi tersimpan.");
        }}
      />

      <div className="flex items-center justify-between gap-2 px-1">
        <h4 className="text-xs font-bold text-zinc-500">Riwayat migrasi</h4>
        {canEdit ? (
          <AddButton onClick={() => setDrafts((d) => [...d, `n${Date.now()}`])}>Tambah riwayat</AddButton>
        ) : null}
      </div>

      {row.migrasi.length === 0 && drafts.length === 0 ? (
        <p className="px-1 pb-1 text-xs text-zinc-400">Belum ada riwayat migrasi.</p>
      ) : null}

      {row.migrasi.map((m, i) => (
        <FormSection
          key={m.id}
          title={`Migrasi ${i + 1}`}
          badge={<Badge value={m.status} />}
          fields={RIWAYAT_FIELDS}
          source={m}
          canEdit={canEdit}
          toast={toast}
          onSave={async (patch) => {
            await saveMigrasi(row.id, m.id, patch);
            await reload(["agunan"]);
            toast("Riwayat migrasi tersimpan.");
          }}
          onDelete={async () => {
            await deleteMigrasi(m.id);
            await reload(["agunan"]);
            toast("Riwayat migrasi dihapus.");
          }}
        />
      ))}

      {drafts.map((id) => (
        <FormSection
          key={id}
          title="Riwayat migrasi baru"
          fields={RIWAYAT_FIELDS}
          source={{ status: "DIAJUKAN" }}
          canEdit
          startEditing
          toast={toast}
          onCancelNew={() => setDrafts((d) => d.filter((x) => x !== id))}
          onSave={async (patch) => {
            await saveMigrasi(row.id, null, patch);
            setDrafts((d) => d.filter((x) => x !== id));
            await reload(["agunan"]);
            toast("Riwayat migrasi ditambahkan.");
          }}
        />
      ))}
    </div>
  );
}

const PENJELASAN = {
  SIAP_MIGRASI: "Semua agunan sudah di cabang dan tidak ada proses order atau pengikatan notaris yang berjalan.",
  MIGRASI_SEBAGIAN: "Sebagian agunan sudah siap dimigrasi, sebagian lagi masih menunggu.",
  MIGRASI_LEGAL: "Belum ada agunan yang siap dimigrasi. Migrasi dilakukan lewat legal.",
};

function RingkasanMigrasi({ rows, canEdit }) {
  const { status, items } = statusMigrasiPk(rows);
  if (!status) return null;
  const info = STATUS_MIGRASI_PK[status];
  return (
    <section className="rounded-xl border border-zinc-200 bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-zinc-900">Status migrasi PK</h3>
          <p className="mt-1 text-xs text-zinc-500">{PENJELASAN[status]}</p>
        </div>
        <Badge value={info.label} tone={info.tone} />
      </div>

      <ul className="mt-3 divide-y divide-zinc-100 rounded-lg border border-zinc-100">
        {items.map(({ a, siap, alasan }, i) => (
          <li key={a.id} className="flex items-start gap-2.5 px-3 py-2.5 text-sm">
            {siap ? (
              <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-emerald-600" aria-hidden="true" />
            ) : (
              <Clock size={16} className="mt-0.5 shrink-0 text-amber-600" aria-hidden="true" />
            )}
            <div className="min-w-0 flex-1">
              <p className="break-words font-medium text-zinc-800">{agunanTitle(a, i)}</p>
              <p className="text-xs text-zinc-500">{siap ? "Siap dimigrasi" : alasan}</p>
            </div>
          </li>
        ))}
      </ul>

      {canEdit ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled
            title="Belum diaktifkan"
            className="inline-flex h-10 cursor-not-allowed items-center rounded-lg bg-zinc-200 px-4 text-sm font-semibold text-zinc-500"
          >
            Submit migrasi
          </button>
          <span className="text-xs text-zinc-500">Tombol ini belum diaktifkan.</span>
        </div>
      ) : null}
    </section>
  );
}

export default function SectionMigrasi({ rows, canEdit, toast, reload }) {
  if (rows.length === 0) {
    return (
      <EmptyState
        title="Belum ada agunan"
        text="Tambahkan agunan di tab Agunan, lalu status dan riwayat migrasinya bisa dicatat di sini."
      />
    );
  }
  return (
    <div className="space-y-4">
      <RingkasanMigrasi rows={rows} canEdit={canEdit} />
      {rows.map((r, i) => (
        <AgunanMigrasi key={r.id} row={r} index={i} canEdit={canEdit} toast={toast} reload={reload} />
      ))}
    </div>
  );
}
