/*
 * Rekap Produktivitas Mikro: dibaca dari RaportMU tanggal 1 (isinya data akhir bulan lalu).
 * Angka diambil dari hasil yang tampil di sheet PortUnit, PortSGP, dan Booking.
 */
import { CABANG, bacaRaport, posisiData } from "@/lib/raportmu-lokal";

export const TARGET_BOOKING = 1200; // juta, sama untuk semua SGP/MKS

const BULAN = ["januari", "februari", "maret", "april", "mei", "juni", "juli", "agustus", "september", "oktober", "november", "desember"];
const rapikan = (v) => String(v ?? "").replace(/\s+/g, " ").trim().toLowerCase();
const dua = (n) => String(n).padStart(2, "0");

/** "2026-12" digeser n bulan. */
export function geserBulan(bulan, n) {
  const [y, m] = bulan.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
}
export const bulanIni = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date()).slice(0, 7);
export const namaBulan = (bulan) => {
  const [y, m] = bulan.split("-");
  const nama = BULAN[Number(m) - 1];
  return `${nama[0].toUpperCase()}${nama.slice(1)} ${y}`;
};
const akhirBulan = (bulan) => new Date(Date.parse(`${geserBulan(bulan, 1)}-01T00:00:00Z`) - 86400000).toISOString().slice(0, 10);
export const tanggalTeks = (iso) => `${Number(iso.slice(8))} ${namaBulan(iso.slice(0, 7))}`;

/**
 * Bulan yang dinilai dari RaportMU tanggal 1. Dikenali dari posisi datanya (hari terakhir
 * bulan itu), atau dari tanggal di nama file bila posisinya mundur karena libur.
 * Kosong bila filenya bukan RaportMU tanggal 1.
 */
export function bulanDinilai(posisi, namaFile) {
  const bulan = posisi.slice(0, 7);
  if (posisi === akhirBulan(bulan)) return bulan;
  const cocok = new RegExp(`(?:^|\\D)(\\d{1,2})[\\s_.-]+(${BULAN.join("|")})[\\s_.-]+(\\d{4})`, "i").exec(namaFile);
  const diNama = cocok ? `${cocok[3]}-${dua(BULAN.indexOf(cocok[2].toLowerCase()) + 1)}-${dua(cocok[1])}` : "";
  return diNama === `${geserBulan(bulan, 1)}-01` && posisi >= `${bulan}-25` ? bulan : "";
}

const BERUBAH = (sheet) => new Error(`Susunan sheet ${sheet} berubah, jadi angkanya belum bisa dibaca.`);

// Baris judul pivot beserta letak kolom yang dicari
function kolomJudul(baris, sheet, judul) {
  for (let i = 0; i < baris.length; i++) {
    const letak = judul.map((j) => baris[i].findIndex((sel) => rapikan(sel) === j));
    if (letak.every((k) => k >= 0)) return { mulai: i + 1, letak };
  }
  throw BERUBAH(sheet);
}

function bacaPort(baris, sheet) {
  const { mulai, letak } = kolomJudul(baris, sheet, ["grand total", "kol 1 (%)", "npl (%)"]);
  const saring = baris.slice(0, mulai).find((r) => r.some((sel) => rapikan(sel) === "produk"));
  if (saring && !saring.some((sel) => rapikan(sel) === "(all)")) {
    throw new Error(`Saringan produk di sheet ${sheet} tidak "(All)". Kembalikan ke (All), simpan, lalu unggah lagi.`);
  }
  return new Map(
    baris
      .slice(mulai)
      .filter((r) => rapikan(r[0]))
      .map((r) => [rapikan(r[0]), { bakiDebet: Number(r[letak[0]]) || 0, lancar: Number(r[letak[1]]) || 0, npl: Number(r[letak[2]]) || 0 }]),
  );
}

export async function bacaRekap(file) {
  const raport = await bacaRaport(file);
  const posisi = posisiData(raport);
  const bulan = bulanDinilai(posisi, file.name);
  if (!bulan) {
    const contoh = posisi.slice(0, 7);
    throw Object.assign(
      new Error(
        `File ini bukan RaportMU tanggal 1, isinya data ${tanggalTeks(posisi)}. Untuk menilai ${namaBulan(contoh)}, gunakan RaportMU 1 ${namaBulan(geserBulan(contoh, 1))} yang berisi data ${tanggalTeks(akhirBulan(contoh))}.`,
      ),
      { peringatan: true },
    );
  }

  const XLSX = await import("xlsx");
  const buku = XLSX.read(await file.arrayBuffer(), { type: "array", sheets: ["PortUnit", "PortSGP", "Booking"] });
  const isiSheet = (nama) => {
    if (!buku.Sheets[nama]) throw new Error(`Sheet "${nama}" tidak ditemukan di file ini.`);
    return XLSX.utils.sheet_to_json(buku.Sheets[nama], { header: 1, defval: "" });
  };
  const portUnit = bacaPort(isiSheet("PortUnit"), "PortUnit");
  const portSgp = bacaPort(isiSheet("PortSGP"), "PortSGP");

  const barisBooking = isiSheet("Booking");
  const { mulai, letak } = kolomJudul(barisBooking, "Booking", ["grand total"]);
  const booking = new Map(); // "unit total" atau "unit|nama MKS"
  let unitKini = "";
  barisBooking.slice(mulai).forEach((r) => {
    const label = rapikan(r[0]);
    if (label) unitKini = label;
    const kunci = label.endsWith(" total") ? label : rapikan(r[1]) && `${unitKini}|${rapikan(r[1])}`;
    if (kunci) booking.set(kunci, Number(r[letak[0]]) || 0);
  });

  // MKS tiap unit diambil dari data pinjaman di file yang sama
  const jumlah = new Map();
  raport.baris.forEach((r) => {
    const nama = String(r[30] ?? "").trim();
    if (!nama) return;
    const milik = jumlah.get(nama) || {};
    milik[rapikan(r[3])] = (milik[rapikan(r[3])] || 0) + 1;
    jumlah.set(nama, milik);
  });

  const unit = CABANG.map((cabang, i) => {
    const kunci = rapikan(cabang);
    const data = portUnit.get(kunci);
    if (!data) throw new Error(`${cabang} tidak ditemukan di sheet PortUnit.`);
    const sgp = [...jumlah]
      .filter(([, milik]) => Object.entries(milik).sort((a, b) => b[1] - a[1])[0][0] === kunci)
      .map(([nama]) => {
        const isi = portSgp.get(rapikan(nama));
        if (!isi) throw new Error(`${nama} tidak ditemukan di sheet PortSGP.`);
        return { nama, ...isi, booking: booking.get(`${kunci}|${rapikan(nama)}`) ?? 0 };
      })
      .sort((a, b) => b.bakiDebet - a.bakiDebet);
    return { kode: `JKK${i + 1}`, nama: cabang, ...data, booking: booking.get(`${kunci} total`) ?? 0, sgp };
  });

  return { bulan, posisi, namaFile: file.name, unit };
}
