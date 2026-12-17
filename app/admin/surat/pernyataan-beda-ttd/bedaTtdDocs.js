// Surat Pernyataan Beda Tanda Tangan (PDF dan Word)

const BULAN = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

export const KCP = "Jambi Kuamang Kuning";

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

// "Jl. Jujuhan RT. 003/001 Ds. Bangun Harjo Kec. Pelepat Ilir"
export function alamatDariPk(pk) {
  const bagian = [];
  let jalan = tc(pk.alamat_jalan);
  if (jalan && !/^(jl|jalan|gg|gang|dusun|dsn|lr|lorong|komp|perum|blok)\b/i.test(jalan)) jalan = `Jl. ${jalan}`;
  const rt = String(pk.rt || "").trim();
  const rw = String(pk.rw || "").trim();
  if (jalan) bagian.push(jalan);
  if (rt || rw) bagian.push(`RT. ${rt || "-"}/${rw || "-"}`);
  const desa = tc(pk.alamat_desa_kelurahan);
  if (desa) bagian.push(/^(desa|ds|kel)\b/i.test(desa) ? desa : `Ds. ${desa}`);
  const kec = tc(pk.alamat_kecamatan);
  if (kec) bagian.push(/^kec/i.test(kec) ? kec : `Kec. ${kec}`);
  return bagian.join(" ");
}

export function dataDariPk(pk) {
  const tempat = String(pk.tempat_lahir || "").trim().toUpperCase();
  const tgl = tanggalStrip(pk.tanggal_lahir);
  return {
    pkId: pk.id,
    nama: String(pk.nama_debitur || "").trim().toUpperCase(),
    ttl: [tempat, tgl].filter(Boolean).join(", "),
    ktp: String(pk.nomor_ktp || "").trim(),
    alamat: alamatDariPk(pk),
    nomor_pk: String(pk.nomor_pk || "").trim(),
    tanggal_pk: pk.tanggal_pk || "",
    jenis: JENIS_KREDIT.includes(String(pk.jenis_pengajuan_kredit || "").toUpperCase())
      ? String(pk.jenis_pengajuan_kredit).toUpperCase()
      : "",
  };
}

export const JENIS_KREDIT = ["KUR", "KUM", "KPP", "KSM"];

export const DATA_KOSONG = { pkId: null, nama: "", ttl: "", ktp: "", alamat: "", nomor_pk: "", tanggal_pk: "", jenis: "" };

/* ---------------- teks paragraf ---------------- */

export function paragrafPk(d) {
  return [
    { t: `Perubahan tanda tangan tersebut tercantum dalam dokumen Perjanjian Kredit ${d.jenis || "...."} Nomor ` },
    { t: d.nomor_pk || "................", b: true },
    { t: " tanggal " },
    { t: tanggalPanjang(d.tanggal_pk) || "................", b: true },
    { t: " dengan PT Bank Mandiri (Persero) Tbk KCP " },
    { t: KCP, b: true },
  ];
}

export function paragrafTuntutan() {
  return [
    { t: "Bahwa dengan berubahnya tanda tangan ini, apabila di kemudian hari ada tuntutan dari pihak lain sehubungan dengan penandatanganan tersebut maka PT Bank Mandiri (Persero) Tbk KCP " },
    { t: KCP, b: true },
    { t: " dibebaskan dari segala tuntutan hokum baik perdata maupun pidana, dan saya bersedia bertanggung jawab sesuai ketentuan hukum yang berlaku." },
  ];
}

export const TEKS_PEMBUKA =
  "Dengan ini menerangkan dan menyatakan dengan sesungguhnya bahwa pada saat ini tanda tangan saya yang tertera pada Kartu Tanda Penduduk (E KTP) telah berubah";
export const TEKS_PENUTUP =
  "Demikian surat pernyataan ini dibuat dengan sebenar-benarnya untuk digunakan seperlunya dan berlaku sejak ditandatangani.";

/* ---------------- PDF ---------------- */

// teks campuran tebal/biasa, dibungkus dan rata kiri-kanan
function tulisRich(doc, segmen, x, y, lebar, lh, size) {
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
    const sp = !akhir && celah ? (lebar - total) / celah : spasi;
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

export async function buatPdfBedaTtd(d) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
  const L = 24;
  const W = 156;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text("SURAT PERNYATAAN", 105, 27.5, { align: "center" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.text("Saya yang bertandatangan di bawah ini:", L, 39);
  [
    ["Nama Lengkap", d.nama],
    ["Tempat dan Tanggal Lahir", d.ttl],
    ["Nomor KTP", d.ktp],
    ["Alamat", d.alamat],
  ].forEach(([k, v], i) => {
    const y = 48 + i * 9;
    doc.text(k, L, y);
    doc.text(doc.splitTextToSize(`: ${v || ""}`, W - 50), L + 50, y);
  });

  let y = tulisRich(doc, [{ t: TEKS_PEMBUKA }], L, 85, W, 5.6, 10);

  // kotak tanda tangan
  const by = y + 3;
  doc.setLineWidth(0.3);
  doc.rect(L + 1, by, 94, 43);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text("Menjadi", L + 48, by + 4.5, { align: "center" });
  doc.text("Tanda Tangan Dalam Dokumen", L + 48, by + 12, { align: "center" });
  doc.text("(_________________)", L + 48, by + 38, { align: "center" });

  y = by + 43 + 11;
  y = tulisRich(doc, paragrafPk(d), L, y, W, 6.6, 10) + 1.2;
  y = tulisRich(doc, paragrafTuntutan(), L, y, W, 6.6, 10) + 1.2;
  y = tulisRich(doc, [{ t: TEKS_PENUTUP }], L, y, W, 6.6, 10) + 1.4;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(`Kuamang Kuning, ${tanggalPanjang(d.tanggal_pk) || "................"}`, L, y);
  doc.setFontSize(5);
  doc.text("Materai 10.000", L, y + 7);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text(`( ${d.nama || "................"} )`, L, y + 31);

  return doc.output("blob");
}

/* ---------------- Word ---------------- */

function xmlEscape(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export async function buatDocxBedaTtd(d) {
  const JSZip = (await import("jszip")).default;
  const res = await fetch("/templates/surat/beda-ttd.docx", { cache: "no-store" });
  if (!res.ok) throw new Error("Template Surat Pernyataan Beda TTD tidak ditemukan.");
  const zip = await JSZip.loadAsync(await res.arrayBuffer());
  const f = {
    NAMA: d.nama,
    TTL: d.ttl,
    KTP: d.ktp,
    ALAMAT: d.alamat,
    JENIS: d.jenis || "....",
    NOMOR_PK: d.nomor_pk || "................",
    TANGGAL_PK: tanggalPanjang(d.tanggal_pk) || "................",
  };
  let xml = await zip.file("word/document.xml").async("string");
  xml = xml.replace(/\{\{([A-Z_]+)\}\}/g, (m, k) => (k in f ? xmlEscape(f[k]) : m));
  zip.file("word/document.xml", xml);
  return zip.generateAsync({
    type: "blob",
    mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    compression: "DEFLATE",
  });
}

export function namaFile(d, ext) {
  const nama = String(d.nama || "Debitur").replace(/[^\p{L}\p{N} ._-]+/gu, " ").replace(/\s+/g, " ").trim();
  return `Surat Pernyataan Beda TTD ${nama}.${ext}`;
}
