// Rincian Agunan Lunas: alamat debitur/pasangan/pihak lain, daftar agunan (utama & moral),
// dan data Hak Tanggungan. Dipakai oleh halaman Agunan Lunas (form, import, export)
// dan halaman BAST penyerahan (isi otomatis).

export const JENIS_AGUNAN = [
  { value: "SHM", label: "SHM" },
  { value: "SHM NIB", label: "SHM NIB" },
  { value: "BPKB", label: "BPKB" },
  { value: "SURAT KETERANGAN", label: "Surat Keterangan" },
];

export const PERAN_AGUNAN = [
  { value: "UTAMA", label: "Agunan Utama" },
  { value: "MORAL", label: "Moral Obligasi" },
];

export const PERINGKAT_HT = ["I", "II", "III", "IV", "V", "VI"];

export const HUBUNGAN_PIHAK = [
  "Ayah Debitur",
  "Ibu Debitur",
  "Anak Debitur",
  "Saudara Debitur",
  "Pemilik Agunan",
  "Ahli Waris",
];

export const ALAMAT_KEYS = ["jalan", "rt", "rw", "desa", "kecamatan", "kabupaten"];

// sumber alamat
export const SUMBER = { SENDIRI: "", DEBITUR: "DEBITUR", PASANGAN: "PASANGAN", PIHAK1: "PIHAK1" };

const hurufAwal = (m) =>
  /^(ii|iii|iv|vi|vii|viii|ix|xi|xii|rt|rw|ri)$/i.test(m)
    ? m.toUpperCase()
    : m.charAt(0).toUpperCase() + m.slice(1).toLowerCase();

/** "danau ranau" -> "Danau Ranau". Panjang teks tetap, jadi aman dipakai saat mengetik. */
export function kapitalLive(text) {
  return String(text ?? "").replace(/[\p{L}\p{N}]+/gu, hurufAwal);
}

export function kapital(text) {
  return kapitalLive(String(text ?? "").trim().replace(/\s+/g, " "));
}

const bersih = (v) => {
  const t = String(v ?? "").trim();
  return t || "";
};

export function emptyAlamat(sumber = SUMBER.SENDIRI) {
  return { sumber, jalan: "", rt: "", rw: "", desa: "", kecamatan: "", kabupaten: "" };
}

export function emptyAgunan(peran = "UTAMA", jenis = "SHM") {
  return {
    peran,
    jenis,
    nomor: "",
    atas_nama: "",
    luas: "",
    tanggal_pembukuan: "",
    desa: "",
    kecamatan: "",
    kabupaten: "",
    provinsi: "",
    ht: false,
    peringkat: "I",
    nomor_ht: "",
    tanggal_apht: "",
  };
}

export const isBpkb = (item) => String(item?.jenis || "").toUpperCase() === "BPKB";
export const bisaHt = (item) => !isBpkb(item);

/** Rapikan alamat dari DB / form (selalu objek lengkap). */
export function normAlamat(src, defaultSumber = SUMBER.SENDIRI) {
  const a = src && typeof src === "object" ? src : {};
  const out = emptyAlamat(a.sumber ?? defaultSumber);
  for (const k of ALAMAT_KEYS) out[k] = a[k] == null ? "" : String(a[k]);
  return out;
}

/** Rapikan satu agunan dari DB / form. */
export function normAgunan(src) {
  const a = src && typeof src === "object" ? src : {};
  const base = emptyAgunan(
    String(a.peran || "").toUpperCase() === "MORAL" ? "MORAL" : "UTAMA",
    JENIS_AGUNAN.some((j) => j.value === String(a.jenis || "").toUpperCase())
      ? String(a.jenis).toUpperCase()
      : "SHM",
  );
  for (const k of Object.keys(base)) {
    if (k === "peran" || k === "jenis") continue;
    if (k === "ht") base.ht = Boolean(a.ht);
    else if (a[k] != null) base[k] = String(a[k]);
  }
  if (!PERINGKAT_HT.includes(base.peringkat)) base.peringkat = "I";
  return base;
}

/** "Jl. Danau Embat" / "Jalan Danau Embat" -> "Danau Embat" (kata "Jalan" ditambahkan otomatis saat dicetak) */
export function tanpaKataJalan(v) {
  return String(v ?? "").trim().replace(/^(jalan|jln\.?|jl\.?)\s+/i, "");
}

export function alamatKosong(a) {
  return !a || ALAMAT_KEYS.every((k) => !bersih(a[k]));
}

/**
 * Alamat sebenarnya setelah "sama dengan ..." diikuti.
 * orang: { debitur, pasangan, pihak: [alamat...] }
 */
export function alamatEfektif(jenis, index, sumberData) {
  const { debitur, pasangan, pihak = [] } = sumberData;
  let current =
    jenis === "DEBITUR" ? debitur : jenis === "PASANGAN" ? pasangan : pihak[index];
  for (let i = 0; i < 4 && current; i += 1) {
    const s = current.sumber || "";
    if (!s) return current;
    if (s === SUMBER.DEBITUR) current = debitur;
    else if (s === SUMBER.PASANGAN && current !== pasangan) current = pasangan;
    else if (s === SUMBER.PIHAK1 && current !== pihak[0]) current = pihak[0];
    else return { ...current, sumber: "" };
  }
  return current ? { ...current, sumber: "" } : emptyAlamat();
}

export function teksAlamat(a) {
  if (!a || alamatKosong(a)) return "";
  const rtRw = a.rt || a.rw ? `RT/RW ${a.rt || "-"}/${a.rw || "-"}` : "";
  const jalan = tanpaKataJalan(a.jalan);
  return [
    jalan && `Jalan ${kapital(jalan)}`,
    rtRw,
    a.desa && `Desa ${kapital(a.desa)}`,
    a.kecamatan && `Kec. ${kapital(a.kecamatan)}`,
    a.kabupaten && `Kab. ${kapital(a.kabupaten)}`,
  ]
    .filter(Boolean)
    .join(", ");
}

export function angkaRibuan(v) {
  const t = String(v ?? "").replace(/[^\d,]/g, "");
  if (!t) return "";
  const [bulat, desimal] = t.split(",");
  const r = bulat.replace(/^0+(?=\d)/, "").replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return desimal ? `${r},${desimal}` : r;
}

export function labelJenis(jenis) {
  return JENIS_AGUNAN.find((j) => j.value === jenis)?.label || jenis || "SHM";
}

/** "SHM No. 141/Lembah Kuamang an. Paidi luas 2.500 M2" */
export function teksAgunan(item) {
  const a = normAgunan(item);
  let t = `${labelJenis(a.jenis)} No. ${bersih(a.nomor) || "..."}`;
  if (!isBpkb(a) && a.desa) t += `/${kapital(a.desa)}`;
  if (a.atas_nama) t += ` an. ${kapital(a.atas_nama)}`;
  if (!isBpkb(a) && a.luas) t += ` luas ${angkaRibuan(a.luas)} M2`;
  return t;
}

export function teksPeran(list, peran) {
  return (list || [])
    .map(normAgunan)
    .filter((a) => a.peran === peran && (bersih(a.nomor) || bersih(a.atas_nama)))
    .map(teksAgunan)
    .join(", ");
}

/** Bentuk akhir yang disimpan ke kolom agunan_rinci. */
export function siapSimpanAgunan(list, adaHt) {
  return (list || [])
    .map(normAgunan)
    .filter((a) => bersih(a.nomor) || bersih(a.atas_nama))
    .map((a) => {
      const bpkb = isBpkb(a);
      const ht = Boolean(adaHt && a.ht && !bpkb);
      return {
        peran: a.peran,
        jenis: a.jenis,
        nomor: bersih(a.nomor),
        atas_nama: kapital(a.atas_nama),
        luas: bpkb ? "" : bersih(a.luas).replace(/[^\d,]/g, ""),
        tanggal_pembukuan: bersih(a.tanggal_pembukuan),
        desa: bpkb ? "" : kapital(a.desa),
        kecamatan: bpkb ? "" : kapital(a.kecamatan),
        kabupaten: bpkb ? "" : kapital(a.kabupaten),
        provinsi: bpkb ? "" : kapital(a.provinsi),
        ht,
        peringkat: ht ? a.peringkat : "",
        nomor_ht: ht ? bersih(a.nomor_ht) : "",
        tanggal_apht: ht ? bersih(a.tanggal_apht) : "",
      };
    });
}

export function siapSimpanAlamat(a, { bolehSumber = true } = {}) {
  const n = normAlamat(a);
  if (bolehSumber && n.sumber) return { sumber: n.sumber };
  const out = {};
  for (const k of ALAMAT_KEYS) {
    const v = bersih(n[k]);
    if (!v) continue;
    if (k === "rt" || k === "rw") out[k] = v.replace(/\D/g, "").padStart(3, "0").slice(-3);
    else if (k === "jalan") out[k] = kapital(tanpaKataJalan(v));
    else out[k] = kapital(v);
  }
  return Object.keys(out).length ? out : null;
}

/* ---------------- Urai teks lama menjadi rincian ---------------- */

const SPLIT = new RegExp(
  "\\s*(?:[,;]|\\bdan\\b|&)\\s*(?=(?:\\d+[.)]\\s*)?(?:S?SHM\\s*NIB|S?SHM|HM|NIB|BPKB|Surat\\s+Keterangan)\\b)",
  "i",
);

function tanggalIso(d0, m, y) {
  const tahun = y.length === 2 ? `${Number(y) > 50 ? 19 : 20}${y}` : y;
  const hasil = `${tahun}-${m.padStart(2, "0")}-${d0.padStart(2, "0")}`;
  const d = new Date(Date.UTC(+tahun, +m - 1, +d0));
  return d.getUTCFullYear() === +tahun && d.getUTCMonth() === +m - 1 && d.getUTCDate() === +d0 ? hasil : "";
}

/** "SHM NO 527 AN SAKIMIN, SHM NO 526 AN SAKIMIN" -> 2 agunan */
export function uraiTeksAgunan(text, peran) {
  const value = String(text || "").trim();
  if (!value) return [];
  return value
    .split(/\r?\n+/)
    .flatMap((line) => line.split(SPLIT))
    .map((s) => s.trim().replace(/^\d+[.)]\s+/, "").replace(/[,;]+$/, "").trim())
    .filter(Boolean)
    .filter((s) => /\b(?:S?SHM|HM|NIB|BPKB)\b|surat\s+keterangan/i.test(s))
    .map((s) => {
      const a = emptyAgunan(peran);
      if (/\bBPKB\b/i.test(s)) a.jenis = "BPKB";
      else if (/surat\s+keterangan/i.test(s)) a.jenis = "SURAT KETERANGAN";
      else if (/\bNIB\b/i.test(s)) a.jenis = "SHM NIB";
      const nomor =
        /\bNo\.?\s*:?\s*([\w.-]+)/i.exec(s) || /\bNIB\s+([\d.]+)/i.exec(s);
      if (nomor) a.nomor = nomor[1].replace(/[.,]$/, "");
      const an = /\b(?:a\.?\s?n\.?|atas\s+nama)\s+(.+?)(?=\s*(?:\/|\btgl\b|\btanggal\b|\b(?:se)?luas\b|\bdesa\b|$))/i.exec(s);
      if (an) a.atas_nama = an[1].trim().replace(/[,;]+$/, "");
      const desa = /\bDesa\s+(.+?)(?=\s*(?:,|\/|\ba\.?n\b|\btgl\b|\bseluas\b|$))/i.exec(s);
      if (desa) a.desa = kapital(desa[1]);
      else {
        // format "SHM No. 141/Lembah Kuamang an. Paidi"
        const setelahNomor = /\bNo\.?\s*:?\s*[\w.-]+\s*\/\s*(.+?)(?=\s+(?:a\.?\s?n\b|atas\s+nama\b|(?:se)?luas\b|tgl\b)|$)/i.exec(s);
        if (setelahNomor) a.desa = kapital(setelahNomor[1]);
      }
      const luas = /\b(?:se)?luas\s*([\d.,]+)/i.exec(s);
      if (luas) a.luas = luas[1].replace(/\./g, "");
      const tgl = /\b(?:tgl|tanggal)\.?\s*(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})\b/i.exec(s);
      if (tgl) a.tanggal_pembukuan = tanggalIso(tgl[1], tgl[2], tgl[3]);
      if (!a.nomor && !a.atas_nama) a.atas_nama = s;
      return a;
    });
}

/** agunan_rinci dari database selalu dibaca sebagai array. */
export function daftarRinci(value) {
  return Array.isArray(value) ? value : [];
}
