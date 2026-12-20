import { ambilKonteksMks } from "@/lib/mks-konteks";
import RencanaPipeline from "@/components/pipeline/RencanaPipeline";

export const dynamic = "force-dynamic";

export default async function MksPipelinePage() {
  const { unit, namaMks } = await ambilKonteksMks();
  return (
    <main className="px-4 py-5 sm:px-6">
      <RencanaPipeline kodeUnit={unit.kode_unit} namaMks={namaMks} />
    </main>
  );
}
