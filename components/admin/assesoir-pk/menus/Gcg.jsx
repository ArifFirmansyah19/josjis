"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  FileDown,
  Building2,
  Database,
  PencilLine,
  FolderOpen,
  ChevronRight,
} from "lucide-react";
import { jsPDF } from "jspdf";

import { useUnit } from "@/components/UnitContext";
import { supabase } from "@/lib/supabase";
import { UNIT_UUID } from "@/app/admin/pk/constants/pkConstants";

import PkPickerModal, { PK_KOLOM_PICKER } from "./PkPickerModal";
import { premiKalkulator } from "@/app/admin/pk/components/premiKalkulator";

// keterangan asuransi jiwa di surat
const LABEL_ASURANSI = { MAGI: "AII MAGI", AFMS: "AMFS" };
const PILIHAN_ASURANSI = ["", "AII MAGI", "AMFS"];

// @@LOGIKA-MULAI
/* ------------------------------------------------------------
 * GCG (Good Corporate Governance) — mengikuti template "GCG PK 2 rangkap".
 * A4, margin atas/bawah 14,2 pt, kiri 50,4 pt, kanan 43,2 pt, huruf 10 pt.
 *
 * Tata letak dihitung SEKALI (layoutGcg) lalu dipakai oleh PDF dan oleh
 * pratinjau layar, sehingga keduanya selalu sama (termasuk pemenggalan baris).
 * ------------------------------------------------------------ */
const TITIK = ".".repeat(24);

const todayLocal = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
};

function titleCase(value) {
  return String(value || "")
    .toLocaleLowerCase("id-ID")
    .replace(
      /(^|[\s'-])([a-zà-ÿ])/g,
      (match, prefix, letter) => prefix + letter.toLocaleUpperCase("id-ID"),
    );
}

function formatTanggal(value) {
  if (!value) return "";

  return new Date(`${value}T00:00:00`).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function tambahHari(value, hari) {
  if (!value) return "";

  const d = new Date(`${value}T00:00:00`);

  if (Number.isNaN(d.getTime())) return "";

  d.setDate(d.getDate() + hari);

  return new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
}

// "5.600.230,75" / "5600230.75" -> 5600230.75
function parseAngka(value) {
  const text = String(value ?? "").trim();

  if (!text) return 0;

  const bersih = text.includes(",")
    ? text.replace(/\./g, "").replace(",", ".")
    : text;

  return Number(bersih.replace(/[^0-9.]/g, "")) || 0;
}

function formatRupiah(value) {
  const angka = Number(value) || 0;

  return `Rp ${angka.toLocaleString("id-ID", { maximumFractionDigits: 2 })}`;
}

const FORM_KOSONG = {
  unitCode: "JKK1",
  penyeliaNama: "",
  penyeliaJabatan: "",
  penyeliaHp: "",

  namaDebitur: "",
  namaPasangan: "",
  hpDebitur: "",
  jenisKredit: "KUR",
  tanggalPk: todayLocal(),
  batasPencairan: tambahHari(todayLocal(), 1),
  tanggalSerah: todayLocal(),
  rekeningTabungan: "",
  namaCsr: "",

  limit: "",
  biayaAdmin: "",
  biayaProvisi: "",
  asuransi: "",
  asuransiJenis: "",
  angsuran: "",
  blokirKali: "0",
};

function formDariPk(pk) {
  const tanggal = pk.tanggal_pk || todayLocal();
  const angka = (v) =>
    v === null || v === undefined || v === ""
      ? ""
      : String(Number(v)).replace(".", ",");

  return {
    ...FORM_KOSONG,
    tanggalPk: tanggal,
    batasPencairan: tambahHari(tanggal, 1),
    tanggalSerah: tanggal,
    namaDebitur: titleCase(pk.nama_debitur),
    namaPasangan: titleCase(pk.nama_pasangan),
    hpDebitur: String(pk.nomor_handphone || "").trim(),
    jenisKredit: String(pk.jenis_pengajuan_kredit || "KUR").toUpperCase(),
    rekeningTabungan: String(pk.rekening_tabungan || "").trim(),
    limit: angka(Math.round(Number(pk.limit_kredit) || 0)).replace(/^0$/, ""),
    biayaAdmin: angka(pk.biaya_admin).replace(/^0$/, ""),
    biayaProvisi: angka(pk.biaya_provisi_rupiah).replace(/^0$/, ""),
    angsuran: angka(pk.angsuran_kredit).replace(/^0$/, ""),
    blokirKali: String(pk.blokir_angsuran_kali || 0),
  };
}

function siapkanData(form) {
  const kali = Number(form.blokirKali) || 0;
  const angsuran = parseAngka(form.angsuran);
  const limit = parseAngka(form.limit);
  const nominalBlokir = kali * angsuran;

  const rp = (v) => (parseAngka(v) > 0 ? formatRupiah(parseAngka(v)) : "-");

  return {
    unitCode: form.unitCode,
    penyeliaNama: titleCase(form.penyeliaNama).trim(),
    penyeliaJabatan: String(form.penyeliaJabatan || "").trim(),
    penyeliaHp: String(form.penyeliaHp || "").trim(),

    namaDebitur: titleCase(form.namaDebitur).trim(),
    namaPasangan: titleCase(form.namaPasangan).trim(),
    hpDebitur: String(form.hpDebitur || "").trim(),
    jenisKredit: String(form.jenisKredit || "").toUpperCase(),
    tanggalPk: formatTanggal(form.tanggalPk),
    batasPencairan: formatTanggal(form.batasPencairan),
    tanggalSerah: formatTanggal(form.tanggalSerah),
    rekeningTabungan: String(form.rekeningTabungan || "").trim(),
    namaCsr: titleCase(form.namaCsr).trim(),

    limit: limit > 0 ? formatRupiah(limit) : "-",
    biayaAdmin: rp(form.biayaAdmin),
    biayaProvisi: rp(form.biayaProvisi),
    // contoh: Rp 924.824 (AII MAGI)
    asuransi:
      parseAngka(form.asuransi) > 0
        ? `${formatRupiah(parseAngka(form.asuransi))}${form.asuransiJenis ? ` (${form.asuransiJenis})` : ""}`
        : "-",
    pemblokiran:
      kali > 0 && angsuran > 0
        ? `${formatRupiah(nominalBlokir)} (${kali}x angsuran)`
        : "-",
    // Total pencairan mengikuti limit kredit.
    total: limit > 0 ? formatRupiah(limit) : "-",
  };
}

const KERTAS = { W: 595.3, H: 841.9 };
const MARGIN = { kiri: 50.4, kanan: 552.1, atas: 14.2, bawah: 827.7 };
const X_LABEL = 86.5;
const X_TITIK_DUA = 190;
const X_NILAI = 198;
const X_KOLOM_KANAN = 302;
const BARIS_BASE = 10.6; // jarak baris-atas ke garis dasar huruf

// Satu tata letak untuk PDF dan pratinjau.
// f = faktor pemadatan jarak (1 = sesuai template).
function layoutGcg(d, doc, f = 1) {
  const STEP = 13.06 * f;
  const STEP_C = 12.1 * f;
  const AFTER = 8 * f;
  const pages = [[]];
  let y = MARGIN.atas;

  const items = () => pages[pages.length - 1];
  const gaya = (b) => {
    doc.setFont("helvetica", b ? "bold" : "normal");
    doc.setFontSize(10);
  };
  const lebarKata = (t, b) => {
    gaya(b);
    return doc.getTextWidth(t);
  };
  const lebarSpasi = () => {
    gaya(false);
    return doc.getTextWidth(" ");
  };
  const perlu = (tinggi) => {
    if (y + tinggi > MARGIN.bawah) {
      pages.push([]);
      y = MARGIN.atas;
    }
  };

  const token = (segs) => {
    const out = [];

    segs.forEach((s) =>
      String(s.t)
        .split(/\s+/)
        .filter(Boolean)
        .forEach((w) => out.push({ t: w, b: Boolean(s.b) })),
    );

    return out;
  };

  const bungkus = (toks, lebar) => {
    const sp = lebarSpasi();
    const lines = [];
    let cur = [];
    let w = 0;

    toks.forEach((tk) => {
      const tw = lebarKata(tk.t, tk.b);

      if (cur.length && w + sp + tw > lebar + 0.5) {
        lines.push({ toks: cur, w });
        cur = [tk];
        w = tw;
      } else {
        w += (cur.length ? sp : 0) + tw;
        cur.push(tk);
      }
    });

    if (cur.length) lines.push({ toks: cur, w });

    return lines;
  };

  const teks = (t, x, opsi = {}) => {
    items().push({ kind: "text", t, x, y, b: Boolean(opsi.b) });
  };

  // Paragraf (rata kiri-kanan secara bawaan).
  const para = (segs, o = {}) => {
    const {
      x = MARGIN.kiri,
      step = STEP,
      after = AFTER,
      justify = true,
      nomor = null,
      nomorX = 0,
    } = o;

    const lines = bungkus(token(segs), MARGIN.kanan - x);

    perlu(step * Math.min(lines.length, 2));

    lines.forEach((ln, i) => {
      perlu(step);

      if (i === 0 && nomor) teks(nomor, nomorX);

      items().push({
        kind: "line",
        toks: ln.toks,
        x,
        y,
        width: MARGIN.kanan - x,
        justify: justify && i < lines.length - 1,
      });

      y += step;
    });

    y += after;
  };

  const baris = (label, nilai) => {
    const lines = bungkus(token([{ t: nilai }]), MARGIN.kanan - X_NILAI);

    perlu(STEP);
    teks(label, X_LABEL);
    teks(":", X_TITIK_DUA);

    lines.forEach((ln) => {
      perlu(STEP);
      items().push({
        kind: "line",
        toks: ln.toks,
        x: X_NILAI,
        y,
        width: MARGIN.kanan - X_NILAI,
        justify: false,
      });
      y += STEP;
    });
  };

  const titik = (lebar) => {
    gaya(false);

    return ".".repeat(Math.floor(lebar / doc.getTextWidth(".")));
  };

  const kosong = (t) => t || TITIK;

  // ---------- ISI SURAT ----------
  para([{ t: "Kepada yth,", b: true }]);
  para([{ t: "Nasabah Kredit" }]);
  para([{ t: "PT. BANK MANDIRI (PERSERO) Tbk" }], { step: STEP_C, after: 0 });
  para([{ t: "KCP KUAMANG KUNING" }]);
  para([{ t: "Perihal: Good Corporate Governance Bank Mandiri", b: true }]);

  para([
    {
      t: "Kami mengucapkan terimakasih atas kesediaan bapak/ibu menjadi nasabah kredit Bank Mandiri, Kami mengharapkan hubungan kemitraan yang telah terjalin dapat berlangsung dalam jangka panjang dan memberikan manfaat bagi kedua belah pihak. Dalam kesempatan ini kami sampaikan kembali bahwa dalam proses pemberian kredit Mikro di Bank Mandiri, tidak ada pungutan atau biaya apapun, baik sebelum maupun setelah pencairan kredit. Diluar biaya yang telah kami informasikan dalam Perjanjian Kredit (PK). Setiap biaya yang kami bebankan atau tagihkan kepada bapak/ibu adalah sah/resmi apabila ada pemberitahuan tertulis atau bukti tanda terima lainnya.",
    },
  ]);

  para([
    {
      t: "Sejalan dengan hal tersebut kami informasikan ketentuan Bank Mandiri sebagai berikut :",
    },
  ]);

  const butir = (nomor, segs, after = 0) =>
    para(segs, { x: X_LABEL, nomor, nomorX: 68.4, after });

  butir("1.", [
    {
      t: `Pencairan akan dilaksanakan pada ${kosong(d.tanggalPk)} atau selambat2nya tgl ${kosong(d.batasPencairan)} pada rek sdr. No ${kosong(d.rekeningTabungan)} Jika pada tgl tsb belum ada pencairan agar dapat menghubungi pihak Bank di No. ${kosong(d.penyeliaHp)} an. ${kosong(d.penyeliaNama)}`,
    },
  ]);

  butir("2.", [{ t: "Berikut disampaikan biaya-biaya dan pencairan sbb:" }]);
  baris("Limit", d.limit);
  baris("Biaya administrasi", d.biayaAdmin);
  baris("Biaya provisi", d.biayaProvisi);
  baris("Asuransi", d.asuransi);
  baris("Pemblokiran", d.pemblokiran);
  baris("Total pencairan", d.total);

  butir("3.", [
    {
      t: "Proses pembayaran Angsuran agar tidak dititipkan pada sales/pihak bank lainnya, baik tunai maupun via transfer namun dapat dilakukan pembayaran melalui counter teller dan agen ditunjuk bank.",
    },
  ]);

  butir("4.", [
    {
      t: `Buku tabungan dan Kartu ATM serta PIN telah diserahkan oleh CSR an ${kosong(d.namaCsr)} pada tanggal ${kosong(d.tanggalSerah)}, Bank tidak bertanggung jawab apa bila atas pencairan digunakan oleh Pihak Ketiga lainnya yang bukan debitur sebenarnya.`,
    },
  ]);

  butir("5.", [
    {
      t: "Memastikan agar penggunaan Livin telah sesuai dibuat oleh debitur langsung pada No HP terdaftar pada Bank tanpa perantara oleh pihak bank dengan tidak menyerahkan OTP kepada Pihak manapun juga.",
    },
  ]);

  butir("6.", [
    {
      t: `Penggunaan kredit ${d.jenisKredit || "KUR/KUM"} sesuai tujuan kredit yg terdata pada Perjanjian Kredit (Investasi/Modal Kerja) bukan untuk tujuan konsumtif lainnya.`,
    },
  ]);

  butir("7.", [
    { t: "Bapak/Ibu " },
    { t: "DILARANG", b: true },
    {
      t: " memberikan apapun kepada pegawai atau keluarga pegawai Bank Mandiri",
    },
  ]);

  butir(
    "8.",
    [
      { t: "Bapak/Ibu " },
      { t: "DILARANG", b: true },
      {
        t: " melakukan pinjam meminjam uang atau asset apapun atau memiliki keterkaitan bisnis apapun dengan pegawai atau keluarga pegawai Bank Mandiri serta ",
      },
      { t: "DILARANG", b: true },
      {
        t: " melakukan transaksi antar rekening dengan pegawai atau keluarga pegawai Bank Mandiri.",
      },
    ],
    AFTER,
  );

  para([
    {
      t: "Apa bila ada pihak atau orang yang mengatasnamakan pegawai Bank Mandiri, meminta imbalan atau memungut biaya dalam proses permohonan kredit, baik sebelum maupun setelah pencairan kredit, kami harapkan Bapak/Ibu dapat menyampaikan kepada kami baik secara tertulis, melalui WA/SMS maupun lisan ditujukan kepada :",
    },
  ]);

  // Alamat pengaduan (dua kolom)
  perlu(STEP_C * 5 + AFTER);
  const kiri = [
    "Micro Banking Region II Sumatera 2",
    "PT Bank Mandiri (Persero) Tbk.",
    "Jl. Kapten A. Rivai No. 1008",
    "Palembang 30135",
    "No tlp : (0741) 6053100",
  ];
  const kanan = ["atau WA/SMS ditujukan ke", "081376509049", titik(150)];

  kiri.forEach((t, i) => {
    items().push({ kind: "text", t, x: MARGIN.kiri, y: y + i * STEP_C, b: true });
  });
  kanan.forEach((t, i) => {
    items().push({
      kind: "text",
      t,
      x: X_KOLOM_KANAN,
      y: y + i * STEP_C,
      b: true,
    });
  });
  y += STEP_C * 5 + STEP_C;

  para([
    {
      t: "Demikian kami sampaikan, atas perhatian dan kerjasama Bapak/Ibu kami ucapkan terimakasih.",
    },
  ]);

  // Blok tanda tangan (dijaga utuh dalam satu halaman)
  const lebarDebitur = d.namaPasangan ? 122 : 240;
  const namaDeb = bungkus(token([{ t: d.namaDebitur || "Debitur" }]), lebarDebitur);
  const namaPas = d.namaPasangan
    ? bungkus(token([{ t: d.namaPasangan }]), 122)
    : [];
  const namaPej = bungkus(token([{ t: d.penyeliaNama || "Penyelia" }]), 230);
  const barisNama = Math.max(namaDeb.length, namaPas.length, namaPej.length);

  perlu(STEP_C * 2 + 49.8 * f + STEP_C * (barisNama + 1) + 4);

  const tulisBaris = (t, x, yy, b = false) =>
    items().push({ kind: "text", t, x, y: yy, b });

  tulisBaris("PT. Bank Mandiri (Persero) Tbk", MARGIN.kiri, y);
  tulisBaris("Telah diterima Perjanjian Kredit (PK)", X_KOLOM_KANAN, y);
  tulisBaris("KCP Kuamang Kuning", MARGIN.kiri, y + STEP_C);
  tulisBaris("berikut asesoris Perjanjian Kreditnya", X_KOLOM_KANAN, y + STEP_C);

  const yTitik = y + STEP_C + 49.8 * f;

  tulisBaris(titik(190), MARGIN.kiri, yTitik);
  tulisBaris(titik(200), X_KOLOM_KANAN, yTitik);

  const yNama = yTitik + STEP_C;

  namaPej.forEach((ln, i) =>
    tulisBaris(ln.toks.map((tk) => tk.t).join(" "), MARGIN.kiri, yNama + i * STEP_C),
  );
  namaDeb.forEach((ln, i) =>
    tulisBaris(
      ln.toks.map((tk) => tk.t).join(" "),
      X_KOLOM_KANAN,
      yNama + i * STEP_C,
    ),
  );
  namaPas.forEach((ln, i) =>
    tulisBaris(ln.toks.map((tk) => tk.t).join(" "), 430, yNama + i * STEP_C),
  );

  const yJabatan = yNama + barisNama * STEP_C;

  tulisBaris(
    d.penyeliaJabatan || "MBM/Penyelia Unit",
    MARGIN.kiri,
    yJabatan,
  );
  tulisBaris(
    `No. Handphone : ${d.hpDebitur || TITIK}`,
    X_KOLOM_KANAN,
    yJabatan,
  );

  y = yJabatan + STEP_C;

  return { pages, bawah: y };
}

// Cari pemadatan terkecil yang membuat surat muat satu halaman (seperti template).
let gcgPengukur = null;

function susunGcg(d) {
  if (!gcgPengukur) {
    gcgPengukur = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
  }

  for (let f = 1; f >= 0.6; f -= 0.02) {
    const hasil = layoutGcg(d, gcgPengukur, f);

    if (hasil.pages.length === 1) return { ...hasil, f };
  }

  return { ...layoutGcg(d, gcgPengukur, 1), f: 1 };
}

function namaBerkas(d) {
  const nama =
    d.namaDebitur
      .replace(/[\\/:*?"<>|]+/g, " ")
      .replace(/\s+/g, " ")
      .trim() || "Debitur";

  return `GCG (${nama}).pdf`;
}

function createPdf(form) {
  const d = siapkanData(form);
  const doc = new jsPDF({
    orientation: "portrait",
    unit: "pt",
    format: "a4",
    compress: true,
  });
  const { pages } = susunGcg(d);

  pages.forEach((page, index) => {
    if (index > 0) doc.addPage("a4", "portrait");

    page.forEach((item) => {
      doc.setTextColor(0, 0, 0);
      doc.setFontSize(10);

      if (item.kind === "text") {
        doc.setFont("helvetica", item.b ? "bold" : "normal");
        doc.text(item.t, item.x, item.y + BARIS_BASE);
        return;
      }

      // Baris paragraf: kata per kata (rata kiri-kanan bila diminta).
      const sp = (() => {
        doc.setFont("helvetica", "normal");
        return doc.getTextWidth(" ");
      })();
      const lebar = item.toks.map((tk) => {
        doc.setFont("helvetica", tk.b ? "bold" : "normal");
        return doc.getTextWidth(tk.t);
      });
      const jumlah = lebar.reduce((a, b) => a + b, 0);
      const gap =
        item.justify && item.toks.length > 1
          ? Math.max((item.width - jumlah) / (item.toks.length - 1), 1.2)
          : sp;

      let cx = item.x;

      item.toks.forEach((tk, i) => {
        doc.setFont("helvetica", tk.b ? "bold" : "normal");
        doc.text(tk.t, cx, item.y + BARIS_BASE);
        cx += lebar[i] + gap;
      });
    });
  });

  return { doc, filename: namaBerkas(d) };
}
// @@LOGIKA-SELESAI

/* ------------------------------------------------------------
 * PRATINJAU — halaman digambar dari tata letak yang sama dengan PDF.
 * 1em = 10 pt; lebar kertas 595,3 pt = 100cqw.
 * ------------------------------------------------------------ */
const ptEm = (pt) => `${(pt / 10).toFixed(3)}em`;

function PreviewGcg({ data }) {
  // "fit"  : lebar kertas mengikuti layar (tidak terpotong)
  // "asli" : ukuran kertas A4 sebenarnya, digeser ke samping
  const [mode, setMode] = useState("fit");
  const { pages } = useMemo(() => susunGcg(data), [data]);

  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-3 px-1">
        <h3 className="font-semibold text-zinc-900">Pratinjau surat</h3>
        <span className="text-xs text-zinc-500">
          {pages.length} halaman · berubah saat data diisi
        </span>
      </div>

      <div className="flex items-center justify-between gap-3 px-1 sm:hidden">
        <div className="inline-flex rounded-lg border border-zinc-200 bg-white p-0.5 text-xs font-medium">
          {[
            ["fit", "Sesuai layar"],
            ["asli", "Ukuran asli"],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setMode(key)}
              aria-pressed={mode === key}
              className={`rounded-md px-3 py-1.5 transition ${
                mode === key
                  ? "bg-zinc-900 text-white"
                  : "text-zinc-600 hover:bg-zinc-100"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {mode === "asli" && (
          <span className="text-xs text-zinc-500">Geser ke samping</span>
        )}
      </div>

      <div className="overflow-auto rounded-2xl border border-zinc-200 bg-zinc-100 p-3 sm:p-4 xl:max-h-[calc(100vh-9rem)]">
        {pages.map((page, index) => (
          <div key={index}>
            {pages.length > 1 && (
              <div className="my-3 flex items-center gap-3 text-xs font-medium text-zinc-500 first:mt-0">
                <span className="h-px flex-1 bg-zinc-300" />
                Halaman {index + 1} dari {pages.length}
                <span className="h-px flex-1 bg-zinc-300" />
              </div>
            )}

            <div
              className={`relative mx-auto w-full overflow-hidden bg-white shadow-md ${
                mode === "asli" ? "max-sm:min-w-[794px]" : ""
              }`}
              style={{
                containerType: "inline-size",
                aspectRatio: `${KERTAS.W} / ${KERTAS.H}`,
              }}
            >
              <div
                style={{
                  position: "absolute",
                  inset: 0,
                  fontFamily: 'Arial, Helvetica, "Liberation Sans", sans-serif',
                  fontSize: `${(10 / KERTAS.W) * 100}cqw`,
                  color: "#000",
                }}
              >
                {page.map((item, i) => {
                  const posisi = {
                    position: "absolute",
                    left: ptEm(item.x),
                    top: ptEm(item.y + BARIS_BASE - 8.47),
                    lineHeight: 1,
                    whiteSpace: "nowrap",
                  };

                  if (item.kind === "text") {
                    return (
                      <div
                        key={i}
                        style={{
                          ...posisi,
                          fontWeight: item.b ? 700 : 400,
                        }}
                      >
                        {item.t}
                      </div>
                    );
                  }

                  return (
                    <div
                      key={i}
                      style={{
                        ...posisi,
                        width: ptEm(item.width),
                        textAlign: item.justify ? "justify" : "left",
                        textAlignLast: item.justify ? "justify" : "left",
                      }}
                    >
                      {item.toks.map((tk, k) => (
                        <span key={k}>
                          {k > 0 ? " " : ""}
                          <span style={{ fontWeight: tk.b ? 700 : 400 }}>
                            {tk.t}
                          </span>
                        </span>
                      ))}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  type = "text",
  placeholder = "",
  numeric = false,
  uang = false,
  readOnly = false,
  hint = "",
  className = "",
}) {
  const kelas =
    "min-h-12 w-full rounded-xl border border-zinc-200 px-4 py-3 text-[15px] text-zinc-900 outline-none transition placeholder:text-zinc-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10";

  // Tampilan uang: 210000000 -> 210.000.000 (nilai disimpan tanpa titik).
  const tampil =
    uang && value && !String(value).includes(",")
      ? Number(String(value).replace(/\D/g, "")).toLocaleString("id-ID")
      : (value ?? "");

  return (
    <label className={`block min-w-0 ${className}`}>
      <span className="mb-2 block text-sm font-medium text-zinc-700">
        {label}
      </span>

      <input
        type={type}
        inputMode={numeric || uang ? "decimal" : undefined}
        value={tampil}
        readOnly={readOnly}
        onChange={(e) => {
          const next = e.target.value;

          if (numeric) onChange(next.replace(/[^0-9]/g, ""));
          else if (uang) onChange(next.replace(/[^0-9,]/g, ""));
          else onChange(next);
        }}
        placeholder={placeholder}
        className={`${kelas} ${readOnly ? "cursor-default bg-zinc-50 text-zinc-600" : "bg-white"}`}
      />

      {hint && <span className="mt-1.5 block text-xs text-zinc-500">{hint}</span>}
    </label>
  );
}

function Section({ title, note, children }) {
  return (
    <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="mb-5 border-b border-zinc-100 pb-3">
        <h3 className="font-semibold text-zinc-900">{title}</h3>
        {note && <p className="mt-1 text-sm text-zinc-500">{note}</p>}
      </div>

      <div className="grid grid-cols-1 gap-x-5 gap-y-4 sm:grid-cols-2">
        {children}
      </div>
    </section>
  );
}

const GCG_KOLOM = `${PK_KOLOM_PICKER}, rekening_tabungan, limit_kredit, angsuran_kredit, biaya_admin, biaya_provisi_rupiah, blokir_angsuran_kali, nomor_handphone, nama_pasangan`;

// mksId: diisi hanya untuk akun MKS agar hanya debitur miliknya yang muncul.
export default function Gcg({ onBack, mksId = null }) {
  const { activeUnit, terkunci } = useUnit();

  const [metode, setMetode] = useState("manual");
  const [form, setForm] = useState(() => ({
    ...FORM_KOSONG,
    unitCode: activeUnit?.value || "JKK1",
    tanggalPk: todayLocal(),
    batasPencairan: tambahHari(todayLocal(), 1),
    tanggalSerah: todayLocal(),
  }));
  const [selectedPk, setSelectedPk] = useState(null);
  const [showPicker, setShowPicker] = useState(false);
  const [memuatPejabat, setMemuatPejabat] = useState(false);
  const [makingPdf, setMakingPdf] = useState(false);

  const activeUnitUuid = UNIT_UUID[activeUnit?.value];
  const data = useMemo(() => siapkanData(form), [form]);

  const setValue = (key, value) => {
    setForm((old) => {
      const next = { ...old, [key]: value };

      // Tanggal PK berubah: batas pencairan (+1 hari) dan tanggal serah buku
      // ikut berubah selama belum diubah manual.
      if (key === "tanggalPk") {
        if (!old.batasPencairan || old.batasPencairan === tambahHari(old.tanggalPk, 1))
          next.batasPencairan = tambahHari(value, 1);
        if (!old.tanggalSerah || old.tanggalSerah === old.tanggalPk)
          next.tanggalSerah = value;
      }

      return next;
    });
  };

  // Nama, jabatan, dan nomor HP penyelia/MBM mengikuti unit yang dipilih.
  useEffect(() => {
    let alive = true;

    async function muat() {
      const unitId = UNIT_UUID[form.unitCode];

      if (!unitId) return;

      setMemuatPejabat(true);

      const { data: rows, error } = await supabase
        .from("pegawai")
        .select("nama, jabatan, no_hp")
        .eq("unit_id", unitId)
        .eq("jenis_pegawai", "PENGAWAS")
        .eq("aktif", true)
        .order("nama")
        .limit(1);

      if (!alive) return;

      if (error) console.error("Gagal memuat penyelia unit:", error);

      const p = rows?.[0];

      setForm((old) => ({
        ...old,
        penyeliaNama: p?.nama ? titleCase(p.nama) : "",
        penyeliaJabatan: p?.jabatan || "",
        penyeliaHp: p?.no_hp || "",
      }));
      setMemuatPejabat(false);
    }

    muat();

    return () => {
      alive = false;
    };
  }, [form.unitCode]);

  function choosePk(pk) {
    const kodeUnit =
      Object.entries(UNIT_UUID).find(([, uuid]) => uuid === pk.unit_id)?.[0] ||
      "";

    setSelectedPk(pk);
    setForm((old) => ({
      ...formDariPk(pk),
      unitCode: kodeUnit || old.unitCode,
      penyeliaNama: old.penyeliaNama,
      penyeliaJabatan: old.penyeliaJabatan,
      penyeliaHp: old.penyeliaHp,
      namaCsr: old.namaCsr,
    }));
    setMetode("database");
    setShowPicker(false);
    isiAsuransiDariPk(pk.id);
  }

  // asuransi = nilai premi berdasarkan kalkulator (Database PK > Asuransi jiwa)
  async function isiAsuransiDariPk(pkId) {
    const { data, error } = await supabase
      .from("pk")
      .select(
        "id, tanggal_lahir, tanggal_pk, jangka_waktu, limit_kredit, pk_asuransi(jenis_asuransi, premi_kalkulator, jenis_kredit_kalkulator)",
      )
      .eq("id", pkId)
      .maybeSingle();
    if (error || !data) return;
    const jiwa = (data.pk_asuransi || []).find((r) => r.jenis_asuransi === "MAGI" || r.jenis_asuransi === "AFMS");
    if (!jiwa) return;
    let premi = jiwa.premi_kalkulator === null || jiwa.premi_kalkulator === undefined ? null : Number(jiwa.premi_kalkulator);
    if (premi === null) premi = premiKalkulator(data, jiwa.jenis_asuransi, jiwa.jenis_kredit_kalkulator).premi;
    setForm((old) => ({
      ...old,
      asuransi: premi ? String(Math.round(premi)) : old.asuransi,
      asuransiJenis: LABEL_ASURANSI[jiwa.jenis_asuransi] || old.asuransiJenis,
    }));
  }

  function handleDownload(event) {
    event.preventDefault();
    setMakingPdf(true);

    try {
      const { doc, filename } = createPdf(form);
      doc.save(filename);
    } catch (err) {
      console.error("Gagal membuat PDF:", err);
      alert("PDF gagal dibuat. Silakan periksa data kembali.");
    } finally {
      setMakingPdf(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-7xl space-y-5 pb-24">
      {/* HEADER */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-sm text-zinc-500">
            <FolderOpen size={16} />
            <span>Administrasi</span>
            <ChevronRight size={14} />

            <button type="button" onClick={() => onBack?.()}>
              Assesoir PK
            </button>
          </div>

          <h1 className="mt-2 text-2xl font-bold tracking-tight text-zinc-900">
            GCG (Good Corporate Governance)
          </h1>

          <p className="mt-1 text-sm text-zinc-500">
            Surat pemberitahuan ketentuan Bank Mandiri untuk nasabah kredit,
            dibuat 2 rangkap.
          </p>
        </div>

        <div className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm">
          <Building2 size={16} className="text-zinc-500" />
          <span className="font-medium">{activeUnit?.name || "-"}</span>
        </div>
      </div>

      <button
        type="button"
        onClick={() => onBack?.()}
        className="inline-flex items-center gap-2 text-sm font-medium text-zinc-600 hover:text-zinc-900"
      >
        <ArrowLeft size={17} />
        Kembali ke menu
      </button>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_32rem] xl:items-start">
        <form onSubmit={handleDownload} className="min-w-0 space-y-5">
          {/* SWITCH METODE ISIAN */}
          <div className="rounded-2xl border border-zinc-200 bg-white p-3 sm:p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="inline-flex w-full rounded-xl bg-zinc-100 p-1 sm:w-auto">
                {[
                  ["manual", "Manual", PencilLine],
                  ["database", "Database PK", Database],
                ].map(([key, label, Icon]) => (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={metode === key}
                    onClick={() => {
                      if (key === "database") {
                        setShowPicker(true);
                      } else {
                        setMetode("manual");
                        setSelectedPk(null);
                      }
                    }}
                    className={`inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg px-4 text-sm font-medium transition sm:flex-none ${
                      metode === key
                        ? "bg-white text-zinc-900 shadow-sm"
                        : "text-zinc-600 hover:text-zinc-900"
                    }`}
                  >
                    <Icon size={16} />
                    {label}
                  </button>
                ))}
              </div>

              <div className="min-w-0 text-sm text-zinc-500">
                {selectedPk ? (
                  <button
                    type="button"
                    onClick={() => setShowPicker(true)}
                    className="max-w-full truncate text-left font-medium text-blue-700 hover:underline"
                  >
                    {titleCase(selectedPk.nama_debitur)} ·{" "}
                    {selectedPk.jenis_pengajuan_kredit} · ganti debitur
                  </button>
                ) : (
                  "Isi sendiri, atau ambil dari Database PK."
                )}
              </div>
            </div>
          </div>

          <Section
            title="Unit dan Penyelia"
            note="Nama, jabatan, dan nomor HP mengikuti pengawas aktif pada unit; masih bisa diubah."
          >
            <label className="block min-w-0">
              <span className="mb-2 block text-sm font-medium text-zinc-700">
                Unit
              </span>

              <select
                value={form.unitCode}
                onChange={(e) => setValue("unitCode", e.target.value)}
                disabled={terkunci}
                className="min-h-12 w-full rounded-xl border border-zinc-200 bg-white disabled:bg-zinc-50 disabled:text-zinc-600 px-4 py-3 text-[15px] text-zinc-900 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10"
              >
                <option value="JKK1">Kuamang Kuning 1</option>
                <option value="JKK2">Kuamang Kuning 2</option>
              </select>
            </label>

            <Field
              label="Jabatan"
              value={form.penyeliaJabatan}
              onChange={(v) => setValue("penyeliaJabatan", v)}
              hint={memuatPejabat ? "Memuat data pegawai..." : ""}
            />

            <Field
              label="Nama penyelia / MBM"
              value={form.penyeliaNama}
              onChange={(v) => setValue("penyeliaNama", titleCase(v))}
            />

            <Field
              label="Nomor HP penyelia / MBM"
              value={form.penyeliaHp}
              onChange={(v) => setValue("penyeliaHp", v)}
              numeric
            />
          </Section>

          <Section title="Data Debitur dan Pencairan">
            <Field
              label="Nama debitur"
              value={form.namaDebitur}
              onChange={(v) => setValue("namaDebitur", titleCase(v))}
            />

            <Field
              label="Nama pasangan debitur (boleh kosong)"
              value={form.namaPasangan}
              onChange={(v) => setValue("namaPasangan", titleCase(v))}
            />

            <Field
              label="Nomor HP debitur"
              value={form.hpDebitur}
              onChange={(v) => setValue("hpDebitur", v)}
              numeric
            />

            <label className="block min-w-0">
              <span className="mb-2 block text-sm font-medium text-zinc-700">
                Jenis kredit
              </span>

              <select
                value={form.jenisKredit}
                onChange={(e) => setValue("jenisKredit", e.target.value)}
                className="min-h-12 w-full rounded-xl border border-zinc-200 bg-white px-4 py-3 text-[15px] text-zinc-900 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10"
              >
                {["KUR", "KUM", "KPP", "KSM"].map((j) => (
                  <option key={j} value={j}>
                    {j}
                  </option>
                ))}
              </select>
            </label>

            <Field
              label="Tanggal PK (pencairan)"
              type="date"
              value={form.tanggalPk}
              onChange={(v) => setValue("tanggalPk", v)}
            />

            <Field
              label="Selambat-lambatnya pencairan"
              type="date"
              value={form.batasPencairan}
              onChange={(v) => setValue("batasPencairan", v)}
              hint="Otomatis tanggal PK + 1 hari."
            />

            <Field
              label="Rekening tabungan debitur"
              value={form.rekeningTabungan}
              onChange={(v) => setValue("rekeningTabungan", v)}
              numeric
              className="sm:col-span-2"
            />
          </Section>

          <Section
            title="Biaya dan Pencairan"
            note="Nominal boleh memakai koma, misalnya 5.600.230,75."
          >
            <Field
              label="Limit kredit (Rp)"
              uang
              value={form.limit}
              onChange={(v) => setValue("limit", v)}
            />

            <Field
              label="Biaya administrasi (Rp)"
              uang
              value={form.biayaAdmin}
              onChange={(v) => setValue("biayaAdmin", v)}
            />

            <Field
              label="Biaya provisi (Rp)"
              uang
              value={form.biayaProvisi}
              onChange={(v) => setValue("biayaProvisi", v)}
            />

            <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-end gap-2">
              <Field
                label="Asuransi (Rp, boleh kosong)"
                uang
                value={form.asuransi}
                onChange={(v) => setValue("asuransi", v)}
                hint={form.asuransiJenis ? "Dari nilai premi kalkulator di Database PK." : ""}
              />
              <label className="block">
                <span className="mb-2 block text-sm font-medium text-zinc-700">Jenis</span>
                <select
                  value={form.asuransiJenis}
                  onChange={(e) => setValue("asuransiJenis", e.target.value)}
                  className="min-h-12 rounded-xl border border-zinc-200 bg-white px-3 py-3 text-[15px] text-zinc-900 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10"
                >
                  {PILIHAN_ASURANSI.map((j) => (
                    <option key={j} value={j}>
                      {j || "Tanpa ket."}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <Field
              label="Angsuran per bulan (Rp)"
              uang
              value={form.angsuran}
              onChange={(v) => setValue("angsuran", v)}
            />

            <label className="block min-w-0">
              <span className="mb-2 block text-sm font-medium text-zinc-700">
                Pemblokiran angsuran
              </span>

              <select
                value={form.blokirKali}
                onChange={(e) => setValue("blokirKali", e.target.value)}
                className="min-h-12 w-full rounded-xl border border-zinc-200 bg-white px-4 py-3 text-[15px] text-zinc-900 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10"
              >
                <option value="0">Tidak ada</option>
                <option value="1">1x angsuran</option>
                <option value="2">2x angsuran</option>
                <option value="3">3x angsuran</option>
              </select>
            </label>

            <Field
              label="Nilai pemblokiran"
              readOnly
              value={data.pemblokiran}
              onChange={() => {}}
              hint="Pengali dikali angsuran per bulan."
            />

            <Field
              label="Total pencairan"
              readOnly
              value={data.total}
              onChange={() => {}}
              hint="Mengikuti limit kredit."
            />
          </Section>

          <Section title="Serah Terima Buku Tabungan">
            <Field
              label="Nama CSR"
              value={form.namaCsr}
              onChange={(v) => setValue("namaCsr", titleCase(v))}
            />

            <Field
              label="Tanggal penyerahan"
              type="date"
              value={form.tanggalSerah}
              onChange={(v) => setValue("tanggalSerah", v)}
              hint="Otomatis sama dengan tanggal PK."
            />
          </Section>

          {/* TOMBOL UNDUH */}
          <div className="sticky bottom-2 z-10 flex flex-col gap-3 rounded-2xl border border-zinc-200 bg-white/95 p-4 shadow-lg backdrop-blur sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="font-semibold text-zinc-900">
                GCG (Good Corporate Governance)
              </div>

              <p className="mt-1 text-xs text-zinc-500">
                Periksa pratinjau sebelum mengunduh PDF.
              </p>
            </div>

            <button
              type="submit"
              disabled={makingPdf}
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-zinc-900 px-5 py-3 text-sm font-semibold text-white hover:bg-zinc-700 disabled:opacity-50"
            >
              <FileDown size={17} />
              {makingPdf ? "Membuat PDF..." : "Unduh PDF"}
            </button>
          </div>
        </form>

        <aside className="min-w-0 xl:sticky xl:top-4">
          <PreviewGcg data={data} />
        </aside>
      </div>

      {showPicker && (
        <PkPickerModal
          unitUuid={activeUnitUuid}
          mksId={mksId}
          judul="Pilih debitur untuk GCG"
          kolom={GCG_KOLOM}
          onPick={choosePk}
          onClose={() => setShowPicker(false)}
        />
      )}
    </div>
  );
}
