import { ambilKonteksMks } from "@/lib/mks-konteks";
import MksShell from "@/components/mks/MksShell";
import KalkulatorMagi from "@/app/admin/rumus/aii-magi/KalkulatorMagi";

export const dynamic = "force-dynamic";
export const revalidate = 0;

// Kalkulator AII MAGI untuk MKS: unit terkunci, daftar PK hanya milik MKS sendiri (RLS)
export default async function MksKalkulatorMagiPage() {
  const { unit, namaMks } = await ambilKonteksMks();
  return (
    <MksShell unit={unit} namaMks={namaMks} judul="Kalkulator AII MAGI">
      <KalkulatorMagi />
    </MksShell>
  );
}
