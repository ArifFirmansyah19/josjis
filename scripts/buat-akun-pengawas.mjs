/*
 * Membuat akun Pengawas (login dengan NIP) untuk setiap pegawai PENGAWAS aktif yang punya NIP dan unit.
 * Password awal diketik saat skrip berjalan, tidak disimpan di berkas ini, dan wajib diganti saat login pertama.
 * Akun yang sudah pernah dipakai login tidak diubah.
 *
 * Jalankan di folder josjis:  node --env-file=.env.local scripts/buat-akun-pengawas.mjs
 */
import { createInterface } from "node:readline/promises";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const kunci = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !kunci) {
  console.error("Alamat atau kunci Supabase tidak ditemukan. Jalankan dari folder josjis dengan --env-file=.env.local");
  process.exit(1);
}
const db = createClient(url, kunci, { auth: { autoRefreshToken: false, persistSession: false } });
const ambil = async (janji) => {
  const { data, error } = await janji;
  if (error) throw new Error(error.message);
  return data;
};

async function buatBaru(p, password) {
  const email = `${p.nip}@login.josjis.local`;
  const { user } = await ambil(db.auth.admin.createUser({ email, password, email_confirm: true }));
  try {
    await ambil(
      db.from("user_profiles").insert({ user_id: user.id, nip: p.nip, email_utama: email, role: "PENGAWAS", status: "AKTIF", wajib_ganti_password: true }),
    );
    const akun = await ambil(
      db
        .from("pengguna")
        .insert({ auth_user_id: user.id, pegawai_id: p.id, role: "PENGAWAS", unit_id: p.unit_id, username: p.nip, aktif: true })
        .select("id")
        .single(),
    );
    await ambil(db.from("pengguna_unit").insert({ pengguna_id: akun.id, unit_id: p.unit_id }));
  } catch (err) {
    // yang sempat dibuat untuk akun ini dibersihkan lagi
    const { data: akun } = await db.from("pengguna").select("id").eq("auth_user_id", user.id).maybeSingle();
    if (akun) {
      await db.from("pengguna_unit").delete().eq("pengguna_id", akun.id);
      await db.from("pengguna").delete().eq("id", akun.id);
    }
    await db.from("user_profiles").delete().eq("user_id", user.id);
    await db.auth.admin.deleteUser(user.id);
    throw err;
  }
}

const pegawai = (await ambil(db.from("pegawai").select("id, nama, nip, unit_id, unit:unit_id(nama_unit)").eq("jenis_pegawai", "PENGAWAS").eq("aktif", true)))
  .filter((p) => /^\d{5,20}$/.test(p.nip || "") && p.unit_id);
console.log("Pengawas yang ditemukan:");
pegawai.forEach((p) => console.log(`- ${p.nama}, NIP ${p.nip}, ${p.unit?.nama_unit}`));

const tanya = createInterface({ input: process.stdin, output: process.stdout });
const password = (await tanya.question("\nKetik password awal (minimal 8 karakter), lalu Enter: ")).trim();
tanya.close();
if (password.length < 8) {
  console.error("Password terlalu pendek. Tidak ada akun yang diubah.");
  process.exit(1);
}

let gagal = 0;
for (const p of pegawai) {
  try {
    const akun = await ambil(db.from("pengguna").select("id, auth_user_id, aktif, role, last_login_at").eq("pegawai_id", p.id).maybeSingle());
    if (!akun) {
      await buatBaru(p, password);
      console.log(`${p.nama}: akun dibuat.`);
    } else if (akun.last_login_at || !akun.aktif || akun.role !== "PENGAWAS") {
      console.log(`${p.nama}: dilewati, akunnya sudah pernah dipakai atau nonaktif.`);
    } else {
      await ambil(db.auth.admin.updateUserById(akun.auth_user_id, { password }));
      await ambil(db.from("user_profiles").update({ wajib_ganti_password: true }).eq("user_id", akun.auth_user_id));
      console.log(`${p.nama}: akun sudah ada, password awalnya diganti.`);
    }
  } catch (err) {
    gagal += 1;
    console.error(`${p.nama}: gagal. ${err.message}`);
  }
}
console.log("\nSelesai. Login memakai NIP dan password tadi; password wajib diganti saat login pertama.");
process.exitCode = gagal ? 1 : 0;
