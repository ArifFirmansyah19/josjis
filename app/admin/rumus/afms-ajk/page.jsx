import { redirect } from "next/navigation";

// menu lama "Kalkulator AFMS / AJK" dipecah menjadi AMFS dan AII MAGI
export default function KalkulatorAfmsAjkLama() {
  redirect("/admin/rumus/amfs");
}
