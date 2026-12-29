"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Copy, Loader2, MapPin, MoreVertical, Pencil, Plus, Search, Trash2 } from "lucide-react";

import NotarisForm from "../notaris/components/NotarisForm";
import NotarisDetailModal from "../notaris/components/NotarisDetailModal";

import {
  getNotarisData,
  createNotaris,
  updateNotaris,
  deleteNotaris,
} from "../notaris/services/notarisSupabase";
import { konfirmasi } from "@/lib/konfirmasi";

export default function DataNotarisPage() {
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState(null);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [kelompok, setKelompok] = useState("semua");
  const [menuId, setMenuId] = useState(null);
  const [disalin, setDisalin] = useState("");

  const [formOpen, setFormOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState(null);
  const [viewingRecord, setViewingRecord] = useState(null);

  async function loadData() {
    setLoading(true);
    setError("");

    try {
      const result = await getNotarisData();
      setRecords(result || []);
    } catch (err) {
      console.error(err);
      setError(err?.message || "Gagal mengambil data notaris.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  const filteredRecords = useMemo(() => {
    const keyword = search.trim().toLowerCase();

    const sorted = [...records].sort((a, b) =>
      (a.nama_notaris || "").localeCompare(b.nama_notaris || "", "id", {
        sensitivity: "base",
      }),
    );

    const perKelompok = sorted.filter((r) =>
      kelompok === "rekanan" ? r.jenis_rekanan : kelompok === "bukan" ? !r.jenis_rekanan : kelompok === "kurang" ? !r.nik || !r.nomor_rekening : true,
    );

    if (!keyword) return perKelompok;

    return perKelompok.filter((record) =>
      [
        record.nama_notaris,
        record.nik,
        record.jabatan,
        record.provinsi,
        record.kabupaten,
        record.nomor_rekening,
        record.jenis_rekanan ? "iya" : "tidak",
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(keyword)),
    );
  }, [records, search, kelompok]);

  function openAddForm() {
    setEditingRecord(null);
    setError("");
    setFormOpen(true);
  }

  function openEditForm(record) {
    setViewingRecord(null);
    setEditingRecord(record);
    setError("");
    setFormOpen(true);
  }

  function closeForm() {
    setFormOpen(false);
    setEditingRecord(null);
  }

  async function handleSave(formData) {
    try {
      setError("");

      const payload = {
        ...formData,
        jabatan: "Notaris/PPAT",
      };

      if (editingRecord) {
        await updateNotaris({
          id: editingRecord.id,
          ...payload,
        });
      } else {
        await createNotaris(payload);
      }

      closeForm();
      await loadData();
    } catch (err) {
      console.error(err);
      setError(err?.message || "Gagal menyimpan data notaris.");
      throw err;
    }
  }

  useEffect(() => {
    if (!menuId) return undefined;
    const tutup = () => setMenuId(null);
    window.addEventListener("pointerdown", tutup);
    return () => window.removeEventListener("pointerdown", tutup);
  }, [menuId]);

  async function salin(teks, kunci) {
    try {
      await navigator.clipboard.writeText(teks);
      setDisalin(kunci);
      window.setTimeout(() => setDisalin((k) => (k === kunci ? "" : k)), 1500);
    } catch {
      setError("Gagal menyalin. Pastikan halaman dibuka melalui HTTPS.");
    }
  }

  const hitung = {
    semua: records.length,
    rekanan: records.filter((r) => r.jenis_rekanan).length,
    bukan: records.filter((r) => !r.jenis_rekanan).length,
    kurang: records.filter((r) => !r.nik || !r.nomor_rekening).length,
  };

  async function handleDelete(record) {
    setMenuId(null);
    const confirmed = await konfirmasi(
      `Hapus data Notaris/PPAT "${record.nama_notaris}"?`,
    );

    if (!confirmed) return;

    setDeletingId(record.id);
    setError("");

    try {
      await deleteNotaris(record.id);

      if (viewingRecord?.id === record.id) {
        setViewingRecord(null);
      }

      await loadData();
    } catch (err) {
      console.error(err);
      setError(err?.message || "Gagal menghapus data notaris.");
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <main className="mx-auto w-full min-w-0 max-w-5xl space-y-3 pb-24 md:pb-8">
      <header className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-bold tracking-tight text-zinc-900 sm:text-2xl">Notaris/PPAT</h1>
          <p className="text-sm text-zinc-500">{loading ? "Memuat..." : `${records.length.toLocaleString("id-ID")} notaris terdaftar`}</p>
        </div>
        <button
          type="button"
          onClick={openAddForm}
          className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800"
        >
          <Plus size={17} />
          <span>Tambah</span>
        </button>
      </header>

      {error && !formOpen ? (
        <div className="break-words rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
      ) : null}

      <div className="sticky top-0 z-20 -mx-1 space-y-2 bg-[#eef3f0]/90 px-1 py-2 backdrop-blur">
        <div className="relative">
          <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400" />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Cari nama, NIK, kabupaten, atau rekening"
            aria-label="Cari notaris"
            className="w-full rounded-xl border border-zinc-200 bg-white py-3 pl-10 pr-4 text-base shadow-sm outline-none transition focus:border-teal-600 focus:ring-2 focus:ring-teal-100 sm:text-sm"
          />
        </div>
        <div className="flex gap-2 overflow-x-auto pb-0.5" role="tablist" aria-label="Saring notaris">
          {[
            ["semua", "Semua"],
            ["rekanan", "Rekanan Mandiri"],
            ["bukan", "Bukan rekanan"],
            ["kurang", "Data belum lengkap"],
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={kelompok === id}
              onClick={() => setKelompok(id)}
              className={`inline-flex min-h-10 shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-semibold transition ${
                kelompok === id ? "border-zinc-900 bg-zinc-900 text-white" : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
              }`}
            >
              {label}
              <span className={`tabular-nums ${kelompok === id ? "text-white/70" : "text-zinc-400"}`}>{hitung[id]}</span>
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <p className="flex items-center justify-center gap-2 py-16 text-sm text-zinc-500">
          <Loader2 size={18} className="animate-spin" /> Memuat data Notaris/PPAT...
        </p>
      ) : filteredRecords.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-300 bg-white px-4 py-12 text-center">
          <p className="font-semibold text-zinc-800">{search ? `Tidak ada yang cocok dengan "${search}"` : "Belum ada notaris di kelompok ini"}</p>
          <p className="mt-1 text-sm text-zinc-500">{search ? "Coba kata kunci lain." : "Tekan Tambah untuk menambah Notaris/PPAT."}</p>
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {filteredRecords.map((record) => {
            const wilayah = [record.kabupaten, record.provinsi].filter(Boolean).join(", ");
            const awal = String(record.nama_notaris || "?")
              .replace(/[^A-Za-z ]/g, " ")
              .trim()
              .split(/\s+/)
              .slice(0, 2)
              .map((w) => w[0]?.toUpperCase())
              .join("");
            return (
              <li key={record.id} className="min-w-0 rounded-2xl border border-zinc-200 bg-white shadow-sm">
                <div className="flex items-start gap-3 p-3 pb-2">
                  <button type="button" onClick={() => setViewingRecord(record)} className="flex min-w-0 flex-1 items-start gap-3 text-left">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-sm font-bold text-amber-900" aria-hidden>
                      {awal || "N"}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-bold text-zinc-900">{record.nama_notaris || "Tanpa nama"}</span>
                      <span className="mt-0.5 flex items-center gap-1 truncate text-xs text-zinc-500">
                        <MapPin size={12} className="shrink-0" />
                        <span className="truncate">{wilayah || "Wilayah belum diisi"}</span>
                      </span>
                      <span
                        className={`mt-1.5 inline-block rounded-md px-1.5 py-0.5 text-[11px] font-bold ${
                          record.jenis_rekanan ? "bg-emerald-50 text-emerald-800" : "bg-zinc-100 text-zinc-500"
                        }`}
                      >
                        {record.jenis_rekanan ? "Rekanan Bank Mandiri" : "Bukan rekanan"}
                      </span>
                    </span>
                  </button>
                  <div className="relative shrink-0" onPointerDown={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      onClick={() => setMenuId((id) => (id === record.id ? null : record.id))}
                      aria-label={`Pilihan untuk ${record.nama_notaris || "notaris"}`}
                      aria-expanded={menuId === record.id}
                      className="flex h-10 w-10 items-center justify-center rounded-xl text-zinc-500 hover:bg-zinc-100"
                    >
                      {deletingId === record.id ? <Loader2 size={17} className="animate-spin" /> : <MoreVertical size={18} />}
                    </button>
                    {menuId === record.id ? (
                      <div className="absolute right-0 top-11 z-30 w-40 overflow-hidden rounded-xl border border-zinc-200 bg-white py-1 shadow-xl">
                        <button
                          type="button"
                          onClick={() => {
                            setMenuId(null);
                            openEditForm(record);
                          }}
                          className="flex min-h-11 w-full items-center gap-2 px-3 text-left text-sm text-zinc-800 hover:bg-zinc-50"
                        >
                          <Pencil size={15} /> Ubah
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(record)}
                          className="flex min-h-11 w-full items-center gap-2 px-3 text-left text-sm text-red-700 hover:bg-red-50"
                        >
                          <Trash2 size={15} /> Hapus
                        </button>
                      </div>
                    ) : null}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2 p-3 pt-1 sm:grid-cols-2">
                  {[
                    ["NIK", record.nik, `nik-${record.id}`],
                    ["Nomor rekening", record.nomor_rekening, `rek-${record.id}`],
                  ].map(([label, nilai, kunci]) => (
                    <button
                      key={kunci}
                      type="button"
                      onClick={() => nilai && salin(String(nilai), kunci)}
                      disabled={!nilai}
                      className="flex min-h-12 min-w-0 items-center gap-2 rounded-xl bg-zinc-50 px-3 text-left transition enabled:hover:bg-zinc-100 enabled:active:bg-zinc-200"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block text-[11px] text-zinc-500">{label}</span>
                        <span className={`block truncate text-sm font-semibold tabular-nums ${nilai ? "text-zinc-900" : "font-normal text-amber-700"}`}>
                          {nilai || "Belum diisi"}
                        </span>
                      </span>
                      {nilai ? (
                        disalin === kunci ? (
                          <Check size={15} className="shrink-0 text-emerald-600" aria-label="Disalin" />
                        ) : (
                          <Copy size={15} className="shrink-0 text-zinc-400" aria-label={`Salin ${label}`} />
                        )
                      ) : null}
                    </button>
                  ))}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {!loading && filteredRecords.length !== records.length ? (
        <p className="px-1 text-xs text-zinc-500">
          Menampilkan {filteredRecords.length} dari {records.length} Notaris/PPAT
        </p>
      ) : null}

      <NotarisForm open={formOpen} editingRecord={editingRecord} onClose={closeForm} onSave={handleSave} />

      <NotarisDetailModal record={viewingRecord} onClose={() => setViewingRecord(null)} />
    </main>
  );
}
