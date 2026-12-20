import MksLayoutClient from "@/components/mks/MksLayoutClient";
import KunciUnit from "@/components/pengawas/KunciUnit";
import { ambilKonteksPengawas } from "@/lib/pengawas-konteks";

export const dynamic = "force-dynamic";

// Semua halaman Pengawas: sesi divalidasi di server, unit terkunci ke unitnya sendiri.
export default async function PengawasLayout({ children }) {
  const { nama, unit } = await ambilKonteksPengawas();
  return (
    <MksLayoutClient peran="PENGAWAS" nama={nama} unitNama={unit.nama_unit}>
      <KunciUnit kode={unit.kode_unit}>{children}</KunciUnit>
    </MksLayoutClient>
  );
}
