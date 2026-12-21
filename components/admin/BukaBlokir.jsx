"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Loader2, LockOpen, X } from "lucide-react";
import { LapisKembali } from "@/lib/kembali";
import { fetchMksOptions, resolveUnit } from "@/app/admin/pk/components/pkData";

/*
 * Buka blokir dari data AGF Cukup Belum Posting, 2A, Easy Call, Pinjaman Aktif, atau isian manual.
 * Halaman dibungkus <BukaBlokirProvider>, lalu setiap data memasang <TombolBukaBlokir data={...} />,
 * atau memakai useBukaBlokir().bukaBanyak([...]) untuk beberapa debitur berurutan.
 * data: { nama, norekPinjaman, norekTabungan, tunggakan, mks, unit: kode unit, sumber }
 */

const Konteks = createContext(null);
const API = "/api/request-buka-blokir";

const bersih = (v) => String(v ?? "").trim();
export const rp = (n) => `Rp ${Math.round(Number(n) || 0).toLocaleString("id-ID")}`;
const angka = (teks) => Number(String(teks).replace(/\D/g, "").slice(0, 13)) || 0;
const tampilAngka = (n) => (n ? n.toLocaleString("id-ID") : "");

export async function kirimBlokir(method, body) {
  const res = await fetch(API, {
    method,
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).catch(() => {
    throw new Error("Tidak dapat terhubung ke server.");
  });
  const hasil = await res.json().catch(() => null);
  if (!res.ok || !hasil?.success) throw new Error(hasil?.error || "Data gagal disimpan.");
  return hasil.row;
}

/** Nama MKS di Excel kadang beda penulisan dengan data pegawai: dicari yang katanya paling banyak sama. */
export function cocokkanMks(nama, daftar) {
  const kata = new Set(bersih(nama).toUpperCase().split(/[^A-Z]+/).filter((k) => k.length > 2));
  const nilai = daftar
    .map((m) => ({ id: m.value, n: m.label.toUpperCase().split(/[^A-Z]+/).filter((k) => kata.has(k)).length }))
    .sort((a, b) => b.n - a.n);
  if (!nilai[0]?.n || nilai[0].n === nilai[1]?.n) return "";
  return nilai[0].id;
}

export function BukaBlokirProvider({ children }) {
  const [terbuka, setTerbuka] = useState({}); // rekening pinjaman yang blokirannya belum ditutup
  // antrian debitur yang akan dibuka blokirnya (satu formulir per debitur)
  const [antrian, setAntrian] = useState([]);
  const [urutan, setUrutan] = useState({ ke: 0, dari: 0 });
  const data = antrian[0] || null;
  const [pesan, setPesan] = useState("");
  const [jumlahTersimpan, setJumlahTersimpan] = useState(0);

  useEffect(() => {
    let aktif = true;
    fetch(`${API}?daftar=ringkas`, { credentials: "same-origin", cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((hasil) => {
        if (!aktif || !hasil?.rows) return;
        setTerbuka(
          Object.fromEntries(
            hasil.rows.filter((r) => r.status_pengembalian !== "DONE").map((r) => [r.nomor_rekening_pinjaman, true]),
          ),
        );
      })
      .catch(() => {});
    return () => {
      aktif = false;
    };
  }, []);

  useEffect(() => {
    if (!pesan) return undefined;
    const t = window.setTimeout(() => setPesan(""), 5000);
    return () => window.clearTimeout(t);
  }, [pesan]);

  const buka = useCallback((d) => {
    setAntrian([d]);
    setUrutan({ ke: 1, dari: 1 });
    setJumlahTersimpan(0);
  }, []);
  const bukaBanyak = useCallback((daftar) => {
    const list = (daftar || []).filter(Boolean);
    if (!list.length) return;
    setAntrian(list);
    setUrutan({ ke: 1, dari: list.length });
    setJumlahTersimpan(0);
  }, []);
  const lanjut = useCallback(() => {
    setAntrian((a) => a.slice(1));
    setUrutan((u) => ({ ...u, ke: u.ke + 1 }));
  }, []);
  const nilai = useMemo(() => ({ terbuka, buka, bukaBanyak }), [terbuka, buka, bukaBanyak]);

  return (
    <Konteks.Provider value={nilai}>
      {children}
      {data ? (
        <FormBukaBlokir
          key={`${urutan.ke}-${data.norekPinjaman || ""}`}
          data={data}
          urutan={urutan.dari > 1 ? urutan : null}
          onClose={() => {
            // "Lewati" untuk debitur ini; antrian berikutnya tetap dibuka
            if (antrian.length > 1) lanjut();
            else setAntrian([]);
          }}
          onTersimpan={(row) => {
            setTerbuka((t) => ({ ...t, [row.nomor_rekening_pinjaman]: true }));
            const total = jumlahTersimpan + 1;
            setJumlahTersimpan(total);
            setPesan(
              urutan.dari > 1
                ? `${total} blokiran masuk ke List Pembukaan Blokir.`
                : `Blokiran ${row.nama_debitur} masuk ke List Pembukaan Blokir.`,
            );
            lanjut();
          }}
        />
      ) : null}
      {pesan ? (
        <div
          role="status"
          className="fixed inset-x-3 bottom-4 z-[300] mx-auto flex max-w-md items-start gap-2.5 rounded-xl bg-emerald-800 px-4 py-3 text-sm font-medium text-white shadow-lg"
        >
          <CheckCircle2 size={18} className="mt-0.5 shrink-0" />
          <span className="min-w-0 break-words">{pesan}</span>
        </div>
      ) : null}
    </Konteks.Provider>
  );
}

const gayaTombol =
  "inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border px-3 text-xs font-semibold";

/** { terbuka, buka(data), bukaBanyak([data]) }; null di luar BukaBlokirProvider. */
export function useBukaBlokir() {
  return useContext(Konteks);
}

export function TombolBukaBlokir({ data, className = "" }) {
  const { terbuka, buka } = useContext(Konteks);
  const rekening = bersih(data.norekPinjaman);

  if (terbuka[rekening]) {
    return (
      <Link
        href={`/admin/blokiran?${new URLSearchParams({ cari: rekening })}`}
        onClick={(e) => e.stopPropagation()}
        aria-label={`Lihat blokiran ${data.nama}`}
        className={`${gayaTombol} border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 ${className}`}
      >
        <LockOpen size={14} /> Blokir dibuka
      </Link>
    );
  }
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        buka(data);
      }}
      aria-label={`Buka blokir ${data.nama || "debitur"}`}
      className={`${gayaTombol} border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50 ${className}`}
    >
      <LockOpen size={14} /> Buka blokir
    </button>
  );
}

const isian =
  "h-12 w-full rounded-lg border border-zinc-300 bg-white px-3 text-base outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100 disabled:bg-zinc-50 sm:h-11 sm:text-sm";

function Nominal({ label, nilai, onUbah, ...props }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-semibold text-zinc-800">{label}</span>
      <span className="relative block">
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-zinc-500">Rp</span>
        <input
          type="text"
          inputMode="numeric"
          autoComplete="off"
          value={tampilAngka(nilai)}
          onChange={(e) => onUbah(angka(e.target.value))}
          className={`${isian} pl-10 font-semibold tabular-nums`}
          {...props}
        />
      </span>
    </label>
  );
}

/**
 * Isian buka blokir. Dengan `row` berarti mengubah data yang sudah tersimpan,
 * dengan `data` berarti data baru dari baris AGF / 2A / Easy Call.
 */
export function FormBukaBlokir({ data, row, unitKode, urutan, onClose, onTersimpan }) {
  const [awal, setAwal] = useState(Number(row?.blokiran_awal) || 0);
  const [dibuka, setDibuka] = useState(Number(row?.blokiran_dibuka) || 0);
  const [keterangan, setKeterangan] = useState(
    row ? row.tujuan_bb || "" : data?.sumber ? `Angsuran, dari ${data.sumber}` : "Angsuran",
  );
  // data debitur baru bisa diisi / dibetulkan (wajib untuk isian manual)
  const [namaIsi, setNamaIsi] = useState(bersih(data?.nama));
  const [pinjamanIsi, setPinjamanIsi] = useState(bersih(data?.norekPinjaman));
  const [tabunganIsi, setTabunganIsi] = useState(bersih(data?.norekTabungan));
  const [daftarMks, setDaftarMks] = useState(null);
  const [mks, setMks] = useState("");
  const [simpan, setSimpan] = useState(false);
  const [gagal, setGagal] = useState("");

  const unit = data?.unit;
  const namaMks = data?.mks;
  useEffect(() => {
    if (!unit) return undefined;
    let aktif = true;
    resolveUnit({ value: unit })
      .then((u) => (u ? fetchMksOptions(u.id) : []))
      .catch(() => [])
      .then((daftar) => {
        if (!aktif) return;
        setDaftarMks(daftar);
        setMks(cocokkanMks(namaMks, daftar));
      });
    return () => {
      aktif = false;
    };
  }, [unit, namaMks]);

  const nama = row?.nama_debitur || bersih(namaIsi);
  const lebih = dibuka > awal;
  const tutup = () => !simpan && onClose();

  async function kirim(e) {
    e.preventDefault();
    setGagal("");
    setSimpan(true);
    try {
      const isi = { blokiran_awal: awal, blokiran_dibuka: dibuka, tujuan_bb: keterangan };
      onTersimpan(
        row
          ? await kirimBlokir("PATCH", { ...isi, id: row.id, action: "ubah", unit_kode: unitKode })
          : await kirimBlokir("POST", {
              ...isi,
              unit_kode: unit,
              mks_id: mks,
              nama_debitur: nama,
              nomor_rekening_pinjaman: bersih(pinjamanIsi),
              nomor_rekening_tabungan: bersih(tabunganIsi),
            }),
      );
    } catch (err) {
      setGagal(err.message);
      setSimpan(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[260] flex items-end justify-center bg-zinc-950/50 sm:items-center sm:p-4"
      onMouseDown={(e) => {
        e.stopPropagation();
        if (e.target === e.currentTarget) tutup();
      }}
    >
      <LapisKembali tutup={tutup} />
      <form
        onSubmit={kirim}
        role="dialog"
        aria-modal="true"
        aria-label={row ? "Ubah data blokir" : "Buka blokir"}
        className="max-h-[92dvh] w-full overflow-y-auto rounded-t-2xl bg-white pb-[max(1rem,env(safe-area-inset-bottom))] shadow-2xl sm:max-w-md sm:rounded-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-zinc-200 px-4 py-3.5">
          <div className="min-w-0">
            <h3 className="text-base font-bold text-zinc-900">
              {row ? "Ubah data blokir" : "Buka blokir"}
              {urutan ? <span className="ml-2 text-xs font-semibold text-zinc-500">{urutan.ke} dari {urutan.dari}</span> : null}
            </h3>
            <p className="mt-0.5 break-words text-sm font-semibold text-zinc-700">{nama || "Debitur baru"}</p>
            {row ? (
              <p className="mt-0.5 break-words text-xs text-zinc-500">
                Pinjaman {row.nomor_rekening_pinjaman || "-"}, tabungan {row.nomor_rekening_tabungan || "-"}
              </p>
            ) : null}
            {data?.tunggakan ? <p className="mt-0.5 text-xs text-zinc-500">Tunggakan {rp(data.tunggakan)}</p> : null}
          </div>
          <button type="button" onClick={tutup} aria-label="Tutup" className="-mr-1 rounded-lg p-2 text-zinc-500 hover:bg-zinc-100">
            <X size={18} />
          </button>
        </div>

        <div className="space-y-4 px-4 pt-4">
          {row ? null : (
            <>
              <label className="block">
                <span className="mb-1 block text-sm font-semibold text-zinc-800">Nama debitur</span>
                <input value={namaIsi} maxLength={200} onChange={(e) => setNamaIsi(e.target.value)} required autoFocus={!namaIsi} className={isian} />
              </label>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1 block text-sm font-semibold text-zinc-800">Rekening pinjaman</span>
                  <input value={pinjamanIsi} inputMode="numeric" maxLength={100} onChange={(e) => setPinjamanIsi(e.target.value)} required className={`${isian} font-mono`} />
                </label>
                <label className="block">
                  <span className="mb-1 block text-sm font-semibold text-zinc-800">Rekening tabungan</span>
                  <input value={tabunganIsi} inputMode="numeric" maxLength={100} onChange={(e) => setTabunganIsi(e.target.value)} className={`${isian} font-mono`} />
                </label>
              </div>
            </>
          )}
          <Nominal label="Blokiran awal" nilai={awal} onUbah={setAwal} autoFocus={Boolean(row || namaIsi)} />
          <div>
            <Nominal label="Nominal buka blokir" nilai={dibuka} onUbah={setDibuka} aria-invalid={lebih} />
            {lebih ? <p className="mt-1 text-xs font-medium text-red-700">Tidak boleh lebih besar dari blokiran awal.</p> : null}
          </div>
          <div className="flex items-center justify-between gap-3 rounded-lg bg-emerald-50 px-3 py-3">
            <span className="text-sm font-semibold text-emerald-900">Blokiran sekarang</span>
            <output className="text-lg font-bold tabular-nums text-emerald-900">
              {awal && dibuka && !lebih ? rp(awal - dibuka) : "-"}
            </output>
          </div>
          {row ? null : (
            <label className="block">
              <span className="mb-1 block text-sm font-semibold text-zinc-800">MKS</span>
              <select value={mks} onChange={(e) => setMks(e.target.value)} disabled={!daftarMks} required className={isian}>
                <option value="">{daftarMks ? "Pilih MKS" : "Memuat..."}</option>
                {(daftarMks || []).map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="block">
            <span className="mb-1 block text-sm font-semibold text-zinc-800">Keterangan</span>
            <input value={keterangan} maxLength={300} onChange={(e) => setKeterangan(e.target.value)} className={isian} />
          </label>

          {gagal ? (
            <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              {gagal}
            </p>
          ) : null}
          <button
            type="submit"
            disabled={simpan || !awal || !dibuka || lebih || (!row && (!mks || !bersih(namaIsi) || !bersih(pinjamanIsi)))}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-[#174C40] text-sm font-bold text-white hover:bg-[#123d33] disabled:opacity-50"
          >
            {simpan ? <Loader2 size={17} className="animate-spin" /> : null}
            Simpan{urutan && urutan.ke < urutan.dari ? " dan lanjut" : ""}
          </button>
          {urutan && urutan.ke < urutan.dari ? (
            <button
              type="button"
              onClick={tutup}
              disabled={simpan}
              className="h-11 w-full rounded-lg text-sm font-semibold text-zinc-600 hover:bg-zinc-100"
            >
              Lewati debitur ini
            </button>
          ) : null}
        </div>
      </form>
    </div>
  );
}
