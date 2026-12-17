import { ambilKonteksMks } from "@/lib/mks-konteks";
import MksShell from "@/components/mks/MksShell";
import AssesoirPkClient from "@/components/admin/AssesoirPkClient";

export const dynamic = "force-dynamic";
export const revalidate = 0;

// Assesoir PK untuk MKS: unit terkunci, debitur hanya milik MKS sendiri (RLS + filter mksId)
export default async function MksAssesoirPkPage() {
  const { unit, mksId, namaMks } = await ambilKonteksMks();
  return (
    <MksShell unit={unit} namaMks={namaMks} judul="Assesoir PK" lebar="max-w-5xl">
      <AssesoirPkClient mksId={mksId} />
    </MksShell>
  );
}
