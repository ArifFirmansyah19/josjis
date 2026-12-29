import { redirect } from "next/navigation";
import { ambilProfilSesi } from "@/lib/admin-konteks";
import DashboardLayout from "@/components/DashboardLayout";
import { catatAksesDitolak } from "@/lib/audit";

export const dynamic = "force-dynamic";

const DASBOR = { MKS: "/mks/dashboard", PENGAWAS: "/pengawas/dashboard" };

export default async function AdminLayout({ children }) {
  const profile = await ambilProfilSesi();

  // Halaman /admin hanya untuk Admin. MKS/Pengawas yang mengetik alamat admin dicatat lalu dikembalikan.
  if (profile.role !== "ADMIN") {
    if (DASBOR[profile.role]) {
      await catatAksesDitolak(profile.user_id, profile.role, "ADMIN");
      redirect(DASBOR[profile.role]);
    }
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
