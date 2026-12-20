import { RaportMksProvider } from "@/components/mks/raportmu/RaportMks";

// sesi MKS sudah divalidasi layout /mks
export default function RaportMksLayout({ children }) {
  return <RaportMksProvider>{children}</RaportMksProvider>;
}
