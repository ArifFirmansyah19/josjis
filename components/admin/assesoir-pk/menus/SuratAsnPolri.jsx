"use client";

import { useMemo, useState } from "react";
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
import { UNIT_UUID } from "@/app/admin/pk/constants/pkConstants";

import PkPickerModal from "./PkPickerModal";

const todayLocal = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
};

// Hanya pinjaman KUR dan KPP yang boleh memakai surat ini (KUM tidak boleh).
const KREDIT_BOLEH = ["KUR", "KPP"];

const EMPTY_FORM = {
  nama: "",
  tempatLahir: "",
  tanggalLahir: "",
  nik: "",
  pekerjaan: "",
  hp: "",
  jalan: "",
  rt: "",
  rw: "",
  desa: "",
  kecamatan: "",
  kabupaten: "",
  bidangUsaha: "Perkebunan Sawit",
  bidangUsahaLainnya: "",
  sejakTahun: "",
  tempatSurat: "Kuamang Kuning",
  tanggalSurat: todayLocal(),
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

function padRtRw(value) {
  const text = String(value || "").trim();

  return text ? text.padStart(3, "0") : "";
}

// Dengan jalan : Jalan ..., RT/RW 010/001, Desa ..., Kec. ..., Kab. ...
// Tanpa jalan  : Desa ..., RT/RW 010/001, Kec. ..., Kab. ...
function getAddress(form) {
  const jalan = form.jalan.trim()
    ? titleCase(form.jalan)
        .replace(/^(jalan|jl\.?)[\s.]*/i, "")
        .trim()
    : "";

  const rtrw =
    form.rt || form.rw
      ? `RT/RW ${padRtRw(form.rt) || "-"}/${padRtRw(form.rw) || "-"}`
      : "";

  const desa = form.desa ? `Desa ${titleCase(form.desa)}` : "";
  const kecamatan = form.kecamatan ? `Kec. ${titleCase(form.kecamatan)}` : "";
  const kabupaten = form.kabupaten ? `Kab. ${titleCase(form.kabupaten)}` : "";

  const parts = jalan
    ? [`Jalan ${jalan}`, rtrw, desa, kecamatan, kabupaten]
    : [desa, rtrw, kecamatan, kabupaten];

  return parts.filter(Boolean).join(", ");
}

function getBusiness(form) {
  return form.bidangUsaha === "Lainnya"
    ? titleCase(form.bidangUsahaLainnya)
    : form.bidangUsaha;
}

function getLetterData(form) {
  return {
    nama: titleCase(form.nama),
    tempatLahir: titleCase(form.tempatLahir),
    tanggalLahir: formatTanggal(form.tanggalLahir),
    nik: form.nik,
    pekerjaan: titleCase(form.pekerjaan),
    hp: form.hp,
    alamat: getAddress(form),
    usaha: getBusiness(form),
    tahun: form.sejakTahun,
    tempatSurat: titleCase(form.tempatSurat),
    tanggalSurat: formatTanggal(form.tanggalSurat),
  };
}

// @@PDF-MULAI
/* ------------------------------------------------------------
 * PDF mengikuti template SURAT_ASN_POLRI.docx
 * A4, Calibri 12 pt (dipakai Carlito: metrik sama persis dengan
 * Calibri), margin kiri/kanan 2,54 cm. Semua ukuran dalam pt.
 * Berkas font: public/fonts/Carlito-Regular.ttf & Carlito-Bold.ttf
 * ------------------------------------------------------------ */
const PDF_KIRI = 72;
const PDF_KANAN = 523.28;
const PDF_TENGAH = 297.64;
const PDF_BARIS = 14.65; // satu baris 12 pt (spasi tunggal)
const PDF_BARIS_15 = 21.97; // spasi 1,5
const PDF_TAB_TITIK_DUA = 235.05; // tab 3261 twips + margin
const PDF_TITIK_ISI = "……………..";

function bytesToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let bin = "";

  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  }

  return btoa(bin);
}

let carlitoPromise = null;

function loadCarlito() {
  if (!carlitoPromise) {
    carlitoPromise = Promise.all(
      ["Regular", "Bold"].map(async (weight) => {
        const res = await fetch(`/fonts/Carlito-${weight}.ttf`);

        if (!res.ok) throw new Error(`Font Carlito ${weight} tidak ditemukan`);

        return [weight, bytesToBase64(await res.arrayBuffer())];
      }),
    ).catch((err) => {
      carlitoPromise = null;
      throw err;
    });
  }

  return carlitoPromise;
}

async function createPdf(form) {
  const data = getLetterData(form);

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "pt",
    format: "a4",
    compress: true,
  });

  let family = "helvetica";

  try {
    const files = await loadCarlito();

    files.forEach(([weight, base64]) => {
      doc.addFileToVFS(`Carlito-${weight}.ttf`, base64);
      doc.addFont(
        `Carlito-${weight}.ttf`,
        "Carlito",
        weight === "Bold" ? "bold" : "normal",
      );
    });

    family = "Carlito";
  } catch (err) {
    console.warn("Font Carlito gagal dimuat, memakai Helvetica:", err);
  }

  const font = (style = "normal", size = 12) => {
    doc.setFont(family, style);
    doc.setFontSize(size);
  };

  // Baris terakhir sebuah paragraf rata kiri-kanan.
  const justified = (words, x, y, width) => {
    const widths = words.map((w) => doc.getTextWidth(w));
    const total = widths.reduce((sum, w) => sum + w, 0);
    const gap =
      words.length > 1
        ? Math.max((width - total) / (words.length - 1), 1.5)
        : 0;

    let cx = x;

    words.forEach((word, i) => {
      doc.text(word, cx, y);
      cx += widths[i] + gap;
    });
  };

  // Menggambar paragraf; mengembalikan posisi baseline baris terakhir.
  const paragraph = (text, x, y, width, step, justify = true) => {
    // Word boleh menyempitkan spasi sedikit pada teks rata kiri-kanan,
    // jadi pemenggalan diberi toleransi 5,5 pt agar sama dengan template.
    const lines = doc.splitTextToSize(String(text || ""), width + 5.5);

    lines.forEach((line, i) => {
      const lineY = y + i * step;
      const isLast = i === lines.length - 1;

      if (justify && !isLast) {
        justified(line.split(" ").filter(Boolean), x, lineY, width);
      } else {
        doc.text(line, x, lineY);
      }
    });

    return y + (lines.length - 1) * step;
  };

  // JUDUL + GARIS
  font("bold", 16);
  doc.text("SURAT PERNYATAAN", PDF_TENGAH, 79.03, { align: "center" });

  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(1.5);
  doc.line(70.2, 99.6, 526.2, 99.6);

  // PEMBUKA
  font();
  let y = 127.1;
  doc.text("Saya yang bertanda tangan di bawah ini:", PDF_KIRI, y);

  // IDENTITAS
  const tanggalLahir = [data.tempatLahir, data.tanggalLahir]
    .filter(Boolean)
    .join(", ");

  const identity = [
    ["Nama", data.nama],
    ["Tempat dan Tanggal Lahir", tanggalLahir],
    ["Alamat", data.alamat],
    ["NIK", data.nik],
    ["Pekerjaan", data.pekerjaan],
    ["No. Handphone", data.hp],
  ];

  const valueX = PDF_TAB_TITIK_DUA + doc.getTextWidth(": ");

  identity.forEach(([label, value]) => {
    y += 22.65;

    doc.text(label, PDF_KIRI, y);
    doc.text(":", PDF_TAB_TITIK_DUA, y);

    const lines = doc.splitTextToSize(value || "-", PDF_KANAN - valueX);

    lines.forEach((line, i) => {
      doc.text(line, valueX, y + i * PDF_BARIS);
    });

    y += (lines.length - 1) * PDF_BARIS;
  });

  // PERNYATAAN
  y += 39.8;
  doc.text("Dengan ini menyatakan bahwa saya:", PDF_KIRI, y);

  const itemX = 93.4;
  const itemWidth = PDF_KANAN - itemX;

  // 1.
  y += 30;
  doc.text("1.", 75.4, y);
  y = paragraph(
    `Saat ini memiliki usaha di bidang ${data.usaha || PDF_TITIK_ISI} sejak tahun ${data.tahun || PDF_TITIK_ISI}`,
    itemX,
    y,
    itemWidth,
    PDF_BARIS_15,
  );

  // 2. (ASN/ TNI/ POLRI dicetak tebal)
  y += PDF_BARIS_15;
  doc.text("2.", 75.4, y);

  const prefix = "Tidak berstatus sebagai ";
  const prefixWidth = doc.getTextWidth(prefix);
  doc.text(prefix, itemX, y);
  font("bold");
  doc.text("ASN/ TNI/ POLRI", itemX + prefixWidth, y);
  font();

  // 3.
  y += PDF_BARIS_15;
  doc.text("3.", 75.4, y);
  y = paragraph(
    "Apabila dikemudian hari terbukti sebaliknya, saya bersedia menerima konsekuensi sesuai dengan ketentuan PT. Bank Mandiri (Persero) Tbk. terhadap fasilitas kredit yang telah saya dapatkan.",
    itemX,
    y,
    itemWidth,
    PDF_BARIS_15,
  );

  // PENUTUP
  y += 48.2;
  y = paragraph(
    "Demikian surat pernyataan ini dibuat dengan sebenarnya dan tanpa ada paksaan dari pihak manapun untuk dapat digunakan sebagai bukti pemenuhan syarat pemberian fasilitas kredit.",
    PDF_KIRI,
    y,
    PDF_KANAN - PDF_KIRI,
    PDF_BARIS_15,
  );

  // TANGGAL & NAMA (rata kanan, ruang kosong untuk tanda tangan + meterai)
  y += 59.9;
  doc.text(`${data.tempatSurat}, ${data.tanggalSurat}`, PDF_KANAN, y, {
    align: "right",
  });

  y += 89.8;
  doc.text(`(    ${data.nama || "Nama Debitur"}    )`, PDF_KANAN, y, {
    align: "right",
  });

  // Nama berkas: "Surat Asn Polri (Nama Debitur).pdf"
  const namaBerkas =
    String(data.nama || "")
      .replace(/[\\/:*?"<>|]+/g, " ")
      .replace(/\s+/g, " ")
      .trim() || "Debitur";

  return {
    doc,
    filename: `Surat Asn Polri (${namaBerkas}).pdf`,
  };
}
// @@PDF-SELESAI

/* ------------------------------------------------------------
 * PRATINJAU — kertas A4 mengikuti template (12 pt = 1em).
 * Ukuran huruf mengikuti lebar kertas (cqw) sehingga skalanya selalu
 * sama dengan PDF, berapa pun lebar layarnya.
 * ------------------------------------------------------------ */
const PREVIEW_FONT_CSS = `
@font-face{font-family:"CarlitoPreview";src:url("/fonts/Carlito-Regular.ttf") format("truetype");font-weight:400;font-display:swap}
@font-face{font-family:"CarlitoPreview";src:url("/fonts/Carlito-Bold.ttf") format("truetype");font-weight:700;font-display:swap}
`;

function PreviewSurat({ data }) {
  // "fit"  : lebar kertas mengikuti layar (tidak terpotong)
  // "asli" : ukuran kertas A4 sebenarnya, digeser ke samping
  const [mode, setMode] = useState("fit");
  const titik = "……………..";

  const ttl = [data.tempatLahir, data.tanggalLahir].filter(Boolean).join(", ");

  const rows = [
    ["Nama", data.nama],
    ["Tempat dan Tanggal Lahir", ttl],
    ["Alamat", data.alamat],
    ["NIK", data.nik],
    ["Pekerjaan", data.pekerjaan],
    ["No. Handphone", data.hp],
  ];

  const justify = { textAlign: "justify", lineHeight: "1.831em" };

  return (
    <div className="space-y-2">
      <style>{PREVIEW_FONT_CSS}</style>

      <div className="flex items-baseline justify-between gap-3 px-1">
        <h3 className="font-semibold text-zinc-900">Pratinjau surat</h3>
        <span className="text-xs text-zinc-500">Berubah otomatis saat data diisi</span>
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

      <div className="overflow-x-auto rounded-2xl border border-zinc-200 bg-zinc-100 p-3 sm:p-4">
        <div
          className={`mx-auto w-full bg-white shadow-md ${
            mode === "asli" ? "max-sm:min-w-[794px]" : ""
          }`}
          style={{ containerType: "inline-size", aspectRatio: "210 / 297" }}
        >
          <div
            style={{
              fontFamily: '"CarlitoPreview", Calibri, Carlito, Arial, sans-serif',
              fontSize: "2.016cqw",
              lineHeight: 1.2208,
              color: "#000",
              padding: "5.32em 6em 0",
            }}
          >
            <div
              style={{
                textAlign: "center",
                fontWeight: 700,
                fontSize: "1.3333em",
              }}
            >
              SURAT PERNYATAAN
            </div>

            <div
              style={{
                height: "0.125em",
                background: "#000",
                margin: "1.296em -0.24em 0 -0.15em",
              }}
            />

            <div style={{ marginTop: "1.279em", marginBottom: "0.667em" }}>
              Saya yang bertanda tangan di bawah ini:
            </div>

            {rows.map(([label, value]) => (
              <div
                key={label}
                style={{
                  display: "grid",
                  gridTemplateColumns: "13.59em 0.49em minmax(0, 1fr)",
                  marginBottom: "0.667em",
                }}
              >
                <span>{label}</span>
                <span>:</span>
                <span
                  style={{
                    overflowWrap: "anywhere",
                    color: value ? undefined : "#a1a1aa",
                  }}
                >
                  {value || "-"}
                </span>
              </div>
            ))}

            <div
              style={{
                marginTop: "1.788em",
                marginBottom: "0.667em",
                lineHeight: "1.831em",
              }}
            >
              Dengan ini menyatakan bahwa saya:
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1.78em minmax(0, 1fr)",
                ...justify,
              }}
            >
              <span style={{ paddingLeft: "0.28em" }}>1.</span>
              <span>
                Saat ini memiliki usaha di bidang {data.usaha || titik} sejak
                tahun {data.tahun || titik}
              </span>

              <span style={{ paddingLeft: "0.28em" }}>2.</span>
              <span>
                Tidak berstatus sebagai <strong>ASN/ TNI/ POLRI</strong>
              </span>

              <span style={{ paddingLeft: "0.28em" }}>3.</span>
              <span>
                Apabila dikemudian hari terbukti sebaliknya, saya bersedia
                menerima konsekuensi sesuai dengan ketentuan PT. Bank Mandiri
                (Persero) Tbk. terhadap fasilitas kredit yang telah saya
                dapatkan.
              </span>
            </div>

            <div style={{ marginTop: "2.186em", ...justify }}>
              Demikian surat pernyataan ini dibuat dengan sebenarnya dan tanpa
              ada paksaan dari pihak manapun untuk dapat digunakan sebagai bukti
              pemenuhan syarat pemberian fasilitas kredit.
            </div>

            <div
              style={{
                marginTop: "3.16em",
                textAlign: "right",
                lineHeight: "1.831em",
              }}
            >
              {data.tempatSurat || "-"}, {data.tanggalSurat || "-"}
            </div>

            <div
              style={{
                marginTop: "5.65em",
                textAlign: "right",
                lineHeight: "1.831em",
                whiteSpace: "pre",
              }}
            >
              {`(    ${data.nama || "Nama Debitur"}    )`}
            </div>
          </div>
        </div>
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
  required = false,
  numeric = false,
}) {
  return (
    <label className="block min-w-0">
      <span className="mb-2 block text-sm font-medium text-zinc-700">
        {label}
        {required && <span className="ml-1 text-rose-500">*</span>}
      </span>

      <input
        type={type}
        value={value ?? ""}
        onChange={(e) => {
          const next = e.target.value;
          onChange(numeric ? next.replace(/[^0-9]/g, "") : next);
        }}
        placeholder={placeholder}
        required={required}
        className="min-h-12 w-full rounded-xl border border-zinc-200 bg-white px-4 py-3 text-[15px] text-zinc-900 outline-none transition placeholder:text-zinc-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10"
      />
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

// mksId: diisi hanya untuk akun MKS agar hanya debitur miliknya yang muncul.
// Admin tidak mengisinya sehingga bisa mencari seluruh debitur KUR/KPP unit aktif.
export default function SuratAsnPolri({ onBack, mksId = null }) {
  const { activeUnit } = useUnit();

  const [metode, setMetode] = useState("manual");
  const [form, setForm] = useState(() => ({
    ...EMPTY_FORM,
    tanggalSurat: todayLocal(),
  }));
  const [selectedPk, setSelectedPk] = useState(null);
  const [showPicker, setShowPicker] = useState(false);
  const [makingPdf, setMakingPdf] = useState(false);
  const letter = useMemo(() => getLetterData(form), [form]);

  const activeUnitUuid = UNIT_UUID[activeUnit?.value];

  const setValue = (key, value) => {
    setForm((old) => ({
      ...old,
      [key]: value,
    }));
  };

  // MEMILIH DEBITUR DARI DATABASE
  function choosePk(pk) {
    setSelectedPk(pk);

    setForm((old) => ({
      ...old,
      ...EMPTY_FORM,
      tanggalSurat: todayLocal(),
      nama: titleCase(pk.nama_debitur || ""),
      tempatLahir: titleCase(pk.tempat_lahir || ""),
      tanggalLahir: pk.tanggal_lahir || "",
      nik: pk.nomor_ktp || "",
      pekerjaan: titleCase(pk.profesi || ""),
      hp: pk.nomor_handphone || "",
      jalan: titleCase(pk.alamat_jalan || ""),
      rt: pk.rt || "",
      rw: pk.rw || "",
      desa: titleCase(pk.alamat_desa_kelurahan || ""),
      kecamatan: titleCase(pk.alamat_kecamatan || ""),
      kabupaten: titleCase(pk.alamat_kabupaten || ""),
    }));

    setMetode("database");
    setShowPicker(false);
  }

  // VALIDASI FORM
  function validateForm() {
    const required = [
      ["nama", "Nama debitur"],
      ["tempatLahir", "Tempat lahir"],
      ["tanggalLahir", "Tanggal lahir"],
      ["nik", "NIK"],
      ["pekerjaan", "Pekerjaan"],
      ["hp", "Nomor handphone"],
      ["rt", "RT"],
      ["rw", "RW"],
      ["desa", "Desa"],
      ["kecamatan", "Kecamatan"],
      ["kabupaten", "Kabupaten"],
      ["sejakTahun", "Tahun mulai usaha"],
      ["tempatSurat", "Tempat surat"],
      ["tanggalSurat", "Tanggal surat"],
    ];

    const missing = required
      .filter(([key]) => !String(form[key] || "").trim())
      .map(([, label]) => label);

    if (form.bidangUsaha === "Lainnya" && !form.bidangUsahaLainnya.trim()) {
      missing.push("Bidang usaha lainnya");
    }

    if (!/^\d{16}$/.test(form.nik)) {
      missing.push("NIK harus terdiri dari 16 digit");
    }

    if (!/^\d{4}$/.test(form.sejakTahun)) {
      missing.push("Tahun mulai usaha harus 4 digit");
    }

    return missing;
  }

  // UNDUH PDF LANGSUNG
  async function downloadPdf() {
    setMakingPdf(true);

    try {
      const { doc, filename } = await createPdf(form);
      doc.save(filename);
    } catch (err) {
      console.error("Gagal membuat PDF:", err);
      alert("PDF gagal dibuat. Silakan periksa data kembali.");
    } finally {
      setMakingPdf(false);
    }
  }

  function handleDownload(event) {
    event.preventDefault();

    const missing = validateForm();

    if (missing.length) {
      alert(`Periksa kembali data berikut:\n- ${missing.join("\n- ")}`);
      return;
    }

    downloadPdf();
  }

  function backToCatalog() {
    onBack?.();
  }

  return (
    <div
      className="mx-auto w-full max-w-7xl space-y-5 pb-24"
    >
      {/* HEADER */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-sm text-zinc-500">
            <FolderOpen size={16} />
            <span>Administrasi</span>
            <ChevronRight size={14} />

            <button type="button" onClick={backToCatalog}>
              Assesoir PK
            </button>
          </div>

          <h1 className="mt-2 text-2xl font-bold tracking-tight text-zinc-900">
            Surat Pernyataan ASN/POLRI
          </h1>

          <p className="mt-1 text-sm text-zinc-500">
            Surat pernyataan bahwa debitur bukan anggota ASN, TNI, maupun POLRI.
          </p>
        </div>

        <div className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm">
          <Building2 size={16} className="text-zinc-500" />
          <span className="font-medium">{activeUnit?.name || "-"}</span>
        </div>
      </div>

      <button
        type="button"
        onClick={backToCatalog}
        className="inline-flex items-center gap-2 text-sm font-medium text-zinc-600 hover:text-zinc-900"
      >
        <ArrowLeft size={17} />
        Kembali ke menu
      </button>

      {/* FORM INPUT */}
      {(
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_30rem] xl:items-start">
        <form onSubmit={handleDownload} className="min-w-0 space-y-5">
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
                  "Isi sendiri, atau ambil dari Database PK (KUR dan KPP)."
                )}
              </div>
            </div>
          </div>

          <Section
            title="Informasi Debitur"
            note="Data dapat diambil dari Database PK atau diisi secara manual."
          >
            <Field
              label="Nama lengkap"
              value={form.nama}
              onChange={(v) => setValue("nama", titleCase(v))}
              required
            />

            <Field
              label="Tempat lahir"
              value={form.tempatLahir}
              onChange={(v) => setValue("tempatLahir", titleCase(v))}
              required
            />

            <Field
              label="Tanggal lahir"
              type="date"
              value={form.tanggalLahir}
              onChange={(v) => setValue("tanggalLahir", v)}
              required
            />

            <Field
              label="NIK"
              value={form.nik}
              onChange={(v) => setValue("nik", v)}
              numeric
              required
            />

            <Field
              label="Pekerjaan"
              value={form.pekerjaan}
              onChange={(v) => setValue("pekerjaan", titleCase(v))}
              required
            />

            <Field
              label="Nomor handphone"
              value={form.hp}
              onChange={(v) => setValue("hp", v)}
              numeric
              required
            />
          </Section>

          <Section
            title="Informasi Alamat"
            note="Alamat jalan boleh dikosongkan. Bagian alamat lainnya wajib dilengkapi."
          >
            <Field
              label="Jalan"
              value={form.jalan}
              onChange={(v) => setValue("jalan", titleCase(v))}
              placeholder="Opsional"
            />

            <Field
              label="RT"
              value={form.rt}
              onChange={(v) => setValue("rt", v)}
              numeric
              required
            />

            <Field
              label="RW"
              value={form.rw}
              onChange={(v) => setValue("rw", v)}
              numeric
              required
            />

            <Field
              label="Desa/Kelurahan"
              value={form.desa}
              onChange={(v) => setValue("desa", titleCase(v))}
              required
            />

            <Field
              label="Kecamatan"
              value={form.kecamatan}
              onChange={(v) => setValue("kecamatan", titleCase(v))}
              required
            />

            <Field
              label="Kabupaten"
              value={form.kabupaten}
              onChange={(v) => setValue("kabupaten", titleCase(v))}
              required
            />
          </Section>

          <Section
            title="Informasi Usaha"
            note="Bidang usaha dan tahun mulai usaha diisi sesuai keterangan debitur."
          >
            <label className="block min-w-0">
              <span className="mb-2 block text-sm font-medium text-zinc-700">
                Bidang usaha <span className="text-rose-500">*</span>
              </span>

              <select
                value={form.bidangUsaha}
                onChange={(e) => setValue("bidangUsaha", e.target.value)}
                required
                className="min-h-12 w-full rounded-xl border border-zinc-200 bg-white px-4 py-3 text-[15px] outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10"
              >
                <option value="Perkebunan Sawit">
                  Perkebunan Sawit
                </option>

                <option value="Perdagangan dan Toko">
                  Perdagangan dan Toko
                </option>

                <option value="Lainnya">Lainnya</option>
              </select>
            </label>

            {form.bidangUsaha === "Lainnya" && (
              <Field
                label="Bidang usaha lainnya"
                value={form.bidangUsahaLainnya}
                onChange={(v) => setValue("bidangUsahaLainnya", titleCase(v))}
                placeholder="Contoh: Peternakan Ayam"
                required
              />
            )}

            <Field
              label="Sejak tahun"
              value={form.sejakTahun}
              onChange={(v) =>
                setValue("sejakTahun", v.replace(/[^0-9]/g, "").slice(0, 4))
              }
              placeholder="Contoh: 2018"
              numeric
              required
            />
          </Section>

          <Section title="Tempat dan Tanggal Surat">
            <Field
              label="Tempat surat"
              value={form.tempatSurat}
              onChange={(v) => setValue("tempatSurat", titleCase(v))}
              required
            />

            <Field
              label="Tanggal surat"
              type="date"
              value={form.tanggalSurat}
              onChange={(v) => setValue("tanggalSurat", v)}
              required
            />
          </Section>

          {/* TOMBOL UNDUH LANGSUNG */}
          <div className="sticky bottom-2 z-10 flex flex-col gap-3 rounded-2xl border border-zinc-200 bg-white/95 p-4 shadow-lg backdrop-blur sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="font-semibold text-zinc-900">
                Surat Pernyataan ASN/POLRI
              </div>

              <p className="mt-1 text-xs text-zinc-500">
                Pastikan seluruh data sudah benar sebelum mengunduh PDF.
              </p>
            </div>

            <button
              type="submit"
              disabled={makingPdf}
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-zinc-900 px-5 py-3 text-sm font-semibold text-white hover:bg-zinc-700 disabled:opacity-60"
            >
              <FileDown size={17} />
              {makingPdf ? "Membuat PDF..." : "Unduh PDF"}
            </button>
          </div>
        </form>

        <aside className="min-w-0 xl:sticky xl:top-4">
          <PreviewSurat data={letter} />
        </aside>
        </div>
      )}

      {showPicker && (
        <PkPickerModal
          unitUuid={activeUnitUuid}
          jenisBoleh={KREDIT_BOLEH}
          mksId={mksId}
          judul="Pilih debitur KUR / KPP"
          onPick={choosePk}
          onClose={() => setShowPicker(false)}
        />
      )}
    </div>
  );
}
