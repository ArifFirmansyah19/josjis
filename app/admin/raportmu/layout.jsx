import { RaportProvider } from "./components/RaportProvider";
import SubMenuGeser from "@/components/SubMenuGeser";

const SUB = [
  { label: "Unggah", href: "/admin/raportmu", persis: true },
  { label: "Pinjaman Aktif", href: "/admin/raportmu/aktif" },
  { label: "Kol > 1", href: "/admin/raportmu/kol" },
  { label: "Easy Call", href: "/admin/raportmu/easy-call" },
  { label: "Booking", href: "/admin/raportmu/booking" },
  { label: "Jatuh Tempo", href: "/admin/raportmu/jatuh-tempo" },
  { label: "Pantau SGP", href: "/admin/raportmu/pantau" },
  { label: "Rekap", href: "/admin/raportmu/rekap" },
];

export default function RaportMuLayout({ children }) {
  return (
    <RaportProvider>
      <SubMenuGeser items={SUB} label="Menu RaportMU" />
      {children}
    </RaportProvider>
  );
}
