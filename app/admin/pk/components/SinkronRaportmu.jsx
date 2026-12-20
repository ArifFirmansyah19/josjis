"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { tanggalPanjang } from "@/lib/raportmu-aktif";
import { Dialog, btnGhost, btnPrimary } from "./ui";
import { friendlyError, rupiah, tanggal } from "./pkData";

const LABEL = {
  cif: "CIF",
  nomor_handphone: "Nomor HP",
  rekening_tabungan: "Rekening tabungan",
  rekening_kredit: "Rekening pinjaman",
  nomor_aplikasi: "Nomor aplikasi",
  jenis_pengajuan_kredit: "Jenis kredit",
  limit_kredit: "Limit kredit",
  jangka_waktu: "Jangka waktu",
  angsuran_kredit: "Angsuran",
  tanggal_pk: "Tanggal PK",
  alamat_jalan: "Alamat jalan",
};
const ALASAN = {
  TIDAK_ADA: "Tidak ada di RaportMU",
  LENGKAP: "Tidak ada kolom kosong yang bisa diisi",
  NAMA_BEDA: "Rekening sama, nama debitur berbeda",
  GANDA: "Ada lebih dari satu pinjaman yang cocok",
  TERKUNCI: "Terkunci, hanya bisa diubah Admin",
  DUPLIKAT: "Dibatalkan, akan sama dengan PK lain",
};
const PERLU_DICEK = ["NAMA_BEDA", "GANDA", "TERKUNCI", "DUPLIKAT"];

const teks = (kunci, v) =>
  kunci === "limit_kredit" || kunci === "angsuran_kredit" ? rupiah(v) : kunci === "tanggal_pk" ? tanggal(v) : kunci === "jangka_waktu" ? `${v} bulan` : String(v);

async function panggil(unitId, pkId, simpan) {
  const { data, error } = await supabase.rpc("pk_sinkron_raportmu", { p_unit_id: unitId, p_pk_id: pkId, p_simpan: simpan });
  if (error) throw error;
  return { posisi: data?.posisi || null, hasil: Array.isArray(data?.hasil) ? data.hasil : [] };
}

function Isian({ isi }) {
  return (
    <dl className="mt-1.5 space-y-1">
      {Object.entries(isi).map(([kunci, v]) => (
        <div key={kunci} className="grid grid-cols-[8.5rem_1fr] gap-2 text-sm">
          <dt className="text-zinc-500">{LABEL[kunci] || kunci}</dt>
          <dd className="min-w-0 break-words font-medium text-zinc-900">{teks(kunci, v)}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * Isi kolom PK yang masih kosong dari RaportMU terbaru, setelah dilihat dulu.
 * pk diisi: satu PK. Tanpa pk: seluruh PK unit (MKS: miliknya sendiri).
 * Isian yang sudah ada tidak pernah ditimpa; aturannya di fungsi pk_sinkron_raportmu.
 */
export default function SinkronRaportmu({ pk = null, unitId = null, onClose, onSelesai, toast }) {
  const [data, setData] = useState(null);
  const [galat, setGalat] = useState("");
  const [simpan, setSimpan] = useState(false);
  const pkId = pk?.id || null;

  useEffect(() => {
    let aktif = true;
    panggil(pkId ? null : unitId, pkId, false)
      .then((hasil) => aktif && setData(hasil))
      .catch((err) => aktif && setGalat(friendlyError(err, "Data RaportMU gagal dibaca.")));
    return () => {
      aktif = false;
    };
  }, [pkId, unitId]);

  const hasil = data?.hasil || [];
  const bisa = hasil.filter((h) => h.status === "BISA");
  const kolom = bisa.reduce((n, h) => n + Object.keys(h.isi).length, 0);
  const jumlah = (status) => hasil.filter((h) => h.status === status).length;

  async function isiSekarang() {
    setSimpan(true);
    setGalat("");
    try {
      const { hasil: akhir } = await panggil(pkId ? null : unitId, pkId, true);
      const terisi = akhir.filter((h) => h.status === "TERISI");
      const batal = akhir.filter((h) => h.status === "DUPLIKAT").length;
      if (terisi.length) await onSelesai?.();
      toast(
        terisi.length
          ? `${pk ? "Data PK" : `${terisi.length} PK`} dilengkapi dari RaportMU.${batal ? ` ${batal} PK dibatalkan karena akan duplikat.` : ""}`
          : batal
            ? "Tidak diisi karena akan sama dengan PK lain."
            : "Tidak ada data yang perlu diisi.",
        terisi.length ? "success" : "error",
      );
      onClose();
    } catch (err) {
      setGalat(friendlyError(err, "Data gagal disimpan."));
      setSimpan(false);
    }
  }

  return (
    <Dialog
      title="Sinkronkan dengan RaportMU"
      subtitle={data?.posisi ? `Data RaportMU posisi ${tanggalPanjang(data.posisi)}` : null}
      onClose={onClose}
      busy={simpan}
      footer={
        <>
          <button type="button" onClick={onClose} disabled={simpan} className={btnGhost}>
            {bisa.length ? "Batal" : "Tutup"}
          </button>
          {bisa.length ? (
            <button type="button" onClick={isiSekarang} disabled={simpan} className={btnPrimary}>
              {simpan ? "Menyimpan..." : `Isi ${kolom} data kosong`}
            </button>
          ) : null}
        </>
      }
    >
      {galat ? (
        <p role="alert" className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {galat}
        </p>
      ) : null}
      {!data ? (
        galat ? null : (
          <p className="flex items-center gap-2 py-6 text-sm text-zinc-500">
            <Loader2 size={16} className="animate-spin" /> Mencocokkan data...
          </p>
        )
      ) : !data.posisi ? (
        <p className="text-sm text-zinc-600">Belum ada data RaportMU. Admin perlu mengunggahnya dulu di menu RaportMU.</p>
      ) : pk ? (
        bisa.length ? (
          <>
            <p className="text-sm text-zinc-600">Kolom kosong ini akan diisi. Data yang sudah terisi tidak berubah.</p>
            <Isian isi={bisa[0].isi} />
          </>
        ) : (
          <p className="text-sm text-zinc-600">{ALASAN[hasil[0]?.status] || "PK tidak ditemukan"}.</p>
        )
      ) : (
        <>
          <p className="text-sm text-zinc-600">
            {bisa.length
              ? `${bisa.length} dari ${hasil.length} PK punya kolom kosong yang bisa diisi. Data yang sudah terisi tidak berubah.`
              : `Tidak ada kolom kosong yang bisa diisi dari ${hasil.length} PK.`}
          </p>
          <ul className="mt-2 text-xs text-zinc-500">
            {Object.entries(ALASAN).map(([status, alasan]) =>
              jumlah(status) ? (
                <li key={status}>
                  {alasan}: {jumlah(status)} PK
                </li>
              ) : null,
            )}
          </ul>
          <ul className="mt-3 divide-y divide-zinc-100">
            {hasil
              .filter((h) => PERLU_DICEK.includes(h.status))
              .map((h) => (
                <li key={h.id} className="py-2.5">
                  <p className="text-sm font-bold text-zinc-900">{h.nama}</p>
                  <p className="text-xs text-amber-800">{ALASAN[h.status]}</p>
                </li>
              ))}
            {bisa.map((h) => (
              <li key={h.id} className="py-2.5">
                <p className="text-sm font-bold text-zinc-900">{h.nama}</p>
                <Isian isi={h.isi} />
              </li>
            ))}
          </ul>
        </>
      )}
    </Dialog>
  );
}
