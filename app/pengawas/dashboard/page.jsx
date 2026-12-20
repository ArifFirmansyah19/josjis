import DashboardPengawas from "@/components/pengawas/DashboardPengawas";
import { ambilKonteksPengawas } from "@/lib/pengawas-konteks";

export default async function PengawasDashboardPage() {
  const { nama, unit } = await ambilKonteksPengawas();
  return <DashboardPengawas nama={nama} unit={unit} />;
}
