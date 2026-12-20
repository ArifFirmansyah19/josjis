import { ambilKonteksMks } from "@/lib/mks-konteks";
import MksShell from "@/components/mks/MksShell";
import OrderKebakaran from "@/app/admin/order-asuransi/kebakaran-aii/OrderKebakaran";

export const dynamic = "force-dynamic";
export const revalidate = 0;

// Order Asuransi Kebakaran (AII) untuk MKS: unit terkunci, debitur hanya milik MKS sendiri (RLS + filter mksId)
export default async function MksOrderAsuransiPage() {
  const { unit, mksId } = await ambilKonteksMks();
  return (
    <MksShell unit={unit}>
      <OrderKebakaran mksId={mksId} />
    </MksShell>
  );
}
