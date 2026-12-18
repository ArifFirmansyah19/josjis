"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FormSection } from "./ui";
import {
  ADDENDUM,
  BUNGA_KUR_DEFAULT,
  JENIS_KREDIT,
  JENIS_PINJAMAN,
  STATUS_PK_FORM,
  TUJUAN_DEFAULT,
  addMonths,
  alokasiNomorPk,
  buildNomorPk,
  fetchNomorInfo,
  lepasNomorPk,
  moneyStr,
  numOrZero,
  parseAngka,
  plainStr,
  rupiah,
  standarBiaya,
  updatePk,
  yearOf,
} from "./pkData";

const MATERAI = [
  { value: false, label: "Belum", tone: "red" },
  { value: true, label: "Sudah", tone: "green" },
];
const CARA_NOMOR = [
  { value: false, label: "Otomatis" },
  { value: true, label: "Isi sendiri" },
];
const KETENTUAN_BIAYA = [
  { value: false, label: "Umum", tone: "neutral" },
  { value: true, label: "Diskon", tone: "green" },
];

// kolom biaya mengikuti ketentuan standar bila memilih Umum dan standarnya ada
const biayaTerkunci = (v) => !v.biaya_diskon && Boolean(standarOf(v));

const limitOf = (v) => numOrZero(v.limit_kredit, true);
const standarOf = (v) => standarBiaya(v.jenis_pengajuan_kredit, limitOf(v));

function parsed(raw, thousands) {
  const n = parseAngka(raw, thousands);
  return Number.isFinite(n) ? n : null;
}

const FIELDS = [
  { heading: "Jenis pinjaman" },
  { key: "jenis_pengajuan_kredit", label: "Jenis kredit", type: "select", options: JENIS_KREDIT, required: true },
  { key: "jenis_pinjaman", label: "Jenis pinjaman", type: "combo", presets: JENIS_PINJAMAN, placeholder: "Ketik jenis pinjaman" },
  {
    key: "addendum_ke",
    label: "Addendum",
    type: "select",
    options: ADDENDUM,
    emptyLabel: "Tidak ada",
    emptyDisplay: "Tidak ada",
    // adendum: nomor PK diketik manual. Nomor otomatis dikosongkan supaya tidak ikut tersimpan.
    onChange: (val, merged) =>
      String(val || "").trim() !== "" && !merged.nomor_pk_manual ? { nomor_pk_manual: true, nomor_pk: "" } : null,
  },
  {
    key: "tanggal_pk_add_pk_sebelumnya",
    label: "Tanggal PK sebelumnya",
    type: "date",
    visible: (v) => String(v.addendum_ke || "").trim() !== "",
  },

  { heading: "Perjanjian kredit" },
  { key: "nomor_aplikasi", label: "Nomor aplikasi", upper: true, noSpace: true, placeholder: "KUM11081A16102001" },
  { key: "tanggal_aplikasi", label: "Tanggal aplikasi", type: "date" },
  { key: "tanggal_pk", label: "Tanggal PK", type: "date" },
  { key: "nomor_pk_manual", label: "Cara mengisi nomor PK", type: "boolselect", boolOptions: CARA_NOMOR },
  {
    key: "nomor_pk_urut",
    label: "Nomor surat keluar",
    type: "number",
    visible: (v) => !v.nomor_pk_manual,
    auto: (v, ctx) => {
      const tahun = yearOf(v.tanggal_pk);
      const info = tahun ? ctx?.info?.[tahun] : null;
      return info ? String(info.own ?? info.next) : "";
    },
    resetLabel: "Pakai nomor berikutnya",
    hint: (v) =>
      yearOf(v.tanggal_pk)
        ? "Nomor urut surat keluar untuk PK ini. Ganti jika nomor yang dipakai berbeda."
        : "Isi Tanggal PK lebih dulu supaya nomor surat keluar terisi.",
  },
  {
    key: "nomor_pk",
    label: "Nomor PK",
    span: 2,
    locked: (v) => !v.nomor_pk_manual,
    autoOnlyLocked: true,
    auto: (v) => {
      const tahun = yearOf(v.tanggal_pk);
      const urut = parseInt(String(v.nomor_pk_urut || "").replace(/\D/g, ""), 10);
      if (!tahun || !v.jenis_pengajuan_kredit || !urut) return "";
      return buildNomorPk(urut, v.jenis_pengajuan_kredit, tahun);
    },
    hint: (v) =>
      v.nomor_pk_manual
        ? String(v.addendum_ke || "").trim() !== ""
          ? "PK adendum: ketik nomor PK sendiri."
          : "Isi sendiri, misalnya untuk adendum yang nomor PK-nya berbeda."
        : "Format R02.Um.JKN/nomor surat keluar/jenis kredit/tahun. Nomor dicatat di register surat keluar saat disimpan.",
  },
  { key: "status_pk", label: "Status PK", type: "select", options: STATUS_PK_FORM, required: true },

  { heading: "Fasilitas" },
  { key: "limit_kredit", label: "Limit kredit", type: "money" },
  {
    key: "tujuan_kredit",
    label: "Tujuan kredit",
    span: 2,
    auto: () => TUJUAN_DEFAULT,
    resetLabel: "Pakai default",
  },
  { key: "rekening_kredit", label: "Rekening pinjaman", inputMode: "numeric" },
  { key: "jangka_waktu", label: "Jangka waktu (bulan)", type: "number" },
  {
    key: "bunga_per_tahun",
    label: "Bunga per tahun (%)",
    type: "number",
    auto: (v) => (String(v.jenis_pengajuan_kredit || "").toUpperCase() === "KUR" ? String(BUNGA_KUR_DEFAULT) : ""),
    hint: (v) =>
      String(v.jenis_pengajuan_kredit || "").toUpperCase() === "KUR" ? `Standar KUR ${BUNGA_KUR_DEFAULT}% per tahun.` : "",
  },
  {
    key: "bunga_per_bulan",
    label: "Bunga per bulan (%)",
    type: "number",
    locked: true,
    auto: (v) => {
      const t = parsed(v.bunga_per_tahun, false);
      return t === null ? "" : plainStr(t / 12);
    },
    hint: () => "Otomatis: bunga per tahun dibagi 12.",
  },
  {
    key: "angsuran_kredit",
    label: "Angsuran",
    type: "money",
    hint: () => "Boleh memakai koma, contoh 5.600.230,75.",
  },
  {
    key: "tanggal_acuan_angsuran",
    label: "Tanggal acuan angsuran",
    type: "date",
    auto: (v) => addMonths(v.tanggal_pk, 1),
    resetLabel: "Pakai default",
    hint: () => "Default: tanggal PK ditambah 1 bulan.",
  },

  { heading: "Biaya pra realisasi" },
  {
    key: "biaya_diskon",
    label: "Ketentuan biaya",
    type: "toggle",
    toggle: KETENTUAN_BIAYA,
    hint: (v) =>
      v.biaya_diskon
        ? "Diskon: isi persen provisi dan biaya administrasi sendiri."
        : "Umum: provisi dan administrasi mengikuti ketentuan standar jenis kredit dan limit.",
  },
  {
    key: "biaya_provisi",
    label: "Biaya provisi (%)",
    type: "number",
    locked: biayaTerkunci,
    auto: (v) => {
      const s = standarOf(v);
      return s ? plainStr(s.provisiPct) : undefined;
    },
    hint: (v) => {
      const s = standarOf(v);
      if (!s) return "Belum ada ketentuan standar untuk jenis kredit dan limit ini. Isi manual.";
      return v.biaya_diskon ? `Standar ${plainStr(s.provisiPct)}%. Isi sesuai diskon.` : `Standar ${plainStr(s.provisiPct)}%.`;
    },
  },
  {
    key: "biaya_provisi_rupiah",
    label: "Biaya provisi (Rp)",
    type: "money",
    locked: true,
    auto: (v) => {
      const limit = limitOf(v);
      const pct = parsed(v.biaya_provisi, false);
      return limit > 0 && pct !== null ? moneyStr(Math.round((limit * pct) / 100)) : "";
    },
    hint: () => "Otomatis: persen provisi dikali limit kredit.",
  },
  // biaya administrasi: isi persen atau rupiah, yang satunya terhitung dari limit kredit
  {
    key: "biaya_admin_persen",
    label: "Biaya administrasi (%)",
    type: "number",
    locked: biayaTerkunci,
    auto: (v) => {
      const limit = limitOf(v);
      if (!(limit > 0)) return undefined;
      // Umum: dari biaya admin standar; Diskon: dari rupiah yang tersimpan/diketik
      const s = biayaTerkunci(v) ? standarOf(v) : null;
      const rp = s ? s.admin : parsed(v.biaya_admin, true);
      return rp !== null && rp !== undefined ? plainStr((rp / limit) * 100) : undefined;
    },
    onChange: (val, merged) => {
      const limit = limitOf(merged);
      const pct = parsed(val, false);
      return limit > 0 && pct !== null ? { biaya_admin: moneyStr(Math.round((limit * pct) / 100)) } : null;
    },
    hint: () => "Isi persen atau rupiah, yang lain terhitung otomatis dari limit kredit.",
  },
  {
    key: "biaya_admin",
    label: "Biaya administrasi (Rp)",
    type: "money",
    locked: biayaTerkunci,
    auto: (v) => {
      const s = standarOf(v);
      return s ? moneyStr(s.admin) : undefined;
    },
    onChange: (val, merged) => {
      const limit = limitOf(merged);
      const rp = parsed(val, true);
      return limit > 0 && rp !== null ? { biaya_admin_persen: plainStr((rp / limit) * 100) } : null;
    },
    hint: (v) => {
      const s = standarOf(v);
      if (!s) return "";
      return v.biaya_diskon ? `Standar ${rupiah(s.admin)}. Isi sesuai diskon.` : `Standar ${rupiah(s.admin)}.`;
    },
  },
  { key: "materai_sudah", label: "Materai", type: "toggle", toggle: MATERAI },
  {
    key: "total_biaya",
    label: "Total biaya pra realisasi",
    type: "money",
    locked: true,
    auto: (v) => {
      const a = parsed(v.biaya_provisi_rupiah, true);
      const b = parsed(v.biaya_admin, true);
      return a === null && b === null ? "" : moneyStr((a || 0) + (b || 0));
    },
    hint: () => "Otomatis: biaya provisi ditambah biaya administrasi.",
  },
];

export default function SectionPinjaman({ pk, canEdit, toast, onPkChange }) {
  // nomor surat keluar per tahun, dipakai untuk pratinjau nomor PK otomatis
  const [info, setInfo] = useState({});
  const asked = useRef(new Set());
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const wantYear = useCallback(
    (tahun) => {
      if (!canEdit || !tahun || asked.current.has(tahun)) return;
      asked.current.add(tahun);
      fetchNomorInfo(pk.id, pk.unit_id, tahun)
        .then((res) => alive.current && setInfo((cur) => ({ ...cur, [tahun]: res })))
        .catch(() => asked.current.delete(tahun));
    },
    [canEdit, pk.id, pk.unit_id],
  );

  const ctx = useMemo(() => ({ info }), [info]);

  async function onSave(patch) {
    const next = { ...patch };
    const tahun = yearOf(next.tanggal_pk);
    if (!next.nomor_pk_manual) {
      if (next.jenis_pengajuan_kredit && tahun) {
        const urut = Number.isInteger(next.nomor_pk_urut) ? next.nomor_pk_urut : null;
        const res = await alokasiNomorPk(pk.id, next.jenis_pengajuan_kredit, next.tanggal_pk, urut);
        next.nomor_pk_urut = res.nomor_urut;
        next.nomor_pk = buildNomorPk(res.nomor_urut, next.jenis_pengajuan_kredit, res.tahun);
      } else {
        // belum ada tanggal PK: jangan memakai nomor surat dulu
        next.nomor_pk_urut = pk.nomor_pk_manual === false ? pk.nomor_pk_urut ?? null : null;
        next.nomor_pk = pk.nomor_pk_manual === false ? pk.nomor_pk ?? null : null;
      }
    } else if (pk.nomor_pk_manual === false && pk.nomor_pk_urut) {
      // pindah ke nomor isi sendiri: nomor surat keluar yang dipegang dilepas
      await lepasNomorPk(pk.id);
      next.nomor_pk_urut = null;
    }
    const row = await updatePk(pk.id, next);
    onPkChange(row);
    asked.current.clear();
    setInfo({});
    toast(
      next.nomor_pk && !next.nomor_pk_manual
        ? `Data pinjaman tersimpan. Nomor PK: ${next.nomor_pk}`
        : "Data pinjaman tersimpan.",
    );
  }

  return (
    <FormSection
      title="Data pinjaman"
      subtitle="Pilih Umum untuk biaya standar atau Diskon bila ada promo. Provisi, administrasi, dan total terhitung otomatis."
      fields={FIELDS}
      source={pk}
      canEdit={canEdit}
      toast={toast}
      ctx={ctx}
      onValues={(v) => wantYear(yearOf(v.tanggal_pk))}
      onSave={onSave}
    />
  );
}
