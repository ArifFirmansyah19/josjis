import { supabaseAdmin } from "@/lib/supabase-admin";

export async function reindexUnitNomorUrut(unitId: string) {
  const { data: rows, error } = await supabaseAdmin
    .from("agunan_lunas_data")
    .select("id,nomor_urut,created_at")
    .eq("unit_id", unitId)
    .order("nomor_urut", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: true })
    .order("id", { ascending: true });

  if (error) throw new Error(error.message);

  const list = rows || [];
  for (let i = 0; i < list.length; i++) {
    const nextUrut = i + 1;
    if (Number(list[i].nomor_urut) !== nextUrut) {
      const { error: updateError } = await supabaseAdmin
        .from("agunan_lunas_data")
        .update({ nomor_urut: nextUrut })
        .eq("id", list[i].id);

      if (updateError) throw new Error(updateError.message);
    }
  }
}
