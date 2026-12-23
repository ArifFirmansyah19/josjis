import { RaportMksProvider } from "@/components/mks/raportmu/RaportMks";
import SubMenuGeser from "@/components/SubMenuGeser";

const SUB = [
  { label: "Ringkasan", href: "/mks/raportmu", persis: true },
  { label: "Pinjaman Aktif", href: "/mks/raportmu/aktif" },
  { label: "Kol > 1", href: "/mks/raportmu/kol" },
  { label: "Easy Call", href: "/mks/raportmu/easy-call" },
  { label: "Booking", href: "/mks/raportmu/booking" },
  { label: "Jatuh Tempo", href: "/mks/raportmu/jatuh-tempo" },
  { label: "Pantau", href: "/mks/raportmu/pantau" },
];

// sesi MKS sudah divalidasi layout /mks
export default function RaportMksLayout({ children }) {
  return (
    <RaportMksProvider>
      <SubMenuGeser items={SUB} label="Menu RaportMU" rapat />
      {children}
    </RaportMksProvider>
  );
}
