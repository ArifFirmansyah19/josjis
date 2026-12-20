import { RaportMksProvider } from "@/components/mks/raportmu/RaportMks";

// RaportMU unit Pengawas: diambil sekali untuk Kol > 1 dan Booking, dibatasi RLS ke unitnya sendiri
export default function RaportPengawasLayout({ children }) {
  return <RaportMksProvider>{children}</RaportMksProvider>;
}
