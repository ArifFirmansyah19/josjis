import { ambilKonteksMksUnitTunggal } from "@/lib/mks-konteks";

export const dynamic = "force-dynamic";

// Advis: sesi MKS divalidasi di server dan wajib tepat satu penugasan unit.
export default async function AdvisMksLayout({ children }) {
  await ambilKonteksMksUnitTunggal();
  return children;
}
