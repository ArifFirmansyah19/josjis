"use client";

import { useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { Badge, EmptyState } from "./ui";
import { STATUS_CHECKLIST, friendlyError, label, saveDokumen, tanggal } from "./pkData";

const DONE = new Set(["ADA", "DIVERIFIKASI"]);

const selectCls =
  "h-9 w-full rounded-lg border border-zinc-300 bg-white px-2 text-base outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100 disabled:bg-zinc-50 sm:text-sm";

export default function SectionDokumen({ pk, master, rows, canEdit, toast, reload }) {
  const [busy, setBusy] = useState("");

  const byDoc = useMemo(() => {
    const m = new Map();
    rows.forEach((r) => m.set(r.document_id, r));
    return m;
  }, [rows]);

  const groups = useMemo(() => {
    const g = new Map();
    master.forEach((d) => {
      const k = d.kategori || "LAINNYA";
      if (!g.has(k)) g.set(k, []);
      g.get(k).push(d);
    });
    return Array.from(g.entries());
  }, [master]);

  const total = master.length;
  const done = master.filter((d) => DONE.has(byDoc.get(d.id)?.status)).length;
  const pct = total ? Math.round((done / total) * 100) : 0;

  async function change(doc, patch) {
    setBusy(doc.id);
    try {
      const current = byDoc.get(doc.id);
      await saveDokumen(pk.id, doc.id, {
        status: current?.status || "BELUM",
        rejection_note: current?.rejection_note ?? null,
        expired_at: current?.expired_at ?? null,
        ...patch,
      });
      await reload(["dokumen"]);
    } catch (err) {
      toast(friendlyError(err, "Ceklis gagal disimpan."), "error");
    } finally {
      setBusy("");
    }
  }

  if (!master.length) {
    return (
      <EmptyState
        title="Daftar dokumen belum tersedia"
        text="Master dokumen kosong atau tidak bisa dibaca. Periksa tabel master_dokumen."
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-zinc-200 bg-white p-4">
        <div className="flex items-center justify-between gap-3 text-sm">
          <span className="font-semibold text-zinc-800">Kelengkapan dokumen</span>
          <span className="text-zinc-500">
            {done} dari {total} dokumen ({pct}%)
          </span>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-zinc-100" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full rounded-full bg-emerald-600 transition-all" style={{ width: `${pct}%` }} />
        </div>
      </div>

      {groups.map(([kategori, docs]) => {
        const catDone = docs.filter((d) => DONE.has(byDoc.get(d.id)?.status)).length;
        return (
          <section key={kategori} className="rounded-xl border border-zinc-200 bg-white">
            <header className="flex items-center justify-between gap-2 border-b border-zinc-100 px-4 py-3">
              <h3 className="text-sm font-bold text-zinc-900">{label(kategori)}</h3>
              <span className="text-xs text-zinc-500">
                {catDone}/{docs.length}
              </span>
            </header>

            <ul className="divide-y divide-zinc-100">
              {docs.map((d) => {
                const r = byDoc.get(d.id);
                const status = r?.status || "BELUM";
                return (
                  <li key={d.id} className="grid grid-cols-1 gap-2 px-4 py-3 sm:grid-cols-[1fr_190px] sm:items-center">
                    <div className="min-w-0">
                      <p className="break-words text-sm font-medium text-zinc-900">{d.nama}</p>
                      {status === "EXPIRED" && r?.expired_at ? (
                        <p className="mt-0.5 text-xs text-red-600">Kedaluwarsa {tanggal(r.expired_at)}</p>
                      ) : null}
                      {status === "DITOLAK" && canEdit ? (
                        <input
                          type="text"
                          defaultValue={r?.rejection_note || ""}
                          placeholder="Alasan ditolak"
                          onBlur={(e) => {
                            const v = e.target.value.trim();
                            if (v !== (r?.rejection_note || "")) change(d, { rejection_note: v || null });
                          }}
                          className={`${selectCls} mt-1.5`}
                        />
                      ) : null}
                      {status === "DITOLAK" && !canEdit && r?.rejection_note ? (
                        <p className="mt-0.5 text-xs text-red-600">{r.rejection_note}</p>
                      ) : null}
                    </div>

                    {canEdit ? (
                      <div className="flex items-center gap-2">
                        <select
                          value={status}
                          disabled={busy === d.id}
                          onChange={(e) => change(d, { status: e.target.value })}
                          aria-label={`Status ${d.nama}`}
                          className={selectCls}
                        >
                          {STATUS_CHECKLIST.map((s) => (
                            <option key={s} value={s}>
                              {label(s)}
                            </option>
                          ))}
                        </select>
                        {busy === d.id ? <Loader2 size={16} className="shrink-0 animate-spin text-zinc-400" /> : null}
                      </div>
                    ) : (
                      <div>
                        <Badge value={status} />
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
