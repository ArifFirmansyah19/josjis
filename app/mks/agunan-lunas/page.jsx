import { ambilKonteksMks } from "@/lib/mks-konteks";
import AgunanLunasMks from "@/components/mks/AgunanLunasMks";

export const dynamic = "force-dynamic";
export const revalidate = 0;

// Data agunan lunas untuk MKS: hanya miliknya dan yang belum ada nama MKS (dibatasi RLS)
export default async function MksAgunanLunasPage() {
  const { namaMks } = await ambilKonteksMks();
  return <AgunanLunasMks namaMks={namaMks} />;
}
