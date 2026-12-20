/*
 * Titipan data debitur dari Laporan AGF / RaportMU 2A ke halaman Advis.
 * Data debitur dititipkan di sessionStorage (bukan di alamat halaman) dan hanya
 * dibaca bila halaman Advis dibuka lewat tombol Advis (?dari=laporan).
 */

const KUNCI = "josjis_advis_titipan";

export const JENIS_ADVIS = [
  { id: "ec", nama: "Advis EC", ket: "Easy Call", href: "/admin/advis/easycoll" },
  { id: "angsuran", nama: "Advis Angsuran", ket: "Pembayaran angsuran", href: "/admin/advis/angsuran" },
  { id: "pelunasan", nama: "Advis Pelunasan", ket: "Nominal pelunasan diisi manual", href: "/admin/advis/pelunasan" },
];

/** Untuk akun MKS. Easy Call memakai Advis Angsuran, karena formulir dan keterangannya sama. */
export const JENIS_ADVIS_MKS = [
  { id: "angsuran", nama: "Advis Angsuran", ket: "Juga untuk Easy Call", href: "/mks/advis/angsuran" },
  { id: "pelunasan", nama: "Advis Pelunasan", ket: "Nominal pelunasan diisi manual", href: "/mks/advis/pelunasan" },
];

/** 5910034.14, "5910034.14", "5.910.034,14", dan "5.910.034" menjadi angka; selain itu null. */
export function angkaRupiah(value) {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  let s = String(value ?? "").replace(/[^\d.,-]/g, "");
  if (!/\d/.test(s)) return null;
  const koma = s.lastIndexOf(",");
  const titik = s.lastIndexOf(".");
  if (koma >= 0 && titik >= 0) {
    s = koma > titik ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  } else if (koma >= 0) {
    s = /^-?\d{1,3}(,\d{3})+$/.test(s) ? s.replace(/,/g, "") : s.replace(",", ".");
  } else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) {
    s = s.replace(/\./g, "");
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** Dibulatkan ke ribuan atas, sama dengan kolom tunggakan di Laporan AGF. */
export const bulatRibuanAtas = (n) => Math.ceil(Math.round(n * 100) / 100 / 1000) * 1000;

/** Bade di data 2A berasal dari Excel dalam satuan juta, di Laporan AGF dalam rupiah. */
function teksBade(value, juta) {
  const n = angkaRupiah(value);
  if (n === null) return "-";
  return juta && n < 100000
    ? `Rp ${n.toLocaleString("id-ID", { maximumFractionDigits: 2 })} juta`
    : `Rp ${Math.round(n).toLocaleString("id-ID")}`;
}

/** Data satu debitur dari tabel menjadi isian advis, beserta daftar data yang belum ada. */
export function dataAdvis(d) {
  const tunggakan = angkaRupiah(d.tunggakan);
  const hasil = {
    nama: String(d.nama ?? "").trim(),
    norekPinjaman: String(d.norekPinjaman ?? "").trim(),
    norekTabungan: String(d.norekTabungan ?? "").trim(),
    tunggakan,
    nominal: tunggakan > 0 ? bulatRibuanAtas(tunggakan) : null,
    bade: teksBade(d.bade, d.badeJuta),
    mbu: d.mbu || "",
  };
  hasil.kurang = [
    !hasil.norekPinjaman && "rekening pinjaman",
    !hasil.norekTabungan && "rekening tabungan",
    hasil.nominal === null && "tunggakan",
  ].filter(Boolean);
  return hasil;
}

/** daftar: hasil dataAdvis, satu atau beberapa debitur */
export function simpanTitipanAdvis(daftar) {
  window.sessionStorage.setItem(KUNCI, JSON.stringify(daftar));
}

export function bacaTitipanAdvis() {
  if (typeof window === "undefined") return null;
  if (new URLSearchParams(window.location.search).get("dari") !== "laporan") return null;
  try {
    const data = JSON.parse(window.sessionStorage.getItem(KUNCI) || "null");
    return Array.isArray(data) && data.length ? data : null;
  } catch {
    return null;
  }
}

/** "Advis Angsuran Budi Santoso.pdf"; lebih dari satu debitur: "... dan 2 lainnya.pdf" */
export function namaFileAdvis(jenis, daftarNama) {
  const nama = [daftarNama]
    .flat()
    .map((n) => String(n ?? "").replace(/[\\/:*?"<>|]/g, " ").replace(/\s+/g, " ").trim())
    .filter(Boolean);
  const akhir = nama.length > 1 ? `${nama[0]} dan ${nama.length - 1} lainnya` : nama[0] || "Debitur";
  return `Advis ${jenis} ${akhir}.pdf`;
}
