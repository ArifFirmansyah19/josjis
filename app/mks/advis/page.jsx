import Link from "next/link";
import { ArrowLeft, ChevronRight, FileText, HandCoins, HeartPulse, House, Wallet } from "lucide-react";
import { ambilKonteksMks } from "@/lib/mks-konteks";

export const dynamic = "force-dynamic";

const MENU_ADVIS = [
  { judul: "Angsuran", deskripsi: "Pembayaran angsuran debitur", href: "/mks/advis/angsuran", icon: Wallet },
  { judul: "Notaris", deskripsi: "Biaya pengikatan ke notaris", href: "/mks/advis/notaris", icon: FileText },
  { judul: "Asuransi jiwa", deskripsi: "Premi asuransi jiwa debitur", href: "/mks/advis/asuransi-jiwa", icon: HeartPulse },
  { judul: "Asuransi kebakaran", deskripsi: "Premi asuransi kebakaran agunan", href: "/mks/advis/asuransi-kebakaran", icon: House },
  { judul: "Pelunasan", deskripsi: "Pembayaran pelunasan pinjaman", href: "/mks/advis/pelunasan", icon: HandCoins },
];

export default async function AdvisMKSPage() {
  // sesi MKS divalidasi di server (juga oleh layout /mks)
  await ambilKonteksMks();

  return (
    <div className="mx-auto w-full min-w-0 max-w-2xl px-3 pb-10 pt-4 sm:px-6">
      <Link
        href="/mks/dashboard"
        className="inline-flex items-center gap-1.5 rounded-lg py-1.5 pr-2 text-[13px] font-medium text-[#6b7370] hover:text-[#1c2321]"
      >
        <ArrowLeft size={16} />
        Kembali ke dashboard
      </Link>

      <h1 className="mt-2 text-xl font-bold tracking-tight text-[#1c2321]">Advis</h1>
      <p className="mt-0.5 text-[13px] text-[#6b7370]">Pilih advis yang ingin dibuat.</p>

      <nav aria-label="Jenis advis" className="mt-5 overflow-hidden rounded-2xl bg-white ring-1 ring-zinc-200/80">
        <ul className="divide-y divide-zinc-100">
          {MENU_ADVIS.map((m) => {
            const Icon = m.icon;
            return (
              <li key={m.href}>
                <Link
                  href={m.href}
                  className="group flex min-h-[68px] items-center gap-3.5 px-4 py-3 transition-colors hover:bg-[#174C40]/[0.04] focus-visible:bg-[#174C40]/[0.06] focus-visible:outline-none active:bg-[#174C40]/[0.08]"
                >
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#174C40] text-white">
                    <Icon size={20} strokeWidth={1.9} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-semibold text-[#1c2321]">{m.judul}</span>
                    <span className="block truncate text-[13px] text-[#6b7370]">{m.deskripsi}</span>
                  </span>
                  <ChevronRight size={18} className="shrink-0 text-zinc-300 transition-colors group-hover:text-[#174C40]" />
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
