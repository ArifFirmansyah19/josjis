/* Penyimpanan hasil import PK ke semua tabel, sesuai urutan ketergantungannya. */

import { supabase } from "@/lib/supabase";
import { barisRelated, friendlyError, saveAgunan, updatePkAgunan } from "./pkData";

const PER_KIRIM = 50;
const NAMA = {
  pk: "Data PK", pihak: "Pihak Ketiga", agunan: "Agunan", pengikatan: "Pengikatan",
  asuransi: "Asuransi", dokumen: "Dokumen", migrasi: "Riwayat Migrasi",
};

/**
 * siap: hasil periksaBuku().siap. Baris yang gagal dilaporkan dan tidak menghentikan baris lain,
 * tetapi data yang bergantung padanya ikut dilewati.
 * Hasil: { sukses: { pk: n, ... }, gagal: [{ sheet, baris, pesan }] }
 */
export async function simpanImpor(siap, onProgress) {
  const sukses = Object.fromEntries(Object.keys(NAMA).map((k) => [k, 0]));
  const gagal = [];
  const pkGagal = new Set();
  const total = Object.values(siap).reduce((n, b) => n + b.length, 0);
  let selesai = 0;

  const maju = (n = 1) => {
    selesai += n;
    onProgress?.(selesai, total);
  };
  const catat = (id, b, pesan) => gagal.push({ sheet: b.asal || NAMA[id], baris: b.baris, pesan });
  const pesanDari = (err) => friendlyError(err, "Gagal disimpan.");
  // tanpa PK-nya, baris anak tidak bisa disimpan
  const layak = (id) =>
    (siap[id] || []).filter((b) => {
      if (id === "pk" || !pkGagal.has(b.pkId)) return true;
      catat(id, b, "Dilewati karena PK-nya gagal disimpan.");
      maju();
      return false;
    });

  // kirim per 50 baris; bila ada yang ditolak, satu per satu supaya yang lain tetap masuk
  async function kirim(id, tabel, daftar, susun, setelahGagal) {
    const masuk = (rows) => supabase.from(tabel).insert(rows);
    for (let i = 0; i < daftar.length; i += PER_KIRIM) {
      const bagian = daftar.slice(i, i + PER_KIRIM);
      const { error } = await masuk(bagian.flatMap(susun));
      if (!error) {
        sukses[id] += bagian.length;
      } else {
        for (const b of bagian) {
          const { error: e2 } = await masuk(susun(b));
          if (e2) {
            catat(id, b, pesanDari(e2));
            setelahGagal?.(b);
          } else sukses[id] += 1;
        }
      }
      maju(bagian.length);
    }
  }

  // urutan baris di file dijaga lewat created_at (pihak ketiga pertama, riwayat terlama)
  const mulai = Date.now();
  const waktu = (b) => new Date(mulai + b.baris).toISOString();

  await kirim("pk", "pk", layak("pk"), (b) => [{ ...b.data, created_at: waktu(b) }], (b) => pkGagal.add(b.pkId));
  await kirim("pihak", "pk_related_party", layak("pihak"), (b) => [{ ...barisRelated(b.data), pk_id: b.pkId, created_at: waktu(b) }]);

  // agunan satu per satu: fungsi database mengisi tabel agunan, pk_agunan, dan Pending Notaris
  for (const b of layak("agunan")) {
    const { master, pa, status_migrasi: status, item } = b.data;
    try {
      item.id = await saveAgunan(b.pkId, null, master, pa);
      if (status !== "BELUM_MIGRASI") await updatePkAgunan(item.id, { status_migrasi: status });
      sukses.agunan += 1;
    } catch (err) {
      catat("agunan", b, item.id ? `Agunan tersimpan, tetapi status migrasinya belum. ${pesanDari(err)}` : pesanDari(err));
    }
    maju();
  }
  const punyaAgunan = (id) =>
    layak(id).filter((b) => {
      if (b.data.agunan.id) return true;
      catat(id, b, "Dilewati karena agunannya gagal disimpan.");
      maju();
      return false;
    });

  const ikat = punyaAgunan("pengikatan");
  const ikatGagal = new Set();
  await kirim("pengikatan", "agunan_pengikatan", ikat, (b) => [{ ...b.data.row, pk_agunan_id: b.data.agunan.id }], (b) => ikatGagal.add(b));
  // ringkasan di data agunan, sama seperti saat disimpan lewat formulir
  for (const b of ikat.filter((x) => !ikatGagal.has(x))) {
    const { row, agunan } = b.data;
    try {
      await updatePkAgunan(agunan.id, {
        nomor_pengikatan: row.nomor_pengikatan,
        tanggal_pengikatan: row.tanggal_order_notaris,
        nilai_pengikatan: row.nilai_pengikatan,
      });
    } catch (err) {
      catat("pengikatan", b, `Pengikatan tersimpan, tetapi ringkasan di agunan belum. ${pesanDari(err)}`);
    }
  }

  await kirim("asuransi", "pk_asuransi", layak("asuransi"), (b) => [{ ...b.data, pk_id: b.pkId }]);
  await kirim("dokumen", "pk_dokumen", layak("dokumen"), (b) => b.data.map((d) => ({ ...d, pk_id: b.pkId })));
  await kirim("migrasi", "pk_agunan_migrasi", punyaAgunan("migrasi"), (b) => [
    { ...b.data.row, agunan_id: b.data.agunan.id, created_at: waktu(b) },
  ]);
  return { sukses, gagal };
}
