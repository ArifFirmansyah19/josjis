"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { Dialog, btnDanger, btnGhost, inputCls } from "./ui";
import { cekHapusPk, friendlyError } from "./pkData";

// kunci dari fungsi cek_hapus_pk -> [nama proses, lokasinya di menu, alamat halaman]
const PROSES = {
  PELUNASAN: ["Pelunasan pinjaman", "Pelunasan Pinjaman", "/admin/pelunasan-pinjaman"],
  PREVIEW: ["Preview migrasi", "Migrasi › Preview", "/admin/preview-migrasi"],
  SIATOMIC_MANUAL: ["Siatomic manual", "Agunan › Siatomic & Order Agunan Manual", "/admin/order-agunan"],
  SIATOMIC_DMS: ["Siatomic DMS", "Agunan › Siatomic & Order DMS", "/admin/order-migrasi-dms"],
  SIATOMIC: ["Siatomic", "Agunan › Siatomic & Order Agunan", "/admin/order-agunan"],
  MIGRASI_LEGAL: ["Migrasi legal", "Migrasi › Daftar Migrasi Legal", "/admin/daftar-migrasi-legal"],
  PENDING_NOTARIS: ["Pending notaris", "Agunan › Pending Notaris", "/admin/pending-notaris"],
  PENDING_MIGRASI: ["Pending migrasi", "Arsip lama, menunya sudah tidak ada"],
  PENGIKATAN: ["Pengikatan di notaris", "Data PK ini › tab Pengikatan"],
  ORDER_AGUNAN: ["Order agunan", "Data PK ini › tab Agunan"],
  ASURANSI: ["Order asuransi", "Data PK ini › tab Asuransi"],
  BAST: ["BAST", "Arsip lama, menunya sudah tidak ada"],
  SURAT_KELUAR: ["Nomor surat keluar", "Surat Keluar Unit", "/admin/surat-keluar"],
  MIGRASI_LAMA: ["Migrasi versi lama", "Arsip lama, menunya sudah tidak ada"],
  BLOKIR: ["Pembukaan blokir", "Database PK › List Pembukaan Blokir", "/admin/blokiran"],
  REQUEST_ORDER: ["Permintaan order agunan MKS", "Arsip permintaan order"],
  AGUNAN_LUNAS: ["Agunan lunas", "Agunan › Agunan Lunas", "/admin/agunan-lunas"],
  DRAFT_SERAH_TERIMA: ["Draf serah terima agunan", "Agunan › Serah Terima Agunan Lunas", "/admin/penyerahan-agunan-lunas"],
  SERAH_TERIMA: ["Serah terima agunan", "Agunan › Serah Terima Agunan Lunas", "/admin/penyerahan-agunan-lunas"],
  HISTORY_ORDER: ["Riwayat order agunan", "Agunan › History Order Agunan", "/admin/history-order-agunan"],
};
const RINCIAN_MAKS = 4;

// "Siti  Aminah " -> "SITI AMINAH"
const rapikanSpasi = (v) => String(v || "").trim().replace(/\s+/g, " ");

function Proses({ data }) {
  const [nama, lokasi, href] = PROSES[data.kunci] || [data.kunci, "-"];
  const rincian = (data.rincian || []).filter(Boolean);
  return (
    <li className="px-3 py-2.5">
      <div className="flex items-start justify-between gap-3">
        <p className="min-w-0 text-sm font-bold text-zinc-900">
          {nama} ({data.jumlah})
        </p>
        {data.jalan ? (
          <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">Masih berjalan</span>
        ) : null}
      </div>
      {rincian.length ? (
        <ul className="mt-0.5 text-sm text-zinc-700">
          {rincian.slice(0, RINCIAN_MAKS).map((teks, i) => (
            <li key={i}>{teks}</li>
          ))}
          {rincian.length > RINCIAN_MAKS ? <li>dan {rincian.length - RINCIAN_MAKS} lainnya</li> : null}
        </ul>
      ) : null}
      {href ? (
        // tab baru, supaya bisa diperiksa dulu tanpa menutup konfirmasi ini
        <a href={href} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center text-xs font-semibold text-emerald-800 underline">
          {lokasi}
        </a>
      ) : (
        <p className="mt-0.5 text-xs text-zinc-500">{lokasi}</p>
      )}
    </li>
  );
}

/**
 * Hapus PK beserta semua proses yang terhubung. Daftar prosesnya ditampilkan dulu, dan nama
 * debitur harus diketik lengkap dengan huruf besar supaya tidak terhapus tanpa sengaja.
 */
export default function HapusPkDialog({ pk, busy, onCancel, onConfirm }) {
  const [cek, setCek] = useState(null);
  const [galat, setGalat] = useState("");
  const [ketikan, setKetikan] = useState("");
  const nama = rapikanSpasi(pk.nama_debitur).toUpperCase() || "HAPUS";
  const isi = rapikanSpasi(ketikan);
  const cocok = isi === nama;
  const hurufKecil = !cocok && isi.toUpperCase() === nama;

  const periksa = useCallback(() => {
    setGalat("");
    cekHapusPk(pk.id)
      .then(setCek)
      .catch((err) => setGalat(friendlyError(err, "Data yang terhubung gagal diperiksa.")));
  }, [pk.id]);
  useEffect(() => {
    periksa();
  }, [periksa]);

  const ikut = cek?.ikut || [];
  const tetap = cek?.tetap || [];
  const berjalan = ikut.filter((d) => d.jalan).length;
  const bagian = [
    [cek?.isi?.agunan, "agunan"],
    [cek?.isi?.pihak, "pihak ketiga"],
    [cek?.isi?.asuransi, "asuransi"],
    [cek?.isi?.dokumen, "status dokumen"],
  ].filter(([n]) => n);

  return (
    <Dialog
      title="Hapus data PK ini?"
      subtitle={`${pk.nama_debitur}${pk.nomor_pk ? `, ${pk.nomor_pk}` : ""}`}
      onClose={onCancel}
      busy={busy}
      footer={
        <>
          <button type="button" onClick={onCancel} disabled={busy} className={btnGhost}>
            Batal
          </button>
          <button type="submit" form="form-hapus-pk" disabled={busy || !cek || !cocok} className={btnDanger}>
            {busy ? "Menghapus..." : ikut.length ? "Hapus semuanya" : "Hapus PK"}
          </button>
        </>
      }
    >
      {galat ? (
        <div role="alert" className="rounded-lg bg-red-50 px-3 py-3 text-sm text-red-700">
          <p>{galat}</p>
          <button type="button" onClick={periksa} className={`${btnGhost} mt-2`}>
            Coba lagi
          </button>
        </div>
      ) : !cek ? (
        <p className="flex items-center gap-2 py-6 text-sm text-zinc-500">
          <Loader2 size={16} className="animate-spin" /> Memeriksa proses yang memakai PK ini...
        </p>
      ) : (
        <form
          id="form-hapus-pk"
          onSubmit={(e) => {
            e.preventDefault();
            if (cocok && !busy) onConfirm();
          }}
        >
          {ikut.length ? (
            <>
              <p className="text-sm text-zinc-700">
                PK ini masih tercatat di {ikut.length} proses{berjalan ? `, ${berjalan} di antaranya masih berjalan` : ""}. Semuanya{" "}
                <b>ikut terhapus</b>:
              </p>
              <ul className="mt-2 divide-y divide-zinc-200 rounded-lg border border-zinc-200">
                {ikut.map((d) => (
                  <Proses key={d.kunci} data={d} />
                ))}
              </ul>
            </>
          ) : (
            <p className="text-sm text-zinc-700">PK ini tidak sedang dipakai di proses lain.</p>
          )}

          <p className="mt-3 text-sm text-zinc-700">
            Data pinjaman{bagian.length ? `, ${bagian.map(([n, teks]) => `${n} ${teks}`).join(", ")}` : ""} juga terhapus.{" "}
            <b className="text-red-700">Tidak bisa dibatalkan.</b>
          </p>

          {tetap.length ? (
            <div className="mt-3 text-sm text-zinc-700">
              <p>
                <b>Tidak ikut terhapus</b>, karena dicatat terpisah dan hanya rekeningnya yang sama:
              </p>
              <ul className="mt-2 divide-y divide-zinc-200 rounded-lg border border-zinc-200">
                {tetap.map((d) => (
                  <Proses key={d.kunci} data={d} />
                ))}
              </ul>
            </div>
          ) : null}

          <label htmlFor="hapus-pk-nama" className="mt-4 block text-sm text-zinc-700">
            Untuk menghapus, ketik nama debitur dengan huruf besar:
            <span className="mt-1 block select-none break-words font-bold text-zinc-900">{nama}</span>
          </label>
          <input
            id="hapus-pk-nama"
            type="text"
            value={ketikan}
            onChange={(e) => setKetikan(e.target.value)}
            onPaste={(e) => e.preventDefault()}
            onDrop={(e) => e.preventDefault()}
            disabled={busy}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="characters"
            spellCheck={false}
            aria-describedby="hapus-pk-ket"
            className={`${inputCls} mt-2`}
          />
          <p id="hapus-pk-ket" aria-live="polite" className={`mt-1.5 min-h-5 text-xs ${cocok ? "text-emerald-700" : "text-zinc-500"}`}>
            {cocok ? "Nama sudah cocok." : hurufKecil ? "Gunakan huruf besar semua." : "Tombol hapus aktif setelah nama cocok."}
          </p>
        </form>
      )}
    </Dialog>
  );
}
