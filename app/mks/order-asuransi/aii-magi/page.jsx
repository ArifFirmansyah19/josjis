import { ambilKonteksMks } from "@/lib/mks-konteks";
import MksShell from "@/components/mks/MksShell";
import OrderMagi from "@/components/admin/assesoir-pk/menus/OrderMagi";

export const dynamic = "force-dynamic";
export const revalidate = 0;

// Order AII MAGI untuk MKS: unit terkunci, debitur hanya milik MKS sendiri (RLS + filter mksId)
export default async function MksOrderAsuransiPage() {
  const { unit, mksId } = await ambilKonteksMks();
  return (
    <MksShell unit={unit}>
      <OrderMagi mksId={mksId} />
    </MksShell>
  );
}
