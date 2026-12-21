import { cariUnit } from "@/lib/unit";
// Pemetaan kode unit ke UUID di tabel `unit`.
// Dipakai menu Assesoir PK (Order MAGI, Surat ASN/Polri, SKM Agunan).
// Kunci mengikuti `activeUnit.value` / kode_unit.
// Sekarang dibaca dari Master Data > Unit (lib/unit.js), jadi unit baru ikut terbawa.
export const UNIT_UUID = new Proxy({}, { get: (_, kode) => cariUnit(kode)?.id });

export const UNIT_KODE_BY_UUID = new Proxy({}, { get: (_, id) => cariUnit(id)?.value });
