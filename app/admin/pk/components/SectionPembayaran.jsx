"use client";

import { useMemo } from "react";
import { Badge, EmptyState, FormSection } from "./ui";
import { JENIS_JIWA, STATUS_BAYAR, asuradurUntuk, bayarOlehSistem, rupiah, saveAsuransi, savePengikatan, mmsLewatUsia, umurSaatPk } from "./pkData";
import { agunanTitle } from "./SectionAgunan";

const HIJAU = "bg-emerald-100 text-emerald-800";
const MERAH = "bg-red-100 text-red-700";
const statusBadge = (v) => <Badge value={v === "SUDAH" ? "SUDAH BAYAR" : "BELUM BAYAR"} tone={v === "SUDAH" ? HIJAU : MERAH} />;

const diikat = (a) => a.peran_agunan === "UTAMA" && (a.status_pengikatan === "SKMHT" || a.status_pengikatan === "APHT");

/*
 * Catatan penting: field "static" hanya membaca nilai yang punya key di formulir.
 * Data turunan (nama notaris, rekening default, asuradur) karena itu dikirim lewat ctx.
 */
const NOMINAL = { key: "premi", label: "Nominal premi", type: "money", hint: () => "Boleh pakai koma, misalnya 1.560.008,90." };
const VA = {
  key: "virtual_account",
  label: "Virtual account (opsional)",
  inputMode: "numeric",
  hint: () => "Tidak wajib. Isi bila pembayaran lewat virtual account.",
};
const STATUS = { key: "payment_status", label: "Status pembayaran", type: "select", options: STATUS_BAYAR };
// pengganti STATUS untuk asuransi KUM yang dibayar sistem: tidak bisa diubah
const STATUS_SISTEM = {
  label: "Status pembayaran",
  static: "Sudah",
  hint: () => "Otomatis: KUM dibayar oleh sistem saat pencairan.",
};
const REKENING = { label: "Nomor rekening", static: (v, ctx) => ctx.rekening || "Belum ada nomor rekening" };

const FIELDS_JIWA_AXA = [
  { label: "Asuradur", static: (v, ctx) => ctx.nama || "Belum dipilih di tab Asuransi" },
  REKENING,
  NOMINAL,
  VA,
  STATUS,
];

const FIELDS_KEBAKARAN = [
  { label: "Asuradur", static: (v, ctx) => ctx.nama || "Belum dipilih di tab Asuransi" },
  REKENING,
  { key: "rekening_tujuan", label: "Rekening tujuan lain (opsional)", inputMode: "numeric", hint: () => "Kosongkan untuk memakai rekening di atas." },
  NOMINAL,
  VA,
  STATUS,
];

const FIELDS_TAMBAHAN = [
  { key: "rekening_tujuan", label: "Nomor rekening (opsional)", inputMode: "numeric" },
  NOMINAL,
  VA,
  STATUS,
];

const FIELDS_NOTARIS = [
  { label: "Notaris", static: (v, ctx) => ctx.nama || "Belum dipilih di tab Pengikatan" },
  REKENING,
  { label: "Biaya pengikatan", static: (v, ctx) => rupiah(ctx.biaya) },
  VA,
  { key: "status_bayar", label: "Status pembayaran", type: "select", options: STATUS_BAYAR },
];

function AsuransiBayar({ pk, row, title, fields, ctx, canEdit, toast, reload }) {
  const sistem = bayarOlehSistem(pk, row.jenis_asuransi);
  const daftarField = useMemo(() => (sistem ? fields.map((f) => (f === STATUS ? STATUS_SISTEM : f)) : fields), [sistem, fields]);
  return (
    <FormSection
      title={title}
      subtitle={sistem ? "KUM: dibayar otomatis oleh sistem saat pencairan." : undefined}
      badge={statusBadge(sistem ? "SUDAH" : row.payment_status)}
      fields={daftarField}
      source={row}
      ctx={ctx}
      canEdit={canEdit}
      toast={toast}
      onSave={async (patch) => {
        await saveAsuransi(pk.id, row.jenis_asuransi, sistem ? { ...patch, payment_status: "SUDAH" } : patch);
        await reload(["asuransi"]);
        toast("Data pembayaran tersimpan.");
      }}
    />
  );
}

export default function SectionPembayaran({ pk, rows, agunan = [], refs, canEdit, toast, reload }) {
  const asuradur = refs?.asuradur || [];
  const notarisList = refs?.notaris || [];

  const jiwa = rows.find((r) => JENIS_JIWA.includes(r.jenis_asuransi));
  const axa = rows.find((r) => r.jenis_asuransi === "AXA");
  const kebakaran = rows.find((r) => r.jenis_asuransi === "KEBAKARAN");
  // MMS di atas batas usia tidak ditagih, kecuali sudah terlanjur dibayar
  const tambahan = rows.find(
    (r) =>
      r.jenis_asuransi === "SIJITU" ||
      (r.jenis_asuransi === "MMS" && (!mmsLewatUsia(umurSaatPk(pk)) || r.payment_status === "SUDAH")),
  );
  const notaris = agunan.map((a, i) => ({ a, i })).filter(({ a }) => diikat(a));

  // asuradur dan rekening mengikuti tab Asuransi; data lama tanpa asuradur dicarikan yang cocok
  const ctxAsuransi = useMemo(() => {
    const cari = (row, tebak) => {
      if (!row) return {};
      const a = asuradur.find((x) => x.value === row.asuradur_id) || tebak() || null;
      return {
        nama: a?.label || row.provider || "",
        rekening: row.rekening_tujuan || a?.rekening || "",
      };
    };
    return {
      jiwa: cari(jiwa, () => asuradurUntuk(asuradur, jiwa?.jenis_asuransi)),
      axa: cari(axa, () => asuradur.find((x) => /axa mandiri/i.test(x.label))),
      kebakaran: cari(kebakaran, () => asuradur.find((x) => /kebakaran/i.test(x.jenis))),
    };
  }, [asuradur, jiwa, axa, kebakaran]);

  const jumlah = notaris.length + [jiwa, axa, kebakaran, tambahan].filter(Boolean).length;

  if (jumlah === 0) {
    return (
      <EmptyState
        title="Belum ada biaya yang dibayarkan"
        text="Biaya muncul setelah ada pengikatan notaris (SKMHT atau APHT) atau data asuransi jiwa, kebakaran, AXA, SIJITU, dan MMS. Asuransi penjaminan tidak perlu dibayarkan."
      />
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-xs text-zinc-500">
        Data di sini mengikuti tab Pengikatan (notaris, rekening, biaya) dan tab Asuransi (asuradur, rekening, premi). Nomor
        rekening terisi otomatis. Virtual account boleh dikosongkan.
      </p>

      {notaris.map(({ a, i }) => {
        const ikat = a.pengikatan || {};
        const n = notarisList.find((x) => x.value === ikat.notaris_id);
        const ctx = {
          nama: n?.label || "",
          rekening: ikat.rekening_notaris || n?.rekening || "",
          biaya: ikat.biaya,
        };
        return (
          <FormSection
            key={a.id}
            title={`Biaya pengikatan ${a.status_pengikatan} · ${agunanTitle(a, i)}`}
            badge={statusBadge(ikat.status_bayar)}
            fields={FIELDS_NOTARIS}
            source={{ virtual_account: ikat.virtual_account || "", status_bayar: ikat.status_bayar || "BELUM" }}
            ctx={ctx}
            canEdit={canEdit}
            toast={toast}
            onSave={async (patch) => {
              const jenis = a.status_pengikatan;
              const data = { status_bayar: patch.status_bayar || "BELUM", virtual_account: patch.virtual_account ?? null };
              await savePengikatan(
                a.id,
                ikat.id,
                ikat.id ? data : { ...data, status: "BELUM_DIPROSES", required_type: jenis, actual_type: jenis },
              );
              await reload(["agunan"]);
              toast("Data pembayaran notaris tersimpan.");
            }}
          />
        );
      })}

      {jiwa ? (
        <AsuransiBayar pk={pk} row={jiwa} title={`Asuransi jiwa ${jiwa.jenis_asuransi}`} fields={FIELDS_JIWA_AXA} ctx={ctxAsuransi.jiwa} canEdit={canEdit} toast={toast} reload={reload} />
      ) : null}
      {axa ? (
        <AsuransiBayar pk={pk} row={axa} title="Asuransi AXA" fields={FIELDS_JIWA_AXA} ctx={ctxAsuransi.axa} canEdit={canEdit} toast={toast} reload={reload} />
      ) : null}
      {kebakaran ? (
        <AsuransiBayar pk={pk} row={kebakaran} title="Asuransi kebakaran" fields={FIELDS_KEBAKARAN} ctx={ctxAsuransi.kebakaran} canEdit={canEdit} toast={toast} reload={reload} />
      ) : null}
      {tambahan ? (
        <AsuransiBayar pk={pk} row={tambahan} title={`Asuransi tambahan ${tambahan.jenis_asuransi}`} fields={FIELDS_TAMBAHAN} ctx={{}} canEdit={canEdit} toast={toast} reload={reload} />
      ) : null}
    </div>
  );
}
