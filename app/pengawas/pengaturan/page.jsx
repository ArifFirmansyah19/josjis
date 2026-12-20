import PengaturanMks from "@/components/mks/PengaturanMks";
import { ambilKonteksPengawas } from "@/lib/pengawas-konteks";

export default async function PengawasPengaturanPage() {
  const { unit, email } = await ambilKonteksPengawas();
  return <PengaturanMks unitNama={unit.nama_unit} email={email} />;
}
