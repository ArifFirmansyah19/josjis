import { GerakHalaman } from "@/components/Gerak";

// template dipasang ulang setiap pindah menu utama; sub-menu (mis. RaportMU) tidak kehilangan datanya
export default function Template({ children }) {
  return <GerakHalaman>{children}</GerakHalaman>;
}
