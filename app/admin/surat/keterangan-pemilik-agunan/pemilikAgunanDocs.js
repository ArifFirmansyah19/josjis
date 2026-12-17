// Surat Pernyataan Pemilik Agunan (PDF). Agunan SHM memakai paragraf tanah, BPKB memakai paragraf kendaraan.

const BULAN = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

export function tanggalPanjang(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
  return m ? `${Number(m[3])} ${BULAN[Number(m[2]) - 1]} ${m[1]}` : "";
}

export function tanggalStrip(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
  return m ? `${m[3]}-${m[2]}-${m[1]}` : "";
}

const tc = (v) =>
  String(v || "")
    .trim()
    .toLowerCase()
    .replace(/[\p{L}\p{N}]+/gu, (m) => (/^(rt|rw|ii|iii|iv|vi|vii|viii|ix)$/i.test(m) ? m.toUpperCase() : m.charAt(0).toUpperCase() + m.slice(1)));

// "Jl. Jujuhan RT. 003/001 Ds. Bangun Harjo Kec. Pelepat Ilir Kab. Bungo"
export function susunAlamat({ jalan, rt, rw, desa, kec, kab }) {
  const bagian = [];
  let j = tc(jalan);
  if (j && !/^(jl|jalan|gg|gang|dusun|dsn|lr|lorong|komp|perum|blok)\b/i.test(j)) j = `Jl. ${j}`;
  if (j) bagian.push(j);
  const r1 = String(rt || "").trim();
  const r2 = String(rw || "").trim();
  if (r1 || r2) bagian.push(`RT. ${r1 || "-"}/${r2 || "-"}`);
  const d = tc(desa);
  if (d) bagian.push(/^(desa|ds|kel)\b/i.test(d) ? d : `Ds. ${d}`);
  const k = tc(kec);
  if (k) bagian.push(/^kec/i.test(k) ? k : `Kec. ${k}`);
  const b = tc(kab);
  if (b) bagian.push(/^(kab|kota)\b/i.test(b) ? b : `Kab. ${b}`);
  return bagian.join(" ");
}

const ttlDari = (tempat, tgl) => [String(tempat || "").trim().toUpperCase(), tanggalStrip(tgl)].filter(Boolean).join(", ");

export const ORANG_KOSONG = { nama: "", ttl: "", ktp: "", alamat: "" };

export const DATA_KOSONG = {
  pkId: null,
  agunanId: null,
  jenis: "SHM", // SHM | BPKB
  pemilik: { ...ORANG_KOSONG },
  adaPasangan: true,
  sebutanPasangan: "istri",
  pasangan: { ...ORANG_KOSONG },
  // SHM
  objekTanah: "Tanah dan Bangunan tempat tinggal",
  noShm: "",
  desa: "",
  kabupaten: "",
  atasNama: "",
  luas: "",
  // BPKB
  roda: "4 (empat)",
  noBpkb: "",
  noReg: "",
  merk: "",
  tipe: "",
  jenisKendaraan: "",
  tahun: "",
  noRangka: "",
  noMesin: "",
  warna: "",
  // kredit
  debitur: "",
  nomorPk: "",
  tanggalPk: "",
  tanggalSurat: "",
};

export const jenisSurat = (jenisAgunan) => (String(jenisAgunan || "").toUpperCase() === "BPKB" ? "BPKB" : "SHM");
export const agunanDidukung = (jenisAgunan) => ["SHM", "SHM_NIB", "BPKB"].includes(String(jenisAgunan || "").toUpperCase());

// pemilik agunan adalah debitur sendiri?
export const milikDebitur = (a) =>
  String(a.pemilik_sumber || "").toUpperCase() === "DEBITUR" || String(a.hubungan_dengan_debitur || "").trim().toLowerCase() === "debitur";

// yang bisa dibuatkan surat: agunan utama SHM/BPKB yang bukan atas nama debitur sendiri
export const agunanSurat = (a) => a.peran_agunan === "UTAMA" && agunanDidukung(a.jenis_agunan) && !milikDebitur(a);

function sumberPemilik(a) {
  const s = String(a.pemilik_sumber || "").toUpperCase();
  if (s === "DEBITUR" || s === "PASANGAN") return s;
  if (s.startsWith("PIHAK") || s === "SENDIRI") return "PIHAK";
  const h = String(a.hubungan_dengan_debitur || "").toLowerCase();
  if (h === "debitur") return "DEBITUR";
  if (/^(istri|suami|spouse|pasangan)$/.test(h)) return "PASANGAN";
  return "PIHAK";
}

function alamatDebitur(pk) {
  return susunAlamat({ jalan: pk.alamat_jalan, rt: pk.rt, rw: pk.rw, desa: pk.alamat_desa_kelurahan, kec: pk.alamat_kecamatan, kab: pk.alamat_kabupaten });
}

function alamatPasanganPk(pk) {
  if (pk.alamat_pasangan_sama_debitur !== false) return alamatDebitur(pk);
  return susunAlamat({
    jalan: pk.alamat_pasangan_jalan,
    rt: pk.alamat_pasangan_rt,
    rw: pk.alamat_pasangan_rw,
    desa: pk.alamat_pasangan_desa_kelurahan,
    kec: pk.alamat_pasangan_kecamatan,
    kab: pk.alamat_pasangan_kabupaten,
  });
}

function alamatPemilikAgunan(a) {
  const rinci = susunAlamat({
    jalan: a.pemilik_alamat_jalan,
    rt: a.pemilik_alamat_rt,
    rw: a.pemilik_alamat_rw,
    desa: a.pemilik_alamat_desa,
    kec: a.pemilik_alamat_kecamatan,
    kab: a.pemilik_alamat_kabupaten,
  });
  return rinci || tc(a.alamat_pemilik);
}

const norm = (t) => String(t || "").trim().toLowerCase();
const ortuAyah = (h) => /^(ayah|bapak)\b/.test(norm(h));
const ortuIbu = (h) => /^ibu\b/.test(norm(h));
const sisiPasangan = (h) => /(pasangan|spouse|suami|istri|mertua)/.test(norm(h));

function alamatRelated(r, pk) {
  if (r.alamat_sama_debitur) return alamatDebitur(pk);
  return susunAlamat({
    jalan: r.alamat_jalan ?? r.street,
    rt: r.alamat_rt ?? r.rt,
    rw: r.alamat_rw ?? r.rw,
    desa: r.alamat_desa_kelurahan ?? r.village,
    kec: r.alamat_kecamatan ?? r.district,
    kab: r.alamat_kabupaten ?? r.regency,
  });
}

// pemilik dari pihak ketiga (cocok nama), lalu pasangannya: ayah <-> ibu pada sisi yang sama
function dariPihakKetiga(pk, a) {
  const related = pk.pk_related_party || [];
  const pemilik = related.find((r) => norm(r.nama) === norm(a.nama_pemilik)) || null;
  const h = pemilik?.hubungan || a.hubungan_dengan_debitur;
  let pasangan = null;
  if (ortuAyah(h) || ortuIbu(h)) {
    const cariAyah = ortuIbu(h);
    pasangan =
      related.find(
        (r) => r !== pemilik && (cariAyah ? ortuAyah(r.hubungan) : ortuIbu(r.hubungan)) && sisiPasangan(r.hubungan) === sisiPasangan(h),
      ) || null;
  }
  return { pemilik, pasangan, ibuPemilik: ortuIbu(h) };
}

const menikah = (pk) => /menikah|kawin/i.test(pk.status_debitur || "") && String(pk.nama_pasangan || "").trim();

/**
 * Isi surat dari baris pk + pk_agunan. ttdKosong dipakai bila data tidak ada.
 * Yang tidak ada di database (TTL pasangan / pihak ketiga, jenis & warna kendaraan) diisi manual.
 */
export function dataDariPk(pk, a) {
  const sumber = sumberPemilik(a);
  const debitur = {
    nama: String(pk.nama_debitur || "").trim().toUpperCase(),
    ttl: ttlDari(pk.tempat_lahir, pk.tanggal_lahir),
    ktp: String(pk.nomor_ktp || "").trim(),
    alamat: alamatDebitur(pk),
  };
  const pasanganDebitur = {
    nama: String(pk.nama_pasangan || "").trim().toUpperCase(),
    ttl: "",
    ktp: String(pk.nik_pasangan || "").trim(),
    alamat: alamatPasanganPk(pk),
  };
  const lakiDebitur = /^LAKI/i.test(pk.jenis_kelamin || "");

  // data pasangan pemilik yang tersimpan di agunan (Database PK > Agunan)
  const pasanganTersimpan = String(a.nama_pasangan_pemilik || "").trim()
    ? {
        nama: String(a.nama_pasangan_pemilik).trim().toUpperCase(),
        ttl: ttlDari(a.tempat_lahir_pasangan_pemilik, a.tanggal_lahir_pasangan_pemilik),
        ktp: String(a.nik_pasangan_pemilik || "").trim(),
        alamat: tc(a.alamat_pasangan_pemilik) || "",
      }
    : null;
  const ttlPemilikTersimpan = ttlDari(a.tempat_lahir_pemilik, a.tanggal_lahir_pemilik);

  let pemilik;
  let pasangan = { ...ORANG_KOSONG };
  let adaPasangan = true;
  let sebutanPasangan = "istri";

  if (sumber === "DEBITUR") {
    pemilik = debitur;
    adaPasangan = Boolean(menikah(pk));
    if (adaPasangan) pasangan = { ...pasanganDebitur, ttl: ttlDari(pk.tempat_lahir_pasangan, pk.tanggal_lahir_pasangan) };
    sebutanPasangan = /suami/i.test(pk.status_pasangan || "") || !lakiDebitur ? "suami" : "istri";
  } else if (sumber === "PASANGAN") {
    pemilik = {
      ...pasanganDebitur,
      nama: String(a.nama_pemilik || pasanganDebitur.nama).trim().toUpperCase(),
      ttl: ttlPemilikTersimpan || ttlDari(pk.tempat_lahir_pasangan, pk.tanggal_lahir_pasangan),
      ktp: String(a.nomor_ktp_pemilik || pasanganDebitur.ktp || "").trim(),
      alamat: alamatPemilikAgunan(a) || pasanganDebitur.alamat,
    };
    pasangan = pasanganTersimpan || debitur;
    sebutanPasangan = lakiDebitur ? "suami" : "istri";
  } else {
    const pk3 = dariPihakKetiga(pk, a);
    pemilik = {
      nama: String(a.nama_pemilik || "").trim().toUpperCase(),
      ttl: ttlPemilikTersimpan || (pk3.pemilik ? ttlDari(pk3.pemilik.tempat_lahir, pk3.pemilik.tanggal_lahir) : ""),
      ktp: String(a.nomor_ktp_pemilik || pk3.pemilik?.nik || "").trim(),
      alamat: alamatPemilikAgunan(a) || (pk3.pemilik ? alamatRelated(pk3.pemilik, pk) : ""),
    };
    // data pasangan tersimpan di agunan didahulukan, lalu ayah/ibu dari pihak ketiga
    const dariPihak = pk3.pasangan
      ? {
          nama: String(pk3.pasangan.nama || "").trim().toUpperCase(),
          ttl: ttlDari(pk3.pasangan.tempat_lahir, pk3.pasangan.tanggal_lahir),
          ktp: String(pk3.pasangan.nik || "").trim(),
          alamat: alamatRelated(pk3.pasangan, pk),
        }
      : null;
    const pas = pasanganTersimpan || dariPihak;
    adaPasangan = Boolean(pas);
    if (pas) pasangan = { ...pas, alamat: pas.alamat || pemilik.alamat };
    // pemilik ibu -> pasangannya suami; selain itu anggap istri (bisa diubah di isian)
    sebutanPasangan = pk3.ibuPemilik || /ibu|istri/i.test(String(a.hubungan_dengan_debitur || "")) ? "suami" : "istri";
  }
  if (adaPasangan && !pasangan.alamat) pasangan = { ...pasangan, alamat: pemilik.alamat };

  const luas = Number(a.luas_tanah);
  return {
    ...DATA_KOSONG,
    pkId: pk.id,
    agunanId: a.id,
    jenis: jenisSurat(a.jenis_agunan),
    pemilik,
    adaPasangan,
    sebutanPasangan,
    pasangan,
    noShm: String(a.nomor_sertifikat || "").trim(),
    desa: tc(a.desa_kelurahan),
    kabupaten: tc(a.kabupaten),
    atasNama: String(a.nama_pemilik || pemilik.nama || "").trim().toUpperCase(),
    luas: Number.isFinite(luas) && luas > 0 ? luas.toLocaleString("id-ID") : "",
    noBpkb: String(a.nomor_bpkb || "").trim(),
    noReg: String(a.nomor_polisi || "").trim().toUpperCase(),
    merk: String(a.merk_kendaraan || "").trim().toUpperCase(),
    tipe: String(a.tipe_kendaraan || "").trim().toUpperCase(),
    tahun: a.tahun_kendaraan ? String(a.tahun_kendaraan) : "",
    noRangka: String(a.nomor_rangka || "").trim().toUpperCase(),
    noMesin: String(a.nomor_mesin || "").trim().toUpperCase(),
    debitur: debitur.nama,
    nomorPk: String(pk.nomor_pk || "").trim(),
    tanggalPk: pk.tanggal_pk || "",
    tanggalSurat: pk.tanggal_pk || "",
  };
}

/* ---------------- teks ---------------- */

const titik = (v, n = 18) => (String(v || "").trim() ? String(v).trim() : ".".repeat(n));

export const JUDUL = "SURAT PERNYATAAN PEMILIK AGUNAN";
export const PENUTUP =
  "Demikian Surat Pernyataan ini dibuat dalam keadaan sadar dan tidak ada paksaan dari pihak manapun untuk dipergunakan sebagaimana mestinya.";

export function pembukaPasangan(d) {
  return [{ t: "Dalam hal ini telah memperoleh persetujuan dari " }, { t: d.sebutanPasangan || "istri/ suami", b: true }, { t: " yaitu:" }];
}

// butir 1 (SHM atau BPKB)
export function butirAgunan(d) {
  if (d.jenis === "BPKB") {
    return [
      { t: "Bahwa kami merupakan pemilik yang sah dari " },
      {
        t:
          `(Kendaraan Bermotor Roda ${titik(d.roda, 6)} dengan bukti kepemilikan berupa BPKB No ${titik(d.noBpkb)} ` +
          `tercatat atas nama ${titik(d.atasNama)} No Registrasi ${titik(d.noReg)} Merk ${titik(d.merk)} ` +
          `Type ${titik(d.tipe)} Jenis ${titik(d.jenisKendaraan)} Tahun ${titik(d.tahun)} ` +
          `No. Rangka ${titik(d.noRangka)} No. Mesin ${titik(d.noMesin)} Warna ${titik(d.warna)})`,
        b: true,
      },
    ];
  }
  return [
    { t: "Bahwa kami merupakan pemilik yang sah dari " },
    {
      t:
        `(${titik(d.objekTanah, 30)} dengan bukti kepemilikan berupa Sertipikat Hak Milik No ${titik(d.noShm, 6)} ` +
        `Desa/Kelurahan ${titik(d.desa)} Kabupaten ${titik(d.kabupaten)} tercatat atas nama ${titik(d.atasNama)} ` +
        `seluas ${titik(d.luas)} m2)`,
      b: true,
    },
  ];
}

export function butirLain(d) {
  return [
    [{ t: "Bahwa kami tidak keberatan atas barang sebagaimana disebutkan di atas dijadikan agunan atas kredit yang diterima oleh Debitur atas nama " }, { t: titik(d.debitur), b: true }],
    [{ t: "Bahwa kami bersedia untuk menandatangani perjanjian pengikatan agunan/ Surat Kuasa Menjual Agunan sebagaimana dipersyaratkan oleh Bank Mandiri." }],
    [
      {
        t: "Bahwa kami telah mengetahui dan memahami atas segala risiko yang akan terjadi terkait dengan penyerahan agunan di atas sampai kredit dinyatakan lunas oleh Bank Mandiri seperti namun tidak terbatas pada penjualan agunan guna pelunasan kredit apabila Debitur atas nama ",
      },
      { t: titik(d.debitur), b: true },
      { t: " cidera janji/ wanprestasi/ lalai sebagaimana yang diperjanjikan dalam Perjanjian Kredit " },
      { t: `No ${titik(d.nomorPk)} tanggal ${titik(tanggalPanjang(d.tanggalPk), 24)}`, b: true },
      { t: " berikut addendum/ perubahannya." },
    ],
    [{ t: "Apabila diperlukan, kami bersedia untuk hadir guna memenuhi panggilan Bank Mandiri dalam rangka penjualan agunan/penyelesaian kredit dan hal-hal lainnya yang diperlukan oleh Bank Mandiri." }],
  ];
}

export const BARIS_ORANG = [
  ["Nama Lengkap", "nama"],
  ["Tempat dan Tanggal Lahir", "ttl"],
  ["Nomor KTP", "ktp"],
  ["Alamat", "alamat"],
];

/* ---------------- PDF ---------------- */

function tulisRich(doc, segmen, x, y, lebar, lh, size, rata = true) {
  const kata = [];
  segmen.forEach((s) => {
    String(s.t)
      .split(/(\s+)/)
      .forEach((w) => {
        if (!w) return;
        if (/^\s+$/.test(w)) kata.push({ spasi: true });
        else kata.push({ t: w, b: Boolean(s.b) });
      });
  });
  // lebar tanpa kerning: jsPDF menggambar teks tanpa kerning, jadi pengukuran harus sama
  const lebarTeks = (t) => (doc.getStringUnitWidth(t, { doKerning: false }) * size) / doc.internal.scaleFactor;
  const ukur = (w) => {
    doc.setFont("helvetica", w.b ? "bold" : "normal");
    doc.setFontSize(size);
    return lebarTeks(w.t);
  };
  doc.setFontSize(size);
  doc.setFont("helvetica", "normal");
  const spasi = lebarTeks(" ");
  const baris = [];
  let cur = [];
  let lebarCur = 0;
  let adaSpasi = false;
  kata.forEach((w) => {
    if (w.spasi) {
      adaSpasi = cur.length > 0;
      return;
    }
    const wl = ukur(w);
    const tambah = (cur.length && adaSpasi ? spasi : 0) + wl;
    if (cur.length && lebarCur + tambah > lebar) {
      baris.push(cur);
      cur = [];
      lebarCur = 0;
    }
    cur.push({ ...w, gap: cur.length > 0 && adaSpasi, wl });
    lebarCur += (cur.length > 1 && adaSpasi ? spasi : 0) + wl;
    adaSpasi = false;
  });
  if (cur.length) baris.push(cur);

  baris.forEach((ln, i) => {
    const total = ln.reduce((s, w) => s + w.wl, 0);
    const celah = ln.filter((w) => w.gap).length;
    const akhir = i === baris.length - 1;
    const sp = rata && !akhir && celah ? (lebar - total) / celah : spasi;
    let cx = x;
    ln.forEach((w) => {
      if (w.gap) cx += sp;
      doc.setFont("helvetica", w.b ? "bold" : "normal");
      doc.text(w.t, cx, y + i * lh);
      cx += w.wl;
    });
  });
  return y + baris.length * lh;
}

export async function buatPdfPemilikAgunan(d, ttd) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
  const L = 25;
  const W = 160;
  const FS = 10.5;
  const LH = 6.4;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text(JUDUL, 105, 28, { align: "center" });

  let y = 40;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(FS);
  doc.text("Yang bertandatangan di bawah ini:", L, y);
  y += LH;

  const blokOrang = (o) => {
    BARIS_ORANG.forEach(([k, key]) => {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(FS);
      doc.text(k, L, y);
      doc.text(":", L + 48, y);
      const isi = doc.splitTextToSize(String(o[key] || ""), W - 52);
      doc.text(isi, L + 51, y, { lineHeightFactor: 1.45 });
      y += LH * Math.max(1, isi.length) - (isi.length > 1 ? 0.8 : 0);
    });
  };

  blokOrang(d.pemilik);
  if (d.adaPasangan) {
    y = tulisRich(doc, pembukaPasangan(d), L, y, W, LH, FS, false);
    blokOrang(d.pasangan);
  }
  doc.setFont("helvetica", "normal");
  doc.text("Dengan ini kami menyatakan sebagai berikut:", L, y);
  y += LH;

  const butir = [butirAgunan(d), ...butirLain(d)];
  butir.forEach((seg, i) => {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(FS);
    doc.text(`${i + 1}.`, L, y);
    y = tulisRich(doc, seg, L + 7, y, W - 7, LH, FS);
  });

  // halaman 2: penutup dan tanda tangan (sesuai template)
  doc.addPage();
  y = 28;
  y = tulisRich(doc, [{ t: PENUTUP }], L, y, W, LH, FS) + 10;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(FS);
  doc.text(`Kuamang Kuning, ${tanggalPanjang(d.tanggalSurat) || "........................"}`, L, y);

  const kol = [L, L + 55, L + 110];
  const lebarKol = 50;
  const yGaris = y + 32;
  doc.setFont("helvetica", "bold");
  doc.text("PT Bank Mandiri Persero Tbk", kol[2], y + 6);
  doc.text("MBU Kuamang Kuning", kol[2], y + 11);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(6.5);
  doc.setTextColor(120);
  doc.text("Materai 10.000", kol[0] + 4, y + 18);
  doc.setTextColor(0);

  doc.setLineWidth(0.3);
  const nama = [d.pemilik.nama || "Pemilik Agunan", d.adaPasangan ? d.pasangan.nama || "Pasangan Pemilik Agunan" : "", ttd?.nama || ""];
  // nama pemilik & pasangan menggantikan label di bawah garis tanda tangan
  const ket = ["", "", ttd?.jabatan || "MBM/Penyelia"];
  kol.forEach((x, i) => {
    if (i === 1 && !d.adaPasangan) return;
    doc.line(x, yGaris, x + lebarKol, yGaris);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    const n = doc.splitTextToSize(nama[i] || "", lebarKol);
    doc.text(n.length ? n : [""], x + 1, yGaris + 4.6);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    if (ket[i]) doc.text(ket[i], x + 1, yGaris + 4.6 + Math.max(1, n.length) * 4.2);
  });

  return doc.output("blob");
}

export function namaFile(d) {
  const nama = String(d.pemilik?.nama || "Pemilik").replace(/[^\p{L}\p{N} ._-]+/gu, " ").replace(/\s+/g, " ").trim();
  return `Surat Pernyataan Pemilik Agunan ${d.jenis} ${nama}.pdf`;
}
