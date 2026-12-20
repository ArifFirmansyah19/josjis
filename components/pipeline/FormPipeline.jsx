"use client";

import { useRef, useState } from "react";
import { CalendarDays, Loader2, X } from "lucide-react";
import { LapisKembali } from "@/lib/kembali";
import { AREA, CLUSTER, KETERANGAN, PRODUK, PROGRESS, SEGMEN, bacaTanggal, ketikTanggal, simpanPipeline, tanggalTeks, titik } from "./pipelineData";

const isian =
  "h-12 w-full rounded-lg border border-zinc-300 bg-white px-3 text-base text-zinc-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100 sm:h-11 sm:text-sm";

function Kolom({ label, galat, children, className = "" }) {
  return (
    <label className={`block min-w-0 ${className}`}>
      <span className="mb-1 block text-sm font-semibold text-zinc-800">{label}</span>
      {children}
      {galat ? <span className="mt-1 block text-xs font-medium text-red-700">{galat}</span> : null}
    </label>
  );
}

function Pilih({ value, onChange, daftar, kosong, ...props }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} className={isian} {...props}>
      {kosong ? <option value="">{kosong}</option> : null}
      {daftar.map((d) => {
        const { value: v, label } = typeof d === "string" ? { value: d, label: d } : d;
        return (
          <option key={v} value={v}>
            {label}
          </option>
        );
      })}
    </select>
  );
}

/**
 * Isian satu calon debitur. baris: data yang diubah, atau null untuk data baru.
 * namaSgp: diisi untuk akun MKS, yang selalu tercatat atas namanya sendiri.
 */
export default function FormPipeline({ baris, kodeCabang, daftarSgp, namaSgp, sgpAwal = "", onClose, onTersimpan }) {
  const [f, setF] = useState(() => ({
    sgp: baris?.mks_id || sgpAwal,
    nama: baris?.nama_cadeb || "",
    nik: baris?.nik_cadeb || "",
    produk: baris?.produk || "",
    limit: Number(baris?.limit_kredit) || 0,
    tanggal: tanggalTeks(baris?.tanggal_rencana),
    segmen: baris?.segmen || "",
    progress: baris?.progress || PROGRESS[0],
    keterangan: baris?.keterangan || "",
  }));
  const [diperiksa, setDiperiksa] = useState(false);
  const [simpan, setSimpan] = useState(false);
  const [gagal, setGagal] = useState("");
  const kalender = useRef(null);
  const ubah = (k) => (v) => setF((cur) => ({ ...cur, [k]: v }));
  const iso = bacaTanggal(f.tanggal);

  const salah = {
    sgp: !namaSgp && !f.sgp && "Pilih SGP.",
    nama: !f.nama.trim() && "Isi nama calon debitur.",
    nik: f.nik.length !== 16 && `NIK harus 16 angka, baru ${f.nik.length}.`,
    produk: !f.produk && "Pilih KUM atau KUR.",
    limit: f.limit < 1e6 && "Limit minimal 1.000.000.",
    tanggal: !iso && "Isi tanggal yang benar, misalnya 14/12/2026.",
    segmen: !f.segmen && "Pilih segmen.",
    keterangan: !f.keterangan && "Pilih NEW atau TOP UP.",
  };
  const galat = (k) => (diperiksa && salah[k]) || "";
  const tutup = () => !simpan && onClose();

  async function kirim(e) {
    e.preventDefault();
    setDiperiksa(true);
    setGagal("");
    if (Object.values(salah).some(Boolean)) return;
    setSimpan(true);
    try {
      onTersimpan(
        await simpanPipeline(baris?.id, {
          ...(namaSgp ? {} : { mks_id: f.sgp }),
          nama_cadeb: f.nama,
          nik_cadeb: f.nik,
          produk: f.produk,
          limit_kredit: f.limit,
          tanggal_rencana: iso,
          segmen: f.segmen,
          progress: f.progress,
          keterangan: f.keterangan,
        }),
      );
    } catch (err) {
      setGagal(err.message);
      setSimpan(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[200] flex items-end justify-center bg-zinc-950/50 sm:items-center sm:p-4"
      onMouseDown={(e) => e.target === e.currentTarget && tutup()}
    >
      <LapisKembali tutup={tutup} />
      <form
        onSubmit={kirim}
        noValidate
        role="dialog"
        aria-modal="true"
        aria-label={baris ? "Ubah rencana pipeline" : "Tambah rencana pipeline"}
        className="flex max-h-[94dvh] w-full flex-col rounded-t-2xl bg-white shadow-2xl sm:max-w-2xl sm:rounded-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-zinc-200 px-4 py-3">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-zinc-900">{baris ? "Ubah rencana pipeline" : "Tambah rencana pipeline"}</h2>
            <p className="mt-0.5 text-sm text-zinc-600">
              {AREA}, {CLUSTER}, {kodeCabang}
            </p>
          </div>
          <button type="button" onClick={tutup} aria-label="Tutup" className="-mr-2 flex h-11 w-11 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100">
            <X size={18} />
          </button>
        </div>

        <div className="grid min-h-0 flex-1 gap-x-3 gap-y-4 overflow-y-auto px-4 py-4 sm:grid-cols-2">
          {namaSgp ? (
            <Kolom label="Nama SGP" className="sm:col-span-2">
              <input value={namaSgp} readOnly className={`${isian} bg-zinc-50 text-zinc-600`} />
            </Kolom>
          ) : (
            <Kolom label="Nama SGP" galat={galat("sgp")} className="sm:col-span-2">
              <Pilih value={f.sgp} onChange={ubah("sgp")} daftar={daftarSgp} kosong="Pilih SGP" />
            </Kolom>
          )}
          <Kolom label="Nama calon debitur" galat={galat("nama")}>
            <input
              value={f.nama}
              maxLength={120}
              autoComplete="off"
              autoCapitalize="characters"
              onChange={(e) => ubah("nama")(e.target.value)}
              className={`${isian} uppercase`}
            />
          </Kolom>
          <Kolom label="NIK calon debitur" galat={galat("nik")}>
            <input
              value={f.nik}
              inputMode="numeric"
              autoComplete="off"
              onChange={(e) => ubah("nik")(e.target.value.replace(/\D/g, "").slice(0, 16))}
              className={`${isian} tabular-nums`}
            />
          </Kolom>
          <Kolom label="Produk" galat={galat("produk")}>
            <Pilih value={f.produk} onChange={ubah("produk")} daftar={PRODUK} kosong="Pilih produk" />
          </Kolom>
          <Kolom label="Limit (Rp)" galat={galat("limit")}>
            <input
              value={f.limit ? titik(f.limit) : ""}
              inputMode="numeric"
              autoComplete="off"
              placeholder="100.000.000"
              onChange={(e) => ubah("limit")(Number(e.target.value.replace(/\D/g, "").slice(0, 11)) || 0)}
              className={`${isian} tabular-nums`}
            />
          </Kolom>
          <div className="min-w-0">
            <Kolom label="Tanggal rencana booking" galat={galat("tanggal")}>
              <span className="relative block">
                <input
                  value={f.tanggal}
                  inputMode="numeric"
                  autoComplete="off"
                  placeholder="14/12/2026"
                  onChange={(e) => ubah("tanggal")(ketikTanggal(e.target.value))}
                  className={`${isian} pr-12 tabular-nums`}
                />
                <input
                  ref={kalender}
                  type="date"
                  tabIndex={-1}
                  aria-hidden="true"
                  value={iso}
                  onChange={(e) => e.target.value && ubah("tanggal")(tanggalTeks(e.target.value))}
                  className="pointer-events-none absolute bottom-0 right-0 h-full w-11 opacity-0"
                />
                <button
                  type="button"
                  aria-label="Pilih dari kalender"
                  onClick={(e) => {
                    e.preventDefault();
                    try {
                      kalender.current.showPicker();
                    } catch {
                      kalender.current.focus(); // browser lama: tanggal tetap bisa diketik
                    }
                  }}
                  className="absolute right-0 top-0 flex h-full w-11 items-center justify-center rounded-r-lg text-zinc-500 hover:bg-zinc-100"
                >
                  <CalendarDays size={18} />
                </button>
              </span>
            </Kolom>
          </div>
          <Kolom label="Segmen" galat={galat("segmen")}>
            <Pilih value={f.segmen} onChange={ubah("segmen")} daftar={SEGMEN} kosong="Pilih segmen" />
          </Kolom>
          <Kolom label="Progress">
            <Pilih value={f.progress} onChange={ubah("progress")} daftar={PROGRESS} />
          </Kolom>
          <Kolom label="Keterangan" galat={galat("keterangan")}>
            <Pilih value={f.keterangan} onChange={ubah("keterangan")} daftar={KETERANGAN} kosong="Pilih keterangan" />
          </Kolom>
        </div>

        <div className="border-t border-zinc-200 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
          {gagal ? (
            <p role="alert" className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              {gagal}
            </p>
          ) : null}
          <button
            type="submit"
            disabled={simpan}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-[#174C40] text-sm font-bold text-white hover:bg-[#123d33] disabled:opacity-60"
          >
            {simpan ? <Loader2 size={17} className="animate-spin" /> : null}
            Simpan
          </button>
        </div>
      </form>
    </div>
  );
}
