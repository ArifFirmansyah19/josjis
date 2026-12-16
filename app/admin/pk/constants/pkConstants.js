// Pemetaan kode unit ke UUID di tabel `unit`.
// Dipakai menu Assesoir PK (Order MAGI, Surat ASN/Polri, SKM Agunan).
// Kunci mengikuti `activeUnit.value` / kode_unit.
export const UNIT_UUID = {
  JKK1: "e2b50285-3bd4-4f78-bbde-c299f92ae1e8",
  JKK2: "0baec32b-1845-45f3-bcc0-d2202b0b5976",
};

export const UNIT_KODE_BY_UUID = Object.fromEntries(
  Object.entries(UNIT_UUID).map(([kode, id]) => [id, kode]),
);
