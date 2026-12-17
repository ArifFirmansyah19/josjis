import { ambilKonteksMks } from "@/lib/mks-konteks";
import PengaturanMks from "@/components/mks/PengaturanMks";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function MksPengaturanPage() {
  const { unit, namaMks, email } = await ambilKonteksMks();
  return <PengaturanMks nama={namaMks} unitNama={unit.nama_unit || unit.kode_unit} email={email} />;
}
