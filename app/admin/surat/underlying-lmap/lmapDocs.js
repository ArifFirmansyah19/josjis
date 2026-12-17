// Surat Underlying LMAP (Permohonan Posting Pembayaran Angsuran)

export const PREFIX_NOMOR = "CSB.R02.JBI.JKK";
export const PERIHAL = "Permohonan Posting Pembayaran Angsuran";
export const ALAMAT_KCP = [
  "PT. Bank Mandiri (Persero) Tbk",
  "KCP Jambi Kuamang Kuning",
  "Jl. Batang Hari Kuamang Kuning I SP.A",
  "Desa Purwosari – Pelepat Ilir",
  "Telp. (0747) 7326157",
  "Fax.  (0747) 7326156",
  "Kab Bungo",
];
export const KEPADA = [
  "Kepada Yth",
  "PT BANK MANDIRI (PERSERO) Tbk",
  "Cluster Jambi Bungo",
  "Jl. Lintas Sumatera KM. 01 No 64-66",
  "Muara Bungo",
];
export const PEMBUKA =
  "Menunjuk perihal tersebut di atas, dengan ini kami mohon untuk posting pembayaran angsuran, adapun data debitur tersebut dengan rincian sebagai berikut :";
export const PENUTUP = "Demikian kami sampaikan, atas bantuan dan kerjasamanya kami ucapkan terima kasih.";

const BULAN = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

// 1.427.560,89 atau 1.427.560 -> 1.428.000 (selalu dinaikkan ke ribuan)
export function bulatkanNaik(n) {
  const x = Number(n);
  if (!Number.isFinite(x) || x <= 0) return 0;
  return Math.ceil(Math.round(x * 100) / 100 / 1000) * 1000;
}

// angka dari ketikan Indonesia: "1.427.560,89" -> 1427560.89
export function bacaAngka(text) {
  const s = String(text ?? "").trim();
  if (!s) return 0;
  if (/^\d+(\.\d+)?$/.test(s) && !/\.\d{3}$/.test(s)) return Number(s);
  return Number(s.replace(/\./g, "").replace(",", ".").replace(/[^\d.]/g, "")) || 0;
}

// format nominal seperti contoh surat: 1,257,000
export const nominalSurat = (n) => new Intl.NumberFormat("en-US").format(Math.round(Number(n) || 0));
export const rupiahId = (n) => new Intl.NumberFormat("id-ID").format(Math.round(Number(n) || 0));

export function tanggalPanjang(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
  return m ? `${Number(m[3])} ${BULAN[Number(m[2]) - 1]} ${m[1]}` : "";
}

export function nomorSurat(draft) {
  const tahun = draft.tahun || String(draft.tanggal || "").slice(0, 4) || new Date().getFullYear();
  return `${PREFIX_NOMOR}/${draft.nomor_urut ? draft.nomor_urut : "      "}/${tahun}`;
}

export const itemDipakai = (draft) => (draft.items || []).filter((x) => x.dipilih !== false);

/* ---------------- PDF ---------------- */

let fontCache = null;

async function muatFont() {
  if (fontCache) return fontCache;
  const ambil = async (url) => {
    const res = await fetch(url);
    if (!res.ok) return null;
    const buf = new Uint8Array(await res.arrayBuffer());
    let bin = "";
    for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
    return btoa(bin);
  };
  const [reg, bold] = await Promise.all([ambil("/fonts/Carlito-Regular.ttf"), ambil("/fonts/Carlito-Bold.ttf")]);
  fontCache = { reg, bold };
  return fontCache;
}

async function muatLogo() {
  try {
    const res = await fetch("/images/mandiri-logo.png");
    if (!res.ok) return null;
    const blob = await res.blob();
    const url = await new Promise((resolve) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.readAsDataURL(blob);
    });
    const ukuran = await new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
      img.onerror = () => resolve({ w: 4, h: 1 });
      img.src = url;
    });
    return { url, ...ukuran };
  } catch {
    return null;
  }
}

export async function buatPdfLmap(draft) {
  const [{ jsPDF }, autoTableMod, font, logo] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
    muatFont(),
    muatLogo(),
  ]);
  const autoTable = autoTableMod.default || autoTableMod.autoTable;
  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });

  let sans = "helvetica";
  if (font.reg && font.bold) {
    doc.addFileToVFS("Carlito-Regular.ttf", font.reg);
    doc.addFont("Carlito-Regular.ttf", "Carlito", "normal");
    doc.addFileToVFS("Carlito-Bold.ttf", font.bold);
    doc.addFont("Carlito-Bold.ttf", "Carlito", "bold");
    sans = "Carlito";
  }

  const L = 30;
  const items = itemDipakai(draft);

  // kop kanan
  if (logo) {
    const w = 44;
    doc.addImage(logo.url, "PNG", 140, 14, w, (w * logo.h) / logo.w);
  }
  doc.setFont("times", "bold");
  doc.setFontSize(8.5);
  ALAMAT_KCP.forEach((t, i) => doc.text(t, 140, 33 + i * 3.6));

  // nomor, tanggal, lampiran
  doc.setFont("times", "normal");
  doc.setFontSize(11.5);
  [
    ["Nomor", nomorSurat(draft)],
    ["Tanggal", tanggalPanjang(draft.tanggal)],
    ["Lampiran", "-"],
  ].forEach(([k, v], i) => {
    doc.text(k, L, 24 + i * 5.6);
    doc.text(`: ${v}`, L + 24, 24 + i * 5.6);
  });

  // tujuan
  doc.setFont("times", "bold");
  KEPADA.forEach((t, i) => doc.text(t, L, 44 + i * 5.6));

  // perihal
  doc.text("Perihal", L, 79);
  doc.text(`: ${PERIHAL}`, L + 24, 79);

  doc.setFont("times", "normal");
  const pembuka = doc.splitTextToSize(PEMBUKA, 210 - L - 18);
  doc.text(pembuka, L, 89, { lineHeightFactor: 1.35 });
  const startY = 89 + pembuka.length * 5.6;

  autoTable(doc, {
    startY,
    margin: { left: 18, right: 18 },
    head: [["No.", "CIF", "Re. Pinjaman", "Nama", "Rek. Tabungan", "Nominal", "Keterangan"]],
    body: items.map((x, i) => [
      String(i + 1),
      x.cif || "",
      x.rekening || "",
      String(x.nama || "").toUpperCase(),
      x.rek_tabungan || "",
      nominalSurat(x.nominal),
      x.keterangan || "Angsuran",
    ]),
    theme: "grid",
    styles: {
      font: sans,
      fontSize: 10.5,
      textColor: 0,
      lineColor: 0,
      lineWidth: 0.2,
      cellPadding: { top: 0.9, bottom: 0.9, left: 1.2, right: 1.2 },
      valign: "middle",
    },
    headStyles: { fillColor: 255, textColor: 0, fontStyle: "normal", halign: "center" },
    columnStyles: {
      0: { halign: "center", cellWidth: 10 },
      1: { halign: "right", cellWidth: 25 },
      2: { halign: "center", cellWidth: 27 },
      3: { halign: "left" },
      4: { halign: "center", cellWidth: 27 },
      5: { halign: "right", cellWidth: 20 },
      6: { halign: "left", cellWidth: 22 },
    },
  });

  let y = (doc.lastAutoTable?.finalY || startY) + 9;
  if (y > 230) {
    doc.addPage();
    y = 25;
  }
  doc.setFont("times", "normal");
  doc.setFontSize(11.5);
  doc.text(doc.splitTextToSize(PENUTUP, 210 - L - 18), L, y);
  y += 12;
  doc.setFont("times", "bold");
  ["Mengetahui,", "PT Bank Mandiri (Persero) Tbk", "KCP Kuamang Kuning"].forEach((t, i) => doc.text(t, L, y + i * 5.6));
  y += 5.6 * 2 + 24;
  const nama = draft.ttd_nama || "";
  doc.text(nama, L, y);
  doc.setLineWidth(0.3);
  doc.line(L, y + 0.8, L + doc.getTextWidth(nama), y + 0.8);
  doc.text(draft.ttd_jabatan || "", L, y + 5.6);

  return doc.output("blob");
}

export function namaFilePdf(draft, kodeUnit) {
  const nomor = draft.nomor_urut ? ` ${draft.nomor_urut}-${draft.tahun}` : " draft";
  return `Underlying LMAP ${kodeUnit || ""}${nomor}.pdf`.replace(/\s+/g, " ");
}
