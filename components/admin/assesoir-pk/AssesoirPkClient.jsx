"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import {
  ArrowLeft,
  FileText,
  Files,
  FileImage,
  FileSignature,
  ShieldCheck,
  Building2,
  ChevronRight,
  Calculator,
} from "lucide-react";

import { useKembali } from "@/lib/kembali";

// Tiap menu dimuat saat dibuka, supaya halaman Assesoir cepat tampil.
// Opsi dynamic harus ditulis langsung di tiap baris (aturan Next.js), tidak boleh lewat variabel.
function Memuat() {
  return (
    <p role="status" className="py-10 text-center text-sm text-zinc-500">
      Membuka menu…
    </p>
  );
}
const SkmAgunan = dynamic(() => import("./menus/SkmAgunan"), { loading: Memuat });
const SuratAsnPolri = dynamic(() => import("./menus/SuratAsnPolri"), { loading: Memuat });
const SuratPernyataanDebitur = dynamic(() => import("./menus/SuratPernyataanDebitur"), { loading: Memuat });
const BastMoral = dynamic(() => import("./menus/BastMoral"), { loading: Memuat });
const Gcg = dynamic(() => import("./menus/Gcg"), { loading: Memuat });
const DelegasiOts = dynamic(() => import("./menus/DelegasiOts"), { loading: Memuat });
const KolaseFotoOts = dynamic(() => import("./menus/KolaseFotoOts"), { loading: Memuat });
const KolaseFotoPk = dynamic(() => import("./menus/KolaseFotoPk"), { loading: Memuat });
const OrderMagi = dynamic(() => import("./menus/OrderMagi"), { loading: Memuat });
const AngsuranManualFlatKum = dynamic(() => import("./menus/AngsuranManualFlatKum"), { loading: Memuat });
const SuratBedaTtd = dynamic(() => import("@/app/admin/surat/pernyataan-beda-ttd/BedaTtd"), { loading: Memuat });
const SuratPemilikAgunan = dynamic(() => import("@/app/admin/surat/keterangan-pemilik-agunan/PemilikAgunan"), { loading: Memuat });

const MENU_COMPONENTS = {
  "surat-asn-polri": SuratAsnPolri,
  "surat-pernyataan-debitur": SuratPernyataanDebitur,
  "surat-beda-ttd": SuratBedaTtd,
  "surat-pemilik-agunan": SuratPemilikAgunan,
  "skm-agunan": SkmAgunan,
  "bast-moral": BastMoral,
  gcg: Gcg,
  "delegasi-ots": DelegasiOts,
  "kolase-foto-ots": KolaseFotoOts,
  "kolase-foto-pk": KolaseFotoPk,
  "order-magi": OrderMagi,
  "angsuran-manual-flat-kum": AngsuranManualFlatKum,
};

const MENUS = [
  {
    id: "surat-asn-polri",
    name: "Surat Pernyataan ASN/POLRI",
    category: "Surat Pernyataan",
    icon: FileText,
  },
  {
    id: "surat-pernyataan-debitur",
    name: "Surat Pernyataan Debitur",
    category: "Surat Pernyataan",
    icon: FileText,
  },
  {
    id: "surat-beda-ttd",
    name: "Surat Pernyataan Beda TTD",
    category: "Surat Pernyataan",
    icon: FileSignature,
  },
  {
    id: "surat-pemilik-agunan",
    name: "Surat Keterangan Pemilik Agunan",
    category: "Surat Pernyataan",
    icon: FileSignature,
  },
  {
    id: "skm-agunan",
    name: "SKM Agunan",
    category: "Surat Kuasa",
    icon: ShieldCheck,
  },
  {
    id: "bast-moral",
    name: "BAST MORAL",
    category: "Dokumen PK",
    icon: Files,
    khususMks: true, // Admin: BAST > BAST Moral Obligasi
  },
  {
    id: "gcg",
    name: "GCG",
    category: "Dokumen PK",
    icon: Files,
  },
  {
    id: "delegasi-ots",
    name: "Template Delegasi OTS",
    category: "Dokumen OTS",
    icon: FileText,
  },
  {
    id: "kolase-foto-ots",
    name: "Kolase Foto OTS",
    category: "Dokumentasi",
    icon: FileImage,
  },
  {
    id: "kolase-foto-pk",
    name: "Kolase Foto PK",
    category: "Dokumentasi",
    icon: FileImage,
  },
  {
    id: "order-magi",
    name: "Order Magi",
    category: "Order",
    icon: Building2,
    khususMks: true, // Admin: Order Asuransi Manual > Order AII MAGI
  },
  {
    id: "angsuran-manual-flat-kum",
    name: "Angsuran Manual Flat KUM",
    category: "Perhitungan",
    icon: Calculator,
  },
];

// mksId: diisi untuk akun MKS -> menu hanya menampilkan debitur milik MKS itu
export default function AssesoirPkClient({ mksId = null }) {
  const [selected, setSelected] = useState(null);
  // back HP di dalam menu kembali ke daftar Assesoir, bukan keluar halaman
  useKembali(() => setSelected(null), Boolean(selected));

  const menus = mksId ? MENUS : MENUS.filter((menu) => !menu.khususMks);
  const item = menus.find((menu) => menu.id === selected);
  const SelectedMenu = MENU_COMPONENTS[selected];

  if (item && SelectedMenu) {
    return (
      <div className="mx-auto w-full max-w-5xl space-y-4 px-3 pb-5 sm:space-y-5 sm:px-5">
        <button
          type="button"
          onClick={() => setSelected(null)}
          className="inline-flex min-h-10 items-center gap-2 rounded-lg py-2 pr-3 text-sm font-medium text-zinc-600 transition hover:text-zinc-950"
        >
          <ArrowLeft size={17} />
          Kembali ke Assesoir PK
        </button>

        <div className="min-w-0">
          <SelectedMenu onBack={() => setSelected(null)} mksId={mksId} />
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-7xl space-y-5 px-3 pb-6 sm:space-y-6 sm:px-5 lg:px-6">
      <div className="min-w-0">
        <div className="text-xs text-zinc-500 sm:text-sm">
          Administrasi / Assesoir PK
        </div>

        <h1 className="mt-1.5 text-xl font-bold tracking-tight text-zinc-900 sm:mt-2 sm:text-2xl">
          Assesoir PK
        </h1>

        <p className="mt-1 text-xs leading-relaxed text-zinc-500 sm:text-sm">
          Pusat pembuatan dokumen dan dokumentasi PK.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3 xl:grid-cols-3">
        {menus.map((menu) => {
          const Icon = menu.icon;

          const className =
            "group flex min-h-[88px] min-w-0 items-center gap-3 rounded-xl border border-zinc-200 bg-white p-3 text-left transition hover:border-zinc-300 hover:shadow-sm active:bg-zinc-50 sm:min-h-[112px] sm:gap-4 sm:rounded-2xl sm:p-4";

          return (
            <button
              key={menu.id}
              type="button"
              onClick={() => setSelected(menu.id)}
              className={className}
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-zinc-100 text-zinc-700 transition group-hover:bg-zinc-200 sm:size-11">
                <Icon size={20} />
              </span>

              <span className="min-w-0 flex-1">
                <span className="block text-[10px] font-medium uppercase tracking-wide text-zinc-400 sm:text-xs">
                  {menu.category}
                </span>

                <span className="mt-1 block break-words text-sm font-semibold leading-snug text-zinc-900 sm:text-base">
                  {menu.name}
                </span>
              </span>

              <ChevronRight
                size={18}
                className="shrink-0 text-zinc-400 transition group-hover:translate-x-0.5 group-hover:text-zinc-700"
              />
            </button>
          );
        })}
      </div>
    </div>
  );
}
