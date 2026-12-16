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

// @@LOGIKA-MULAI
/* ------------------------------------------------------------
 * Surat Pernyataan Debitur — mengikuti template
 * "Surat Pernyataan Dibuat Saat OTS" (A4, huruf 10 pt).
 * Semua ukuran PDF dalam pt. Semua jenis pinjaman boleh memakainya.
 * ------------------------------------------------------------ */
const TITIK = ".".repeat(67);

const BUTIR = [
  "Melakukan pembayaran angsuran kredit secara tepat waktu sesuai jadwal jatuh tempo setiap bulannya, dan melakukan pengecekan/livin/cetak buku rekening, ke Kantor Bank Mandiri terdekat, paling lambat 1 (satu) minggu dari tanggal saya Setor Angsuran jika membayar angsuran melalui Petugas Bank",
  "Tidak akan memberikan imbalan dalam bentuk apapun kepada petugas bank",
  "Kredit dipakai untuk kepentingan usaha saya sendiri dan tidak untuk kepentingan pihak lain (Bukan Kredit Topengan)",
  "Tidak melibatkan pihak ketiga/perantara dalam pengajuan/pemberian kredit dimana pihak ketiga menerima imbalan atas pencairan kredit (Bukan Percaloan)",
  "Dari hasil pencairan kredit hanya digunakan untuk saya, dan tidak akan dibagi/digunakan lebih dari 1 orang (Bukan Kredit Tempilan)",
  "Menyatakan status kepemilikan usaha milik sendiri dan dokumen yang diserahkan dapat dipertangung-jawabkan secara hukum",
  "Akan segera mengambil agunan/Jaminan paling lambat 2 minggu setalah Kredit dinyatakan Lunas",
];

const NOTE_TTD = "Note : Tambahan TTD Orang Tua, kalau terlibat dalam Jaminan dll";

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

function padRtRw(value) {
  const text = String(value || "").trim();

  return text ? text.padStart(3, "0") : "";
}

// Dengan jalan : Jalan ..., RT/RW 010/001, Desa ..., Kec. ..., Kab. ...
// Tanpa jalan  : Desa ..., RT/RW 010/001, Kec. ..., Kab. ...
function susunAlamat({ jalan, rt, rw, desa, kecamatan, kabupaten }) {
  const jl = String(jalan || "").trim()
    ? titleCase(jalan)
        .replace(/^(jalan|jl\.?)[\s.]*/i, "")
        .trim()
    : "";

  const rtrw =
    rt || rw ? `RT/RW ${padRtRw(rt) || "-"}/${padRtRw(rw) || "-"}` : "";

  const ds = desa ? `Desa ${titleCase(desa)}` : "";
  const kc = kecamatan ? `Kec. ${titleCase(kecamatan)}` : "";
  const kb = kabupaten ? `Kab. ${titleCase(kabupaten)}` : "";

  const parts = jl ? [`Jalan ${jl}`, rtrw, ds, kc, kb] : [ds, rtrw, kc, kb];

  return parts.filter(Boolean).join(", ");
}

const FORM_KOSONG = {
  namaDebitur: "",
  ktpDebitur: "",
  jalan: "",
  rt: "",
  rw: "",
  desa: "",
  kecamatan: "",
  kabupaten: "",
  sertakanPasangan: true,
  namaPasangan: "",
  ktpPasangan: "",
  pJalan: "",
  pRt: "",
  pRw: "",
  pDesa: "",
  pKecamatan: "",
  pKabupaten: "",
  namaDaerah: "Kuamang Kuning",
  tanggalSurat: todayLocal(),
  sertakanOrangTua: false,
  namaOrangTua: "",
};

// Data satu baris PK -> isian form.
function formDariPk(pk) {
  const adaPasangan = Boolean(pk.nama_pasangan || pk.nik_pasangan);
  const sama = Boolean(pk.alamat_pasangan_sama_debitur);

  const alamat = {
    jalan: titleCase(pk.alamat_jalan),
    rt: String(pk.rt || "").trim(),
    rw: String(pk.rw || "").trim(),
    desa: titleCase(pk.alamat_desa_kelurahan),
    kecamatan: titleCase(pk.alamat_kecamatan),
    kabupaten: titleCase(pk.alamat_kabupaten),
  };

  const pasangan = sama
    ? {
        pJalan: alamat.jalan,
        pRt: alamat.rt,
        pRw: alamat.rw,
        pDesa: alamat.desa,
        pKecamatan: alamat.kecamatan,
        pKabupaten: alamat.kabupaten,
      }
    : {
        pJalan: titleCase(pk.alamat_pasangan_jalan),
        pRt: String(pk.alamat_pasangan_rt || "").trim(),
        pRw: String(pk.alamat_pasangan_rw || "").trim(),
        pDesa: titleCase(pk.alamat_pasangan_desa_kelurahan),
        pKecamatan: titleCase(pk.alamat_pasangan_kecamatan),
        pKabupaten: titleCase(pk.alamat_pasangan_kabupaten),
      };

  return {
    ...FORM_KOSONG,
    tanggalSurat: todayLocal(),
    namaDebitur: titleCase(pk.nama_debitur),
    ktpDebitur: String(pk.nomor_ktp || "").trim(),
    ...alamat,
    sertakanPasangan: adaPasangan,
    namaPasangan: titleCase(pk.nama_pasangan),
    ktpPasangan: String(pk.nik_pasangan || "").trim(),
    ...(adaPasangan ? pasangan : {}),
  };
}

function siapkanData(form) {
  const nama = titleCase(form.namaDebitur).trim();
  const namaPasangan = titleCase(form.namaPasangan).trim();
  const namaOrangTua = titleCase(form.namaOrangTua).trim();

  return {
    nama,
    ktp: form.ktpDebitur.trim(),
    alamat: susunAlamat({
      jalan: form.jalan,
      rt: form.rt,
      rw: form.rw,
      desa: form.desa,
      kecamatan: form.kecamatan,
      kabupaten: form.kabupaten,
    }),
    pasangan: Boolean(form.sertakanPasangan),
    namaPasangan,
    ktpPasangan: form.ktpPasangan.trim(),
    alamatPasangan: susunAlamat({
      jalan: form.pJalan,
      rt: form.pRt,
      rw: form.pRw,
      desa: form.pDesa,
      kecamatan: form.pKecamatan,
      kabupaten: form.pKabupaten,
    }),
    daerah: titleCase(form.namaDaerah),
    tanggal: formatTanggal(form.tanggalSurat),
    orangTua: Boolean(form.sertakanOrangTua),
    namaOrangTua,
  };
}

// Kolom tanda tangan: yang tercetak di bawah garis adalah NAMA yang
// diisi pada form; bila nama kosong dipakai sebutan perannya.
function kolomTandaTangan(d) {
  const kolom = [{ nama: d.nama || "Debitur" }];

  if (d.pasangan) kolom.push({ nama: d.namaPasangan || "Pasangan Debitur" });
  if (d.orangTua) {
    kolom.push({
      nama: d.namaOrangTua ? `${d.namaOrangTua} (Orang Tua)` : "Orang Tua",
    });
  }

  const tiga = kolom.length === 3;
  const lebar = tiga ? 130 : 150;
  const jarak = tiga ? 20 : 30;

  return {
    lebar,
    jarak,
    kolom: kolom.map((k, i) => ({
      nama: k.nama,
      x: 92.7 + i * (lebar + jarak),
    })),
  };
}

function namaBerkas(d) {
  const nama =
    d.nama
      .replace(/[\\/:*?"<>|]+/g, " ")
      .replace(/\s+/g, " ")
      .trim() || "Debitur";

  return `Surat Pernyataan (${nama}).pdf`;
}

function createPdf(form) {
  const d = siapkanData(form);

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "pt",
    format: "a4",
    compress: true,
  });

  const LH = 12.1; // satu baris 10 pt
  const X = 92.7; // batas kiri isi surat
  const set = (style = "normal", size = 10) => {
    doc.setFont("helvetica", style);
    doc.setFontSize(size);
    doc.setTextColor(0, 0, 0);
  };

  const justified = (words, x, baseline, width) => {
    const widths = words.map((w) => doc.getTextWidth(w));
    const total = widths.reduce((sum, w) => sum + w, 0);
    const gap =
      words.length > 1
        ? Math.max((width - total) / (words.length - 1), 1.2)
        : 0;

    let cx = x;

    words.forEach((word, i) => {
      doc.text(word, cx, baseline);
      cx += widths[i] + gap;
    });
  };

  // Paragraf; mengembalikan posisi bawah paragraf.
  const paragraph = (text, x, top, width, step, justify = true) => {
    const lines = doc.splitTextToSize(String(text || ""), width + 3);

    lines.forEach((line, i) => {
      const baseline = top + 9.7 + i * step;

      if (justify && i < lines.length - 1) {
        justified(line.split(" ").filter(Boolean), x, baseline, width);
      } else {
        doc.text(line, x, baseline);
      }
    });

    return top + lines.length * step;
  };

  // Baris "Label : isi" seperti tabel pada template.
  const rows = (items, minHeight, top) => {
    let y = top;

    items.forEach(([label, value]) => {
      const lines = doc.splitTextToSize(value || TITIK, 366.6);

      doc.text(label, X, y + 9.7);
      doc.text(":", 159, y + 9.7);
      lines.forEach((line, i) => doc.text(line, 172.5, y + 9.7 + i * LH));

      y += Math.max(minHeight, lines.length * LH);
    });

    return y;
  };

  // JUDUL (rata tengah pada 323,2 pt, bergaris bawah)
  set("bold", 12);
  doc.text("SURAT PERNYATAAN", 323.2, 83.8 + 11.6, { align: "center" });
  const lebarJudul = doc.getTextWidth("SURAT PERNYATAAN");
  doc.setLineWidth(0.7);
  doc.line(323.2 - lebarJudul / 2, 83.8 + 13.2, 323.2 + lebarJudul / 2, 83.8 + 13.2);

  set();
  let y = 83.8 + 14.5 + 18.9;
  doc.text("Yang bertandatangan dibawah ini :", X, y + 9.7);
  y += LH + 11.2;

  y = rows(
    [
      ["Nama", d.nama],
      ["No. KTP", d.ktp],
      ["Alamat", d.alamat],
    ],
    17.25,
    y,
  );

  if (d.pasangan) {
    y += 12.15;
    set();
    doc.text("Dalam hal ini telah memperoleh persetujuan dari ", X, y + 9.7);
    const awal = doc.getTextWidth("Dalam hal ini telah memperoleh persetujuan dari") + 4.4;
    set("italic");
    doc.text("suami/Istri", X + awal, y + 9.7);
    const tengah = doc.getTextWidth("suami/Istri");
    set();
    doc.text(", yaitu", X + awal + tengah, y + 9.7);
    y += LH + 12.1;

    y = rows(
      [
        ["Nama", d.namaPasangan],
        ["No. KTP", d.ktpPasangan],
        ["Alamat", d.alamatPasangan],
      ],
      18.8,
      y,
    );

    y += 17.5;
  } else {
    y += 29;
  }

  // PEMBUKA & 7 BUTIR
  y = paragraph(
    "Bersamaan pengajuan kredit yang saya ajukan di Bank Mandiri dengan ini kami menyatakan dan telah memahami perihal sebagai berikut:",
    X,
    y,
    535.7 - X,
    13.9,
  );

  BUTIR.forEach((butir, i) => {
    y += 6;
    doc.text(`${i + 1}.`, X, y + 9.7);
    y = paragraph(butir, 110.7, y, 533.5 - 110.7, LH);
  });

  // PENUTUP
  y += 30.2;
  y = paragraph(
    "Demikian Surat Pernyataan ini dibuat saat kunjungan Pihak Bank Mandiri dalam rangka proses pengajuan fasilitas kredit dan tidak ada paksaan dari pihak manapun untuk dipergunakan sebagaimana mestinya.",
    X,
    y,
    533.5 - X,
    13.9,
  );

  // Blok tanda tangan dijaga tetap utuh dalam satu halaman.
  y += 12.1;

  if (y + 150 > 798) {
    doc.addPage();
    y = 60;
  }

  set("bold");
  doc.text(`${d.daerah || "Nama Daerah"}, ${d.tanggal || "...tgl/bulan/tahun"}`, 93.7, y + 9.7);
  y += LH + 19.4;

  const ttd = kolomTandaTangan(d);

  // Tempat meterai (tulisan abu-abu seperti template)
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(192, 192, 192);
  const pusat = ttd.kolom[0].x + ttd.lebar * 0.655;
  doc.text("Materai", pusat, y + 7.8, { align: "center" });
  doc.text("Rp.10.000", pusat, y + 7.8 + 9.7, { align: "center" });
  y += 19.4 + 36.2;

  set();
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(1);

  ttd.kolom.forEach((k) => {
    doc.line(k.x, y + 11.3, k.x + ttd.lebar, y + 11.3);
    const baris = doc.splitTextToSize(k.nama, ttd.lebar + 6);
    baris.forEach((teks, i) => doc.text(teks, k.x, y + LH + 9.7 + i * LH));
  });

  y += LH * 2;

  if (!d.orangTua) {
    set();
    doc.text(NOTE_TTD, 56.7, y + 20.8 + 9.7);
  }

  return { doc, filename: namaBerkas(d) };
}
// @@LOGIKA-SELESAI

/* ------------------------------------------------------------
 * PRATINJAU — kertas A4 mengikuti template (10 pt = 1em).
 * Ukuran huruf mengikuti lebar kertas (cqw) sehingga skalanya
 * selalu sama dengan PDF, berapa pun lebar layarnya.
 * ------------------------------------------------------------ */
function PreviewSurat({ data }) {
  // "fit"  : lebar kertas mengikuti layar (tidak terpotong)
  // "asli" : ukuran kertas A4 sebenarnya, digeser ke samping
  const [mode, setMode] = useState("fit");

  const ttd = kolomTandaTangan(data);

  const baris = (items, tinggi) =>
    items.map(([label, value]) => (
      <div
        key={label}
        style={{
          display: "grid",
          gridTemplateColumns: "6.63em 1.35em minmax(0, 1fr)",
          minHeight: `${tinggi}em`,
          marginRight: "1.45em",
        }}
      >
        <span>{label}</span>
        <span>:</span>
        <span style={{ overflowWrap: "anywhere" }}>{value || TITIK}</span>
      </div>
    ));

  const justify = { textAlign: "justify" };

  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-3 px-1">
        <h3 className="font-semibold text-zinc-900">Pratinjau surat</h3>
        <span className="text-xs text-zinc-500">
          Berubah otomatis saat data diisi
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

      <div className="overflow-x-auto rounded-2xl border border-zinc-200 bg-zinc-100 p-3 sm:p-4">
        <div
          className={`mx-auto w-full bg-white shadow-md ${
            mode === "asli" ? "max-sm:min-w-[794px]" : ""
          }`}
          style={{ containerType: "inline-size", aspectRatio: "210 / 297" }}
        >
          <div
            style={{
              fontFamily: 'Arial, Helvetica, "Liberation Sans", sans-serif',
              fontSize: "1.6798cqw",
              lineHeight: 1.21,
              color: "#000",
              padding: "8.38em 4.165em 0 5.67em",
            }}
          >
            <div
              style={{
                textAlign: "center",
                fontWeight: 700,
                fontSize: "1.2em",
                textDecoration: "underline",
                paddingLeft: "3em",
              }}
            >
              SURAT PERNYATAAN
            </div>

            <div style={{ marginLeft: "3.6em", marginTop: "1.575em" }}>
              <div>Yang bertandatangan dibawah ini :</div>

              <div style={{ marginTop: "1.12em" }}>
                {baris(
                  [
                    ["Nama", data.nama],
                    ["No. KTP", data.ktp],
                    ["Alamat", data.alamat],
                  ],
                  1.725,
                )}
              </div>

              {data.pasangan ? (
                <>
                  <div style={{ marginTop: "1.215em" }}>
                    Dalam hal ini telah memperoleh persetujuan dari{" "}
                    <i>suami/Istri</i>, yaitu
                  </div>

                  <div style={{ marginTop: "1.21em" }}>
                    {baris(
                      [
                        ["Nama", data.namaPasangan],
                        ["No. KTP", data.ktpPasangan],
                        ["Alamat", data.alamatPasangan],
                      ],
                      1.88,
                    )}
                  </div>
                </>
              ) : null}

              <div
                style={{
                  marginTop: data.pasangan ? "1.75em" : "2.9em",
                  marginRight: "1.79em",
                  lineHeight: "1.39em",
                  ...justify,
                }}
              >
                Bersamaan pengajuan kredit yang saya ajukan di Bank Mandiri
                dengan ini kami menyatakan dan telah memahami perihal sebagai
                berikut:
              </div>

              {BUTIR.map((butir, i) => (
                <div
                  key={butir}
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1.8em minmax(0, 1fr)",
                    marginTop: "0.6em",
                    marginRight: "2.01em",
                    ...justify,
                  }}
                >
                  <span>{i + 1}.</span>
                  <span>{butir}</span>
                </div>
              ))}

              <div
                style={{
                  marginTop: "3.02em",
                  marginRight: "2.01em",
                  lineHeight: "1.39em",
                  ...justify,
                }}
              >
                Demikian Surat Pernyataan ini dibuat saat kunjungan Pihak Bank
                Mandiri dalam rangka proses pengajuan fasilitas kredit dan
                tidak ada paksaan dari pihak manapun untuk dipergunakan
                sebagaimana mestinya.
              </div>

              <div
                style={{
                  marginTop: "1.21em",
                  paddingLeft: "0.1em",
                  fontWeight: 700,
                }}
              >
                {data.daerah || "Nama Daerah"},{" "}
                {data.tanggal || "...tgl/bulan/tahun"}
              </div>

              <div
                style={{
                  marginTop: "1.94em",
                  marginLeft: `${(ttd.lebar * 0.655) / 10 - 9.8}em`,
                  width: "19.6em",
                  textAlign: "center",
                  fontSize: "0.8em",
                  lineHeight: 1.21,
                  color: "#c0c0c0",
                }}
              >
                Materai
                <br />
                Rp.10.000
              </div>

              <div
                style={{
                  marginTop: "3.62em",
                  display: "flex",
                  gap: `${ttd.jarak / 10}em`,
                }}
              >
                {ttd.kolom.map((k) => (
                  <div key={k.nama} style={{ width: `${ttd.lebar / 10}em` }}>
                    <div
                      style={{
                        height: "1.13em",
                        borderBottom: "0.1em solid #000",
                      }}
                    />
                    <div style={{ marginTop: "0.25em", overflowWrap: "anywhere" }}>
                      {k.nama}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {!data.orangTua && (
              <div style={{ marginTop: "2.08em" }}>{NOTE_TTD}</div>
            )}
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
  numeric = false,
  rows = 0,
  hint = "",
}) {
  const className =
    "w-full rounded-xl border border-zinc-200 bg-white px-4 py-3 text-[15px] text-zinc-900 outline-none transition placeholder:text-zinc-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10";

  return (
    <label className="block min-w-0">
      <span className="mb-2 block text-sm font-medium text-zinc-700">
        {label}
      </span>

      {rows ? (
        <textarea
          rows={rows}
          value={value ?? ""}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className={`${className} resize-y`}
        />
      ) : (
        <input
          type={type}
          value={value ?? ""}
          onChange={(e) => {
            const next = e.target.value;
            onChange(numeric ? next.replace(/[^0-9]/g, "") : next);
          }}
          placeholder={placeholder}
          className={`${className} min-h-12`}
        />
      )}

      {hint && <span className="mt-1.5 block text-xs text-zinc-500">{hint}</span>}
    </label>
  );
}

function Section({ title, note, children, action }) {
  return (
    <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3 border-b border-zinc-100 pb-3">
        <div className="min-w-0">
          <h3 className="font-semibold text-zinc-900">{title}</h3>
          {note && <p className="mt-1 text-sm text-zinc-500">{note}</p>}
        </div>
        {action}
      </div>

      <div className="grid grid-cols-1 gap-x-5 gap-y-4 sm:grid-cols-2">
        {children}
      </div>
    </section>
  );
}

function Centang({ checked, onChange, title, note }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-zinc-200 bg-zinc-50 p-3 sm:col-span-2">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 size-5 shrink-0 rounded"
      />
      <span className="min-w-0 text-sm">
        <span className="block font-semibold text-zinc-900">{title}</span>
        {note && <span className="block text-zinc-500">{note}</span>}
      </span>
    </label>
  );
}

const PK_KOLOM = `
  id, unit_id, cif, nama_debitur, nomor_ktp, alamat_jalan, rt, rw,
  alamat_desa_kelurahan, alamat_kecamatan, alamat_kabupaten,
  nomor_pk, tanggal_pk, jenis_pengajuan_kredit, addendum_ke, rekening_kredit,
  nama_pasangan, nik_pasangan, alamat_pasangan_sama_debitur,
  alamat_pasangan_jalan, alamat_pasangan_rt, alamat_pasangan_rw,
  alamat_pasangan_desa_kelurahan, alamat_pasangan_kecamatan,
  alamat_pasangan_kabupaten
`;

// mksId: diisi hanya untuk akun MKS agar hanya debitur miliknya yang muncul.
// Admin tidak mengisinya sehingga bisa mencari seluruh debitur unit aktif.
export default function SuratPernyataanDebitur({ onBack, mksId = null }) {
  const { activeUnit } = useUnit();

  const [metode, setMetode] = useState("manual");
  const [form, setForm] = useState(() => ({
    ...FORM_KOSONG,
    tanggalSurat: todayLocal(),
  }));
  const [selectedPk, setSelectedPk] = useState(null);
  const [showPicker, setShowPicker] = useState(false);

  const activeUnitUuid = UNIT_UUID[activeUnit?.value];
  const letter = useMemo(() => siapkanData(form), [form]);

  const setValue = (key, value) => {
    setForm((old) => ({ ...old, [key]: value }));
  };

  // Alamat pasangan = alamat debitur.
  function samakanAlamat() {
    setForm((old) => ({
      ...old,
      pJalan: old.jalan,
      pRt: old.rt,
      pRw: old.rw,
      pDesa: old.desa,
      pKecamatan: old.kecamatan,
      pKabupaten: old.kabupaten,
    }));
  }

  function choosePk(pk) {
    setSelectedPk(pk);
    setForm(formDariPk(pk));
    setMetode("database");
    setShowPicker(false);
  }

  function validateForm() {
    const masalah = [];

    if (form.ktpDebitur && !/^\d{16}$/.test(form.ktpDebitur)) {
      masalah.push("No. KTP debitur harus 16 digit");
    }

    if (
      form.sertakanPasangan &&
      form.ktpPasangan &&
      !/^\d{16}$/.test(form.ktpPasangan)
    ) {
      masalah.push("No. KTP suami/istri harus 16 digit");
    }

    return masalah;
  }

  function handleDownload(event) {
    event.preventDefault();

    const masalah = validateForm();

    if (masalah.length) {
      alert(`Periksa kembali data berikut:\n- ${masalah.join("\n- ")}`);
      return;
    }

    try {
      const { doc, filename } = createPdf(form);
      doc.save(filename);
    } catch (err) {
      console.error("Gagal membuat PDF:", err);
      alert("PDF gagal dibuat. Silakan periksa data kembali.");
    }
  }

  function backToCatalog() {
    onBack?.();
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

            <button type="button" onClick={backToCatalog}>
              Assesoir PK
            </button>
          </div>

          <h1 className="mt-2 text-2xl font-bold tracking-tight text-zinc-900">
            Surat Pernyataan Debitur
          </h1>

          <p className="mt-1 text-sm text-zinc-500">
            Surat pernyataan yang dibuat saat kunjungan Bank (OTS). Berlaku
            untuk semua jenis pinjaman.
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

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_30rem] xl:items-start">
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
            title="Data Debitur"
            note="Boleh dikosongkan; bagian yang kosong tercetak titik-titik."
          >
            <Field
              label="Nama"
              value={form.namaDebitur}
              onChange={(v) => setValue("namaDebitur", titleCase(v))}
            />

            <Field
              label="No. KTP"
              value={form.ktpDebitur}
              onChange={(v) => setValue("ktpDebitur", v.slice(0, 16))}
              numeric
              placeholder="16 digit"
            />

            <AlamatFields form={form} setValue={setValue} p="" />
          </Section>

          <Section
            title="Persetujuan Suami/Istri"
            note="Bagian ini mengikuti template surat."
            action={
              form.sertakanPasangan ? (
                <button
                  type="button"
                  onClick={samakanAlamat}
                  className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                >
                  Alamat sama dengan debitur
                </button>
              ) : null
            }
          >
            <Centang
              checked={form.sertakanPasangan}
              onChange={(v) => setValue("sertakanPasangan", v)}
              title="Sertakan persetujuan suami/istri"
              note="Hilangkan centang bila debitur belum/tidak memiliki pasangan."
            />

            {form.sertakanPasangan && (
              <>
                <Field
                  label="Nama"
                  value={form.namaPasangan}
                  onChange={(v) => setValue("namaPasangan", titleCase(v))}
                />

                <Field
                  label="No. KTP"
                  value={form.ktpPasangan}
                  onChange={(v) => setValue("ktpPasangan", v.slice(0, 16))}
                  numeric
                  placeholder="16 digit"
                />

                <AlamatFields form={form} setValue={setValue} p="p" />
              </>
            )}
          </Section>

          <Section title="Tempat, Tanggal, dan Tanda Tangan">
            <Field
              label="Tempat surat"
              value={form.namaDaerah}
              onChange={(v) => setValue("namaDaerah", titleCase(v))}
            />

            <Field
              label="Tanggal surat"
              type="date"
              value={form.tanggalSurat}
              onChange={(v) => setValue("tanggalSurat", v)}
            />

            <Centang
              checked={form.sertakanOrangTua}
              onChange={(v) => setValue("sertakanOrangTua", v)}
              title="Tambah kolom tanda tangan Orang Tua / Penjamin"
              note="Untuk jaminan yang melibatkan orang tua. Catatan di bawah surat otomatis dihilangkan."
            />

            {form.sertakanOrangTua && (
              <div className="sm:col-span-2">
                <Field
                  label="Nama Orang Tua"
                  value={form.namaOrangTua}
                  onChange={(v) => setValue("namaOrangTua", titleCase(v))}
                  hint="Tercetak di bawah garis tanda tangan sebagai: Nama (Orang Tua)."
                />
              </div>
            )}
          </Section>

          {/* TOMBOL UNDUH */}
          <div className="sticky bottom-2 z-10 flex flex-col gap-3 rounded-2xl border border-zinc-200 bg-white/95 p-4 shadow-lg backdrop-blur sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="font-semibold text-zinc-900">
                Surat Pernyataan Debitur
              </div>

              <p className="mt-1 text-xs text-zinc-500">
                Periksa pratinjau sebelum mengunduh PDF.
              </p>
            </div>

            <button
              type="submit"
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-zinc-900 px-5 py-3 text-sm font-semibold text-white hover:bg-zinc-700"
            >
              <FileDown size={17} />
              Unduh PDF
            </button>
          </div>
        </form>

        <aside className="min-w-0 xl:sticky xl:top-4">
          <PreviewSurat data={letter} />
        </aside>
      </div>

      {showPicker && (
        <PkPickerModal
          unitUuid={activeUnitUuid}
          mksId={mksId}
          judul="Pilih debitur dari Database PK"
          onPick={choosePk}
          onClose={() => setShowPicker(false)}
        />
      )}
    </div>
  );
}

// Isian alamat: Jalan, RT/RW, Desa, Kecamatan, Kabupaten.
// p = "" untuk debitur, "p" untuk pasangan. Jalan boleh kosong.
function AlamatFields({ form, setValue, p }) {
  const k = (nama) => (p ? `${p}${nama[0].toUpperCase()}${nama.slice(1)}` : nama);

  return (
    <>
      <div className="sm:col-span-2">
        <Field
          label="Jalan (boleh kosong)"
          value={form[k("jalan")]}
          onChange={(v) => setValue(k("jalan"), titleCase(v))}
          placeholder="Contoh: Lintas Sumatera"
        />
      </div>

      <div className="grid grid-cols-2 gap-3 sm:col-span-2">
        <Field
          label="RT"
          value={form[k("rt")]}
          onChange={(v) => setValue(k("rt"), v.slice(0, 3))}
          numeric
          placeholder="010"
        />

        <Field
          label="RW"
          value={form[k("rw")]}
          onChange={(v) => setValue(k("rw"), v.slice(0, 3))}
          numeric
          placeholder="001"
        />
      </div>

      <Field
        label="Desa / Kelurahan"
        value={form[k("desa")]}
        onChange={(v) => setValue(k("desa"), titleCase(v))}
      />

      <Field
        label="Kecamatan"
        value={form[k("kecamatan")]}
        onChange={(v) => setValue(k("kecamatan"), titleCase(v))}
      />

      <div className="sm:col-span-2">
        <Field
          label="Kabupaten"
          value={form[k("kabupaten")]}
          onChange={(v) => setValue(k("kabupaten"), titleCase(v))}
        />
      </div>
    </>
  );
}
