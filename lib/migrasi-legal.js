import { cariUnit } from "./unit.js";
/*
 * Migrasi Legal yang diisi sendiri (tidak berasal dari Preview Migrasi).
 * Yang berasal dari Preview ditangani fungsi database, lihat scripts/sql/siklus-migrasi.sql.
 */

const PK_LEGAL = "PK DAN DOKUMEN LEGAL LAINNYA";
// nama MBU tiap unit dari Master Data > Unit
const MBU = new Proxy({}, { get: (_, kode) => cariUnit(kode)?.mbu });
const POSISI = ["CABANG", "NOTARIS", "CO", "LAINNYA"];
const STATUS = {
  SIAP_MIGRASI: "SIAP_MIGRASI",
  PERLU_ORDER: "PENGORDERAN_MIGRASI_ULANG",
  DALAM_PROSES_ORDER: "PENGORDERAN_MIGRASI_ULANG",
  PROSES_PENGIKATAN: "PENDING_NOTARIS",
  BELUM_DI_CABANG: "BELUM_LENGKAP",
};

function teksAgunan(r) {
  if (r.jenis_agunan === "LAINNYA") return r.jenis_agunan_lainnya || "AGUNAN";
  return [r.jenis_agunan === "SHM_NIB" ? "SHM NIB" : "SHM", r.nomor_sertifikat && `NO ${r.nomor_sertifikat}`, r.nama_pemilik && `AN ${r.nama_pemilik}`]
    .filter(Boolean)
    .join(" ")
    .toUpperCase();
}

function kekurangan(r, notaris) {
  const susulan = "Setelah sampai di cabang, akan dimigrasi untuk melengkapi.";
  const isi = {
    SIAP_MIGRASI: "sudah di cabang dan siap dimigrasi untuk melengkapi.",
    PERLU_ORDER: `perlu diorder dulu. ${susulan}`,
    DALAM_PROSES_ORDER: `masih dalam proses order. ${susulan}`,
    PROSES_PENGIKATAN: `masih dalam proses pengikatan notaris${notaris ? ` ${notaris}` : ""}. Menunggu pengikatan selesai, lalu dimigrasi untuk melengkapi.`,
    BELUM_DI_CABANG: `belum di cabang (posisi: ${{ NOTARIS: "notaris", CO: "CO" }[r.posisi_agunan] || "lainnya"}). ${susulan}`,
  }[r.status_agunan];
  return `${r.teks_agunan} (${r.peran_agunan === "MORAL" ? "moral obligasi" : "agunan utama"}) ${isi}`;
}

/** Lengkapi posisi, status, dan kekurangan untuk ditampilkan; yang belum pernah diisi dibaca dari alasannya. */
export function lengkapiLegal(r, notaris) {
  if (r.preview_id || r.status_migrasi === "SELESAI") return r;
  const [posisi, status] = {
    NOTARIS: ["NOTARIS", "PROSES_PENGIKATAN"],
    PENGORDERAN: ["CO", "DALAM_PROSES_ORDER"],
  }[r.alasan_belum_migrasi] || ["LAINNYA", "BELUM_DI_CABANG"];
  const baris = {
    ...r,
    posisi_agunan: r.posisi_agunan || posisi,
    status_agunan: r.status_agunan || status,
    peran_agunan: r.status_legal === "MORAL" ? "MORAL" : "UTAMA",
    teks_agunan: teksAgunan(r),
  };
  baris.status_migrasi = STATUS[baris.status_agunan];
  baris.kekurangan = kekurangan(baris, notaris);
  return baris;
}

const baca = ({ data, error }) => {
  if (error) throw new Error(error.message);
  return data;
};

/** Mengembalikan status yang tersimpan. */
export async function ubahStatusLegal(db, r, { posisi, status, catatan }, userId) {
  if (!POSISI.includes(posisi)) throw new Error("Pilih posisi agunan.");
  if (!STATUS[status]) throw new Error("Pilih status agunan.");
  if (status === "SIAP_MIGRASI" && posisi !== "CABANG") throw new Error("Agunan baru siap dimigrasi kalau posisinya sudah di cabang.");
  if (status === "BELUM_DI_CABANG" && posisi === "CABANG") throw new Error("Posisi sudah di cabang. Pilih status yang lain.");
  baca(
    await db
      .from("daftar_migrasi_legal")
      .update({
        posisi_agunan: posisi,
        status_agunan: status,
        status_migrasi: STATUS[status],
        catatan: String(catatan || "").trim() || null,
        updated_by: userId,
      })
      .eq("id", r.id)
      .select("id"),
  );
  return status;
}

/** Pindahkan agunan ke Siatomic; kalau pinjamannya belum ada di sana, barisnya dibuat. */
export async function migrasikanLegal(db, asli) {
  const r = lengkapiLegal(asli);
  if (r.status_agunan !== "SIAP_MIGRASI" || r.posisi_agunan !== "CABANG") {
    throw new Error("Agunan ini belum siap. Ubah dulu posisinya menjadi di cabang dan statusnya siap migrasi.");
  }
  const kolom = r.peran_agunan === "MORAL" ? "moral_obligation" : "agunan_utama";
  const rekening = r.rekening_pinjaman.replace(/\s+/g, "");
  const ada = baca(await db.from("siatomic_data").select("*").eq("unit_id", r.unit_id).eq("rekening_key", rekening))[0];
  const kosong = ["", "-", PK_LEGAL];
  let baris = ada;
  if (ada) {
    const lama = String(ada[kolom] || "").trim();
    baca(
      await db
        .from("siatomic_data")
        .update({ [kolom]: kosong.includes(lama.toUpperCase()) ? r.teks_agunan : `${lama}\n${r.teks_agunan}` })
        .eq("id", ada.id)
        .select("id"),
    );
  } else {
    baris = baca(
      await db
        .from("siatomic_data")
        .insert({
          unit_id: r.unit_id,
          sumber: "Input Manual",
          debitur: r.nama_debitur.toUpperCase(),
          rekening_pinjaman: r.rekening_pinjaman,
          label: "-",
          status_dokumen: "TERSEDIA",
          agunan_utama: PK_LEGAL,
          moral_obligation: "-",
          [kolom]: r.teks_agunan,
          mbu: MBU[r.kode_unit],
          status: "AVAILABLE",
          jenis_migrasi: r.jenis_migrasi === "DMS" ? "DMS" : "MANUAL",
          tanggal_migrasi: new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date()),
        })
        .select("*")
        .single(),
    );
  }

  try {
    // agunan lain dari pinjaman yang sama ikut disambungkan, supaya kelengkapannya terhitung
    const saudara = baca(
      await db
        .from("daftar_migrasi_legal")
        .update({ siatomic_id: baris.id })
        .eq("unit_id", r.unit_id)
        .eq("rekening_pinjaman", r.rekening_pinjaman)
        .select("id, status_migrasi"),
    );
    const sisa = saudara.filter((s) => s.id !== r.id && s.status_migrasi !== "SELESAI").length;
    const kelengkapan = sisa ? "BELUM_LENGKAP" : "LENGKAP";
    baca(await db.from("siatomic_data").update({ kelengkapan }).eq("id", baris.id).select("id"));
    if (!baca(await db.from("daftar_migrasi_legal").delete().eq("id", r.id).select("id")).length) {
      throw new Error("Data sudah tidak ada di Migrasi Legal. Muat ulang halaman.");
    }
    return { jenis: baris.jenis_migrasi, kelengkapan, sisa };
  } catch (err) {
    // kembalikan Siatomic seperti semula supaya agunan tidak tercatat dua kali
    if (ada) await db.from("siatomic_data").update({ [kolom]: ada[kolom], kelengkapan: ada.kelengkapan }).eq("id", ada.id).select("id");
    else await db.from("siatomic_data").delete().eq("id", baris.id).select("id");
    throw err;
  }
}
