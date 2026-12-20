"use client";

import { useEffect, useRef, useState } from "react";
import { Search, X, RefreshCw, ChevronLeft, ChevronRight } from "lucide-react";

import { supabase } from "@/lib/supabase";
import { LapisKembali } from "@/lib/kembali";

/* ------------------------------------------------------------
 * Modal pencarian debitur dari Database PK.
 * Dipakai oleh Surat ASN/POLRI dan Surat Pernyataan Debitur.
 *
 * - unitUuid   : unit aktif (wajib)
 * - jenisBoleh : daftar jenis pinjaman yang boleh dipilih,
 *                mis. ["KUR","KPP"]; kosong/null = semua jenis
 * - mksId      : bila diisi (akun MKS), hanya debitur milik MKS itu
 *                yang tampil dan tombol JKK 1/2 disembunyikan.
 *                Admin tidak mengisinya = semua debitur + bisa ganti unit.
 *
 * Opsional (untuk dokumen dengan syarat khusus, mis. SKM Agunan):
 * - kolom          : daftar kolom select pengganti (boleh memuat relasi)
 * - terapkanFilter : fungsi (query) => query, menambah syarat di database
 * - saringBaris    : fungsi (row) => boolean, pagar terakhir di sisi klien
 * - infoBaris      : fungsi (row) => teks tambahan di bawah tiap debitur
 * - catatan        : teks keterangan syarat di bawah judul modal
 *
 * Data dimuat 10 per halaman langsung dari database (bukan semuanya),
 * sehingga modal tetap ringan walau data PK sangat banyak.
 * ------------------------------------------------------------ */
export const PK_KOLOM_PICKER = `
  id, unit_id, mks_id, cif, nama_debitur, nomor_ktp, tempat_lahir, tanggal_lahir,
  profesi, nomor_handphone, alamat_jalan, rt, rw, alamat_desa_kelurahan,
  alamat_kecamatan, alamat_kabupaten, nomor_pk, tanggal_pk,
  jenis_pengajuan_kredit, addendum_ke, rekening_kredit,
  nama_pasangan, nik_pasangan, alamat_pasangan_sama_debitur,
  alamat_pasangan_jalan, alamat_pasangan_rt, alamat_pasangan_rw,
  alamat_pasangan_desa_kelurahan, alamat_pasangan_kecamatan,
  alamat_pasangan_kabupaten
`;

const UNIT_PILIHAN = [
  { label: "JKK 1", uuid: "e2b50285-3bd4-4f78-bbde-c299f92ae1e8" },
  { label: "JKK 2", uuid: "0baec32b-1845-45f3-bcc0-d2202b0b5976" },
];

const PER_HALAMAN = 10;

function huruf(value) {
  return String(value || "")
    .toLocaleLowerCase("id-ID")
    .replace(
      /(^|[\s'-])([a-zà-ÿ])/g,
      (match, prefix, letter) => prefix + letter.toLocaleUpperCase("id-ID"),
    );
}

export default function PkPickerModal({
  unitUuid,
  jenisBoleh = null,
  mksId = null,
  judul = "Pilih debitur dari Database PK",
  kolom = null,
  terapkanFilter = null,
  saringBaris = null,
  infoBaris = null,
  catatan = "",
  onPick,
  onClose,
}) {
  const [search, setSearch] = useState("");
  const [rows, setRows] = useState([]);
  const [halaman, setHalaman] = useState(1);
  const [total, setTotal] = useState(0);
  const [unitDipilih, setUnitDipilih] = useState(
    UNIT_PILIHAN.some((u) => u.uuid === unitUuid) ? unitUuid : UNIT_PILIHAN[0].uuid,
  );
  const adminBisaGanti = !mksId;
  const unitPakai = adminBisaGanti ? unitDipilih : unitUuid;
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const requestId = useRef(0);
  const inputRef = useRef(null);

  const batasJenis = Array.isArray(jenisBoleh) && jenisBoleh.length > 0;
  const kunciJenis = batasJenis ? jenisBoleh.join(",") : "";

  async function muat(keyword, hal = halaman) {
    if (!unitPakai) {
      setError("Unit aktif tidak ditemukan.");
      setRows([]);
      return;
    }

    const saya = ++requestId.current;

    setLoading(true);
    setError("");

    try {
      let query = supabase
        .from("pk")
        .select(kolom || PK_KOLOM_PICKER, { count: "exact" })
        .eq("unit_id", unitPakai)
        .order("tanggal_pk", { ascending: false })
        .order("id", { ascending: true })
        .range((hal - 1) * PER_HALAMAN, hal * PER_HALAMAN - 1);

      if (mksId) query = query.eq("mks_id", mksId);
      if (terapkanFilter) query = terapkanFilter(query);
      if (batasJenis) query = query.in("jenis_pengajuan_kredit", jenisBoleh);

      const kata = String(keyword || "")
        .replace(/[%,()*\\]/g, " ")
        .trim();

      if (kata.length >= 2) {
        const pola = `%${kata}%`;

        query = query.or(
          [
            `nama_debitur.ilike.${pola}`,
            `nomor_ktp.ilike.${pola}`,
            `nomor_pk.ilike.${pola}`,
            `rekening_kredit.ilike.${pola}`,
            `cif.ilike.${pola}`,
            `nomor_aplikasi.ilike.${pola}`,
          ].join(","),
        );
      }

      const { data, error: queryError, count } = await query;

      if (queryError) throw queryError;
      if (saya !== requestId.current) return;

      const aman = saringBaris ? (data || []).filter(saringBaris) : data || [];

      setRows(aman);
      setTotal(count ?? 0);
    } catch (err) {
      if (saya !== requestId.current) return;

      console.error("Gagal memuat data PK:", err);
      setError(err.message || "Data PK gagal dimuat.");
      setRows([]);
      setTotal(0);
    } finally {
      if (saya === requestId.current) setLoading(false);
    }
  }

  // Pencarian atau unit berubah -> kembali ke halaman 1.
  useEffect(() => {
    setHalaman(1);
  }, [search, unitPakai, mksId, kunciJenis]);

  // Muat data halaman aktif (pencarian ditunda sebentar agar tidak
  // menembak database tiap ketikan).
  useEffect(() => {
    const timer = setTimeout(() => muat(search, halaman), search ? 300 : 0);

    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, halaman, unitPakai, mksId, kunciJenis]);

  const totalHalaman = Math.max(1, Math.ceil(total / PER_HALAMAN));

  const nomorHalaman = (() => {
    const awal = Math.max(1, Math.min(halaman - 2, totalHalaman - 4));
    const akhir = Math.min(totalHalaman, awal + 4);

    return Array.from({ length: akhir - awal + 1 }, (_, i) => awal + i);
  })();

  // Esc menutup modal, halaman di belakangnya tidak ikut bergulir.
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onClose?.();
    };

    const overflowLama = document.body.style.overflow;

    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    inputRef.current?.focus();

    return () => {
      document.body.style.overflow = overflowLama;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[80] flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={judul}
    >
      <LapisKembali tutup={onClose} />
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-zinc-100 p-4 sm:p-5">
          <div className="min-w-0">
            <h2 className="font-semibold text-zinc-900">{judul}</h2>

            <p className="mt-1 text-xs text-zinc-500">
              {batasJenis
                ? `Hanya pinjaman ${jenisBoleh.join(" dan ")}. `
                : "Semua jenis pinjaman. "}
              {mksId ? "Hanya debitur milik Anda." : "Pilih unit di bawah."}
              {catatan ? ` ${catatan}` : ""}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="flex size-10 shrink-0 items-center justify-center rounded-xl text-zinc-500 hover:bg-zinc-100"
          >
            <X size={20} />
          </button>
        </div>

        {adminBisaGanti && (
          <div className="flex items-center gap-3 border-b border-zinc-100 px-4 py-3 sm:px-5">
            <span className="text-sm text-zinc-500">Unit</span>

            <div className="inline-flex rounded-xl bg-zinc-100 p-1">
              {UNIT_PILIHAN.map((u) => (
                <button
                  key={u.uuid}
                  type="button"
                  aria-pressed={unitDipilih === u.uuid}
                  onClick={() => setUnitDipilih(u.uuid)}
                  className={`min-h-11 rounded-lg px-4 text-sm font-medium transition ${
                    unitDipilih === u.uuid
                      ? "bg-white text-zinc-900 shadow-sm"
                      : "text-zinc-600 hover:text-zinc-900"
                  }`}
                >
                  {u.label}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="border-b border-zinc-100 p-4 sm:px-5">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search
                size={18}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400"
              />

              <input
                ref={inputRef}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama, NIK, CIF, nomor PK atau aplikasi"
                className="min-h-12 w-full rounded-xl border border-zinc-200 py-3 pl-10 pr-4 text-[15px] outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10"
              />
            </div>

            <button
              type="button"
              onClick={() => muat(search, halaman)}
              disabled={loading}
              aria-label="Muat ulang"
              className="flex size-12 shrink-0 items-center justify-center rounded-xl border border-zinc-200 text-zinc-600 disabled:opacity-50"
            >
              <RefreshCw size={17} className={loading ? "animate-spin" : ""} />
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {error && (
            <div className="m-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {error}
            </div>
          )}

          {loading && !rows.length ? (
            <div className="p-10 text-center text-sm text-zinc-500">
              Memuat data PK...
            </div>
          ) : (
            <ul className={loading ? "opacity-60 transition" : "transition"}>
              {rows.map((pk) => (
                <li key={pk.id} className="border-b border-zinc-100 last:border-0">
                  <button
                    type="button"
                    onClick={() => onPick?.(pk)}
                    className="block w-full px-4 py-3.5 text-left hover:bg-zinc-50 focus:bg-zinc-50 focus:outline-none sm:px-5"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-zinc-900">
                        {huruf(pk.nama_debitur)}
                      </span>

                      <span className="rounded-md bg-zinc-100 px-2 py-0.5 text-[11px] font-semibold text-zinc-600">
                        {pk.jenis_pengajuan_kredit || "-"}
                      </span>

                      {pk.addendum_ke && pk.addendum_ke !== "NONE" ? (
                        <span className="rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700">
                          Adendum {pk.addendum_ke}
                        </span>
                      ) : null}
                    </div>

                    <div className="mt-1 text-xs text-zinc-500">
                      NIK {pk.nomor_ktp || "-"} · CIF {pk.cif || "-"}
                    </div>

                    <div className="mt-0.5 break-words text-xs text-zinc-500">
                      PK {pk.nomor_pk || "-"} · Rek. {pk.rekening_kredit || "-"}
                    </div>

                    {infoBaris && (
                      <div className="mt-1 break-words text-xs font-medium text-blue-700">
                        {infoBaris(pk)}
                      </div>
                    )}
                  </button>
                </li>
              ))}

              {!rows.length && !loading && (
                <li className="p-10 text-center text-sm text-zinc-500">
                  {search
                    ? "Tidak ada debitur yang cocok dengan pencarian."
                    : "Belum ada data PK yang bisa dipilih."}
                </li>
              )}
            </ul>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 px-4 py-2.5 sm:px-5">
          <span className="text-xs text-zinc-500">
            {loading
              ? "Memuat..."
              : total
                ? `${(halaman - 1) * PER_HALAMAN + 1}-${Math.min(halaman * PER_HALAMAN, total)} dari ${total} debitur`
                : "0 debitur"}
          </span>

          {totalHalaman > 1 && (
            <nav className="flex items-center gap-1" aria-label="Halaman">
              <button
                type="button"
                onClick={() => setHalaman((h) => Math.max(1, h - 1))}
                disabled={halaman <= 1 || loading}
                aria-label="Halaman sebelumnya"
                className="flex size-9 items-center justify-center rounded-lg border border-zinc-200 text-zinc-600 disabled:opacity-40"
              >
                <ChevronLeft size={16} />
              </button>

              {nomorHalaman.map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setHalaman(n)}
                  disabled={loading}
                  aria-current={n === halaman ? "page" : undefined}
                  className={`size-9 rounded-lg text-sm font-medium ${
                    n === halaman
                      ? "bg-zinc-900 text-white"
                      : "border border-zinc-200 text-zinc-700 hover:bg-zinc-50"
                  }`}
                >
                  {n}
                </button>
              ))}

              <button
                type="button"
                onClick={() => setHalaman((h) => Math.min(totalHalaman, h + 1))}
                disabled={halaman >= totalHalaman || loading}
                aria-label="Halaman berikutnya"
                className="flex size-9 items-center justify-center rounded-lg border border-zinc-200 text-zinc-600 disabled:opacity-40"
              >
                <ChevronRight size={16} />
              </button>
            </nav>
          )}
        </div>
      </div>
    </div>
  );
}
