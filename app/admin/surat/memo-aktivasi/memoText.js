// Penyusun teks Memo Aktivasi dari data Database PK.

const titleCase = (v) =>
  String(v || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/(^|[\s'-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase());

const angka = (v, digit = 0) =>
  new Intl.NumberFormat("id-ID", { minimumFractionDigits: digit, maximumFractionDigits: digit }).format(Number(v) || 0);

// 300000000 -> "300 jt", 112500000 -> "112,5 jt"
export function limitJuta(v) {
  const n = Number(v) || 0;
  return `${(n / 1000000).toLocaleString("id-ID", { maximumFractionDigits: 2 })} jt`;
}

// Jaminan tidak disebut untuk KUR s.d. Rp100 juta dan KUM s.d. Rp25 juta
export function tanpaJaminan(jenis, limit) {
  const j = String(jenis || "").toUpperCase();
  const l = Number(limit) || 0;
  if (j === "KUR") return l <= 100000000;
  if (j === "KUM") return l <= 25000000;
  return false;
}

function hubunganTeks(h) {
  const x = String(h || "").trim();
  if (!x) return "";
  const k = x.toLowerCase();
  if (k === "debitur") return "Debitur";
  if (k.includes("debitur")) return titleCase(x);
  if (k === "spouse" || k === "suami" || k === "istri") return "Pasangan Debitur";
  if (k === "orang tua") return "Orang Tua Debitur";
  if (k === "orang tua spouse") return "Orang Tua Pasangan Debitur";
  if (k === "jual beli") return "Jual Beli";
  return `${titleCase(x)} Debitur`;
}

// "SHM No. 972 an Wari (Ayah Debitur) Luas 20.570 M2 berlokasi di Desa Sumber Mulya"
export function teksJaminan(a) {
  const jenis = a.jenis_agunan === "SHM_NIB" ? "SHM NIB" : String(a.jenis_agunan || "Agunan").replace(/_/g, " ");
  const nomor = a.jenis_agunan === "BPKB" ? a.nomor_bpkb : a.nomor_sertifikat;
  const parts = [`${jenis}${nomor ? ` No. ${String(nomor).trim()}` : ""}`];
  if (a.nama_pemilik) parts.push(`an ${titleCase(a.nama_pemilik)}`);
  const hub = hubunganTeks(a.hubungan_dengan_debitur);
  if (hub) parts.push(`(${hub})`);
  if (Number(a.luas_tanah) > 0) parts.push(`Luas ${angka(a.luas_tanah)} M2`);
  const desa = String(a.desa_kelurahan || "").trim();
  if (desa) parts.push(`berlokasi di ${/^(desa|kel|kelurahan)\b/i.test(desa) ? titleCase(desa) : `Desa ${titleCase(desa)}`}`);
  return parts.join(" ");
}

export function dataDariPk(pk, agunan) {
  const utama = (agunan || []).filter((a) => (a.peran_agunan || "UTAMA") === "UTAMA");
  const moral = (agunan || []).filter((a) => a.peran_agunan === "MORAL_OBLIGATION");
  const kosong = tanpaJaminan(pk.jenis_pengajuan_kredit, pk.limit_kredit) || (!utama.length && !moral.length);
  // hanya utama -> apa adanya; ada moral -> diberi keterangan (Utama) / (Moral)
  const jaminan =
    utama.length && moral.length
      ? [...utama.map((a) => `${teksJaminan(a)} (Utama)`), ...moral.map((a) => `${teksJaminan(a)} (Moral)`)].join(", ")
      : utama.length
        ? utama.map(teksJaminan).join(", ")
        : moral.map((a) => `${teksJaminan(a)} (Moral)`).join(", ");
  const ikat = [...new Set(utama.map((a) => a.status_pengikatan).filter((x) => x === "SKMHT" || x === "APHT"))];
  return {
    pkId: pk.id,
    nama: String(pk.nama_debitur || "").trim().toUpperCase(),
    jenis: String(pk.jenis_pengajuan_kredit || "").toUpperCase() || "-",
    limit: pk.limit_kredit,
    tenor: pk.jangka_waktu,
    angsuran: pk.angsuran_kredit,
    pengikatan: kosong ? "-" : ikat.join(" / ") || "-",
    jaminan: kosong ? "-" : jaminan,
    hpAplikasi: pk.nomor_handphone || "",
  };
}

export const OPSI_AWAL = {
  privy: true,
  profil: true,
  ots: true,
  bedaHp: false,
  hpBaru: "",
};

export function susunMemo(d, opsi) {
  const baris = [
    `Cadeb an : ${d.nama || "-"}`,
    `Jenis Kredit : ${d.jenis || "-"}`,
    `Limit : ${d.limit ? limitJuta(d.limit) : "-"}`,
    `Tenor: ${d.tenor ? `${d.tenor} Bulan` : "-"}`,
    `Angsuran: ${d.angsuran ? angka(d.angsuran, 2) : "-"}`,
    `Pengikatan: ${d.pengikatan || "-"}`,
    `Jaminan: ${d.jaminan || "-"}`,
  ];

  const keterangan = [];
  if (opsi.privy) keterangan.push("PK tidak menggunakan PrivyID karena hp tidak support.");
  if (opsi.profil) {
    keterangan.push("Profil Deb, Alamat, Dokumen Identitas sesuai dengan data yang diinput pada Manpin dan telah di verifikasi MKA");
  }

  const penutup = [];
  if (opsi.ots) {
    penutup.push("OTS dilakukan secara langsung oleh SGP, BM, Penyelia dan virtual oleh MBCM. Form delegasi terlampir pada surat pernyataan debitur.");
  }
  if (d.jaminan && d.jaminan !== "-") penutup.push("Untuk foto sertifikat kami lampirkan pada halaman CN Notaris.");

  // keterangan nomor HP berdiri sendiri, diberi jarak satu baris
  const paragraf = [baris.join("\n"), keterangan.length ? keterangan.join("\n") : null, penutup.length ? penutup.join(" ") : null];
  if (opsi.bedaHp) {
    paragraf.push(
      `Nomor HP debitur pada aplikasi sudah tidak aktif. Nomor HP debitur yang sekarang aktif dan digunakan adalah ${
        String(opsi.hpBaru || "").trim() || "...."
      }.`,
    );
  }
  const isi = paragraf.filter(Boolean);
  isi[isi.length - 1] = `${isi[isi.length - 1]} Terima kasih.`;
  return isi.join("\n\n");
}
