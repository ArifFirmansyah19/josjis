import { ambilKonteksMksUnitTunggal } from "@/lib/mks-konteks";
import MksPkManager from "@/components/mks/MksPkManager";

export const dynamic = "force-dynamic";
export const revalidate = 0;

// Data PK diambil di browser lewat RLS: MKS hanya melihat dan mengubah PK miliknya sendiri,
// dan tidak bisa mengubah PK yang sudah dikunci Admin.
export default async function MksDataPKPage() {
  const { unit, mksId, namaMks } = await ambilKonteksMksUnitTunggal();
  return <MksPkManager unit={unit} mksId={mksId} namaMks={namaMks} />;
}
