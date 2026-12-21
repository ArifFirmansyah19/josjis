"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Building2,
  Copy,
  Database,
  FileDown,
} from "lucide-react";
import { useUnit } from "@/components/UnitContext";
import { supabase } from "@/lib/supabase";
import { UNIT_KODE_BY_UUID, UNIT_UUID } from "@/app/admin/pk/constants/pkConstants";
import { PERTANYAAN_KESEHATAN, buatPdfMagi } from "./magiPdf";
import PkPickerModal from "./PkPickerModal";
import PratinjauMagi from "./PratinjauMagi";
import { cariUnit, daftarUnit, namaUnit } from "@/lib/unit";

const todayLocal = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
};
const EMPTY = {
  unitCode: "",
  nomorAplikasi: "",
  nama: "",
  nik: "",
  tempatLahir: "",
  tanggalLahir: "",
  jenisKelamin: "L",
  jenisKredit: "KUR",
  jalan: "",
  rt: "",
  rw: "",
  desa: "",
  kecamatan: "",
  kabupaten: "",
  provinsi: "Jambi",
  namaKantor: "",
  alamatKantor: "",
  telepon: "",
  handphone: "",
  email: "",
  profesi: "",
  profesiLainnya: "",
  jabatan: "",
  jabatanLainnya: "",
  tenorBulan: "60",
  tanggalMulai: todayLocal(),
  limitKredit: "",
  petugasId: "",
  petugasNama: "",
  tempatTtd: "Kuamang Kuning",
  tanggalTtd: todayLocal(),
  // terisi "Tidak"; diganti bila jawaban calon tertanggung berbeda
  kesehatan1: "TIDAK",
  kesehatan2: "TIDAK",
  kesehatan3: "TIDAK",
};
const JABATAN = ["Petani", "Wiraswasta", "Pemilik Toko"];
const KOLOM_PK =
  "id, unit_id, nama_debitur, nomor_ktp, tempat_lahir, tanggal_lahir, jenis_kelamin, profesi, nomor_handphone, " +
  "nomor_aplikasi, alamat_jalan, rt, rw, alamat_desa_kelurahan, alamat_kecamatan, alamat_kabupaten, nomor_pk, tanggal_pk, " +
  "jenis_pengajuan_kredit, addendum_ke, limit_kredit, jangka_waktu, mks:mks_id(pegawai_id)";

// pekerjaan di Data PK -> kotak Jenis Profesi di formulir
const jenisProfesi = (profesi) => {
  const p = String(profesi || "").toLowerCase();
  if (!p) return "";
  if (/\b(pns|asn|bumn|bumd|pppk|guru)\b/.test(p)) return "PNS/BUMN";
  if (/\b(tni|polri|polisi)\b/.test(p)) return "TNI/Polri";
  if (/swasta|wirausaha|dagang|toko/.test(p)) return "Swasta/Wiraswasta";
  if (/dokter|pengacara|notaris|akuntan|bidan|perawat/.test(p)) return "Profesional";
  return "Lainnya";
};
const titleCase = (v) =>
  String(v || "")
    .toLocaleLowerCase("id-ID")
    .replace(
      /(^|[\s'-])([a-zà-ÿ])/g,
      (_, p, c) => p + c.toLocaleUpperCase("id-ID"),
    );
const digits = (v) => Number(String(v ?? "").replace(/[^0-9]/g, "")) || 0;
const rupiah = (v) => digits(v).toLocaleString("id-ID");
const dateObj = (v) => (v ? new Date(`${v}T00:00:00`) : null);
const ageAt = (dob, at = todayLocal()) => {
  const b = dateObj(dob),
    d = dateObj(at);
  if (
    !b ||
    !d ||
    Number.isNaN(b.getTime()) ||
    Number.isNaN(d.getTime()) ||
    b > d
  )
    return "";
  let age = d.getFullYear() - b.getFullYear();
  if (
    d.getMonth() < b.getMonth() ||
    (d.getMonth() === b.getMonth() && d.getDate() < b.getDate())
  )
    age--;
  return age;
};
const dateDMY = (v) => {
  if (!v) return "";
  const d = dateObj(v);
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
};
const dateLong = (v) =>
  v
    ? dateObj(v).toLocaleDateString("id-ID", {
        day: "2-digit",
        month: "long",
        year: "numeric",
      })
    : "";
const addMonths = (value, months) => {
  if (!value || !months) return "";
  const d = dateObj(value);
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + Number(months));
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, last));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
// nama & kode cabang unit dari Master Data > Unit
const unitName = (code) => namaUnit(code).toUpperCase();
const branchCode = (code) => cariUnit(code)?.code || "";
const addressText = (f) => {
  const parts = [];
  // "Jl. Poros" -> "Jalan Poros"; dusun, gang, dan sejenisnya tidak diberi kata Jalan
  const jalan = titleCase(f.jalan.trim().replace(/^(jalan|jln|jl)\b\.?\s*/i, ""));
  if (jalan) parts.push(/^(dusun|dsn|kampung|kp|perum|blok|gang|gg|lorong)\b/i.test(jalan) ? jalan : `Jalan ${jalan}`);
  if (f.rt || f.rw) parts.push(`RT ${f.rt || "-"}/RW ${f.rw || "-"}`);
  if (f.desa) parts.push(`Desa ${titleCase(f.desa)}`);
  if (f.kecamatan) parts.push(`Kecamatan ${titleCase(f.kecamatan)}`);
  if (f.kabupaten) parts.push(`Kabupaten ${titleCase(f.kabupaten)}`);
  if (f.provinsi) parts.push(`Provinsi ${titleCase(f.provinsi)}`);
  return parts.join(", ");
};
const tenorText = (months) => {
  const n = Number(months || 0);
  if (!n) return "";
  const years = Math.floor(n / 12),
    rem = n % 12;
  return years && rem
    ? `${years} Tahun ${rem} Bulan`
    : years
      ? `${years} Tahun`
      : `${rem} Bulan`;
};
const routeStatus = (f) => {
  const age = ageAt(f.tanggalLahir, f.tanggalMulai);
  const limit = digits(f.limitKredit);
  if (age !== "" && age > 50) return "AMFS";
  if (
    age !== "" &&
    age <= 50 &&
    ["KUR", "KUM"].includes(String(f.jenisKredit || "KUR").toUpperCase()) &&
    String(f.limitKredit ?? "").trim() !== "" &&
    limit <= 300000000
  )
    return "MAGI";
  return "OTHER";
};
const eligible = (f) => routeStatus(f) === "MAGI";

function makeWhatsAppText(f) {
  const age = ageAt(f.tanggalLahir, f.tanggalMulai);
  const end = addMonths(f.tanggalMulai, f.tenorBulan);
  return [
    "ORDER ASURANSI JIWA",
    "",
    `MMU : ${unitName(f.unitCode)}`,
    "",
    `NAMA : ${titleCase(f.nama)}`,
    `NO APLIKASI : ${String(f.nomorAplikasi || "").toUpperCase()}`,
    "",
    `ALAMAT : ${addressText(f)}`,
    "",
    `NO KTP : ${f.nik}`,
    "",
    `TEMPAT LAHIR : ${titleCase(f.tempatLahir)}`,
    `TGL LAHIR : ${dateDMY(f.tanggalLahir)}`,
    "",
    `USIA : ${age} Tahun`,
    "",
    `JENIS KELAMIN : ${f.jenisKelamin === "P" ? "PEREMPUAN" : "LAKI-LAKI"}`,
    "",
    `PERIODE : ${dateDMY(f.tanggalMulai)} - ${dateDMY(end)}`,
    "",
    `TENOR : ${tenorText(f.tenorBulan)}`,
    "",
    `NILAI PERTANGGUNGAN : ${rupiah(f.limitKredit)}`,
  ].join("\n");
}

// isian form -> teks siap cetak di formulir PDF
const keFormulir = (f) => {
  const tgl = (v) => (v ? dateDMY(v).split("/") : []);
  const tenor = Number(f.tenorBulan) || 0;
  return {
    cabang: unitName(f.unitCode),
    kode: branchCode(f.unitCode),
    aplikasi: String(f.nomorAplikasi || "").toUpperCase(),
    nama: titleCase(f.nama),
    nik: f.nik,
    kelamin: f.jenisKelamin,
    tempatLahir: titleCase(f.tempatLahir),
    lahir: tgl(f.tanggalLahir),
    usia: ageAt(f.tanggalLahir, f.tanggalMulai),
    alamat: f.jalan || f.desa ? addressText(f) : "",
    kantor: [titleCase(f.namaKantor), titleCase(f.alamatKantor)].filter(Boolean).join(" / "),
    telepon: f.telepon,
    handphone: f.handphone,
    email: f.email,
    profesi: f.profesi,
    profesiLainnya: titleCase(f.profesiLainnya),
    jabatan: titleCase(f.jabatan === "Lainnya" ? f.jabatanLainnya : f.jabatan),
    jenisKredit: String(f.jenisKredit || "").toUpperCase(),
    tenor: tenor > 0 ? [String(Math.floor(tenor / 12)), String(tenor % 12)] : [],
    kredit: digits(f.limitKredit) ? rupiah(f.limitKredit) : "",
    mulai: tgl(f.tanggalMulai),
    kesehatan: [f.kesehatan1, f.kesehatan2, f.kesehatan3],
    tempatTtd: titleCase(f.tempatTtd),
    tanggalTtd: dateLong(f.tanggalTtd),
    petugas: titleCase(f.petugasNama),
  };
};

function Input({
  label,
  value,
  onChange,
  type = "text",
  required = false,
  placeholder = "",
  readOnly = false,
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-zinc-600">
        {label}
        {required && <b className="text-red-500"> *</b>}
      </span>
      <input
        type={type}
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value)}
        required={required}
        placeholder={placeholder}
        readOnly={readOnly}
        className={`w-full rounded-lg border border-zinc-200 px-3 py-2.5 text-sm outline-none focus:border-zinc-500 ${readOnly ? "bg-zinc-50 text-zinc-500" : "bg-white"}`}
      />
    </label>
  );
}
function Select({ label, value, onChange, options, required = false }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-zinc-600">
        {label}
        {required && <b className="text-red-500"> *</b>}
      </span>
      <select
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value)}
        required={required}
        className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-zinc-500"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}
function Panel({ title, children, note }) {
  return (
    <section className="rounded-xl border border-zinc-200 bg-white p-4 sm:p-5">
      <div className="mb-4">
        <h3 className="font-semibold text-zinc-900">{title}</h3>
        {note && <p className="mt-1 text-xs text-zinc-500">{note}</p>}
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{children}</div>
    </section>
  );
}

// Menu Order Asuransi Manual > Order AII MAGI. mksId diisi untuk akun MKS.
export default function OrderMagi({ mksId = null }) {
  const { activeUnit, terkunci } = useUnit();
  const [pilihPk, setPilihPk] = useState(false);
  const [form, setForm] = useState({
    ...EMPTY,
    unitCode: activeUnit?.value || daftarUnit()[0]?.value || "",
  });
  const [pdf, setPdf] = useState({ blob: null, galat: "" });
  const [officers, setOfficers] = useState([]);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [copied, setCopied] = useState(false);

  const unitId = UNIT_UUID[form.unitCode];
  const age = ageAt(form.tanggalLahir, form.tanggalMulai);
  const endDate = addMonths(form.tanggalMulai, form.tenorBulan);
  const isEligible = eligible(form);
  const whatsappText = useMemo(() => makeWhatsAppText(form), [form]);
  const set = (key, value) => setForm((old) => ({ ...old, [key]: value }));

  // formulir digambar ulang sebentar setelah berhenti mengetik
  useEffect(() => {
    let aktif = true;
    const t = window.setTimeout(() => {
      buatPdfMagi(keFormulir(form))
        .then((blob) => aktif && setPdf({ blob, galat: "" }))
        .catch((err) => aktif && setPdf({ blob: null, galat: err?.message || "Pratinjau gagal dibuat." }));
    }, 350);
    return () => {
      aktif = false;
      window.clearTimeout(t);
    };
  }, [form]);

  useEffect(() => {
    let alive = true;
    async function loadStaff() {
      if (!unitId) {
        setOfficers([]);
        return;
      }
      const { data, error: e } = await supabase
        .from("pegawai")
        .select("id, nama, jabatan, jenis_pegawai")
        .eq("unit_id", unitId)
        .eq("jenis_pegawai", "MKS")
        .eq("aktif", true)
        .order("nama");
      if (!alive) return;
      if (e) {
        console.error("Gagal memuat pegawai unit", e);
        setOfficers([]);
        return;
      }
      setOfficers(data || []);
      // PK dari unit lain dipilih sebelum daftar pegawainya sampai
      setForm((old) => {
        const p = (data || []).find((x) => x.id === old.pegawaiPk);
        if (p) return old.petugasId === p.id ? old : { ...old, petugasId: p.id, petugasNama: p.nama };
        return old.petugasId && !(data || []).some((x) => x.id === old.petugasId) ? { ...old, petugasId: "", petugasNama: "" } : old;
      });
    }
    loadStaff();
    return () => {
      alive = false;
    };
  }, [unitId]);

  // dimulai dari form kosong, supaya data debitur sebelumnya tidak tertinggal
  function selectPk(pk) {
    const profesi = titleCase(pk.profesi);
    const jenis = jenisProfesi(profesi);
    const petugas = officers.find((x) => x.id === pk.mks?.pegawai_id);
    setPilihPk(false);
    setError("");
    setForm((old) => ({
      ...EMPTY,
      unitCode: UNIT_KODE_BY_UUID[pk.unit_id] || old.unitCode,
      nomorAplikasi: String(pk.nomor_aplikasi || "").toUpperCase(),
      nama: titleCase(pk.nama_debitur),
      nik: pk.nomor_ktp || "",
      tempatLahir: titleCase(pk.tempat_lahir),
      tanggalLahir: pk.tanggal_lahir || "",
      jenisKelamin: /^p/i.test(pk.jenis_kelamin || "") ? "P" : "L",
      jenisKredit: String(pk.jenis_pengajuan_kredit || "KUR").toUpperCase(),
      jalan: pk.alamat_jalan || "",
      rt: pk.rt || "",
      rw: pk.rw || "",
      desa: pk.alamat_desa_kelurahan || "",
      kecamatan: pk.alamat_kecamatan || "",
      kabupaten: pk.alamat_kabupaten || "",
      handphone: pk.nomor_handphone || "",
      profesi: jenis,
      profesiLainnya: jenis === "Lainnya" ? profesi : "",
      jabatan: !profesi || JABATAN.includes(profesi) ? profesi : "Lainnya",
      jabatanLainnya: JABATAN.includes(profesi) ? "" : profesi,
      tenorBulan: pk.jangka_waktu ? String(pk.jangka_waktu) : "",
      tanggalMulai: pk.tanggal_pk || todayLocal(),
      limitKredit: pk.limit_kredit ? String(Math.round(pk.limit_kredit)) : "",
      pegawaiPk: pk.mks?.pegawai_id || "",
      petugasId: petugas?.id || old.petugasId,
      petugasNama: petugas?.nama || old.petugasNama,
    }));
    const kosong = [
      [!pk.nomor_ktp, "NIK"],
      [!pk.nomor_aplikasi, "nomor aplikasi"],
      [!pk.limit_kredit, "limit"],
      [!pk.jangka_waktu, "jangka waktu"],
      [!pk.tanggal_pk, "tanggal PK"],
      [!pk.jenis_kelamin, "jenis kelamin"],
    ].flatMap(([ya, nama]) => (ya ? [nama] : []));
    setSuccess(`Data ${titleCase(pk.nama_debitur)} terisi.${kosong.length ? ` Belum ada di Data PK: ${kosong.join(", ")}.` : ""}`);
  }

  function validate() {
    const required = {
      nomorAplikasi: "nomor aplikasi",
      nama: "nama",
      nik: "NIK",
      tempatLahir: "tempat lahir",
      tanggalLahir: "tanggal lahir",
      jalan: "jalan",
      desa: "desa",
      kecamatan: "kecamatan",
      kabupaten: "kabupaten",
      provinsi: "provinsi",
      profesi: "jenis profesi",
      jabatan: "jabatan",
      tenorBulan: "jangka waktu",
      tanggalMulai: "tanggal mulai",
      limitKredit: "limit kredit",
      petugasNama: "nama MKS",
      tempatTtd: "tempat tanda tangan",
      tanggalTtd: "tanggal tanda tangan",
    };
    const missing = Object.keys(required)
      .filter((k) => !String(form[k] || "").trim())
      .map((k) => required[k]);
    if (form.profesi === "Lainnya" && !form.profesiLainnya.trim()) missing.push("profesi lainnya");
    if (form.jabatan === "Lainnya" && !form.jabatanLainnya.trim()) missing.push("jabatan lainnya");
    [1, 2, 3].forEach((i) => {
      if (!form[`kesehatan${i}`]) missing.push(`jawaban kesehatan ${i}`);
    });
    if (form.tanggalLahir && age === "") missing.push("tanggal lahir yang benar");
    return [...new Set(missing)];
  }

  async function generatePdf() {
    setError("");
    setSuccess("");
    if (!isEligible) {
      setError(
        routeStatus(form) === "AMFS"
          ? "Usia calon tertanggung lebih dari 50 tahun pada tanggal mulai pertanggungan. Proses diarahkan ke AMFS, berapa pun limit pinjamannya."
          : "Tidak memenuhi kriteria MAGI. MAGI berlaku untuk KUR dan KUM dengan limit Rp0 sampai dengan Rp300.000.000 dan usia maksimal 50 tahun.",
      );
      return;
    }
    const missing = validate();
    if (missing.length) {
      setError(`Lengkapi data wajib: ${missing.join(", ")}.`);
      return;
    }
    if (
      [form.kesehatan1, form.kesehatan2, form.kesehatan3].some(
        (v) => v !== "TIDAK",
      )
    ) {
      setError(
        "Ada jawaban kesehatan Ya. Asuransi hanya memproses bila semua jawabannya Tidak, jadi formulir ini tidak bisa diorder lewat MAGI.",
      );
      return;
    }
    try {
      const pdfBlob = await buatPdfMagi(keFormulir(form));
      const filename = `MAGI-${
        String(form.nama)
          .trim()
          .replace(/[^a-z0-9]+/gi, "-") || "Debitur"
      }.pdf`;

      // Picu unduhan langsung dari interaksi tombol agar lebih kompatibel
      // dibanding mengandalkan doc.save() pada seluruh browser.
      const blobUrl = URL.createObjectURL(pdfBlob);
      const downloadLink = document.createElement("a");
      downloadLink.href = blobUrl;
      downloadLink.download = filename;
      downloadLink.style.display = "none";
      document.body.appendChild(downloadLink);
      downloadLink.click();
      downloadLink.remove();
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);

      setSuccess(
        `File ${filename} sedang diunduh. Jika tidak terlihat, periksa daftar unduhan browser.`,
      );
    } catch (e) {
      console.error("Gagal membuat atau mengunduh PDF MAGI:", e);
      setError(
        `PDF gagal dibuat/diunduh: ${e?.message || "Kesalahan tidak diketahui"}`,
      );
    }
  }

  async function copyWhatsApp() {
    try {
      await navigator.clipboard.writeText(whatsappText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setError(
        "Clipboard tidak tersedia. Silakan salin teks secara manual dari kotak WhatsApp.",
      );
    }
  }

  return (
    <div className="mx-auto w-full max-w-6xl space-y-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-sm text-zinc-500">
            <Building2 size={15} />
            <span>Order Asuransi Manual</span>
            <span>/</span>
            <span className="text-zinc-800">Order AII MAGI</span>
          </div>
          <h1 className="mt-1 text-2xl font-bold text-zinc-900">Order MAGI</h1>
        </div>
        <div className="rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm">
          {unitName(form.unitCode)} · {branchCode(form.unitCode)}
        </div>
      </div>
      <div className="flex flex-col gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-emerald-950">
          <b className="block">Isi cepat dari Data PK</b>
          Pilih debitur, lalu formulirnya terisi. Bisa juga diisi manual di bawah.
        </p>
        <button
          type="button"
          onClick={() => setPilihPk(true)}
          className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-lg bg-[#174C40] px-4 text-sm font-semibold text-white hover:bg-[#123d33]"
        >
          <Database size={16} /> Ambil dari database
        </button>
      </div>
      {pilihPk ? (
        <PkPickerModal
          unitUuid={unitId}
          mksId={mksId}
          judul="Pilih debitur untuk Order MAGI"
          kolom={KOLOM_PK}
          infoBaris={(pk) => `Limit Rp ${rupiah(Math.round(pk.limit_kredit || 0))}`}
          onPick={selectPk}
          onClose={() => setPilihPk(false)}
        />
      ) : null}
      {error && (
        <div
          role="alert"
          className="flex gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800"
        >
          <AlertCircle size={17} className="mt-0.5 shrink-0" />
          {error}
        </div>
      )}
      {success && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"
        >
          {success}
        </div>
      )}
      <Panel
        title="Identitas Cabang dan Debitur"
        note="Kode cabang otomatis mengikuti unit aktif. Nama dan nomor aplikasi diformat otomatis."
      >
        <Select
          label="Cabang Kota"
          value={form.unitCode}
          onChange={(v) => set("unitCode", v)}
          options={daftarUnit()
            .map((u) => ({ value: u.value, label: u.name }))
            .filter((o) => !terkunci || o.value === activeUnit?.value)}
        />
        <Input
          label="Kode Cabang"
          value={branchCode(form.unitCode)}
          readOnly
          onChange={() => {}}
        />
        <Input
          label="No. Aplikasi"
          value={form.nomorAplikasi}
          onChange={(v) => set("nomorAplikasi", v.toUpperCase())}
          required
        />
        <Input
          label="Nama Debitur"
          value={form.nama}
          onChange={(v) => set("nama", titleCase(v))}
          required
        />
        <Input
          label="No. KTP / NIK"
          value={form.nik}
          onChange={(v) => set("nik", v.replace(/\D/g, ""))}
          required
        />
        <Input
          label="Tempat Lahir"
          value={form.tempatLahir}
          onChange={(v) => set("tempatLahir", titleCase(v))}
          required
        />
        <Input
          label="Tanggal Lahir"
          type="date"
          value={form.tanggalLahir}
          onChange={(v) => set("tanggalLahir", v)}
          required
        />
        <Select
          label="Jenis Kelamin"
          value={form.jenisKelamin}
          onChange={(v) => set("jenisKelamin", v)}
          options={[
            { value: "L", label: "Laki-laki" },
            { value: "P", label: "Perempuan" },
          ]}
        />
        <Input
          label="Usia (otomatis)"
          value={age === "" ? "" : `${age} Tahun`}
          readOnly
          onChange={() => {}}
        />
        <Input
          label="Jalan"
          value={titleCase(form.jalan)}
          onChange={(v) => set("jalan", titleCase(v))}
          required
        />
        <Input label="RT" value={form.rt} onChange={(v) => set("rt", v)} />
        <Input label="RW" value={form.rw} onChange={(v) => set("rw", v)} />
        <Input
          label="Desa"
          value={titleCase(form.desa)}
          onChange={(v) => set("desa", titleCase(v))}
          required
        />
        <Input
          label="Kecamatan"
          value={titleCase(form.kecamatan)}
          onChange={(v) => set("kecamatan", titleCase(v))}
          required
        />
        <Input
          label="Kabupaten"
          value={titleCase(form.kabupaten)}
          onChange={(v) => set("kabupaten", titleCase(v))}
          required
        />
        <Input
          label="Provinsi"
          value={titleCase(form.provinsi)}
          onChange={(v) => set("provinsi", titleCase(v))}
          required
        />
        <Input
          label="Nama Kantor (opsional)"
          value={form.namaKantor}
          onChange={(v) => set("namaKantor", v)}
        />
        <Input
          label="Alamat Kantor (opsional)"
          value={titleCase(form.alamatKantor)}
          onChange={(v) => set("alamatKantor", titleCase(v))}
        />
        <Input
          label="No. Telepon (opsional)"
          value={form.telepon}
          onChange={(v) => set("telepon", v)}
        />
        <Input
          label="Nomor HP (opsional)"
          value={form.handphone}
          onChange={(v) => set("handphone", v)}
        />
        <Input
          label="Email (opsional)"
          type="email"
          value={form.email}
          onChange={(v) => set("email", v)}
        />
      </Panel>
      <Panel title="Profesi dan Jabatan">
        <Select
          label="Jenis Profesi"
          value={form.profesi}
          onChange={(v) => set("profesi", v)}
          required
          options={[
            { value: "", label: "Pilih jenis profesi" },
            ...["PNS/BUMN", "TNI/Polri", "Swasta/Wiraswasta", "Profesional", "Lainnya"].map((v) => ({ value: v, label: v })),
          ]}
        />
        {form.profesi === "Lainnya" && (
          <Input
            label="Profesi Lainnya"
            value={form.profesiLainnya}
            onChange={(v) => set("profesiLainnya", v)}
            required
          />
        )}
        <Select
          label="Jabatan"
          value={form.jabatan === "Lainnya" ? "Lainnya" : form.jabatan}
          onChange={(v) => set("jabatan", v)}
          options={[
            { value: "", label: "Pilih jabatan" },
            ...JABATAN.map((v) => ({ value: v, label: v })),
            { value: "Lainnya", label: "Lainnya (isi sendiri)" },
          ]}
        />
        {form.jabatan === "Lainnya" && (
          <Input
            label="Jabatan Lainnya"
            value={form.jabatanLainnya}
            onChange={(v) => set("jabatanLainnya", v)}
            required
          />
        )}
      </Panel>
      <Panel
        title="Data Pertanggungan"
        note="Tenor disarankan diisi dalam bulan. Periode akhir dihitung otomatis dari tanggal mulai dan tenor."
      >
        <Select
          label="Jenis Kredit"
          value={form.jenisKredit}
          onChange={(v) => set("jenisKredit", v)}
          options={[
            { value: "KUR", label: "KUR" },
            { value: "KUM", label: "KUM" },
            { value: "KPP", label: "KPP" },
            { value: "KSM", label: "KSM" },
          ]}
        />
        <Input
          label="Jangka Waktu (bulan)"
          type="number"
          value={form.tenorBulan}
          onChange={(v) => set("tenorBulan", v)}
          required
        />
        <Input
          label="Tanggal Mulai Pertanggungan (tanggal PK)"
          type="date"
          value={form.tanggalMulai}
          onChange={(v) => set("tanggalMulai", v)}
          required
        />
        <Input
          label="Jumlah Kredit Awal / Limit Kredit (Rp)"
          value={rupiah(form.limitKredit)}
          onChange={(v) => set("limitKredit", v.replace(/\D/g, ""))}
          required
        />
        <div className="rounded-lg bg-zinc-50 p-3 text-sm">
          <div className="text-xs text-zinc-500">Periode pertanggungan</div>
          <div className="mt-1 font-semibold">
            {dateDMY(form.tanggalMulai)} – {dateDMY(endDate)}
          </div>
          <div className="mt-1 text-xs text-zinc-500">
            Tenor: {tenorText(form.tenorBulan)} · Nilai: Rp{" "}
            {rupiah(form.limitKredit)}
          </div>
        </div>
      </Panel>
      <Panel title="Petugas dan Tanda Tangan">
        <Select
          label="Nama MKS"
          value={form.petugasId}
          onChange={(v) => {
            const p = officers.find((x) => x.id === v);
            setForm((old) => ({
              ...old,
              petugasId: v,
              petugasNama: p?.nama || "",
            }));
          }}
          options={[
            {
              value: "",
              label: officers.length
                ? "Pilih pegawai unit"
                : "Tidak ada data pegawai",
            },
            ...officers.map((p) => ({
              value: p.id,
              label: `${p.nama}${p.jabatan ? ` — ${p.jabatan}` : ""}`,
            })),
          ]}
        />
        <Input label="Tempat tanda tangan" value={form.tempatTtd} onChange={(v) => set("tempatTtd", v)} required />
        <Input label="Tanggal tanda tangan" type="date" value={form.tanggalTtd} onChange={(v) => set("tanggalTtd", v)} required />
      </Panel>
      <Panel
        title="Pertanyaan Kesehatan"
        note="Terisi otomatis Tidak. Tanyakan ke calon tertanggung sebelum tanda tangan, dan ganti bila jawabannya Ya."
      >
        {PERTANYAAN_KESEHATAN.map((q, i) => (
          <div
            key={i}
            className="sm:col-span-2 rounded-lg border border-zinc-100 p-3"
          >
            <p className="text-sm leading-6 text-zinc-700">
              {i + 1}. {q}
            </p>
            <div className="mt-2 flex gap-5">
              {["YA", "TIDAK"].map((v) => (
                <label key={v} className="flex min-h-11 items-center gap-2 pr-3 text-sm">
                  <input
                    type="radio"
                    name={`health-${i}`}
                    checked={form[`kesehatan${i + 1}`] === v}
                    onChange={() => set(`kesehatan${i + 1}`, v)}
                  />
                  {v === "YA" ? "Ya" : "Tidak"}
                </label>
              ))}
            </div>
          </div>
        ))}
      </Panel>
      <PratinjauMagi blob={pdf.blob} galat={pdf.galat} />
      <div className="rounded-xl border border-zinc-200 bg-white p-4 sm:p-5">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h3 className="font-semibold">Unduh dan Kirim</h3>
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold ${isEligible ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}
          >
            {isEligible ? "Memenuhi kriteria" : "Tidak memenuhi kriteria"}
          </span>
        </div>
        <p className="text-sm text-zinc-600">
          Syarat MAGI: KUR atau KUM, limit sampai Rp300.000.000, dan usia
          maksimal 50 tahun pada tanggal mulai pertanggungan.
        </p>
        {!isEligible && (
          <p className="mt-2 text-sm font-medium text-amber-800">
            {routeStatus(form) === "AMFS"
              ? "Arah proses: AMFS (usia di atas 50 tahun, tanpa melihat limit pinjaman)."
              : "Belum memenuhi kriteria MAGI. Periksa jenis fasilitas dan limit kredit."}
          </p>
        )}
        {error || success ? (
          <p className={`mt-3 rounded-lg px-3 py-2 text-sm ${error ? "bg-red-50 text-red-800" : "bg-emerald-50 text-emerald-800"}`}>{error || success}</p>
        ) : null}
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={generatePdf}
            disabled={!isEligible}
            className="inline-flex items-center gap-2 rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-zinc-700 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <FileDown size={16} />
            Unduh PDF
          </button>
          <button
            type="button"
            onClick={copyWhatsApp}
            className="inline-flex items-center gap-2 rounded-lg border border-zinc-200 px-4 py-2.5 text-sm font-semibold hover:bg-zinc-50"
          >
            <Copy size={16} />
            {copied ? "Tersalin" : "Salin teks order"}
          </button>
        </div>
        <div className="mt-4">
          <label className="mb-1 block text-xs font-medium text-zinc-600">
            Teks order siap kirim
          </label>
          <textarea
            readOnly
            value={whatsappText}
            rows={15}
            className="w-full rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-sm leading-6"
          />
        </div>
      </div>
    </div>
  );
}
