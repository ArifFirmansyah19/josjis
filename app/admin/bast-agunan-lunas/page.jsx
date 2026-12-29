"use client";

import {
  memo,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import {
  Search,
  FileText,
  Plus,
  Trash2,
  Download,
  Loader2,
  ChevronDown,
  X,
  Users,
  Save,
  Eye,
  FolderOpen,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";
import { useUnit } from "@/components/UnitContext";
import {
  SUMBER,
  alamatEfektif,
  daftarRinci,
  alamatKosong,
  normAgunan,
  normAlamat,
  teksAgunan,
} from "@/components/agunan-lunas/rincian";
import { supabase } from "@/lib/supabase";
import { konfirmasiHapus } from "@/lib/konfirmasi";

const TEMPLATE_PREFIX = "NRF.R02.JBI.JKK/";

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const uid = () =>
  typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random()}`;

const emptyAddress = () => ({
  jalan: "",
  rt: "",
  rw: "",
  desa: "",
  kecamatan: "",
  kabupaten: "",
});

const emptyParty = (hubungan = "") => ({
  id: uid(),
  hubungan,
  nama: "",
  nik: "",
  samaDenganDebitur: false,
  samaDenganAyah: false,
  ...emptyAddress(),
});

const emptyCollateral = (jenis = "SHM") => ({
  id: uid(),
  jenis,
  nomor: "",
  namaDokumen: "",
  luas: "",
  desa: "",
  tanggalPembukuan: "",
  uraian: "",
});

const emptyForm = () => ({
  tanggal: today(),
  nomorMode: "TEMPLATE",
  nomorUrut: "",
  tahun: String(new Date().getFullYear()),
  nomorManual: "",
  debtor: null,
  nikDebitur: "",
  nomorPk: "",
  alamatDebitur: emptyAddress(),
  pihakKedua: [],
  pihakPertamaId: "",
  pihakPertamaNama: "",
  pihakPertamaJabatan: "Penyelia Unit",
  pihakPertamaManual: false,
  unitKerja: "",
  modeAgunan: "TEXT",
  jenisAgunanTeks: "SHM",
  keteranganAgunan: "",
  daftarAgunan: [],
});

const ALAMAT_KEYS = Object.keys(emptyAddress());
const ambilAlamat = (src) => Object.fromEntries(ALAMAT_KEYS.map((k) => [k, src?.[k] ?? ""]));
const isAyah = (p) => /\bayah\b/i.test(p?.hubungan || "");
const isIbu = (p) => /\bibu\b/i.test(p?.hubungan || "");
const HUBUNGAN_CEPAT = ["Istri", "Suami", "Ayah Debitur", "Ibu Debitur"];

// salin ulang alamat: pihak yang ikut debitur, lalu ibu yang ikut alamat ayah debitur
function sinkronAlamat(pihak, alamatDebitur) {
  const tahap1 = pihak.map((p) => (p.samaDenganDebitur ? { ...p, ...ambilAlamat(alamatDebitur) } : p));
  const ayah = tahap1.find(isAyah);
  return tahap1.map((p) =>
    p.samaDenganAyah && ayah && p.id !== ayah.id ? { ...p, ...ambilAlamat(ayah) } : p,
  );
}

function cx(...classes) {
  return classes.filter(Boolean).join(" ");
}

function titleCase(value) {
  return String(value || "")
    .toLocaleLowerCase("id-ID")
    .replace(
      /(^|[\s'-])([a-zà-ÿ])/g,
      (_, before, letter) => before + letter.toLocaleUpperCase("id-ID"),
    );
}

function formatThousands(value) {
  const digits = String(value || "").replace(/\D/g, "");
  if (!digits) return "";
  return new Intl.NumberFormat("id-ID").format(Number(digits));
}

function Field({
  label,
  value,
  onChange,
  placeholder = "",
  type = "text",
  required = false,
  readOnly = false,
  className = "",
  maxLength,
  inputMode,
  title = false,
  numberFormat = false,
}) {
  return (
    <label className={cx("block min-w-0", className)}>
      <span className="mb-1.5 block text-sm font-medium text-zinc-700">
        {label}
        {required && <span className="ml-1 text-red-500">*</span>}
      </span>
      <input
        type={type}
        value={value ?? ""}
        onChange={(e) => {
          const v = e.target.value;
          onChange(
            numberFormat ? formatThousands(v) : title ? titleCase(v) : v,
          );
        }}
        placeholder={placeholder}
        required={required}
        readOnly={readOnly}
        maxLength={maxLength}
        inputMode={numberFormat ? "numeric" : inputMode}
        className={cx(
          "min-h-11 w-full rounded-xl border px-3.5 py-2.5 text-sm outline-none transition",
          "placeholder:text-zinc-400 focus:border-blue-600 focus:ring-4 focus:ring-blue-500/10",
          readOnly
            ? "cursor-default border-zinc-200 bg-zinc-50 text-zinc-600"
            : "border-zinc-300 bg-white text-zinc-900",
        )}
      />
    </label>
  );
}

function SelectField({
  label,
  value,
  onChange,
  options,
  required = false,
  disabled = false,
}) {
  return (
    <label className="block min-w-0">
      <span className="mb-1.5 block text-sm font-medium text-zinc-700">
        {label}
        {required && <span className="ml-1 text-red-500">*</span>}
      </span>
      <div className="relative">
        <select
          value={value ?? ""}
          onChange={(e) => onChange(e.target.value)}
          required={required}
          disabled={disabled}
          className="min-h-11 w-full appearance-none rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 pr-9 text-sm outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-500/10 disabled:bg-zinc-100"
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <ChevronDown
          size={16}
          className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400"
        />
      </div>
    </label>
  );
}

function Section({ number, title, description, children }) {
  return (
    <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm sm:p-6">
      <div className="mb-5 flex items-start gap-3 border-b border-zinc-100 pb-4">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-sm font-bold text-blue-800">
          {number}
        </div>
        <div className="min-w-0">
          <h2 className="text-base font-bold text-zinc-900">{title}</h2>
          {description && (
            <p className="mt-1 text-sm leading-5 text-zinc-500">
              {description}
            </p>
          )}
        </div>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">{children}</div>
    </section>
  );
}

function AddressFields({ value, onChange }) {
  const update = (key, next) => onChange({ ...value, [key]: next });
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <Field
        label="Jalan / Dusun"
        value={value.jalan}
        onChange={(v) => update("jalan", v)}
        placeholder="Opsional"
        title
        className="sm:col-span-2"
      />
      <Field
        label="RT"
        value={value.rt}
        onChange={(v) => update("rt", v)}
        placeholder="Nomor RT"
      />
      <Field
        label="RW"
        value={value.rw}
        onChange={(v) => update("rw", v)}
        placeholder="Nomor RW"
      />
      <Field
        label="Desa / Kelurahan"
        value={value.desa}
        onChange={(v) => update("desa", v)}
        required
        title
      />
      <Field
        label="Kecamatan"
        value={value.kecamatan}
        onChange={(v) => update("kecamatan", v)}
        required
        title
      />
      <Field
        label="Kabupaten / Kota"
        value={value.kabupaten}
        onChange={(v) => update("kabupaten", v)}
        required
        title
      />
    </div>
  );
}

function addressText(person) {
  if (!person) return "-";
  const jalan = (person.jalan || "")
    .trim()
    .replace(/^(jalan|jln\.?|jl\.?)\s+/i, "");
  const rt = (person.rt || "").trim();
  const rw = (person.rw || "").trim();
  const rtRw = rt || rw ? `RT/RW ${rt || "-"}/${rw || "-"}` : "";
  const desa = person.desa?.trim() ? `Desa ${titleCase(person.desa)}` : "";
  const parts = [];
  // Ada jalan: Jalan, RT/RW, Desa. Tanpa jalan: Desa, RT/RW.
  if (jalan) parts.push(`Jalan ${titleCase(jalan)}`, rtRw, desa);
  else parts.push(desa, rtRw);
  if (person.kecamatan?.trim())
    parts.push(`Kec. ${titleCase(person.kecamatan)}`);
  if (person.kabupaten?.trim())
    parts.push(`Kab. ${titleCase(person.kabupaten)}`);
  return parts.filter(Boolean).join(", ") || "-";
}

function formatDate(value) {
  if (!value) return "-";
  const [year, month, day] = value.split("-").map(Number);
  return new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(new Date(year, month - 1, day));
}

function formatShortDate(value) {
  if (!value) return "";
  const [year, month, day] = value.split("-");
  return `${day}/${month}/${year}`;
}

function getDebtorLabel(row) {
  return [
    row.nama_debitur,
    row.nomor_urut ? `No. ${row.nomor_urut}` : "",
    row.nama_mks ? `MKS: ${row.nama_mks}` : "",
    row.bundel_agunan ? `Bundel ${row.bundel_agunan}` : "",
  ]
    .filter(Boolean)
    .join(" · ");
}

function getCollateralText(row) {
  return [row.jaminan_utama, row.moral_obligasi]
    .map((v) => String(v || "").trim())
    .filter(Boolean)
    .join(", ");
}

function relationHeading(parties) {
  if (!parties.length) return "";
  const relations = [
    ...new Set(
      parties.map((p) => titleCase(p.hubungan).trim()).filter(Boolean),
    ),
  ];
  if (!relations.length) return "Bersama dengan pihak terkait, yaitu :";
  if (relations.length === 1) return `Bersama dengan ${relations[0]}, yaitu :`;
  if (relations.length === 2)
    return `Bersama dengan ${relations[0]} dan ${relations[1]}, yaitu :`;
  return `Bersama dengan ${relations.slice(0, -1).join(", ")}, dan ${relations.at(-1)}, yaitu :`;
}

/*
 * Normalisasi awalan jenis dokumen dalam uraian bebas.
 * Contoh: HM No. 324 ... , HM No. 11
 * Menjadi: SHM No. 324 ... , SHM No. 11
 *
 * Nomor, desa, nama pemegang hak, tanggal, dan luas tidak disentuh.
 */
function applyCollateralTypeToText(value, jenis) {
  const text = String(value || "").trim();
  if (!text) return "";

  const label =
    jenis === "SHM NIB"
      ? "SHM NIB"
      : jenis === "SURAT KETERANGAN"
        ? "Surat Keterangan"
        : "SHM";

  return text.replace(
    /\b(?:SHM\s*NIB|SHM|HM|NIB|SURAT\s+KETERANGAN)\b/gi,
    label,
  );
}

function collateralDescription(item) {
  if (item.jenis === "ISI_SENDIRI") return item.uraian || "-";

  const jenis =
    item.jenis === "SURAT KETERANGAN"
      ? "Surat Keterangan"
      : item.jenis === "SHM NIB"
        ? "SHM NIB"
        : "SHM";

  let description = `${jenis} No. ${item.nomor || "..."}`;
  if (item.desa) description += `/Desa ${titleCase(item.desa)}`;
  if (item.namaDokumen) description += ` an ${titleCase(item.namaDokumen)}`;
  if (item.tanggalPembukuan)
    description += ` tgl ${formatShortDate(item.tanggalPembukuan)}`;
  if (item.luas) description += ` Seluas ${formatThousands(item.luas)} M2`;
  return description;
}

/*
 * Pecah uraian bebas menjadi beberapa dokumen agunan.
 * Pemisah: baris baru, atau koma / titik koma / "dan" / "&" yang diikuti jenis dokumen
 * (SHM, SHM NIB, Surat Keterangan). Koma di dalam satu uraian tidak ikut terpecah.
 * Contoh: "SHM No. 324 an A, SHM No. 11 an B" -> 2 dokumen.
 */
function splitCollateralText(text) {
  const value = String(text || "").trim();
  if (!value) return [];
  const splitter = new RegExp(
    "\\s*(?:[,;]|\\bdan\\b|&)\\s*(?=(?:\\d+[.)]\\s*)?(?:SHM\\s*NIB|SHM|Surat\\s+Keterangan)\\b)",
    "i",
  );
  return value
    .split(/\r?\n+/)
    .flatMap((line) => line.split(splitter))
    .map((item) =>
      item
        .trim()
        .replace(/^\d+[.)]\s+/, "")
        .replace(/[,;]+$/, "")
        .trim(),
    )
    .filter(Boolean);
}

/* Daftar dokumen agunan yang akan dicetak di tabel (1 baris per dokumen). */
function getCollateralItems(form) {
  if (form.modeAgunan === "STRUCTURED")
    return form.daftarAgunan.map(collateralDescription).filter(Boolean);
  return splitCollateralText(
    applyCollateralTypeToText(form.keteranganAgunan, form.jenisAgunanTeks),
  );
}

const PAPER_PX = 794; // lebar A4 (210 mm) pada 96 dpi
const PAGE_PX = 1122.5; // tinggi A4 (297 mm) pada 96 dpi
const PAD_PX = 96; // margin kertas 1 inci, sama seperti template Word

/* Membagi isi surat menjadi halaman seperti Word: margin 1 inci di setiap
 * sisi, isi tidak boleh menembus margin bawah. Paragraf, tabel identitas,
 * baris tabel agunan, dan blok tanda tangan tidak dipotong di tengah; blok
 * yang tidak muat pindah utuh ke halaman berikutnya. Halaman tanpa isi tidak
 * dibuat. Dipakai oleh pratinjau dan PDF
 * agar hasilnya sama. */
function hitungPotongan(paper, skala = 1) {
  const atas = paper.getBoundingClientRect().top;
  const blok = [
    ...paper.querySelectorAll(
      ".bast-blok, .bast-collateral tbody tr",
    ),
  ].map((el) => {
    const r = el.getBoundingClientRect();
    // Baris pertama tabel agunan selalu ikut judul kolomnya.
    const kepala =
      el.tagName === "TR" && el.parentElement.firstElementChild === el
        ? el.closest("table")?.querySelector("thead")
        : null;
    const top = kepala ? kepala.getBoundingClientRect().top : r.top;
    return { top: (top - atas) / skala, bottom: (r.bottom - atas) / skala };
  });

  const dasar = blok.reduce((m, b) => Math.max(m, b.bottom), 0);
  const halaman = [];
  let y0 = 0;

  while (y0 < dasar - 1 && halaman.length < 30) {
    const pertama = halaman.length === 0;
    const kapasitas = pertama ? PAGE_PX - PAD_PX : PAGE_PX - 2 * PAD_PX;
    let y1 = y0 + kapasitas;

    if (y1 >= dasar) {
      y1 = dasar;
    } else {
      const menabrak = blok.filter(
        (b) => b.top < y1 && b.bottom > y1 && b.top > y0 + 40,
      );
      if (menabrak.length) y1 = Math.min(...menabrak.map((b) => b.top));
    }

    halaman.push({ y0, y1, tujuan: pertama ? 0 : PAD_PX });
    y0 = y1;
  }

  return halaman.length ? halaman : [{ y0: 0, y1: PAGE_PX, tujuan: 0 }];
}

/* "Jumat Tanggal 06 November tahun 2026" */
function formatHariTanggal(value) {
  if (!value) return "-";
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  const hari = new Intl.DateTimeFormat("id-ID", { weekday: "long" }).format(
    date,
  );
  const bulan = new Intl.DateTimeFormat("id-ID", { month: "long" }).format(
    date,
  );
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  return `${cap(hari)} Tanggal ${String(day).padStart(2, "0")} ${cap(bulan)} tahun ${year}`;
}

/* Membuat PDF A4 dari kertas BAST (alur tunggal), dipotong per halaman. */
async function buatPdfBast(kertas, namaFile) {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
    import("html2canvas-pro"),
    import("jspdf"),
  ]);

  const logo = kertas.querySelector("img");
  if (logo && !logo.complete)
    await new Promise((resolve) => {
      logo.onload = resolve;
      logo.onerror = resolve;
    });

  const potongan = hitungPotongan(kertas);
  const canvas = await html2canvas(kertas, {
    scale: 3,
    useCORS: true,
    allowTaint: false,
    backgroundColor: "#ffffff",
    logging: false,
    scrollX: 0,
    scrollY: 0,
    windowWidth: PAPER_PX,
    windowHeight: 1123,
  });

  const f = canvas.width / kertas.getBoundingClientRect().width;
  const lebarHalaman = canvas.width;
  const tinggiHalaman = Math.round((lebarHalaman * 297) / 210);
  const pdf = new jsPDF({
    unit: "mm",
    format: "a4",
    orientation: "portrait",
    compress: true,
  });

  potongan.forEach((p, index) => {
    const halaman = document.createElement("canvas");
    halaman.width = lebarHalaman;
    halaman.height = tinggiHalaman;
    const ctx = halaman.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, lebarHalaman, tinggiHalaman);
    const sy = Math.round(p.y0 * f);
    const sh = Math.max(1, Math.round((p.y1 - p.y0) * f));
    ctx.drawImage(
      canvas,
      0,
      sy,
      lebarHalaman,
      sh,
      0,
      Math.round(p.tujuan * f),
      lebarHalaman,
      sh,
    );
    if (index > 0) pdf.addPage("a4", "portrait");
    pdf.addImage(
      halaman.toDataURL("image/jpeg", 0.95),
      "JPEG",
      0,
      0,
      210,
      297,
      undefined,
      "FAST",
    );
  });

  pdf.save(namaFile);
}

function BASTDocument({ form, nomorBast }) {
  const debtor = form.debtor || {};
  const parties = form.pihakKedua || [];

  const collateralItems = getCollateralItems(form);
  const tableItems = collateralItems.length ? collateralItems : ["-"];

  const penerima = [
    titleCase(debtor.nama_debitur) || "",
    ...parties.map((p) => titleCase(p.nama) || ""),
  ];
  // Sampai 4 tanda tangan sejajar satu baris; 5-6 orang dibagi 3 kolom.
  const kolom = penerima.length <= 4 ? Math.max(1, penerima.length) : 3;

  return (
    <article className="bast-document">
      <img
        className="bast-logo"
        src="/images/mandiri-logo.png"
        alt="Logo Bank Mandiri"
      />

      <header className="bast-heading">
        <h1>BERITA ACARA</h1>
        <h1>SERAH TERIMA AGUNAN KREDIT LUNAS</h1>
        <h1>{nomorBast}</h1>
      </header>

      <p className="bast-blok text-justify">
        Pada hari ini {formatHariTanggal(form.tanggal)}, yang bertanda tangan di
        bawah ini :
      </p>

      <table className="bast-blok bast-identity">
        <tbody>
          <tr>
            <td>Nama</td>
            <td>:</td>
            <td>{form.pihakPertamaNama || "................................"}</td>
          </tr>
          <tr>
            <td>Jabatan</td>
            <td>:</td>
            <td>
              {form.pihakPertamaJabatan || "................................"}
            </td>
          </tr>
          <tr>
            <td>Unit Kerja</td>
            <td>:</td>
            <td>{form.unitKerja || "................................"}</td>
          </tr>
        </tbody>
      </table>

      <p className="bast-blok text-justify">
        Bertindak dalam jabatan tersebut di atas dan untuk selanjutnya dalam
        Berita Acara Serah Terima ini disebut PIHAK PERTAMA (yang menyerahkan).
      </p>

      <table className="bast-blok bast-identity">
        <tbody>
          <tr>
            <td>Nama</td>
            <td>:</td>
            <td>{titleCase(debtor.nama_debitur) || "-"}</td>
          </tr>
          <tr>
            <td>Alamat</td>
            <td>:</td>
            <td>{addressText(form.alamatDebitur)}</td>
          </tr>
          <tr>
            <td>KTP</td>
            <td>:</td>
            <td>{form.nikDebitur || "-"}</td>
          </tr>
        </tbody>
      </table>

      {parties.length > 0 && (
        <p className="bast-blok text-justify">{relationHeading(parties)}</p>
      )}

      {parties.map((person, index) => (
        <table key={person.id} className="bast-blok bast-identity">
          <tbody>
            <tr>
              <td>Nama</td>
              <td>:</td>
              <td>{titleCase(person.nama) || `Pihak ${index + 1}`}</td>
            </tr>
            <tr>
              <td>Alamat</td>
              <td>:</td>
              <td>{addressText(person)}</td>
            </tr>
            <tr>
              <td>KTP</td>
              <td>:</td>
              <td>{person.nik || "-"}</td>
            </tr>
          </tbody>
        </table>
      ))}

      <p className="bast-blok text-justify">
        Dalam Berita Acara Serah Terima ini disebut PIHAK KEDUA (yang menerima).
      </p>

      <p className="bast-blok text-justify">
        Sehubungan dengan telah lunasnya fasilitas kredit sesuai dengan
        Perjanjian Kredit {form.nomorPk || "................................"},
        pada hari dan tanggal sebagaimana disebutkan di atas, telah dilakukan
        serah terima dokumen agunan dari PIHAK PERTAMA kepada PIHAK KEDUA
        sebagaimana PIHAK KEDUA mengakui dan menyatakan telah menerima asli
        dokumen agunan sebagaimana terinci dalam tabel di bawah ini :
      </p>

      <table className="bast-collateral">
        <thead>
          <tr>
            <th style={{ width: "8%" }}>No</th>
            <th style={{ textAlign: "left" }}>Dokumen</th>
            <th style={{ width: "34%" }}>No. Perjanjian Kredit</th>
          </tr>
        </thead>
        <tbody>
          {tableItems.map((text, index) => (
            <tr key={index}>
              <td className="bast-no">{index + 1}.</td>
              <td className="whitespace-pre-wrap">{text}</td>
              {index === 0 && (
                <td rowSpan={tableItems.length} className="bast-pk">
                  {form.nomorPk || "-"}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>

      <p className="bast-blok text-justify">
        Dengan demikian, terhitung sejak hari dan tanggal sebagaimana disebutkan
        pada awal Berita Acara Serah Terima ini, maka segala hak dan tanggung
        jawab terhadap dokumen sebagaimana tercantum dalam tabel di atas telah
        beralih dari PIHAK PERTAMA kepada PIHAK KEDUA dan PIHAK KEDUA menyatakan
        bertanggung jawab sepenuhnya atas keberadaan dokumen agunan tersebut di
        atas dan membebaskan PIHAK PERTAMA dari segala tuntutan dan gugatan dari
        pihak manapun juga di kemudian hari terkait dengan penyerahan dokumen
        agunan di atas.
      </p>

      <p className="bast-blok text-justify">
        Demikian Berita Acara Serah Terima ini dibuat dan ditandatangani rangkap
        2 (dua) yang masing-masing mempunyai kekuatan hukum yang sama.
      </p>

      {/* Tanda tangan: satu blok, tidak pernah terpotong. */}
      <div className="bast-blok bast-ttd">
        <div>
          <p>PIHAK PERTAMA</p>
          <div className="bast-ruang" />
          <p className="bast-nama">{titleCase(form.pihakPertamaNama) || " "}</p>
          <p>{form.pihakPertamaJabatan}</p>
        </div>
        <div>
          <p>PIHAK KEDUA</p>
          <div
            className="bast-ttd-grid"
            style={{ gridTemplateColumns: `repeat(${kolom}, minmax(0, 1fr))` }}
          >
            {penerima.map((nama, i) => (
              <div key={i}>
                <div
                  className={i < kolom ? "bast-ruang" : "bast-ruang bast-ruang-baris"}
                />
                <p>{nama || " "}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </article>
  );
}

const DRAFT_PAGE_PATH = "/admin/penyerahan-agunan-lunas/draft";
const SERAH_TERIMA_PATH = "/admin/penyerahan-agunan-lunas";
const DEBTOR_COLUMNS =
  "id, nomor_urut, unit_excel, nama_debitur, jaminan_utama, moral_obligasi, nama_mks, nomor_pk, nomor_rekening_pinjaman, nik_debitur, nama_pasangan, nik_pasangan, jenis_pinjaman, bundel_agunan, status_pinjaman, alamat_debitur, alamat_pasangan, agunan_rinci, ada_ht, pihak_lain:agunan_lunas_pihak_lain(nama, nik, hubungan, alamat, created_at)";
const MAX_DROPDOWN = 50;

async function fetchAllRows(buildQuery, size = 1000) {
  const all = [];
  for (let from = 0; ; from += size) {
    const { data, error } = await buildQuery().range(from, from + size - 1);
    if (error) throw error;
    all.push(...(data || []));
    if (!data || data.length < size) break;
  }
  return all;
}

function friendlyError(err, fallback) {
  const code = err?.code;
  const message = String(err?.message || "");
  if (code === "42501" || /row-level security|permission denied/i.test(message))
    return "Anda tidak punya izin untuk aksi ini. Hanya Admin yang dapat menyimpan draft.";
  if (code === "23505") return "Data yang sama sudah ada.";
  if (/failed to fetch|networkerror|load failed/i.test(message))
    return "Koneksi terputus. Periksa internet Anda lalu coba lagi.";
  return message || fallback;
}

function Toast({ toast, onClose }) {
  if (!toast) return null;
  const isError = toast.type === "error";
  return (
    <div className="pointer-events-none fixed inset-x-3 top-3 z-[300] flex justify-center sm:inset-x-auto sm:right-4 sm:top-4 sm:justify-end">
      <style>{`@keyframes bastToastIn{from{opacity:0;transform:translateY(-12px) scale(.98)}to{opacity:1;transform:none}}`}</style>
      <div
        key={toast.id}
        role={isError ? "alert" : "status"}
        style={{ animation: "bastToastIn .22s ease-out" }}
        className={cx(
          "pointer-events-auto flex w-full max-w-md items-start gap-3 rounded-2xl border p-3.5 shadow-xl",
          isError
            ? "border-red-200 bg-red-50 text-red-900"
            : "border-emerald-200 bg-emerald-50 text-emerald-900",
        )}
      >
        <span
          className={cx(
            "mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full",
            isError
              ? "bg-red-100 text-red-600"
              : "bg-emerald-100 text-emerald-600",
          )}
        >
          {isError ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold">{isError ? "Gagal" : "Berhasil"}</p>
          <p className="mt-0.5 break-words text-xs leading-relaxed">
            {toast.message}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup"
          className="shrink-0 rounded-lg p-1 opacity-60 hover:opacity-100"
        >
          <X size={15} />
        </button>
      </div>
    </div>
  );
}

const BASTDocumentMemo = memo(BASTDocument);

/** Preview dokumen BAST: tiap halaman A4 ditampilkan sebagai lembar sendiri
 * lengkap dengan margin atas, bawah, kiri, dan kanan seperti di Word. */
function BastPreview({ form, nomorBast }) {
  const hostRef = useRef(null);
  const ukurRef = useRef(null);
  const [hostWidth, setHostWidth] = useState(0);
  const [fit, setFit] = useState(true);
  const [potongan, setPotongan] = useState([
    { y0: 0, y1: PAGE_PX, tujuan: 0 },
  ]);

  useEffect(() => {
    const el = hostRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    setHostWidth(el.clientWidth);
    const observer = new ResizeObserver(([entry]) =>
      setHostWidth(entry.contentRect.width),
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Ukur salinan dokumen yang tidak terlihat, lalu bagi menjadi halaman.
  useEffect(() => {
    const wadah = ukurRef.current;
    if (!wadah) return;
    const hitung = () => {
      const kertas = wadah.querySelector(".bast-document");
      if (kertas) setPotongan(hitungPotongan(kertas, 1));
    };
    hitung();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(hitung);
    observer.observe(wadah);
    return () => observer.disconnect();
  }, [form, nomorBast]);

  const scale = fit
    ? Math.min(1, Math.max(0.3, (hostWidth || PAPER_PX) / PAPER_PX))
    : 1;
  const tinggiTotal = potongan.length * 1123 + (potongan.length - 1) * 14;

  return (
    <div className="rounded-2xl border border-zinc-200 bg-white p-3 shadow-sm sm:p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-sm font-bold text-zinc-900">
            <Eye size={16} className="text-blue-700" />
            Preview BAST
          </h2>
          <p className="mt-0.5 truncate text-xs text-zinc-500">
            {nomorBast || "Nomor BAST belum diisi"} • {potongan.length} halaman
            A4
          </p>
        </div>
        <div className="inline-flex shrink-0 overflow-hidden rounded-lg border border-zinc-200 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setFit(true)}
            className={cx(
              "px-2.5 py-1.5",
              fit ? "bg-blue-700 text-white" : "bg-white text-zinc-600",
            )}
          >
            Pas layar
          </button>
          <button
            type="button"
            onClick={() => setFit(false)}
            className={cx(
              "px-2.5 py-1.5",
              !fit ? "bg-blue-700 text-white" : "bg-white text-zinc-600",
            )}
          >
            Ukuran asli
          </button>
        </div>
      </div>

      <div
        ref={hostRef}
        className="max-h-[75dvh] overflow-auto rounded-xl bg-zinc-200 p-2"
      >
        <div
          style={{
            width: PAPER_PX * scale,
            height: tinggiTotal * scale,
            margin: "0 auto",
          }}
        >
          <div
            style={{
              width: PAPER_PX,
              transform: `scale(${scale})`,
              transformOrigin: "top left",
            }}
          >
            {potongan.map((p, i) => (
              <div key={i} className="bast-halaman">
                <div
                  style={{
                    position: "absolute",
                    left: 0,
                    top: p.tujuan,
                    width: PAPER_PX,
                    height: p.y1 - p.y0,
                    overflow: "hidden",
                  }}
                >
                  <div
                    style={{
                      position: "absolute",
                      left: 0,
                      top: -p.y0,
                      width: PAPER_PX,
                    }}
                  >
                    <BASTDocumentMemo form={form} nomorBast={nomorBast} />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="bast-ukur" ref={ukurRef} aria-hidden="true">
        <BASTDocumentMemo form={form} nomorBast={nomorBast} />
      </div>
    </div>
  );
}

export default function BastAgunanLunasPage() {
  const { activeUnit } = useUnit();
  const unitCode = activeUnit?.value || "";

  const [rows, setRows] = useState([]);
  const [officers, setOfficers] = useState([]);
  const [unitRow, setUnitRow] = useState(null);
  const [loadingRows, setLoadingRows] = useState(false);
  const [officerLoading, setOfficerLoading] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [search, setSearch] = useState("");
  const [showDebtorList, setShowDebtorList] = useState(false);
  const [showMobilePreview, setShowMobilePreview] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [officerError, setOfficerError] = useState("");
  const [toast, setToast] = useState(null);
  const [draftId, setDraftId] = useState(null);
  const [draftSaved, setDraftSaved] = useState(false);
  const [nomorTouched, setNomorTouched] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const printRef = useRef(null);
  const toastTimer = useRef(null);
  const pendingDebtorRef = useRef(null);
  const pendingDraftRef = useRef(null);

  const previewForm = useDeferredValue(form);

  const showToast = useCallback((message, type = "success") => {
    window.clearTimeout(toastTimer.current);
    setToast({ message, type, id: Date.now() });
    toastTimer.current = window.setTimeout(
      () => setToast(null),
      type === "error" ? 6500 : 3800,
    );
  }, []);
  const notifyErr = useCallback(
    (message) => showToast(message, "error"),
    [showToast],
  );
  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  const nomorBast = useMemo(() => {
    if (form.nomorMode === "MANUAL")
      return form.nomorManual.trim().toUpperCase();
    return `${TEMPLATE_PREFIX}${form.nomorUrut || "..."}/${form.tahun || "..."}`;
  }, [form.nomorMode, form.nomorManual, form.nomorUrut, form.tahun]);

  const previewNomor = useMemo(() => {
    if (previewForm.nomorMode === "MANUAL")
      return previewForm.nomorManual.trim().toUpperCase();
    return `${TEMPLATE_PREFIX}${previewForm.nomorUrut || "..."}/${previewForm.tahun || "..."}`;
  }, [
    previewForm.nomorMode,
    previewForm.nomorManual,
    previewForm.nomorUrut,
    previewForm.tahun,
  ]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLocaleLowerCase("id");
    const matched = q
      ? rows.filter((row) =>
          [
            row.nama_debitur,
            row.nomor_urut,
            row.nama_mks,
            row.bundel_agunan,
            row.nomor_pk,
          ]
            .filter(Boolean)
            .join(" ")
            .toLocaleLowerCase("id")
            .includes(q),
        )
      : rows;
    return matched.slice(0, MAX_DROPDOWN);
  }, [rows, search]);

  const collateralPreview = useMemo(
    () => getCollateralItems(form),
    [
      form.modeAgunan,
      form.daftarAgunan,
      form.keteranganAgunan,
      form.jenisAgunanTeks,
    ],
  );

  // Data dibaca langsung dari Supabase (hanya debitur berstatus Lunas pada unit aktif)
  const loadDebtors = useCallback(async () => {
    setLoadingRows(true);
    setLoadError("");
    try {
      const list = await fetchAllRows(() =>
        supabase
          .from("agunan_lunas_data")
          .select(DEBTOR_COLUMNS)
          .eq("unit_excel", unitCode)
          .eq("status_pinjaman", "PAID_OFF")
          .order("nama_debitur", { ascending: true }),
      );
      setRows(list);
    } catch (error) {
      setRows([]);
      setLoadError(friendlyError(error, "Data debitur gagal dimuat."));
    } finally {
      setLoadingRows(false);
    }
  }, [unitCode]);

  // Datang dari tombol "Proses Pelunasan" (?debtor=ID) atau dari draft (?draft=ID)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("debtor")) pendingDebtorRef.current = params.get("debtor");
    if (params.get("draft")) pendingDraftRef.current = params.get("draft");
  }, []);

  useEffect(() => {
    loadDebtors();
  }, [loadDebtors]);

  useEffect(() => {
    const id = pendingDebtorRef.current;
    if (!id || loadingRows) return;
    if (!rows.length && !loadError) return;
    pendingDebtorRef.current = null;
    window.history.replaceState(null, "", window.location.pathname);
    const row = rows.find((item) => String(item.id) === String(id));
    if (row) {
      chooseDebtor(row);
      showToast(
        `Data ${titleCase(row.nama_debitur)} dari Agunan Lunas sudah terisi otomatis. Lengkapi alamat dan data yang masih kosong.`,
      );
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else if (rows.length) {
      notifyErr(
        "Debitur dari Agunan Lunas tidak ditemukan pada unit aktif. Pastikan unit yang dipilih sudah sesuai.",
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, loadingRows, loadError]);

  // Muat draft untuk diedit (?draft=ID)
  useEffect(() => {
    const id = pendingDraftRef.current;
    if (!id) return;
    pendingDraftRef.current = null;
    window.history.replaceState(null, "", window.location.pathname);
    (async () => {
      try {
        const { data, error } = await supabase
          .from("draft_penyerahan_agunan_lunas")
          .select("id, payload, nomor_bast")
          .eq("id", id)
          .maybeSingle();
        if (error) throw error;
        if (!data?.payload?.form)
          throw new Error("Draft tidak ditemukan atau sudah diproses.");
        const saved = data.payload.form;
        setForm({ ...emptyForm(), ...saved });
        setSearch(saved.debtor?.nama_debitur || "");
        setDraftId(data.id);
        setNomorTouched(true);
        showToast(`Draft ${data.nomor_bast} dimuat. Silakan edit lalu simpan.`);
        window.scrollTo({ top: 0, behavior: "smooth" });
      } catch (error) {
        notifyErr(friendlyError(error, "Draft gagal dimuat."));
      }
    })();
  }, [showToast, notifyErr]);

  useEffect(() => {
    let alive = true;

    async function loadOfficers() {
      setOfficerLoading(true);
      setOfficerError("");
      try {
        const { data: unit, error: unitError } = await supabase
          .from("unit")
          .select("id,nama_unit,kode_unit")
          .eq("kode_unit", unitCode)
          .maybeSingle();

        if (unitError) throw unitError;
        if (!unit) throw new Error("Unit kerja tidak ditemukan.");
        if (alive) setUnitRow(unit);

        const { data, error } = await supabase
          .from("pegawai")
          .select("id,nama,jabatan,jenis_pegawai,aktif")
          .eq("unit_id", unit.id)
          .eq("jenis_pegawai", "PENGAWAS")
          .eq("aktif", true)
          .order("nama", { ascending: true });

        if (error) throw error;
        if (!alive) return;

        setOfficers(data || []);
        setForm((current) => {
          const selected = (data || []).find(
            (p) => String(p.id) === String(current.pihakPertamaId),
          );
          if (current.pihakPertamaManual) {
            return { ...current, unitKerja: unit.nama_unit || unit.kode_unit };
          }
          const officer = selected || data?.[0];
          return {
            ...current,
            unitKerja: unit.nama_unit || unit.kode_unit,
            pihakPertamaId: String(officer?.id || ""),
            pihakPertamaNama: officer?.nama || "",
            pihakPertamaJabatan: officer?.jabatan || "Penyelia Unit",
          };
        });
      } catch (error) {
        if (alive)
          setOfficerError(error.message || "Data Pengawas tidak dapat dimuat.");
      } finally {
        if (alive) setOfficerLoading(false);
      }
    }

    loadOfficers();
    return () => {
      alive = false;
    };
  }, [unitCode]);

  // Saran nomor surat berikutnya dari register Surat Keluar (khusus Admin)
  useEffect(() => {
    if (nomorTouched || draftId || form.nomorMode !== "TEMPLATE") return;
    const year = Number(form.tahun);
    if (!/^\d{4}$/.test(String(form.tahun))) return;
    let alive = true;
    supabase
      .rpc("peek_next_nomor_surat", { p_kode_unit: unitCode, p_tahun: year })
      .then(({ data, error }) => {
        if (!alive || error || !data) return;
        setForm((current) =>
          current.nomorUrut === String(data)
            ? current
            : { ...current, nomorUrut: String(data) },
        );
      });
    return () => {
      alive = false;
    };
  }, [unitCode, form.tahun, form.nomorMode, nomorTouched, draftId]);

  function updateForm(key, value) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function chooseOfficer(value) {
    if (value === "MANUAL") {
      setForm((current) => ({
        ...current,
        pihakPertamaId: "MANUAL",
        pihakPertamaManual: true,
        pihakPertamaNama: "",
        pihakPertamaJabatan: "",
      }));
      return;
    }
    const officer = officers.find((item) => String(item.id) === String(value));
    if (!officer) return;
    setForm((current) => ({
      ...current,
      pihakPertamaId: String(officer.id),
      pihakPertamaManual: false,
      pihakPertamaNama: titleCase(officer.nama || ""),
      pihakPertamaJabatan: officer.jabatan || "Penyelia Unit",
    }));
  }

  function chooseDebtor(row) {
    const rinci = daftarRinci(row.agunan_rinci).map(normAgunan);
    const sumberAlamat = {
      debitur: normAlamat(row.alamat_debitur),
      pasangan: normAlamat(row.alamat_pasangan, SUMBER.DEBITUR),
      pihak: [...(Array.isArray(row.pihak_lain) ? row.pihak_lain : [])]
        .sort((a, b) => String(a.created_at || "").localeCompare(String(b.created_at || "")))
        .map((p) => normAlamat(p.alamat)),
    };
    const pihakUrut = [...(Array.isArray(row.pihak_lain) ? row.pihak_lain : [])].sort((a, b) =>
      String(a.created_at || "").localeCompare(String(b.created_at || "")),
    );
    // alamat orang: ikut debitur -> dicentang "sama dengan debitur", selain itu disalin
    const isiAlamat = (jenis, index, alamatTersimpan) => {
      const efektif = alamatEfektif(jenis, index, sumberAlamat);
      const ikutDebitur =
        alamatTersimpan?.sumber === SUMBER.DEBITUR ||
        (alamatTersimpan?.sumber && efektif === sumberAlamat.debitur);
      return { samaDenganDebitur: Boolean(ikutDebitur), ...ambilAlamat(efektif) };
    };
    const pasangan = row.nama_pasangan?.trim()
      ? [
          {
            ...emptyParty(),
            hubungan: "Istri",
            nama: titleCase(row.nama_pasangan),
            nik: row.nik_pasangan || "",
            ...(row.alamat_pasangan || row.alamat_debitur
              ? isiAlamat("PASANGAN", 0, sumberAlamat.pasangan)
              : {}),
          },
        ]
      : [];
    const pihakLain = pihakUrut.map((p, i) => ({
      ...emptyParty(),
      hubungan: p.hubungan || "",
      nama: titleCase(p.nama),
      nik: p.nik || "",
      ...isiAlamat("PIHAK", i, sumberAlamat.pihak[i]),
    }));
    const alamatDebiturTersimpan = alamatKosong(sumberAlamat.debitur)
      ? null
      : ambilAlamat(sumberAlamat.debitur);

    if (rinci.length) {
      setDraftId(null);
      setDraftSaved(false);
      setForm((current) => ({
        ...current,
        debtor: row,
        nikDebitur: row.nik_debitur || "",
        nomorPk: row.nomor_pk || "",
        alamatDebitur: alamatDebiturTersimpan || current.alamatDebitur,
        keteranganAgunan: getCollateralText(row),
        modeAgunan: "STRUCTURED",
        daftarAgunan: rinci.map((a) =>
          a.jenis === "BPKB"
            ? { ...emptyCollateral("ISI_SENDIRI"), uraian: teksAgunan(a) }
            : {
                ...emptyCollateral(a.jenis),
                nomor: a.nomor,
                namaDokumen: a.atas_nama,
                luas: a.luas,
                desa: a.desa,
                tanggalPembukuan: a.tanggal_pembukuan,
              },
        ),
        pihakKedua: [...pasangan, ...pihakLain],
      }));
      setSearch(row.nama_debitur || "");
      setShowDebtorList(false);
      return;
    }

    const rawCollateral = getCollateralText(row);
    const hasCollateral =
      /\b(?:HM|SHM|NIB|SHM\s*NIB|SURAT\s+KETERANGAN)\b/i.test(rawCollateral);
    const detectedType = /\bNIB\b/i.test(rawCollateral) ? "SHM NIB" : "SHM";

    setDraftId(null);
    setDraftSaved(false);
    setForm((current) => ({
      ...current,
      debtor: row,
      nikDebitur: row.nik_debitur || "",
      nomorPk: row.nomor_pk || "",
      keteranganAgunan: rawCollateral,
      modeAgunan: "TEXT",
      jenisAgunanTeks: detectedType,
      daftarAgunan: hasCollateral ? [] : [],
      alamatDebitur: alamatDebiturTersimpan || current.alamatDebitur,
      pihakKedua: [...pasangan, ...pihakLain],
    }));

    setSearch(row.nama_debitur || "");
    setShowDebtorList(false);
  }

  function updateParty(id, key, value) {
    setForm((current) => {
      const pihak = current.pihakKedua.map((person) => {
        if (person.id !== id) return person;
        const next = { ...person, [key]: value };
        // bukan ibu lagi: lepas ikatan alamat ke ayah
        if (key === "hubungan" && !isIbu(next)) next.samaDenganAyah = false;
        return next;
      });
      return { ...current, pihakKedua: sinkronAlamat(pihak, current.alamatDebitur) };
    });
  }

  function updatePartyAddress(id, address) {
    setForm((current) => ({
      ...current,
      pihakKedua: sinkronAlamat(
        // alamat diketik manual: lepas ikatan ke alamat debitur / ayah
        current.pihakKedua.map((person) =>
          person.id === id ? { ...person, ...address, samaDenganDebitur: false, samaDenganAyah: false } : person,
        ),
        current.alamatDebitur,
      ),
    }));
  }

  // sumber alamat pihak terkait: "" (isi sendiri), "DEBITUR", atau "AYAH" (khusus ibu debitur)
  function setSumberAlamat(person, sumber) {
    setForm((current) => ({
      ...current,
      pihakKedua: sinkronAlamat(
        current.pihakKedua.map((item) =>
          item.id === person.id
            ? { ...item, samaDenganDebitur: sumber === "DEBITUR", samaDenganAyah: sumber === "AYAH" }
            : item,
        ),
        current.alamatDebitur,
      ),
    }));
  }

  function updateDebtorAddress(address) {
    setForm((current) => ({
      ...current,
      alamatDebitur: address,
      pihakKedua: sinkronAlamat(current.pihakKedua, address),
    }));
  }

  function updateCollateral(id, key, value) {
    setForm((current) => ({
      ...current,
      daftarAgunan: current.daftarAgunan.map((item) =>
        item.id === id ? { ...item, [key]: value } : item,
      ),
    }));
  }

  function validate() {
    const fail = (message) => (notifyErr(message), false);
    if (!form.debtor)
      return fail("Pilih debitur dari data Agunan Lunas terlebih dahulu.");
    if (!form.tanggal) return fail("Tanggal BAST wajib diisi.");
    if (!nomorBast.trim() || /\.\.\./.test(nomorBast))
      return fail("Nomor BAST wajib diisi lengkap.");
    if (!form.nikDebitur.trim()) return fail("NIK debitur wajib diisi.");
    if (!form.nomorPk.trim()) return fail("Nomor PK wajib diisi.");
    if (!form.pihakPertamaNama.trim() || !form.pihakPertamaJabatan.trim())
      return fail("Nama dan jabatan pihak pertama wajib diisi.");
    if (
      !form.alamatDebitur.desa ||
      !form.alamatDebitur.kecamatan ||
      !form.alamatDebitur.kabupaten
    )
      return fail("Lengkapi desa, kecamatan, dan kabupaten debitur.");
    if (form.pihakKedua.some((p) => !p.nama.trim()))
      return fail(
        "Lengkapi nama seluruh pihak terkait atau hapus baris yang kosong.",
      );
    if (form.modeAgunan === "TEXT" && !form.keteranganAgunan.trim())
      return fail("Uraian dokumen agunan wajib diisi.");
    if (form.modeAgunan === "STRUCTURED" && !form.daftarAgunan.length)
      return fail("Tambahkan minimal satu dokumen agunan.");
    if (
      form.modeAgunan === "STRUCTURED" &&
      form.daftarAgunan.some(
        (a) =>
          a.jenis !== "ISI_SENDIRI" &&
          (!a.nomor.trim() || !a.namaDokumen.trim()),
      )
    )
      return fail("Lengkapi nomor dokumen dan nama pada dokumen agunan.");
    return true;
  }

  /* ---------------- Simpan ke Draft ---------------- */
  async function saveDraft() {
    if (savingDraft || !validate()) return;
    if (!unitRow?.id)
      return notifyErr("Data unit belum termuat. Coba lagi sebentar.");
    if (
      form.nomorMode === "TEMPLATE" &&
      (!/^\d+$/.test(form.nomorUrut) || !/^\d{4}$/.test(form.tahun))
    )
      return notifyErr("Nomor urut dan tahun BAST harus berupa angka.");

    setSavingDraft(true);
    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();
      if (authError || !user)
        throw new Error("Sesi login tidak ditemukan. Silakan login kembali.");

      const isTemplate = form.nomorMode === "TEMPLATE";
      const nomorUrut = isTemplate ? Number(form.nomorUrut) : null;
      const tahun = isTemplate ? Number(form.tahun) : null;

      // Cegah nomor surat ganda (register Surat Keluar dan draft lain)
      if (isTemplate) {
        const [used, drafts] = await Promise.all([
          supabase
            .from("surat_keluar")
            .select("id", { count: "exact", head: true })
            .eq("unit_id", unitRow.id)
            .eq("tahun", tahun)
            .eq("nomor_urut", nomorUrut),
          supabase
            .from("draft_penyerahan_agunan_lunas")
            .select("id, agunan_lunas_id, nama_debitur")
            .eq("unit_id", unitRow.id)
            .eq("tahun_surat", tahun)
            .eq("nomor_urut_surat", nomorUrut),
        ]);
        if (used.error) throw used.error;
        if (drafts.error) throw drafts.error;
        if ((used.count || 0) > 0)
          throw new Error(
            `Nomor surat ${nomorUrut}/${tahun} sudah dipakai di register Surat Keluar. Ganti nomor urut.`,
          );
        const clash = (drafts.data || []).find(
          (d) => d.id !== draftId && d.agunan_lunas_id !== form.debtor.id,
        );
        if (clash)
          throw new Error(
            `Nomor ${nomorUrut}/${tahun} sudah dipakai draft ${titleCase(clash.nama_debitur)}. Ganti nomor urut.`,
          );
      }

      const items = getCollateralItems(form);
      const debtor = form.debtor;
      const payload = {
        version: 1,
        form: {
          ...form,
          debtor: {
            id: debtor.id,
            nomor_urut: debtor.nomor_urut,
            nama_debitur: debtor.nama_debitur,
            nama_mks: debtor.nama_mks,
            bundel_agunan: debtor.bundel_agunan,
            jenis_pinjaman: debtor.jenis_pinjaman,
            jaminan_utama: debtor.jaminan_utama,
            moral_obligasi: debtor.moral_obligasi,
            nomor_pk: debtor.nomor_pk,
            nomor_rekening_pinjaman: debtor.nomor_rekening_pinjaman,
            nik_debitur: debtor.nik_debitur,
            nama_pasangan: debtor.nama_pasangan,
            nik_pasangan: debtor.nik_pasangan,
          },
        },
        ringkasan: {
          nomor_bast: nomorBast,
          tanggal: form.tanggal,
          unit_kerja: form.unitKerja,
          pihak_pertama: {
            nama: titleCase(form.pihakPertamaNama),
            jabatan: form.pihakPertamaJabatan,
          },
          debitur: {
            nama: titleCase(debtor.nama_debitur),
            nik: form.nikDebitur,
            alamat: addressText(form.alamatDebitur),
            nomor_pk: form.nomorPk,
            nomor_rekening_pinjaman: debtor.nomor_rekening_pinjaman || "",
          },
          pihak_kedua: form.pihakKedua.map((p) => ({
            hubungan: titleCase(p.hubungan),
            nama: titleCase(p.nama),
            nik: p.nik,
            alamat: addressText(p),
          })),
          agunan: items,
        },
      };

      const row = {
        unit_id: unitRow.id,
        agunan_lunas_id: debtor.id,
        nama_debitur: titleCase(debtor.nama_debitur),
        nomor_rekening_pinjaman: debtor.nomor_rekening_pinjaman || null,
        nomor_pk: form.nomorPk.trim(),
        nomor_bast: nomorBast,
        nomor_bast_mode: form.nomorMode,
        nomor_urut_surat: nomorUrut,
        tahun_surat: tahun,
        tanggal_bast: form.tanggal,
        payload,
        updated_by: user.id,
        updated_at: new Date().toISOString(),
      };

      let savedId = draftId;
      if (draftId) {
        const { data, error } = await supabase
          .from("draft_penyerahan_agunan_lunas")
          .update(row)
          .eq("id", draftId)
          .select("id");
        if (error) throw error;
        if (!data?.length)
          throw new Error(
            "Draft tidak ditemukan atau sudah diproses. Muat ulang halaman.",
          );
      } else {
        const { data, error } = await supabase
          .from("draft_penyerahan_agunan_lunas")
          .upsert(
            { ...row, created_by: user.id },
            { onConflict: "agunan_lunas_id" },
          )
          .select("id")
          .single();
        if (error) throw error;
        savedId = data.id;
      }
      setDraftId(savedId);
      setDraftSaved(true);
      showToast(
        `Draft BAST ${titleCase(debtor.nama_debitur)} (${nomorBast}) berhasil disimpan.`,
      );
    } catch (error) {
      notifyErr(friendlyError(error, "Draft gagal disimpan."));
    } finally {
      setSavingDraft(false);
    }
  }

  async function downloadPdf() {
    if (!validate()) return;
    setDownloading(true);
    try {
      const kertas = printRef.current?.querySelector(".bast-document");
      if (!kertas) throw new Error("Dokumen BAST belum siap.");
      await buatPdfBast(
        kertas,
        `BAST-Agunan-Lunas-${nomorBast.replace(/[^\w.-]/g, "-")}.pdf`,
      );
      showToast("PDF BAST berhasil dibuat.");
    } catch (error) {
      console.error("PDF BAST:", error);
      notifyErr(
        "Unduhan PDF otomatis gagal. Gunakan Cetak / Simpan sebagai PDF.",
      );
    } finally {
      setDownloading(false);
    }
  }

  function printPdf() {
    if (!validate()) return;
    window.print();
  }

  const collateralTypeOptions = [
    { value: "SHM", label: "SHM" },
    { value: "SHM NIB", label: "SHM NIB" },
    { value: "SURAT KETERANGAN", label: "Surat Keterangan" },
  ];

  return (
    <main className="w-full min-w-0 text-zinc-900">
      <div className="mx-auto max-w-7xl space-y-5">
        <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-blue-800">
              <FileText size={22} />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight sm:text-2xl">
                BAST Agunan Lunas
              </h1>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={DRAFT_PAGE_PATH}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-sm font-semibold text-blue-800 hover:bg-blue-100"
            >
              <FolderOpen size={16} />
              Draft Penyerahan
            </Link>
            <div className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm">
              <span className="text-zinc-500">Unit aktif: </span>
              <strong>{unitCode}</strong>
            </div>
          </div>
        </header>

        {draftSaved && draftId && (
          <div className="flex flex-col gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 sm:flex-row sm:items-center sm:justify-between">
            <span className="flex items-center gap-2">
              <CheckCircle2 size={17} className="shrink-0" />
              Draft tersimpan. Lanjutkan di halaman Draft Penyerahan untuk
              mengunggah bukti foto.
            </span>
            <Link
              href={DRAFT_PAGE_PATH}
              className="inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
            >
              Buka Draft
              <ArrowRight size={14} />
            </Link>
          </div>
        )}

        <button
          type="button"
          onClick={() => setShowMobilePreview((v) => !v)}
          className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-blue-200 bg-white px-4 py-3 text-sm font-semibold text-blue-800 lg:hidden"
        >
          <Eye size={17} />
          {showMobilePreview
            ? "Sembunyikan preview BAST"
            : "Lihat preview BAST"}
        </button>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.95fr)] lg:items-start">
          {/* KOLOM FORM */}
          <div className="min-w-0 space-y-5">
            <Section
              number="01"
              title="Pilih Debitur"
              description="Sumber data dari Agunan Lunas (status Lunas). Daftar diurutkan berdasarkan nama A–Z."
            >
              <div className="relative sm:col-span-2">
                <label className="mb-1.5 block text-sm font-medium text-zinc-700">
                  Cari nama, nomor, MKS, atau bundel debitur
                </label>
                <div className="relative">
                  <Search
                    size={18}
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400"
                  />
                  <input
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setShowDebtorList(true);
                      if (
                        form.debtor &&
                        e.target.value !== form.debtor.nama_debitur
                      )
                        updateForm("debtor", null);
                    }}
                    onFocus={() => setShowDebtorList(true)}
                    placeholder="Ketik nama debitur..."
                    className="min-h-12 w-full rounded-xl border border-zinc-300 bg-white py-3 pl-10 pr-10 text-sm outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-500/10"
                  />
                  {search && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearch("");
                        updateForm("debtor", null);
                        setShowDebtorList(true);
                      }}
                      className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-zinc-400 hover:bg-zinc-100"
                    >
                      <X size={16} />
                    </button>
                  )}
                </div>

                {showDebtorList && (
                  <div className="absolute z-30 mt-2 max-h-72 w-full overflow-y-auto rounded-xl border border-zinc-200 bg-white shadow-xl">
                    {loadingRows ? (
                      <div className="flex items-center gap-2 p-4 text-sm text-zinc-500">
                        <Loader2 size={16} className="animate-spin" />
                        Memuat data debitur...
                      </div>
                    ) : loadError ? (
                      <div className="p-4 text-sm text-red-600">
                        {loadError}
                      </div>
                    ) : filteredRows.length === 0 ? (
                      <div className="p-4 text-sm text-zinc-500">
                        Debitur tidak ditemukan.
                      </div>
                    ) : (
                      filteredRows.map((row) => (
                        <button
                          type="button"
                          key={row.id}
                          onClick={() => chooseDebtor(row)}
                          className="block w-full border-b border-zinc-100 px-4 py-3 text-left last:border-0 hover:bg-blue-50"
                        >
                          <span className="block text-sm font-semibold text-zinc-900">
                            {row.nama_debitur}
                          </span>
                          <span className="mt-1 block text-xs leading-5 text-zinc-500">
                            {getDebtorLabel(row)}
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>

              {form.debtor && (
                <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 sm:col-span-2">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-blue-700">
                        Debitur terpilih
                      </p>
                      <p className="mt-1 font-bold text-zinc-900">
                        {titleCase(form.debtor.nama_debitur)}
                      </p>
                      <p className="mt-1 text-xs leading-5 text-zinc-600">
                        {getDebtorLabel(form.debtor)}
                      </p>
                      {form.debtor.nomor_rekening_pinjaman && (
                        <p className="mt-1 text-xs text-zinc-600">
                          Rekening: {form.debtor.nomor_rekening_pinjaman}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        updateForm("debtor", null);
                        setSearch("");
                      }}
                      className="rounded-lg p-2 text-zinc-500 hover:bg-white"
                    >
                      <X size={17} />
                    </button>
                  </div>
                </div>
              )}
            </Section>

            <Section
              number="02"
              title="Informasi BAST"
              description="Atur nomor dan tanggal berita acara."
            >
              <div className="grid grid-cols-1 gap-3 sm:col-span-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => updateForm("nomorMode", "TEMPLATE")}
                  className={cx(
                    "rounded-xl border p-3 text-left",
                    form.nomorMode === "TEMPLATE"
                      ? "border-blue-500 bg-blue-50 ring-2 ring-blue-100"
                      : "border-zinc-200 bg-white",
                  )}
                >
                  <span className="block text-sm font-semibold">
                    Nomor template
                  </span>
                  <span className="mt-1 block text-xs text-zinc-500">
                    NRF.R02.JBI.JKK/nomor/tahun
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => updateForm("nomorMode", "MANUAL")}
                  className={cx(
                    "rounded-xl border p-3 text-left",
                    form.nomorMode === "MANUAL"
                      ? "border-blue-500 bg-blue-50 ring-2 ring-blue-100"
                      : "border-zinc-200 bg-white",
                  )}
                >
                  <span className="block text-sm font-semibold">
                    Nomor manual
                  </span>
                  <span className="mt-1 block text-xs text-zinc-500">
                    Isi nomor bebas
                  </span>
                </button>
              </div>

              {form.nomorMode === "TEMPLATE" ? (
                <>
                  <Field
                    label="Nomor urut"
                    value={form.nomorUrut}
                    onChange={(v) => {
                      setNomorTouched(true);
                      updateForm("nomorUrut", v.replace(/\D/g, ""));
                    }}
                    required
                    inputMode="numeric"
                    placeholder="Terisi otomatis dari Surat Keluar"
                  />
                  <Field
                    label="Tahun"
                    value={form.tahun}
                    onChange={(v) =>
                      updateForm("tahun", v.replace(/\D/g, "").slice(0, 4))
                    }
                    required
                    inputMode="numeric"
                    maxLength={4}
                  />
                  <div className="rounded-xl bg-zinc-50 p-3 sm:col-span-2">
                    <p className="text-xs font-medium text-zinc-500">
                      Nomor yang akan digunakan
                    </p>
                    <p className="mt-1 break-all text-sm font-bold">
                      {nomorBast}
                    </p>
                  </div>
                </>
              ) : (
                <Field
                  label="Nomor BAST manual"
                  value={form.nomorManual}
                  onChange={(v) => updateForm("nomorManual", v.toUpperCase())}
                  required
                  className="sm:col-span-2"
                />
              )}
              <Field
                label="Tanggal BAST"
                type="date"
                value={form.tanggal}
                onChange={(v) => updateForm("tanggal", v)}
                required
              />
            </Section>

            <Section
              number="03"
              title="Pihak Pertama"
              description="Pilih pegawai dengan status Pengawas. Pilihan terakhir dapat digunakan untuk mengisi nama sendiri."
            >
              <SelectField
                label="Nama Pengawas"
                value={form.pihakPertamaId}
                onChange={chooseOfficer}
                required
                disabled={officerLoading}
                options={[
                  {
                    value: "",
                    label: officerLoading
                      ? "Memuat Pengawas..."
                      : "Pilih Pengawas",
                  },
                  ...officers.map((p) => ({
                    value: String(p.id),
                    label: `${p.nama}${p.jabatan ? ` — ${p.jabatan}` : ""}`,
                  })),
                  { value: "MANUAL", label: "Isi Sendiri" },
                ]}
              />
              <Field
                label="Nama pihak pertama"
                value={form.pihakPertamaNama}
                onChange={(v) => updateForm("pihakPertamaNama", v)}
                required
                readOnly={!form.pihakPertamaManual}
                title
              />
              <Field
                label="Jabatan"
                value={form.pihakPertamaJabatan}
                onChange={(v) => updateForm("pihakPertamaJabatan", v)}
                required
                title
                readOnly={!form.pihakPertamaManual}
              />
              <Field
                label="Unit Kerja"
                value={form.unitKerja}
                onChange={(v) => updateForm("unitKerja", v)}
                required
                readOnly
              />
              {officerError && (
                <p className="text-xs text-amber-700 sm:col-span-2">
                  {officerError}
                </p>
              )}
            </Section>

            <Section
              number="04"
              title="Data Debitur"
              description="NIK, nomor PK, dan alamat yang dicantumkan dalam BAST."
            >
              <Field
                label="NIK Debitur"
                value={form.nikDebitur}
                onChange={(v) =>
                  updateForm("nikDebitur", v.replace(/\D/g, "").slice(0, 16))
                }
                maxLength={16}
                inputMode="numeric"
                required
              />
              <Field
                label="Nomor Perjanjian Kredit (PK)"
                value={form.nomorPk}
                onChange={(v) => updateForm("nomorPk", v.toUpperCase())}
                required
              />
              <div className="sm:col-span-2">
                <AddressFields
                  value={form.alamatDebitur}
                  onChange={updateDebtorAddress}
                />
              </div>
            </Section>

            <Section
              number="05"
              title="Pihak Kedua / Pihak Terkait"
              description="Tambahkan istri, ayah, orang tua, atau pihak lain yang ikut menerima agunan."
            >
              {form.pihakKedua.map((person, index) => (
                <div
                  key={person.id}
                  className="space-y-4 rounded-xl border border-zinc-200 p-4 sm:col-span-2 sm:p-5"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <Users size={17} className="text-blue-700" />
                      <h3 className="text-sm font-bold">
                        Pihak Terkait {index + 1}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={async (klik) => { if (!(await konfirmasiHapus("pihak ini"))) return; (() =>
                        setForm((c) => ({
                          ...c,
                          pihakKedua: c.pihakKedua
                            .filter((p) => p.id !== person.id)
                            .map((p) =>
                              isAyah(person) && p.samaDenganAyah
                                ? { ...p, samaDenganAyah: false }
                                : p,
                            ),
                        })))(klik); }}
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-2 text-xs font-semibold text-red-600 hover:bg-red-50"
                    >
                      <Trash2 size={14} />
                      Hapus
                    </button>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <Field
                        label="Hubungan dengan debitur"
                        value={person.hubungan}
                        onChange={(v) => updateParty(person.id, "hubungan", v)}
                        placeholder="Contoh: Istri / Ayah Debitur"
                        required
                        title
                      />
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {HUBUNGAN_CEPAT.map((h) => (
                          <button
                            key={h}
                            type="button"
                            onClick={() => updateParty(person.id, "hubungan", h)}
                            className={cx(
                              "rounded-full border px-2.5 py-1 text-[11px] font-semibold",
                              person.hubungan === h
                                ? "border-blue-600 bg-blue-600 text-white"
                                : "border-zinc-200 bg-white text-zinc-600 hover:border-blue-300",
                            )}
                          >
                            {h}
                          </button>
                        ))}
                      </div>
                    </div>
                    <Field
                      label="Nama lengkap"
                      value={person.nama}
                      onChange={(v) => updateParty(person.id, "nama", v)}
                      required
                      title
                    />
                    <Field
                      label="NIK"
                      value={person.nik}
                      onChange={(v) =>
                        updateParty(
                          person.id,
                          "nik",
                          v.replace(/\D/g, "").slice(0, 16),
                        )
                      }
                      maxLength={16}
                      inputMode="numeric"
                    />
                  </div>
                  {(() => {
                    const ayah = form.pihakKedua.find(isAyah);
                    const bisaIkutAyah = isIbu(person) && ayah && ayah.id !== person.id;
                    const sumber = person.samaDenganAyah ? "AYAH" : person.samaDenganDebitur ? "DEBITUR" : "";
                    const opsi = [
                      ["DEBITUR", "Sesuai alamat debitur"],
                      ...(bisaIkutAyah ? [["AYAH", "Sesuai alamat ayah debitur"]] : []),
                    ];
                    return (
                      <div className="flex flex-wrap gap-2">
                        {opsi.map(([k, l]) => (
                          <button
                            key={k}
                            type="button"
                            onClick={() => setSumberAlamat(person, sumber === k ? "" : k)}
                            className={cx(
                              "inline-flex min-h-11 items-center gap-1.5 rounded-lg border px-3 text-sm font-semibold",
                              sumber === k
                                ? "border-blue-600 bg-blue-50 text-blue-800"
                                : "border-zinc-200 bg-white text-zinc-700 hover:border-blue-300",
                            )}
                          >
                            <span
                              className={cx(
                                "h-3.5 w-3.5 rounded-full border-2",
                                sumber === k ? "border-blue-600 bg-blue-600" : "border-zinc-300",
                              )}
                            />
                            {l}
                          </button>
                        ))}
                        {isIbu(person) && !bisaIkutAyah ? (
                          <p className="w-full text-xs text-zinc-500">
                            Tambahkan pihak Ayah Debitur untuk bisa memakai alamat ayah.
                          </p>
                        ) : null}
                      </div>
                    );
                  })()}
                  <div className="border-t border-zinc-100 pt-4">
                    <p className="mb-3 text-sm font-semibold text-zinc-700">
                      Alamat pihak terkait
                    </p>
                    <AddressFields
                      value={person}
                      onChange={(v) => updatePartyAddress(person.id, v)}
                    />
                    {person.samaDenganDebitur && (
                      <p className="mt-2 text-xs text-blue-700">
                        Alamat mengikuti perubahan alamat debitur.
                      </p>
                    )}
                    {person.samaDenganAyah && (
                      <p className="mt-2 text-xs text-blue-700">
                        Alamat mengikuti perubahan alamat ayah debitur.
                      </p>
                    )}
                  </div>
                </div>
              ))}
              <button
                type="button"
                onClick={() =>
                  setForm((c) => ({
                    ...c,
                    pihakKedua: [...c.pihakKedua, emptyParty()],
                  }))
                }
                className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-blue-300 bg-blue-50/50 px-4 py-3 text-sm font-semibold text-blue-800 hover:bg-blue-50 sm:col-span-2"
              >
                <Plus size={17} />
                Tambah Pihak Terkait
              </button>
            </Section>

            <Section
              number="06"
              title="Dokumen Agunan"
              description="Uraian dari data Agunan Lunas dapat dipertahankan, lalu awalan jenis dokumen disesuaikan dengan pilihan Anda."
            >
              <div className="rounded-xl bg-zinc-50 p-3 text-xs leading-5 text-zinc-600 sm:col-span-2">
                <strong>Sumber keterangan:</strong>{" "}
                {form.debtor
                  ? getCollateralText(form.debtor) ||
                    "Tidak ada uraian dari data sumber."
                  : "Pilih debitur terlebih dahulu."}
              </div>

              <div className="flex flex-wrap gap-2 sm:col-span-2">
                <button
                  type="button"
                  onClick={() => updateForm("modeAgunan", "TEXT")}
                  className={cx(
                    "rounded-xl border px-4 py-2.5 text-sm font-semibold",
                    form.modeAgunan === "TEXT"
                      ? "border-blue-500 bg-blue-50 text-blue-800"
                      : "border-zinc-200 bg-white",
                  )}
                >
                  Uraian dari data sumber
                </button>
                <button
                  type="button"
                  onClick={() => updateForm("modeAgunan", "STRUCTURED")}
                  className={cx(
                    "rounded-xl border px-4 py-2.5 text-sm font-semibold",
                    form.modeAgunan === "STRUCTURED"
                      ? "border-blue-500 bg-blue-50 text-blue-800"
                      : "border-zinc-200 bg-white",
                  )}
                >
                  Isi dokumen satu per satu
                </button>
              </div>

              {form.modeAgunan === "TEXT" ? (
                <>
                  <SelectField
                    label="Jenis agunan untuk uraian"
                    value={form.jenisAgunanTeks}
                    onChange={(v) => updateForm("jenisAgunanTeks", v)}
                    options={collateralTypeOptions}
                  />
                  <label className="block sm:col-span-2">
                    <span className="mb-1.5 block text-sm font-medium text-zinc-700">
                      Uraian dokumen agunan
                    </span>
                    <textarea
                      rows={6}
                      value={form.keteranganAgunan}
                      onChange={(e) =>
                        updateForm("keteranganAgunan", e.target.value)
                      }
                      placeholder="Uraian dokumen agunan yang diserahkan..."
                      className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-3 text-sm leading-6 outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-500/10"
                    />
                    <span className="mt-2 block text-xs text-zinc-500">
                      Pratinjau tabel ({collateralPreview.length || 0} dokumen).
                      Pisahkan dokumen dengan koma sebelum kata SHM / SHM NIB /
                      Surat Keterangan, atau dengan baris baru:
                    </span>
                    {collateralPreview.length > 0 && (
                      <ol className="mt-1 space-y-1 rounded-xl bg-zinc-50 p-3 text-xs leading-5 text-zinc-700">
                        {collateralPreview.map((text, index) => (
                          <li key={index} className="flex gap-2">
                            <span className="shrink-0 font-semibold">
                              {index + 1}.
                            </span>
                            <span className="min-w-0 break-words">{text}</span>
                          </li>
                        ))}
                      </ol>
                    )}
                  </label>
                </>
              ) : (
                <>
                  {form.daftarAgunan.map((item, index) => (
                    <div
                      key={item.id}
                      className="space-y-3 rounded-xl border border-zinc-200 p-4 sm:col-span-2"
                    >
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-bold">
                          Dokumen Agunan {index + 1}
                        </h3>
                        <button
                          type="button"
                          onClick={async (klik) => { if (!(await konfirmasiHapus("agunan ini"))) return; (() =>
                            updateForm(
                              "daftarAgunan",
                              form.daftarAgunan.filter((a) => a.id !== item.id),
                            ))(klik); }}
                          className="rounded-lg p-2 text-red-600 hover:bg-red-50"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                      <SelectField
                        label="Jenis agunan"
                        value={item.jenis}
                        onChange={(v) => updateCollateral(item.id, "jenis", v)}
                        options={[
                          ...collateralTypeOptions,
                          { value: "ISI_SENDIRI", label: "Isi Sendiri" },
                        ]}
                      />
                      {item.jenis === "ISI_SENDIRI" ? (
                        <label className="block">
                          <span className="mb-1.5 block text-sm font-medium text-zinc-700">
                            Uraian dokumen
                          </span>
                          <textarea
                            rows={3}
                            value={item.uraian}
                            onChange={(e) =>
                              updateCollateral(
                                item.id,
                                "uraian",
                                e.target.value,
                              )
                            }
                            className="w-full rounded-xl border border-zinc-300 p-3 text-sm"
                          />
                        </label>
                      ) : (
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <Field
                            label="Nomor dokumen"
                            value={item.nomor}
                            onChange={(v) =>
                              updateCollateral(item.id, "nomor", v)
                            }
                            placeholder="Contoh: 120 atau 0013"
                            required
                          />
                          <Field
                            label="Nama pada dokumen"
                            value={item.namaDokumen}
                            onChange={(v) =>
                              updateCollateral(item.id, "namaDokumen", v)
                            }
                            placeholder="Boleh lebih dari satu nama"
                            title
                            required
                          />
                          <Field
                            label="Luas agunan (M²)"
                            value={item.luas}
                            onChange={(v) =>
                              updateCollateral(item.id, "luas", v)
                            }
                            placeholder="Contoh: 10.546"
                            numberFormat
                          />
                          <Field
                            label="Desa agunan"
                            value={item.desa}
                            onChange={(v) =>
                              updateCollateral(item.id, "desa", v)
                            }
                            title
                          />
                          <Field
                            label="Tanggal pembukuan"
                            type="date"
                            value={item.tanggalPembukuan}
                            onChange={(v) =>
                              updateCollateral(item.id, "tanggalPembukuan", v)
                            }
                          />
                        </div>
                      )}
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() =>
                      updateForm("daftarAgunan", [
                        ...form.daftarAgunan,
                        emptyCollateral(),
                      ])
                    }
                    className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-blue-300 bg-blue-50/50 px-4 py-3 text-sm font-semibold text-blue-800 sm:col-span-2"
                  >
                    <Plus size={16} />
                    Tambah Dokumen Agunan
                  </button>
                </>
              )}
            </Section>

            <div className="sticky bottom-2 z-20 flex flex-col gap-2 rounded-2xl border border-zinc-200 bg-white/95 p-3 shadow-lg backdrop-blur sm:flex-row sm:flex-wrap sm:justify-end">
              <button
                type="button"
                onClick={saveDraft}
                disabled={savingDraft}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60 sm:order-last"
              >
                {savingDraft ? (
                  <Loader2 size={17} className="animate-spin" />
                ) : (
                  <Save size={17} />
                )}
                {savingDraft
                  ? "Menyimpan..."
                  : draftId
                    ? "Perbarui Draft"
                    : "Simpan ke Draft"}
              </button>
              <button
                type="button"
                onClick={printPdf}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-zinc-300 bg-white px-5 py-3 text-sm font-semibold text-zinc-800 hover:bg-zinc-50"
              >
                <FileText size={17} />
                Cetak / Simpan PDF
              </button>
              <button
                type="button"
                onClick={downloadPdf}
                disabled={downloading}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-blue-700 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
              >
                {downloading ? (
                  <Loader2 size={17} className="animate-spin" />
                ) : (
                  <Download size={17} />
                )}
                {downloading ? "Membuat PDF..." : "Unduh PDF"}
              </button>
            </div>
          </div>

          {/* KOLOM PREVIEW */}
          <aside
            className={cx(
              "min-w-0 lg:sticky lg:top-4 lg:block lg:max-h-[calc(100dvh-2rem)] lg:overflow-y-auto",
              showMobilePreview ? "block" : "hidden",
            )}
          >
            <BastPreview form={previewForm} nomorBast={previewNomor} />
          </aside>
        </div>
      </div>

      {/* AREA DOKUMEN UNTUK CETAK DAN PDF */}
      <div className="bast-print-area" ref={printRef}>
        <BASTDocument form={form} nomorBast={nomorBast} />
      </div>

      <Toast toast={toast} onClose={() => setToast(null)} />

      <style jsx global>{`
        .bast-document {
          position: relative;
          box-sizing: border-box;
          width: 794px;
          min-height: 1123px;
          margin: 0 auto;
          padding: 96px;
          background: #fff;
          color: #000;
          font-family: "Times New Roman", Times, serif;
          font-size: 16px;
          line-height: 1.22;
        }

        /* Lembar kertas pada preview: satu lembar = satu halaman A4. */
        .bast-halaman {
          position: relative;
          width: 794px;
          height: 1123px;
          overflow: hidden;
          background: #fff;
          box-shadow: 0 1px 6px rgba(0, 0, 0, 0.22);
        }
        .bast-halaman + .bast-halaman {
          margin-top: 14px;
        }
        .bast-ukur {
          position: fixed;
          left: -20000px;
          top: 0;
          width: 794px;
          visibility: hidden;
          pointer-events: none;
        }

        .bast-logo {
          position: absolute;
          z-index: 2;
          top: 22px;
          right: 44px;
          display: block;
          width: 186px;
          height: auto;
          max-width: none;
        }

        .bast-heading {
          padding-top: 24px;
          text-align: center;
        }
        .bast-heading h1 {
          margin: 0;
          font-size: 16px;
          font-weight: bold;
          line-height: 1.25;
        }

        .bast-document .bast-blok {
          margin-top: 16px;
        }
        .bast-heading + .bast-blok {
          margin-top: 20px;
        }

        .bast-identity {
          width: 100%;
          border-collapse: collapse;
          table-layout: fixed;
        }
        .bast-identity td {
          padding: 0 3px 0 0;
          vertical-align: top;
          overflow-wrap: anywhere;
        }
        .bast-identity td:first-child {
          width: 96px;
        }
        .bast-identity td:nth-child(2) {
          width: 14px;
        }

        .bast-collateral {
          width: 100%;
          margin-top: 10px;
          border-collapse: collapse;
          table-layout: fixed;
        }
        .bast-collateral th,
        .bast-collateral td {
          border: 1px solid #000;
          padding: 2px 6px;
          vertical-align: top;
          overflow-wrap: anywhere;
        }
        .bast-collateral th {
          font-size: 14.67px;
          font-weight: bold;
          text-align: center;
        }
        .bast-collateral td {
          font-size: 12px;
          line-height: 1.3;
        }
        .bast-collateral td.bast-no {
          text-align: center;
        }
        .bast-collateral td.bast-pk {
          text-align: center;
          vertical-align: middle;
        }

        .bast-ttd {
          display: grid;
          grid-template-columns: 250px 1fr;
        }
        .bast-ttd p {
          margin: 0;
        }
        .bast-ruang {
          height: 53px;
        }
        /* Baris tanda tangan kedua dst. diberi ruang sekitar 2,6 cm. */
        .bast-ruang-baris {
          height: 100px;
        }
        .bast-nama {
          text-decoration: underline;
        }
        .bast-ttd-grid {
          display: grid;
          column-gap: 12px;
          padding-right: 8px;
        }
        .bast-ttd-grid p {
          overflow-wrap: anywhere;
        }

        .bast-print-area {
          position: fixed;
          left: -20000px;
          top: 0;
          width: 794px;
          background: white;
          z-index: -1;
        }

        @media print {
          @page {
            size: A4 portrait;
            margin: 25.4mm;
          }

          html,
          body {
            margin: 0 !important;
            padding: 0 !important;
            background: #fff !important;
          }

          body * {
            visibility: hidden !important;
          }

          .bast-print-area,
          .bast-print-area * {
            visibility: visible !important;
          }

          .bast-print-area {
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            z-index: 999999 !important;
          }

          .bast-document {
            width: 100% !important;
            min-height: 0 !important;
            margin: 0 !important;
            padding: 0 !important;
            font-size: 12pt !important;
            box-shadow: none !important;
          }

          .bast-logo {
            top: -20mm !important;
            right: -22mm !important;
            width: 49mm !important;
          }

          .bast-blok,
          .bast-collateral tr {
            break-inside: avoid !important;
            page-break-inside: avoid !important;
          }
        }
      `}</style>
    </main>
  );
}
