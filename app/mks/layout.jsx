import { ambilKonteksMks } from "@/lib/mks-konteks";
import MksLayoutClient from "@/components/mks/MksLayoutClient";

export const dynamic = "force-dynamic";

// Semua halaman MKS memakai sidebar yang sama. Sesi MKS divalidasi di server;
// akun selain MKS aktif diarahkan keluar.
export default async function MksLayout({ children }) {
  const { unit, namaMks } = await ambilKonteksMks();
  return (
    <MksLayoutClient nama={namaMks} unitNama={unit.nama_unit || unit.kode_unit}>
      {children}
    </MksLayoutClient>
  );
}
