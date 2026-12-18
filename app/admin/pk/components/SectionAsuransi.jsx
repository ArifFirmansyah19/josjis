"use client";

import { useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { Badge, FormSection } from "./ui";
import {
  JENIS_JIWA,
  PENJAMINAN,
  STATUS_BAYAR,
  asuradurUntuk,
  bayarOlehSistem,
  deleteAsuransi,
  isBangunan,
  moneyStr,
  jiwaDefault,
  mmsLewatUsia,
  numOrZero,
  pesanMmsLewatUsia,
  rekomendasiAsuransi,
  saveAsuransi,
  tambahanDefault,
  tanggalAkhirPolis,
  umurSaatPk,
} from "./pkData";
import { flattenAgunan } from "./SectionAgunan";
import { JENIS_KREDIT as PLAN_AMFS } from "../../rumus/amfs/amfsHitung";
import { premiKalkulator as hitungPremiKalkulator } from "./premiKalkulator";

const HIJAU = "bg-emerald-100 text-emerald-800";
const MERAH = "bg-red-100 text-red-700";

// pengikatan SKMHT atau APHT pada agunan Utama
const diikat = (a) => a.peran_agunan === "UTAMA" && (a.status_pengikatan === "SKMHT" || a.status_pengikatan === "APHT");

const POLIS = { key: "nomor_polis", label: "Nomor polis", hint: () => "Boleh huruf, angka, spasi, dan karakter lain." };
const PREMI = {
  key: "premi",
  label: "Nilai premi",
  type: "money",
  hint: () => "Boleh pakai koma, misalnya 1.560.008,90.",
};

function tanggalFields(locked) {
  return [
    {
      key: "tanggal_mulai",
      label: locked ? "Tanggal mulai" : "Pertanggungan mulai",
      type: "date",
      locked,
      auto: (v, ctx) => ctx.tanggalPk || "",
      resetLabel: "Ikuti tanggal PK",
      hint: () => "Otomatis dari tanggal PK.",
    },
    {
      key: "tanggal_akhir",
      label: locked ? "Tanggal berakhir" : "Pertanggungan sampai",
      type: "date",
      locked,
      auto: (v, ctx) => tanggalAkhirPolis(v.tanggal_mulai || ctx.tanggalPk, ctx.tenor) || "",
      resetLabel: "Hitung ulang",
      hint: () => "Tanggal mulai ditambah jangka waktu pinjaman (bulan).",
    },
  ];
}

function asuradurField(list, label, jenisList, pilih) {
  return [
    {
      key: "asuradur_id",
      label,
      type: "select",
      emptyLabel: "Pilih asuradur",
      span: 2,
      options: list.filter((a) => jenisList.test(a.jenis)).map((a) => ({ value: a.value, label: a.label })),
      auto: (v, ctx) => pilih(v, ctx)?.value,
    },
    {
      label: "Rekening giro asuradur",
      static: (v, ctx) => (ctx.asuradur || []).find((a) => a.value === v.asuradur_id)?.rekening || "Belum ada di tabel asuradur",
    },
  ];
}

const FIELDS_PENJAMINAN = [
  { key: "provider", label: "Penjamin", type: "select", options: PENJAMINAN, required: true },
  POLIS,
  ...tanggalFields(false),
];

/* ---------- premi asuransi jiwa dari Kalkulator AII MAGI / AMFS ---------- */

const LABEL_JIWA = { MAGI: "AII MAGI", AFMS: "AJK AMFS" };
// hasil kalkulator AII MAGI / AMFS untuk isian kartu yang sedang diedit
const premiKalkulator = (v, ctx) => hitungPremiKalkulator(ctx?.pk, v.jenis_asuransi, v.jenis_kredit_kalkulator);

const fieldsJiwa = (list) => [
  {
    key: "jenis_asuransi",
    label: "Asuransi jiwa",
    type: "select",
    options: JENIS_JIWA.map((j) => ({ value: j, label: LABEL_JIWA[j] || j })),
    required: true,
    hint: (v, ctx) =>
      ctx?.jiwaRekomendasi
        ? `Default ketentuan: ${LABEL_JIWA[ctx.jiwaRekomendasi] || ctx.jiwaRekomendasi}. Boleh diganti.`
        : "",
  },
  {
    key: "jenis_kredit_kalkulator",
    label: "Jenis kredit (kalkulator AMFS)",
    type: "select",
    options: PLAN_AMFS,
    emptyLabel: "Pilih jenis kredit",
    visible: (v) => v.jenis_asuransi === "AFMS",
    required: (v) => v.jenis_asuransi === "AFMS",
    hint: () => "Sama dengan pilihan Jenis Kredit di Kalkulator AMFS.",
  },
  {
    key: "premi_kalkulator",
    label: "Nilai premi berdasarkan kalkulator",
    type: "money",
    locked: true,
    auto: (v, ctx) => {
      const h = premiKalkulator(v, ctx);
      return h.premi === null ? "" : moneyStr(h.premi);
    },
    hint: (v, ctx) => premiKalkulator(v, ctx).keterangan,
  },
  ...asuradurField(list, "Nama asuradur", /jiwa/i, (v, ctx) => asuradurUntuk(ctx.asuradur, v.jenis_asuransi)),
  POLIS,
  {
    ...PREMI,
    label: "Nilai premi (sebenarnya)",
    hint: () => "Premi yang benar-benar dibayar. Boleh berbeda dari hasil kalkulator.",
  },
  ...tanggalFields(true),
];

const fieldsKebakaran = (list) => [
  ...asuradurField(list, "Nama asuradur", /kebakaran/i, (v, ctx) => (ctx.asuradur || []).find((a) => /kebakaran/i.test(a.jenis))),
  POLIS,
  PREMI,
  ...tanggalFields(false),
];

const fieldsAxa = (list) => [
  ...asuradurField(list, "Jenis asuransi AXA", /jiwa/i, (v, ctx) => (ctx.asuradur || []).find((a) => /axa mandiri/i.test(a.label))),
  POLIS,
  PREMI,
  ...tanggalFields(false),
];

const fieldsTambahan = (umur) => [
  {
    key: "jenis_asuransi",
    label: "Asuransi tambahan",
    type: "select",
    options: [
      { value: "SIJITU", label: "SIJITU" },
      // lewat batas usia: MMS tidak ditawarkan
      ...(mmsLewatUsia(umur) ? [] : [{ value: "MMS", label: "MMS" }]),
      { value: "NONE", label: "Tidak ada" },
    ],
    hint: () =>
      mmsLewatUsia(umur)
        ? pesanMmsLewatUsia(umur)
        : `Usia debitur ${umur ?? "belum diketahui"} tahun saat PK. Di bawah 50 tahun SIJITU, 50 sampai 51 tahun MMS. Di atas 51 tahun MMS tidak bisa didaftarkan.`,
  },
  {
    key: "order_status",
    label: "Status order",
    type: "select",
    options: STATUS_BAYAR,
    visible: (v) => v.jenis_asuransi !== "NONE",
  },
];

/* ---------- kartu asuransi generik ---------- */

function AsuransiCard({ pk, title, subtitle, jenis, row, fields, defaults, source: sourceProp, ctx, canEdit, toast, reload, deletable, badge, banner, startEditing, onCancelNew }) {
  const source = sourceProp || row || defaults || {};
  return (
    <FormSection
      title={title}
      subtitle={subtitle}
      badge={badge}
      banner={banner}
      fields={fields}
      source={source}
      ctx={ctx}
      canEdit={canEdit}
      startEditing={startEditing}
      onCancelNew={onCancelNew}
      toast={toast}
      onSave={async (patch) => {
        const { jenis_asuransi: pilihan, ...rest } = patch;
        const target = pilihan || jenis;
        if (target === "MMS" && mmsLewatUsia(ctx.umur)) throw new Error(pesanMmsLewatUsia(ctx.umur));
        // ganti jenis (misalnya MAGI ke AFMS): hapus baris lama supaya hanya satu asuransi jiwa
        if (row && target !== row.jenis_asuransi) await deleteAsuransi(pk.id, row.jenis_asuransi);
        const asuradur = (ctx.asuradur || []).find((a) => a.value === rest.asuradur_id);
        const record = {
          ...rest,
          provider: asuradur ? asuradur.label : rest.provider ?? row?.provider ?? null,
          order_status: rest.order_status || row?.order_status || "BELUM",
          // KUM: jiwa dan kebakaran dibayar sistem saat pencairan
          ...(bayarOlehSistem(pk, target) ? { payment_status: "SUDAH" } : {}),
        };
        await saveAsuransi(pk.id, target, record);
        await reload(["asuransi"]);
        onCancelNew?.();
        toast(`${title} tersimpan.`);
      }}
      onDelete={
        deletable && row
          ? async () => {
              await deleteAsuransi(pk.id, row.jenis_asuransi);
              await reload(["asuransi"]);
              toast(`${title} dihapus.`);
            }
          : undefined
      }
      deleteText={`Data ${title.toLowerCase()} akan dihapus dari PK ini.`}
    />
  );
}

export default function SectionAsuransi({ pk, rows, agunan = [], refs, canEdit, toast, reload }) {
  const [showAxa, setShowAxa] = useState(false);
  const umur = umurSaatPk(pk);
  const lewatMms = mmsLewatUsia(umur);
  const rekomendasi = useMemo(() => rekomendasiAsuransi(umur, numOrZero(pk.limit_kredit)), [umur, pk.limit_kredit]);
  const asuradurList = refs?.asuradur || [];
  const fJiwa = useMemo(() => fieldsJiwa(asuradurList), [asuradurList]);
  const fKebakaran = useMemo(() => fieldsKebakaran(asuradurList), [asuradurList]);
  const fAxa = useMemo(() => fieldsAxa(asuradurList), [asuradurList]);
  const fTambahan = useMemo(() => fieldsTambahan(umur), [umur]);
  const ctx = useMemo(
    () => ({
      asuradur: asuradurList,
      tanggalPk: pk.tanggal_pk || "",
      tenor: pk.jangka_waktu,
      umur,
      pk,
      jiwaRekomendasi: rekomendasi.names.find((n) => JENIS_JIWA.includes(n)) || "",
    }),
    [asuradurList, pk, umur, rekomendasi],
  );

  const kur = /^KUR$/i.test(pk.jenis_pengajuan_kredit || "");
  const rowOf = (...jenis) => rows.find((r) => jenis.includes(r.jenis_asuransi)) || null;
  const penjaminan = rowOf("PENJAMINAN");
  const jiwa = rowOf(...JENIS_JIWA);
  const kebakaran = rowOf("KEBAKARAN");
  const axa = rowOf("AXA");
  const tambahan = rowOf("SIJITU", "MMS", "NONE");

  // kebakaran: agunan Utama yang diikat (SKMHT atau APHT) berupa rumah atau bangunan, bukan tanah perkebunan
  const perluKebakaran = useMemo(
    () => agunan.some((a) => diikat(a) && isBangunan(flattenAgunan(a).tipe_agunan)),
    [agunan],
  );

  // MMS yang terlanjur tercatat padahal usia lewat batas: diarahkan ke "Tidak ada"
  const mmsTidakBerlaku = lewatMms && tambahan?.jenis_asuransi === "MMS";
  const tambahanSource = tambahan && !mmsTidakBerlaku
    ? { jenis_asuransi: tambahan.jenis_asuransi, order_status: tambahan.order_status === "SUDAH" ? "SUDAH" : "BELUM" }
    : { jenis_asuransi: tambahanDefault(umur), order_status: "BELUM" };

  return (
    <div className="space-y-4">
      <div
        className={`rounded-lg border px-3 py-2.5 text-sm ${
          rekomendasi.names.length ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-zinc-200 bg-white text-zinc-600"
        }`}
      >
        {rekomendasi.names.length ? (
          <p>
            <span className="font-semibold">Ketentuan asuransi: {rekomendasi.names.join(" + ")}. </span>
            {rekomendasi.text}
          </p>
        ) : (
          <p>{rekomendasi.text}</p>
        )}
      </div>

      {kur ? (
        <AsuransiCard
          pk={pk}
          title="Asuransi penjaminan"
          subtitle="Khusus KUR. Tidak ikut tagihan pembayaran."
          jenis="PENJAMINAN"
          row={penjaminan}
          fields={FIELDS_PENJAMINAN}
          defaults={{ provider: "JAMKRINDO" }}
          ctx={ctx}
          canEdit={canEdit}
          toast={toast}
          reload={reload}
          deletable
          badge={penjaminan ? <Badge value={penjaminan.provider} tone="bg-zinc-100 text-zinc-700" /> : <Badge value="BELUM DIISI" tone="bg-zinc-100 text-zinc-500" />}
        />
      ) : null}

      <AsuransiCard
        pk={pk}
        title="Asuransi jiwa"
        subtitle="AII MAGI atau AJK AMFS sesuai ketentuan (bisa diganti). Premi kalkulator dihitung dari menu Kalkulator; jangka polis dari tanggal PK dan jangka waktu."
        jenis={jiwa?.jenis_asuransi || jiwaDefault(rekomendasi.names)}
        row={jiwa}
        fields={fJiwa}
        defaults={{ jenis_asuransi: jiwaDefault(rekomendasi.names) }}
        ctx={ctx}
        canEdit={canEdit}
        toast={toast}
        reload={reload}
        badge={jiwa ? <Badge value={LABEL_JIWA[jiwa.jenis_asuransi] || jiwa.jenis_asuransi} tone="bg-zinc-100 text-zinc-700" /> : <Badge value="BELUM DIISI" tone="bg-zinc-100 text-zinc-500" />}
      />

      {perluKebakaran || kebakaran ? (
        <AsuransiCard
          pk={pk}
          title="Asuransi kerugian (kebakaran)"
          subtitle={
            perluKebakaran
              ? "Agunan Utama yang diikat berupa rumah atau bangunan. Bisa dihapus bila tidak jadi dipakai."
              : "Agunan Utama yang diikat bukan rumah atau bangunan. Data ini bisa dihapus."
          }
          jenis="KEBAKARAN"
          row={kebakaran}
          fields={fKebakaran}
          ctx={ctx}
          canEdit={canEdit}
          toast={toast}
          reload={reload}
          deletable
          badge={kebakaran ? null : <Badge value="BELUM DIISI" tone="bg-zinc-100 text-zinc-500" />}
        />
      ) : null}

      {axa || showAxa ? (
        <AsuransiCard
          pk={pk}
          title="Asuransi AXA"
          subtitle="Opsional."
          jenis="AXA"
          row={axa}
          fields={fAxa}
          ctx={ctx}
          canEdit={canEdit}
          toast={toast}
          reload={reload}
          deletable
          startEditing={!axa}
          onCancelNew={() => setShowAxa(false)}
        />
      ) : canEdit ? (
        <button
          type="button"
          onClick={() => setShowAxa(true)}
          className="flex w-full items-center justify-between gap-3 rounded-xl border border-dashed border-zinc-300 bg-white px-4 py-3 text-left text-sm font-semibold text-zinc-700 hover:border-emerald-600 hover:text-emerald-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-600"
        >
          Sertakan asuransi AXA?
          <Plus size={16} aria-hidden="true" />
        </button>
      ) : null}

      <AsuransiCard
        pk={pk}
        title="Asuransi tambahan"
        subtitle="SIJITU atau MMS (maksimal usia 51 tahun). Pilihan awal mengikuti usia debitur."
        banner={
          lewatMms ? (
            <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-900">
              <span className="font-semibold">Batas usia terlewati. </span>
              Usia debitur {umur} tahun saat PK, sedangkan batas MMS 51 tahun. MMS tidak perlu didaftarkan.
              {mmsTidakBerlaku ? " MMS masih tercatat di data lama: klik Ubah lalu Simpan untuk menghapusnya." : ""}
            </p>
          ) : null
        }
        jenis={tambahan?.jenis_asuransi || tambahanDefault(umur)}
        row={tambahan}
        fields={fTambahan}
        source={tambahanSource}
        ctx={ctx}
        canEdit={canEdit}
        toast={toast}
        reload={reload}
        badge={
          lewatMms && (!tambahan || mmsTidakBerlaku || tambahan.jenis_asuransi === "NONE") ? (
            <Badge value="BATAS USIA TERLEWATI" tone="bg-amber-100 text-amber-800" />
          ) : tambahan ? (
            tambahan.jenis_asuransi === "NONE" ? (
              <Badge value="TIDAK ADA" tone="bg-zinc-100 text-zinc-600" />
            ) : (
              <>
                <Badge value={tambahan.jenis_asuransi} tone="bg-zinc-100 text-zinc-700" />
                <Badge value={tambahanSource.order_status === "SUDAH" ? "SUDAH ORDER" : "BELUM ORDER"} tone={tambahanSource.order_status === "SUDAH" ? HIJAU : MERAH} />
              </>
            )
          ) : (
            <Badge value="BELUM DISIMPAN" tone="bg-zinc-100 text-zinc-500" />
          )
        }
      />
    </div>
  );
}
