import { ambilKonteksMks } from "@/lib/mks-konteks";
import MksShell from "@/components/mks/MksShell";
import KalkulatorAmfs from "@/app/admin/rumus/amfs/KalkulatorAmfs";

export const dynamic = "force-dynamic";
export const revalidate = 0;

// Kalkulator AMFS untuk MKS: unit terkunci, daftar PK hanya milik MKS sendiri (RLS)
export default async function MksKalkulatorAmfsPage() {
  const { unit, namaMks } = await ambilKonteksMks();
  return (
    <MksShell unit={unit} namaMks={namaMks} judul="Kalkulator AMFS">
      <KalkulatorAmfs />
    </MksShell>
  );
}
