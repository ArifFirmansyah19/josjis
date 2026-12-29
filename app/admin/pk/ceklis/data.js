import { supabase } from "@/lib/supabase";
import { SELESAI, ambilDaftarDokumen } from "../../pemeriksaan/components/data";

/*
 * Ceklis Data PK. Sebagian isian disimpan di tabel asalnya supaya sama di semua menu:
 *  - Materai            -> pk.materai_sudah
 *  - Cleansing          -> pk.cleansing_agunan (SUDAH / BELUM)
 *  - Advis notaris      -> agunan_pengikatan.status_bayar (SUDAH / BELUM)
 *  - Penyerahan notaris -> agunan_pengikatan.tanggal_sertifikat_diserahkan (pengikatan APHT)
 * Sisanya disimpan di pk_ceklis.
 */

const HALAMAN = 1000;
const POTONG = 80;

async function ambilSemua(buat) {
  const hasil = [];
  for (let dari = 0; ; dari += HALAMAN) {
    const { data, error } = await buat().range(dari, dari + HALAMAN - 1);
    if (error) throw error;
    hasil.push(...data);
    if (data.length < HALAMAN) return hasil;
  }
}

async function ambilPerId(kolomId, ids, buat, urut = "id") {
  const hasil = [];
  for (let i = 0; i < ids.length; i += POTONG) {
    const potong = ids.slice(i, i + POTONG);
    if (!potong.length) continue;
    hasil.push(...(await ambilSemua(() => buat().in(kolomId, potong).order(urut))));
  }
  return hasil;
}

export const ITEM = [
  ["kelengkapan", "Kelengkapan dok"],
  ["cleansing", "Cleansing"],
  ["materai", "Materai"],
  ["jiwa", "Advis jiwa"],
  ["notaris", "Advis notaris"],
  ["kebakaran", "Advis kebakaran"],
  ["agunan", "Agunan"],
  ["migrasi", "Migrasi"],
  ["serah", "Penyerahan notaris"],
];

/** KUM / KUR dari jenis pengajuan kredit (kolom jenis pinjaman berisi Baru / Top Up). */
export const jenisKredit = (pk) => {
  const a = String(pk.jenis_pengajuan_kredit || "").toUpperCase();
  if (a.includes("KUR")) return "KUR";
  if (a.includes("KUM")) return "KUM";
  return String(pk.jenis_pinjaman || "").toUpperCase().includes("KUM") ? "KUM" : "";
};

export async function muatCeklis(unitId) {
  const pk = await ambilSemua(() =>
    supabase
      .from("pk")
      .select(
        "id, nama_debitur, nomor_pk, rekening_kredit, tanggal_pk, limit_kredit, jenis_pengajuan_kredit, jenis_pinjaman, materai_sudah, cleansing_agunan, biaya_premi_kebakaran, biaya_notaris, notaris_id, rekening_notaris, status_pk",
      )
      .eq("unit_id", unitId)
      .order("tanggal_pk", { ascending: false, nullsFirst: true })
      .order("id"),
  );
  const ids = pk.map((p) => p.id);
  const [agunan, ceklis, migrasiPenuh, migrasiLegal, notaris, progres, master] = await Promise.all([
    ambilPerId("pk_id", ids, () =>
      supabase.from("pk_agunan").select("id, pk_id, jenis_agunan, peran_agunan, jenis_pengikatan, nomor_sertifikat, nama_pemilik, desa_kelurahan, status_migrasi"),
    ),
    ambilPerId("pk_id", ids, () => supabase.from("pk_ceklis").select("*"), "pk_id"),
    ambilPerId("pk_id", ids, () => supabase.from("migrasi_debitur").select("id, pk_id").is("dihapus_at", null)),
    // daftar migrasi legal hanya bisa dibaca lewat server; bila ditolak, cukup dari data migrasi lain
    ambilPerId("pk_id", ids, () => supabase.from("daftar_migrasi_legal").select("id, pk_id, status_migrasi")).catch(() => []),
    ambilSemua(() => supabase.from("notaris").select("id, nama_notaris, nomor_rekening").order("id")),
    ambilSemua(() =>
      supabase.from("pk_dokumen").select("id, pk_id, document_id, pk!inner(unit_id)").eq("pk.unit_id", unitId).in("status", SELESAI).order("id"),
    ),
    ambilDaftarDokumen(),
  ]);
  const idAgunan = agunan.map((a) => a.id);
  const ikat = await ambilPerId("pk_agunan_id", idAgunan, () =>
    supabase
      .from("agunan_pengikatan")
      .select("id, pk_agunan_id, required_type, actual_type, notaris_id, biaya, rekening_notaris, virtual_account, status_bayar, tanggal_sertifikat_diserahkan, nomor_apht"),
  );

  const totalDok = master.reduce((n, g) => n + g.dokumen.length, 0);
  const dokPk = {};
  progres.forEach((b) => (dokPk[b.pk_id] ??= new Set()).add(b.document_id));
  const petaNotaris = new Map(notaris.map((n) => [n.id, n]));
  const agunanPk = {};
  agunan.forEach((a) => (agunanPk[a.pk_id] ??= []).push(a));
  const ikatAgunan = {};
  ikat.forEach((i) => (ikatAgunan[i.pk_agunan_id] ??= []).push(i));
  const ceklisPk = new Map(ceklis.map((c) => [c.pk_id, c]));
  const penuh = new Set(migrasiPenuh.map((m) => m.pk_id));
  const legal = new Set(migrasiLegal.map((m) => m.pk_id));

  return pk.map((p) => {
    const ag = agunanPk[p.id] || [];
    const pengikatan = ag.flatMap((a) => (ikatAgunan[a.id] || []).map((i) => ({ ...i, agunan: a })));
    return {
      pk: p,
      agunan: ag,
      pengikatan,
      ceklis: ceklisPk.get(p.id) || null,
      notaris: petaNotaris.get(p.notaris_id) || null,
      petaNotaris,
      dok: { ada: dokPk[p.id]?.size || 0, total: totalDok },
      migrasiOtomatis: penuh.has(p.id) ? "LENGKAP" : legal.has(p.id) ? "LEGAL" : ag.some((a) => a.status_migrasi === "SUDAH_MIGRASI") ? "LENGKAP" : "",
    };
  });
}

const jenisIkat = (i) => String(i.actual_type || i.required_type || "").toUpperCase();

/** Nilai ceklis yang tampil (gabungan tabel asal, pk_ceklis, dan aturan bawaan). */
export function nilaiCeklis(d) {
  const p = d.pk;
  const c = d.ceklis || {};
  const kredit = jenisKredit(p);
  const adaIkat = d.pengikatan.length > 0;
  const ikatApht = d.pengikatan.filter((i) => jenisIkat(i) === "APHT");
  const adaApht = ikatApht.length > 0 || d.agunan.some((a) => String(a.jenis_pengikatan || "").toUpperCase() === "APHT");
  const objek = c.objek_agunan || (Number(p.biaya_premi_kebakaran) > 0 ? "BANGUNAN" : "");
  const tanggalSerah = ikatApht.map((i) => i.tanggal_sertifikat_diserahkan).filter(Boolean).sort()[0] || "";
  return {
    kredit,
    objek,
    adaIkat,
    adaApht,
    tanggalSerah,
    migrasiJenis: c.migrasi_jenis || d.migrasiOtomatis || "",
    nilai: {
      kelengkapan: d.ceklis ? Boolean(c.kelengkapan_dok) : d.dok.total > 0 && d.dok.ada >= d.dok.total,
      cleansing: p.cleansing_agunan === "SUDAH",
      materai: Boolean(p.materai_sudah),
      jiwa: kredit === "KUM" ? true : Boolean(c.advis_jiwa),
      notaris: adaIkat && d.pengikatan.every((i) => i.status_bayar === "SUDAH"),
      kebakaran: Boolean(c.advis_kebakaran),
      agunan: Boolean(c.agunan),
      migrasi: c.migrasi === null || c.migrasi === undefined ? Boolean(d.migrasiOtomatis) : Boolean(c.migrasi),
      serah: Boolean(tanggalSerah),
    },
    // item yang tidak berlaku untuk PK ini
    tidakBerlaku: {
      notaris: !adaIkat ? "Tidak ada SKMHT / APHT" : "",
      kebakaran: !adaIkat ? "Agunan utama tidak diikat SKMHT / APHT" : objek === "KEBUN" ? "Agunan kebun / tanah, tidak kena" : "",
      serah: !adaApht ? "Hanya untuk APHT" : "",
    },
  };
}

/** Item yang belum selesai; objek agunan yang belum dipilih juga dihitung. */
export function kekurangan(v) {
  const kurang = ITEM.filter(([k]) => !v.tidakBerlaku[k] && !v.nilai[k]).map(([, label]) => label);
  if (v.adaIkat && !v.objek) kurang.push("Jenis agunan (rumah / kebun)");
  return kurang;
}

export async function simpanCeklis(d, ubah) {
  const p = d.pk;
  const tugas = [];
  const pkPatch = {};
  if ("materai" in ubah) pkPatch.materai_sudah = ubah.materai;
  if ("cleansing" in ubah) pkPatch.cleansing_agunan = ubah.cleansing ? "SUDAH" : "BELUM";
  if (Object.keys(pkPatch).length) tugas.push(supabase.from("pk").update(pkPatch).eq("id", p.id));

  if ("notaris" in ubah && d.pengikatan.length) {
    tugas.push(
      supabase
        .from("agunan_pengikatan")
        .update({ status_bayar: ubah.notaris ? "SUDAH" : "BELUM" })
        .in("id", d.pengikatan.map((i) => i.id)),
    );
  }
  if ("tanggalSerah" in ubah) {
    const apht = d.pengikatan.filter((i) => jenisIkat(i) === "APHT").map((i) => i.id);
    if (apht.length) {
      tugas.push(supabase.from("agunan_pengikatan").update({ tanggal_sertifikat_diserahkan: ubah.tanggalSerah || null }).in("id", apht));
    }
  }

  const kolom = {
    kelengkapan: "kelengkapan_dok",
    jiwa: "advis_jiwa",
    kebakaran: "advis_kebakaran",
    agunan: "agunan",
    migrasi: "migrasi",
    migrasiJenis: "migrasi_jenis",
    objek: "objek_agunan",
    catatan: "catatan",
  };
  const isian = {};
  Object.entries(kolom).forEach(([k, kol]) => {
    if (k in ubah) isian[kol] = ubah[k] === "" ? null : ubah[k];
  });
  if (Object.keys(isian).length) {
    const v = nilaiCeklis(d);
    // baris baru: simpan juga nilai tampilan saat ini supaya tidak berubah sendiri
    const dasar = d.ceklis
      ? {}
      : {
          kelengkapan_dok: v.nilai.kelengkapan,
          advis_kebakaran: v.nilai.kebakaran,
          agunan: v.nilai.agunan,
        };
    tugas.push(supabase.from("pk_ceklis").upsert({ pk_id: p.id, ...dasar, ...isian }, { onConflict: "pk_id" }));
  }

  const hasil = await Promise.all(tugas);
  const galat = hasil.find((h) => h.error)?.error;
  if (galat) throw galat;
}

/** Data pembayaran advis notaris per notaris tujuan. */
export function tagihanNotaris(d) {
  const kelompok = new Map();
  d.pengikatan.forEach((i) => {
    const n = d.petaNotaris.get(i.notaris_id) || d.notaris;
    const rek = i.virtual_account || i.rekening_notaris || n?.nomor_rekening || d.pk.rekening_notaris || "";
    const kunci = `${n?.id || "-"}|${rek}`;
    if (!kelompok.has(kunci)) kelompok.set(kunci, { notaris: n?.nama_notaris || "Notaris belum dipilih", rekening: rek, va: Boolean(i.virtual_account), total: 0, rincian: [] });
    const g = kelompok.get(kunci);
    g.total += Number(i.biaya) || 0;
    g.rincian.push({
      jenis: jenisIkat(i),
      biaya: Number(i.biaya) || 0,
      agunan: [i.agunan?.jenis_agunan, i.agunan?.nomor_sertifikat && `No. ${i.agunan.nomor_sertifikat}`, i.agunan?.nama_pemilik && `an. ${i.agunan.nama_pemilik}`]
        .filter(Boolean)
        .join(" "),
    });
  });
  const daftar = [...kelompok.values()];
  if (!daftar.length && Number(d.pk.biaya_notaris) > 0) {
    daftar.push({
      notaris: d.notaris?.nama_notaris || "Notaris belum dipilih",
      rekening: d.pk.rekening_notaris || d.notaris?.nomor_rekening || "",
      va: false,
      total: Number(d.pk.biaya_notaris) || 0,
      rincian: [],
    });
  }
  return daftar;
}

export { ambilDaftarDokumen };
