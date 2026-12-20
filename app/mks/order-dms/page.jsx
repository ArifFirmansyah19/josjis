import { ambilKonteksMks } from "@/lib/mks-konteks";
import SiatomicOrderMks from "@/components/mks/SiatomicOrderMks";

export const dynamic = "force-dynamic";
export const revalidate = 0;

// Siatomic & order DMS untuk MKS: agunan yang dimigrasi lewat DMS. Agunan manual ada di /mks/request-order-agunan.
export default async function MksOrderDmsPage() {
  const { unit, namaMks } = await ambilKonteksMks();
  return <SiatomicOrderMks jenis="DMS" unitId={unit.id} namaMks={namaMks} />;
}
