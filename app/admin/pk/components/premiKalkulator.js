// Premi asuransi jiwa menurut Kalkulator AII MAGI / AMFS (menu Kalkulator), untuk data PK.
import { supabase } from "@/lib/supabase";
import { hitungAmfs } from "../../rumus/amfs/amfsHitung";
import { hitungMagi } from "../../rumus/aii-magi/magiHitung";

const angkaId = (n, d = 0) => Number(n).toLocaleString("id-ID", { minimumFractionDigits: d, maximumFractionDigits: d });

/**
 * jenis: "MAGI" | "AFMS"; jenisKredit: plan AMFS (wajib untuk AFMS).
 * Hasil: { premi, keterangan } — premi null bila belum bisa dihitung, keterangan berisi alasannya.
 */
export function premiKalkulator(pk, jenis, jenisKredit) {
  if (!pk) return { premi: null, keterangan: "" };
  const kurang = [
    !pk.tanggal_lahir && "tanggal lahir debitur",
    !pk.tanggal_pk && "tanggal PK",
    !Number(pk.jangka_waktu) && "jangka waktu",
    !Number(pk.limit_kredit) && "limit kredit",
  ].filter(Boolean);
  if (kurang.length) return { premi: null, keterangan: `Lengkapi ${kurang.join(", ")} di tab Debitur/Pinjaman.` };

  if (jenis === "AFMS") {
    if (!jenisKredit) return { premi: null, keterangan: "Pilih jenis kredit kalkulator AMFS." };
    const h = hitungAmfs({
      tanggalLahir: pk.tanggal_lahir,
      tanggalMulai: pk.tanggal_pk,
      masaKredit: pk.jangka_waktu,
      uangPertanggungan: pk.limit_kredit,
      jenisKredit,
    });
    if (!h.valid) return { premi: null, keterangan: `Kalkulator AMFS: ${h.pesan}.` };
    return {
      premi: h.premi,
      keterangan: `Kalkulator AMFS ${jenisKredit}: usia ${h.usia} th, ${h.tenor} bln, rate ${angkaId(h.rate, 2)}‰.`,
    };
  }

  const h = hitungMagi({
    nilaiPertanggungan: pk.limit_kredit,
    tanggalLahir: pk.tanggal_lahir,
    jangkaWaktu: pk.jangka_waktu,
    tanggalMulai: pk.tanggal_pk,
  });
  if (h.premi === null) return { premi: null, keterangan: `Kalkulator AII MAGI: ${h.pesan}.` };
  return {
    premi: h.premi,
    keterangan: `Kalkulator AII MAGI: usia ${h.usia} th, ${h.tenor} bln, tarif ${angkaId(h.tarif * 100, 3)}%.${
      h.peringatanUsia ? ` ${h.peringatanUsia}.` : ""
    }`,
  };
}

const sama = (a, b) => (a === null || a === undefined || a === "" ? null : Number(a)) === (b === null || b === undefined ? null : Number(b));

/**
 * Hitung ulang premi kalkulator semua asuransi jiwa PK ini dan simpan yang berubah.
 * Mengembalikan true bila ada yang disimpan.
 */
export async function sinkronPremiKalkulator(pk, asuransiRows) {
  const jiwa = (asuransiRows || []).filter((r) => r.jenis_asuransi === "MAGI" || r.jenis_asuransi === "AFMS");
  let berubah = false;
  for (const r of jiwa) {
    const { premi } = premiKalkulator(pk, r.jenis_asuransi, r.jenis_kredit_kalkulator);
    if (sama(r.premi_kalkulator, premi)) continue;
    const { error } = await supabase
      .from("pk_asuransi")
      .update({ premi_kalkulator: premi, updated_at: new Date().toISOString() })
      .eq("id", r.id);
    if (!error) berubah = true;
  }
  return berubah;
}
