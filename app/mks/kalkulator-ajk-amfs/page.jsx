import { redirect } from "next/navigation";

// alamat lama: diarahkan ke Kalkulator AMFS
export default function Page() {
  redirect("/mks/kalkulator-amfs");
}
