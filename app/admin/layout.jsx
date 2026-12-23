import { redirect } from "next/navigation";
import { ambilProfilSesi } from "@/lib/admin-konteks";
import DashboardLayout from "@/components/DashboardLayout";

export const dynamic = "force-dynamic";

const ALLOWED_ROLES = ["ADMIN", "MKS", "PENGAWAS"];

export default async function AdminLayout({ children }) {
  const profile = await ambilProfilSesi();

  if (!ALLOWED_ROLES.includes(profile.role)) {
    redirect("/");
  }

  // Admin tidak diwajibkan mengganti password awal.
  if (
    ["MKS", "PENGAWAS"].includes(profile.role) &&
    profile.wajib_ganti_password
  ) {
    redirect("/ganti-password");
  }

  return <DashboardLayout peran={profile.role}>{children}</DashboardLayout>;
}
