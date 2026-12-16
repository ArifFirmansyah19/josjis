"use client";

import { useMemo } from "react";
import { Badge, FormSection } from "./ui";
import { STATUS_BAYAR, moneyStr, moralBoleh, numOrZero, rupiah, updatePk } from "./pkData";

const HIJAU = "bg-emerald-100 text-emerald-800";
const MERAH = "bg-red-100 text-red-700";

const KALI = [
  { value: "1", label: "1x" },
  { value: "2", label: "2x" },
  { value: "3", label: "3x" },
];

const FIELDS_BLOKIR = [
  {
    key: "blokir_angsuran_kali",
    label: "Status blokir angsuran (HG)",
    type: "select",
    options: KALI,
    emptyLabel: "Belum dipilih",
  },
  {
    key: "nominal_blokir_angsuran",
    label: "Nominal blokir angsuran",
    type: "money",
    locked: true,
    auto: (v, ctx) => {
      const kali = Number(v.blokir_angsuran_kali);
      return kali > 0 && ctx.angsuran > 0 ? moneyStr(kali * ctx.angsuran) : "";
    },
    hint: (v) => "Otomatis dari HG dikali angsuran kredit.",
  },
];

const FIELDS_CLEANSING = [
  { key: "cleansing_agunan", label: "Status cleansing agunan", type: "select", options: STATUS_BAYAR },
];

export default function SectionBlokir({ pk, canEdit, toast, onPkChange }) {
  const angsuran = numOrZero(pk.angsuran_kredit);
  const ctx = useMemo(() => ({ angsuran }), [angsuran]);
  // cleansing agunan: KUM di atas Rp25 juta atau KUR di atas Rp100 juta
  const perluCleansing = moralBoleh(pk.jenis_pengajuan_kredit, numOrZero(pk.limit_kredit));
  const sudah = pk.cleansing_agunan === "SUDAH";

  return (
    <div className="space-y-4">
      <FormSection
        title="Blokir angsuran"
        subtitle={angsuran > 0 ? `Angsuran kredit ${rupiah(angsuran)}.` : "Isi angsuran kredit di tab Pinjaman supaya nominal blokir terhitung."}
        fields={FIELDS_BLOKIR}
        source={pk}
        ctx={ctx}
        canEdit={canEdit}
        toast={toast}
        onSave={async (patch) => {
          const row = await updatePk(pk.id, {
            blokir_angsuran_kali: patch.blokir_angsuran_kali ? Number(patch.blokir_angsuran_kali) : null,
            nominal_blokir_angsuran: patch.nominal_blokir_angsuran ?? null,
          });
          onPkChange?.(row);
          toast("Data blokir angsuran tersimpan.");
        }}
      />

      {perluCleansing ? (
        <FormSection
          title="Cleansing agunan"
          subtitle="Berlaku untuk KUM di atas Rp25 juta atau KUR di atas Rp100 juta."
          badge={<Badge value={sudah ? "SUDAH" : "BELUM"} tone={sudah ? HIJAU : MERAH} />}
          fields={FIELDS_CLEANSING}
          source={{ cleansing_agunan: pk.cleansing_agunan || "BELUM" }}
          canEdit={canEdit}
          toast={toast}
          onSave={async (patch) => {
            const row = await updatePk(pk.id, { cleansing_agunan: patch.cleansing_agunan || "BELUM" });
            onPkChange?.(row);
            toast("Status cleansing tersimpan.");
          }}
        />
      ) : null}
    </div>
  );
}
