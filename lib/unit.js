// Daftar unit diambil dari Master Data > Unit (tabel unit, status AKTIF).
// Semua pilihan/filter unit dan tulisan nama unit memakai daftar ini,
// sehingga unit baru (mis. Kuamang Kuning 3 atau Tebo 1) atau unit yang
// dinonaktifkan langsung terbawa ke seluruh aplikasi tanpa ubah kode.

// Dipakai sebelum daftar dari database selesai dimuat (dan bila offline)
export const UNIT_AWAL = [
  {
    id: "e2b50285-3bd4-4f78-bbde-c299f92ae1e8",
    value: "JKK1",
    code: "11081A",
    name: "Jambi Kuamang Kuning 1",
    shortName: "Kuamang Kuning 1",
    mbu: "KCP MMU Kuamang Kuning 1",
    label: "JKK 1",
    cabang: "KCP KUAMANG KUNING",
  },
  {
    id: "0baec32b-1845-45f3-bcc0-d2202b0b5976",
    value: "JKK2",
    code: "11081B",
    name: "Jambi Kuamang Kuning 2",
    shortName: "Kuamang Kuning 2",
    mbu: "MBU Kuamang Kuning 2",
    label: "JKK 2",
    cabang: "KCP KUAMANG KUNING",
  },
];

export const KOLOM_UNIT =
  "id, kode_unit, nama_unit, nama_pendek, nama_mbu, kode_legacy, kode_kawasan, status, cabang:cabang_id(nama_cabang, kode_cabang)";

/** "JKK1" → "JKK 1", "TBO12" → "TBO 12" */
export function labelKode(kode) {
  return String(kode || "").replace(/^([A-Za-z_]+?)_?(\d+)$/, "$1 $2");
}

/** baris tabel unit → bentuk yang dipakai aplikasi */
export function dariBarisUnit(u) {
  const cabang = Array.isArray(u.cabang) ? u.cabang[0] : u.cabang;
  const nama = u.nama_unit || u.kode_unit;
  return {
    id: u.id,
    value: u.kode_unit,
    code: u.kode_legacy || "",
    name: nama,
    shortName: u.nama_pendek || nama.replace(/^\s*Jambi\s+/i, ""),
    mbu: u.nama_mbu || u.nama_pendek || nama,
    label: labelKode(u.kode_unit),
    kawasan: u.kode_kawasan || "",
    cabang: cabang?.nama_cabang || "",
    status: u.status || "AKTIF",
  };
}

// Salinan daftar terbaru untuk kode di luar komponen React (pembuat Excel, pembaca file, dsb.)
let daftar = UNIT_AWAL;
const pendengar = new Set();
export function setDaftarUnit(list) {
  if (!Array.isArray(list) || !list.length) return;
  daftar = list;
  pendengar.forEach((fn) => fn(list));
}
export function daftarUnit() {
  return daftar;
}
export function dengarDaftarUnit(fn) {
  pendengar.add(fn);
  return () => pendengar.delete(fn);
}

const norm = (t) =>
  String(t ?? "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "");

/** Cari unit dari kode/id/nama/kode legacy/nama pendek. */
export function cariUnit(nilai, list = daftar) {
  const n = norm(nilai);
  if (!n) return null;
  return (
    list.find((u) => u.id === nilai) ||
    list.find((u) => norm(u.value) === n) ||
    list.find((u) => norm(u.code) === n) ||
    list.find((u) => norm(u.name) === n || norm(u.shortName) === n || norm(u.label) === n || norm(u.mbu) === n) ||
    null
  );
}

/**
 * Tebak unit dari teks bebas di file (mis. kolom MBU "Mbu Kuamang Kuning 1",
 * "KCP MMU Kuamang Kuning 1", "JKK 2", "11081B"). Yang paling panjang cocok dipakai,
 * supaya "Kuamang Kuning 1" tidak tertukar dengan "Kuamang Kuning 12".
 */
export function unitDariTeks(teks, list = daftar) {
  const n = norm(teks);
  if (!n) return null;
  let terbaik = null;
  let panjang = 0;
  for (const u of list) {
    for (const kunci of [u.shortName, u.name, u.mbu, u.value, u.label, u.code]) {
      const k = norm(kunci);
      if (!k || k.length <= panjang) continue;
      const i = n.indexOf(k);
      // kunci harus berhenti di batas angka: "KUAMANGKUNING1" tidak boleh cocok dengan "...KUNING12"
      if (i >= 0 && !(/\d$/.test(k) && /^\d/.test(n.slice(i + k.length)))) {
        terbaik = u;
        panjang = k.length;
      }
    }
  }
  return terbaik;
}

export const labelUnit = (kode, list = daftar) => cariUnit(kode, list)?.label || labelKode(kode);
export const namaUnit = (kode, list = daftar) => cariUnit(kode, list)?.name || kode || "";
export const namaPendekUnit = (kode, list = daftar) => cariUnit(kode, list)?.shortName || kode || "";

/** "JKK 1 dan JKK 2" / "JKK 1, JKK 2 dan JKK 3" */
export function gabungLabelUnit(list = daftar) {
  const l = list.map((u) => u.label);
  return l.length <= 1 ? l.join("") : `${l.slice(0, -1).join(", ")} dan ${l[l.length - 1]}`;
}

// Warna lencana per unit (berulang bila unit lebih banyak)
const WARNA = [
  "bg-sky-100 text-sky-800 ring-sky-200",
  "bg-amber-100 text-amber-800 ring-amber-200",
  "bg-violet-100 text-violet-800 ring-violet-200",
  "bg-emerald-100 text-emerald-800 ring-emerald-200",
  "bg-rose-100 text-rose-800 ring-rose-200",
];
export function warnaUnit(kode, list = daftar) {
  const i = list.findIndex((u) => u.value === kode);
  return WARNA[(i < 0 ? 0 : i) % WARNA.length];
}

/** "KCP KUAMANG KUNING" → "KCP Kuamang Kuning" (singkatan 2-3 huruf tetap kapital) */
export function judulCabang(nama) {
  return String(nama || "")
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((k) => (/^(kcp|kc|kcm|mmu|mbu)$/.test(k) ? k.toUpperCase() : k.charAt(0).toUpperCase() + k.slice(1)))
    .join(" ");
}

/** nama cabang unit (huruf judul), mis. "KCP Kuamang Kuning" */
export function cabangUnit(kode, list = daftar) {
  const u = cariUnit(kode, list) || list[0];
  return judulCabang(u?.cabang) || "KCP Kuamang Kuning";
}

/** nomor urut di akhir kode unit: "JKK2" → "2" */
export const nomorUnit = (kode) => (String(kode || "").match(/(\d+)$/) || [])[1] || "";

/** nama unit untuk surat: "Jambi Kuamang Kuning 2" → "KCP Jambi Kuamang Kuning Unit 2" */
export function namaUnitSurat(kode, list = daftar) {
  const u = cariUnit(kode, list);
  const nama = u?.name || String(kode || "");
  return `KCP ${nama.replace(/\s+(\d+)$/, " Unit $1")}`;
}

/**
 * Array yang selalu berisi unit terbaru, untuk konstanta lama di tingkat modul
 * (mis. const UNITS = daftarDinamis((u) => ({ value: u.value, label: u.shortName }))).
 */
export function daftarDinamis(petakan = (u) => u) {
  const ambil = () => daftar.map(petakan);
  return new Proxy([], {
    get(_, kunci) {
      const isi = ambil();
      const nilai = Reflect.get(isi, kunci);
      return typeof nilai === "function" ? nilai.bind(isi) : nilai;
    },
    has: (_, kunci) => kunci in ambil(),
    ownKeys: () => Reflect.ownKeys(ambil()),
    getOwnPropertyDescriptor: (_, kunci) => Reflect.getOwnPropertyDescriptor(ambil(), kunci),
  });
}
