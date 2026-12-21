import { ambilKonteksMks } from "@/lib/mks-konteks";
import MksShell from "@/components/mks/MksShell";
import LaporanAgfKurang from "@/components/agf-kurang/LaporanAgfKurang";

export const dynamic = "force-dynamic";
export const revalidate = 0;

// AGF Kurang untuk MKS: hanya melihat debitur miliknya (dibatasi RLS), tanpa mengubah
export default async function MksAgfKurangPage() {
  const { unit } = await ambilKonteksMks();
  return (
    <MksShell unit={unit}>
      <LaporanAgfKurang peran="MKS" />
    </MksShell>
  );
}
