import { redirect } from "next/navigation";

// Input PK kini menyatu di halaman Data PK (tombol "Tambah PK").
export default function MksInputPkPage() {
  redirect("/mks/data-pk");
}
