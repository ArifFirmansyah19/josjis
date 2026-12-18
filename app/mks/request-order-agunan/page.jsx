import { ambilKonteksMks } from "@/lib/mks-konteks";
import SiatomicOrderMks from "@/components/mks/SiatomicOrderMks";

export const dynamic = "force-dynamic";
export const revalidate = 0;

// Siatomic & order agunan untuk MKS: memakai data Siatomic admin.
// MKS memilih, memberi alasan (wajib), melampirkan foto BDS (opsional), lalu mengunci. Surat dibuat Admin.
export default async function MksSiatomicOrderPage() {
  const { unit, namaMks } = await ambilKonteksMks();
  return <SiatomicOrderMks unitId={unit.id} namaMks={namaMks} />;
}
