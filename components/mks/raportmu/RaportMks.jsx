"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Loader2 } from "lucide-react";
import PilihAdvis from "@/components/admin/PilihAdvis";
import { JENIS_ADVIS_MKS, dataAdvis, simpanTitipanAdvis } from "@/lib/advis-titipan";
import { infoAktif, muatPinjamanAktif, tanggalPanjang } from "@/lib/raportmu-aktif";

/*
 * RaportMU akun MKS: hanya melihat dan membuat advis, tanpa unggah dan tanpa buka blokir.
 * Datanya dari RaportMU terbaru di database; RLS hanya memberi debitur milik MKS yang login.
 * Diambil sekali untuk semua sub-menu.
 */
const Konteks = createContext(null);
export const useRaportMks = () => useContext(Konteks);

// satu baris pinjaman -> data untuk halaman advis
const untukAdvis = (b) => ({
  nama: b.nama,
  norekPinjaman: b.rekening,
  norekTabungan: b.rekeningAgf,
  tunggakan: b.tunggakan,
  bade: b.bade,
  badeJuta: true,
});

export function RaportMksProvider({ children }) {
  const router = useRouter();
  const [data, setData] = useState(null); // { info, baris, pinjaman }
  const [galat, setGalat] = useState("");
  const [advis, setAdvis] = useState(null);
  const versi = useRef("");

  const muat = useCallback(async () => {
    setGalat("");
    try {
      const hasil = await muatPinjamanAktif();
      versi.current = hasil.info?.diperbarui_at || "";
      setData(hasil);
    } catch (err) {
      console.error("RaportMU MKS:", err);
      setGalat("Data RaportMU gagal dimuat. Periksa koneksi internet, lalu coba lagi.");
    }
  }, []);

  useEffect(() => {
    muat();
    // ikut diperbarui begitu dilihat lagi setelah Admin mengunggah data baru
    const cek = async () => {
      if (document.visibilityState !== "visible") return;
      const info = await infoAktif().catch(() => null);
      if (info && info.diperbarui_at !== versi.current) muat();
    };
    document.addEventListener("visibilitychange", cek);
    return () => document.removeEventListener("visibilitychange", cek);
  }, [muat]);

  const buatAdvis = useCallback((b) => setAdvis(untukAdvis(b)), []);
  // beberapa debitur sekaligus: satu PDF Advis Angsuran
  const buatAdvisBanyak = useCallback(
    (daftar) => {
      simpanTitipanAdvis(daftar.map((b) => dataAdvis(untukAdvis(b))));
      router.push(`${JENIS_ADVIS_MKS[0].href}?dari=laporan`);
    },
    [router],
  );

  const nilai = useMemo(() => ({ data, galat, muat, buatAdvis, buatAdvisBanyak }), [data, galat, muat, buatAdvis, buatAdvisBanyak]);
  return (
    <Konteks.Provider value={nilai}>
      {children}
      {advis ? <PilihAdvis data={advis} jenis={JENIS_ADVIS_MKS} onClose={() => setAdvis(null)} /> : null}
    </Konteks.Provider>
  );
}

/** Judul, tanggal data, dan keadaan memuat; isi ditampilkan setelah datanya ada. */
export function HalamanRaportMks({ judul, kembali = true, children }) {
  const { data, galat, muat } = useRaportMks();
  return (
    <main className="mx-auto w-full max-w-[1500px] space-y-4 px-4 py-5 sm:px-6">
      <div>
        {kembali ? (
          <Link href="/mks/raportmu" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-zinc-600 hover:text-zinc-900">
            <ArrowLeft size={16} /> RaportMU
          </Link>
        ) : null}
        <h1 className="text-lg font-bold tracking-tight text-zinc-900 sm:text-xl">{judul}</h1>
        {data?.info ? <p className="mt-0.5 text-sm text-zinc-600">Data posisi {tanggalPanjang(data.info.posisi)}</p> : null}
      </div>
      {galat ? (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <p>{galat}</p>
          <button type="button" onClick={muat} className="mt-3 h-11 rounded-lg border border-red-300 bg-white px-4 font-semibold">
            Coba lagi
          </button>
        </div>
      ) : !data ? (
        <p className="flex items-center justify-center gap-2 py-16 text-sm text-zinc-500">
          <Loader2 size={18} className="animate-spin" /> Memuat data RaportMU...
        </p>
      ) : !data.info ? (
        <p className="rounded-xl border border-dashed border-zinc-300 bg-white px-6 py-12 text-center text-sm text-zinc-500">
          Belum ada data. Data muncul setelah Admin mengunggah RaportMU.
        </p>
      ) : (
        children
      )}
    </main>
  );
}
