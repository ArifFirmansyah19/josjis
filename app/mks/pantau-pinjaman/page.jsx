import { redirect } from "next/navigation";

// pindah ke menu RaportMU; alamat lama tetap bisa dibuka
export default function MksPantauPinjamanPage() {
  redirect("/mks/raportmu/pantau");
}
