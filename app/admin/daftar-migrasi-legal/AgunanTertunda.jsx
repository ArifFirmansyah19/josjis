"use client";

import { useEffect, useState } from "react";
import { ArrowRight, ChevronDown, Landmark, Loader2, MoreVertical, Pencil, Trash2, TriangleAlert } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { Dialog, btnGhost, btnPrimary } from "../pk/components/ui";
import { rupiah, tanggal } from "../pk/components/pkData";
import { POSISI_LABEL, STATUS_AGUNAN } from "../preview-migrasi/migrasiDocs";

/*
 * Agunan yang belum ikut dimigrasi. Data dari Preview mengikuti Data PK, jadi yang
 * diubah di sini hanya posisi, status, dan catatan. Data yang diisi sendiri lewat API
 * dan tetap bisa diedit serta dihapus.
 */

async function lewatApi(isi) {
  const res = await fetch("/api/admin/daftar-migrasi-legal", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(isi),
  });
  const hasil = await res.json().catch(() => null);
  if (!res.ok || !hasil?.success) throw new Error(hasil?.error || "Data gagal disimpan.");
  return hasil;
}

async function lewatDb(fungsi, isi) {
  const { data, error } = await supabase.rpc(fungsi, isi);
  if (error) throw new Error(error.message || "Data gagal disimpan.");
  return data;
}

const PILIHAN_STATUS = ["SIAP_MIGRASI", "DALAM_PROSES_ORDER", "PERLU_ORDER", "PROSES_PENGIKATAN", "BELUM_DI_CABANG"];
const input =
  "h-11 w-full rounded-lg border border-zinc-300 bg-white px-3 text-base outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100 sm:text-sm";
const jenis = (item) => (item.jenis_migrasi === "DMS" ? "DMS" : "Manual");
const siap = (item) => item.status_agunan === "SIAP_MIGRASI" && item.posisi_agunan === "CABANG";

function UbahStatus({ item, onClose, onSelesai }) {
  const [posisi, setPosisi] = useState(item.posisi_agunan || "CABANG");
  const [status, setStatus] = useState(PILIHAN_STATUS.includes(item.status_agunan) ? item.status_agunan : "PERLU_ORDER");
  const [catatan, setCatatan] = useState(item.catatan || "");
  const [simpan, setSimpan] = useState(false);
  const [galat, setGalat] = useState("");

  function pilihStatus(nilai) {
    setStatus(nilai);
    if (nilai === "SIAP_MIGRASI") setPosisi("CABANG");
  }

  async function kirim(e) {
    e.preventDefault();
    setSimpan(true);
    setGalat("");
    let tersimpan;
    try {
      tersimpan = item.preview_id
        ? await lewatDb("ubah_agunan_migrasi_legal", { p_id: item.id, p_posisi: posisi, p_status: status, p_catatan: catatan })
        : (await lewatApi({ aksi: "status", id: item.id, posisi, status, catatan })).status;
    } catch (err) {
      setGalat(err.message);
      setSimpan(false);
      return;
    }
    await onSelesai(`Status ${item.teks_agunan} sekarang: ${(STATUS_AGUNAN[tersimpan]?.label || "tersimpan").toLowerCase()}.`);
    onClose();
  }

  return (
    <Dialog
      title="Ubah status agunan"
      subtitle={`${item.teks_agunan}, ${item.nama_debitur}`}
      onClose={onClose}
      busy={simpan}
      footer={
        <>
          <button type="button" onClick={onClose} disabled={simpan} className={btnGhost}>
            Batal
          </button>
          <button type="submit" form="form-status-agunan" disabled={simpan} className={btnPrimary}>
            {simpan ? <Loader2 size={15} className="animate-spin" /> : null}
            {simpan ? "Menyimpan..." : "Simpan"}
          </button>
        </>
      }
    >
      <form id="form-status-agunan" onSubmit={kirim} className="space-y-4">
        {galat ? <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{galat}</p> : null}
        <label className="block">
          <span className="mb-1.5 block text-sm font-semibold text-zinc-700">Posisi agunan</span>
          <select value={posisi} onChange={(e) => setPosisi(e.target.value)} className={input}>
            {Object.entries(POSISI_LABEL).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-semibold text-zinc-700">Status agunan</span>
          <select value={status} onChange={(e) => pilihStatus(e.target.value)} className={input}>
            {PILIHAN_STATUS.map((v) => (
              <option key={v} value={v}>
                {STATUS_AGUNAN[v].label}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-semibold text-zinc-700">Catatan (boleh kosong)</span>
          <textarea value={catatan} onChange={(e) => setCatatan(e.target.value)} rows={3} className={`${input} !h-auto py-2`} />
        </label>
        {item.pk_agunan_id ? (
          <p className="text-xs leading-5 text-zinc-500">
            Data PK ikut berubah.{item.status_legal === "APHT" ? " Pending Notaris juga ikut kalau statusnya siap migrasi atau proses pengikatan." : ""}
          </p>
        ) : null}
      </form>
    </Dialog>
  );
}

function Rincian({ label, children, lebar }) {
  return (
    <div className={`min-w-0 ${lebar ? "col-span-2" : ""}`}>
      <dt className="text-xs text-zinc-500">{label}</dt>
      <dd className="break-words text-sm font-semibold text-zinc-900">{children || "-"}</dd>
    </div>
  );
}

export default function KartuTertunda({ item, namaMks, namaNotaris, onUbah, onEdit, onHapus }) {
  const [edit, setEdit] = useState(false);
  const [buka, setBuka] = useState(false);
  const [proses, setProses] = useState(false);
  const [galat, setGalat] = useState("");
  const d = item.data_pinjaman || {};
  const bisa = siap(item);

  async function migrasikan() {
    setProses(true);
    setGalat("");
    let data;
    try {
      data = item.preview_id
        ? await lewatDb("migrasikan_agunan_legal", { p_id: item.id })
        : (await lewatApi({ aksi: "migrasikan", id: item.id })).hasil;
    } catch (err) {
      setGalat(err.message);
      setProses(false);
      return;
    }
    await onUbah(
      data.kelengkapan === "LENGKAP"
        ? `${item.teks_agunan} masuk Siatomic ${data.jenis === "DMS" ? "DMS" : "Manual"}. Data ${item.nama_debitur} sekarang lengkap.`
        : `${item.teks_agunan} masuk Siatomic ${data.jenis === "DMS" ? "DMS" : "Manual"}. Masih ada ${data.sisa} agunan ${item.nama_debitur} yang belum dimigrasi.`,
    );
  }

  const [menu, setMenu] = useState(false);
  useEffect(() => {
    if (!menu) return undefined;
    const tutup = () => setMenu(false);
    window.addEventListener("pointerdown", tutup);
    return () => window.removeEventListener("pointerdown", tutup);
  }, [menu]);
  const st = STATUS_AGUNAN[item.status_agunan];
  const ringkas = [item.jenis_pinjaman, item.limit_kredit ? rupiah(item.limit_kredit) : null, POSISI_LABEL[item.posisi_agunan] || item.posisi_agunan]
    .filter(Boolean)
    .join(" · ");

  return (
    <article className={`flex min-w-0 flex-col rounded-2xl border bg-white shadow-sm ${bisa ? "border-emerald-200" : "border-zinc-200"}`}>
      <div className="flex items-start gap-3 p-4 pb-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h2 className="truncate text-base font-bold text-zinc-900">{item.nama_debitur}</h2>
            <span className="shrink-0 rounded-md bg-zinc-100 px-1.5 py-0.5 text-[11px] font-bold text-zinc-600">{jenis(item)}</span>
          </div>
          <p className="truncate text-xs tabular-nums text-zinc-500">
            {item.rekening_pinjaman}
            {d.nomor_pk ? ` · ${d.nomor_pk}` : ""}
          </p>
        </div>
        {st ? <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${st.tone}`}>{st.label}</span> : null}
        {item.preview_id ? null : (
          <div className="relative -mr-2 -mt-1 shrink-0" onPointerDown={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setMenu((v) => !v)}
              aria-label={`Pilihan untuk ${item.nama_debitur}`}
              aria-expanded={menu}
              className="flex h-10 w-10 items-center justify-center rounded-xl text-zinc-500 hover:bg-zinc-100"
            >
              <MoreVertical size={17} />
            </button>
            {menu ? (
              <div className="absolute right-0 top-11 z-30 w-40 overflow-hidden rounded-xl border border-zinc-200 bg-white py-1 shadow-xl">
                <button type="button" onClick={() => { setMenu(false); onEdit(); }} className="flex min-h-11 w-full items-center gap-2 px-3 text-left text-sm text-zinc-800 hover:bg-zinc-50">
                  <Pencil size={15} /> Edit data
                </button>
                <button type="button" onClick={() => { setMenu(false); onHapus(); }} className="flex min-h-11 w-full items-center gap-2 px-3 text-left text-sm text-red-700 hover:bg-red-50">
                  <Trash2 size={15} /> Hapus
                </button>
              </div>
            ) : null}
          </div>
        )}
      </div>

      <div className="mx-4 rounded-xl bg-zinc-50 p-3">
        <p className="flex items-start gap-2 text-sm font-semibold text-zinc-900">
          <Landmark size={16} className="mt-0.5 shrink-0 text-amber-600" />
          <span className="min-w-0 break-words">{item.teks_agunan || "Agunan"}</span>
        </p>
        <p className={`mt-1.5 flex items-start gap-2 text-xs leading-5 ${bisa ? "text-emerald-800" : "text-amber-800"}`}>
          {bisa ? <ArrowRight size={14} className="mt-0.5 shrink-0" /> : <TriangleAlert size={14} className="mt-0.5 shrink-0" />}
          <span className={`min-w-0 break-words ${buka ? "" : "line-clamp-2"}`}>{item.kekurangan}</span>
        </p>
        {item.catatan ? <p className={`mt-1.5 whitespace-pre-wrap break-words pl-6 text-xs text-zinc-600 ${buka ? "" : "line-clamp-2"}`}>Catatan: {item.catatan}</p> : null}
      </div>

      <div className="px-4 pt-3">
        <p className="truncate text-xs text-zinc-600">{ringkas}</p>
        <p className="truncate text-xs text-zinc-500">MKS {namaMks || d.nama_mks || "-"}</p>
      </div>

      {buka ? (
        <dl className="mx-4 mt-3 grid grid-cols-2 gap-x-3 gap-y-2.5 border-t border-zinc-100 pt-3">
          <Rincian label="Kredit">{[item.jenis_pinjaman, d.jenis_penggunaan].filter(Boolean).join(", ")}</Rincian>
          <Rincian label="Limit">{item.limit_kredit ? rupiah(item.limit_kredit) : "-"}</Rincian>
          <Rincian label="Tanggal PK">{tanggal(d.tanggal_pk)}</Rincian>
          <Rincian label="Tenor">{item.tenor_bulan ? `${item.tenor_bulan} bulan` : "-"}</Rincian>
          <Rincian label="CIF">{d.cif}</Rincian>
          <Rincian label="Nomor aplikasi">{d.nomor_aplikasi}</Rincian>
          <Rincian label="Tanggal aplikasi">{tanggal(d.tanggal_aplikasi)}</Rincian>
          <Rincian label="Tanggal migrasi legal">{tanggal(item.tanggal_migrasi)}</Rincian>
          <Rincian label="Pengikatan">{d.jenis_pengikatan || (item.status_legal === "MORAL" ? "Moral obligasi" : item.status_legal)}</Rincian>
          <Rincian label="Notaris">{d.notaris || namaNotaris}</Rincian>
          {item.preview_id ? null : (
            <>
              <Rincian label="Desa">{item.desa}</Rincian>
              <Rincian label="Luas">{item.luas_m2 ? `${Number(item.luas_m2).toLocaleString("id-ID")} m²` : "-"}</Rincian>
              <Rincian label="Tanggal terbit">{tanggal(item.tanggal_terbit)}</Rincian>
              <Rincian label="Tanggal order">{tanggal(item.tanggal_order)}</Rincian>
              <Rincian label="Debitur yang diorder" lebar>{item.nama_debitur_order}</Rincian>
            </>
          )}
          <Rincian label="Nomor covernote" lebar>{d.nomor_covernote}</Rincian>
          {item.jenis_pinjaman === "KUR" ? (
            <Rincian label="Penjaminan" lebar>
              {[d.asuradur_penjaminan, d.nomor_polis_penjaminan].filter(Boolean).join(", ")}
            </Rincian>
          ) : null}
          <Rincian label="Semua agunan utama" lebar>{d.agunan_utama}</Rincian>
          <Rincian label="Semua agunan moral" lebar>{d.agunan_moral}</Rincian>
        </dl>
      ) : null}

      <button
        type="button"
        aria-expanded={buka}
        onClick={() => setBuka((v) => !v)}
        className="mx-4 inline-flex h-10 items-center gap-1 self-start text-xs font-semibold text-teal-700"
      >
        {buka ? "Ringkas" : "Lihat data lengkap"}
        <ChevronDown size={14} className={buka ? "rotate-180" : ""} />
      </button>

      {galat ? <p className="mx-4 mb-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{galat}</p> : null}
      <div className="mt-auto grid grid-cols-2 gap-2 border-t border-zinc-100 p-3">
        <button type="button" onClick={() => setEdit(true)} disabled={proses} className={`${btnGhost} !h-11 !px-2 ${bisa ? "" : "col-span-2 sm:col-span-1"}`}>
          <Pencil size={15} />
          Ubah status
        </button>
        {bisa ? (
          <button type="button" onClick={migrasikan} disabled={proses} className={`${btnPrimary} !h-11 !px-2`}>
            {proses ? <Loader2 size={15} className="animate-spin" /> : null}
            {proses ? "Memproses..." : "Migrasikan"}
          </button>
        ) : (
          <p className="col-span-2 self-center text-[11px] leading-4 text-zinc-500 sm:col-span-1">Bisa dimigrasi setelah di cabang dan siap migrasi.</p>
        )}
      </div>

      {edit ? <UbahStatus item={item} onClose={() => setEdit(false)} onSelesai={onUbah} /> : null}
    </article>
  );
}
