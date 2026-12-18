import { redirect } from "next/navigation";
import { ambilProfilSesi } from "@/lib/admin-konteks";
import AssesoirPkClient from "@/components/admin/AssesoirPkClient";

export const dynamic = "force-dynamic";

export default async function AssesoirPkPage() {
  const profile = await ambilProfilSesi();
  if (profile.role !== "ADMIN") redirect("/admin/dashboard");

  return <AssesoirPkClient />;
}
