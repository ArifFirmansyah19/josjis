import { createClient } from "@supabase/supabase-js";
const s = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const t = Date.now();
const { data, error } = await s.from("pk").select("id, nama_debitur, status_pk, mks:mks_id(pegawai:pegawai_id(nama)), pk_pelunasan(id, bds_path)").eq("unit_id", "0baec32b-1845-45f3-bcc0-d2202b0b5976").order("nama_debitur").limit(5000);
console.log(error?.message, data?.length, Date.now() - t, "ms", JSON.stringify(data?.[0]));
const t2 = Date.now();
const r = await s.storage.from("dokumen-paid-off").createSignedUrls(["x/y.jpg"], 60);
console.log("sign", Date.now() - t2, "ms", r.error?.message, JSON.stringify(r.data));
