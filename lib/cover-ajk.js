import { supabase } from "@/lib/supabase";
import { hitungAmfs, hitungUsia } from "@/app/admin/rumus/amfs/amfsHitung";
import { hitungMagi } from "@/app/admin/rumus/aii-magi/magiHitung";
import { normRek } from "@/lib/upgrade-terpadu";

/*
 * Cover AJK: debitur KUM yang belum tercover asuransi jiwa (file "Book KUM ... AJK" dari Region).
 * Tenor dan usia diambil dari database PK; bila debitur tidak ada di PK, tenor dan tanggal mulai
 * dari RaportMU (pinjaman aktif) dan tanggal lahir dari NIK.
 */

const teks = (v) => (v === null || v === undefined ? "" : String(v).trim());
const angka = (v) => {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(String(v).replace(/[^\d.,-]/g, "").replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) ? n : null;
};
// nomor rekening / NIK dari Excel bisa berupa angka
const nomor = (v) => (typeof v === "number" ? (Number.isInteger(v) ? String(v) : v.toFixed(0)) : teks(v));
const isoTanggal = (v) => {
  if (!v) return null;
  if (v instanceof Date && !Number.isNaN(v.getTime())) {
    return `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, "0")}-${String(v.getDate()).padStart(2, "0")}`;
  }
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v));
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
};
const kunciKolom = (h) => teks(h).toLowerCase().replace(/\s+/g, " ");

/**
 * Baca file Excel. Hanya baris dengan sc_code milik unit di Master Unit yang diambil.
 * Hasil: { baris: [{ unit_id, ...kolom }], jumlahPerUnit, dilewati }
 */
export async function bacaFileCoverAjk(file, daftarUnit) {
  const XLSX = await import("xlsx");
  const wb = XLSX.read(await file.arrayBuffer(), { type: "array", cellDates: true });
  const unitPerKode = new Map(daftarUnit.filter((u) => u.code && u.id).map((u) => [String(u.code).toUpperCase(), u]));
  const hasil = new Map();
  let dilewati = 0;
  let adaTabel = false;

  wb.SheetNames.forEach((nama) => {
    const isi = XLSX.utils.sheet_to_json(wb.Sheets[nama], { header: 1, raw: true, defval: null });
    const idxJudul = isi.slice(0, 15).findIndex((r) => {
      const k = (r || []).map(kunciKolom);
      return k.includes("acctno") && k.includes("sc_code");
    });
    if (idxJudul < 0) return;
    adaTabel = true;
    const judul = isi[idxJudul].map((h) => teks(h));
    const kunci = judul.map(kunciKolom);
    const kol = (nama2) => kunci.indexOf(nama2);
    const kolMulai = (awal) => kunci.findIndex((k) => k.startsWith(awal));
    const iSaldo = kolMulai("saldo agf");
    const iBade = kolMulai("baki debet");

    isi.slice(idxJudul + 1).forEach((r) => {
      if (!r) return;
      const ambil = (i) => (i >= 0 ? r[i] : null);
      const acctno = nomor(ambil(kol("acctno")));
      if (!acctno) return;
      const unit = unitPerKode.get(teks(ambil(kol("sc_code"))).toUpperCase());
      if (!unit) {
        dilewati += 1;
        return;
      }
      const data = {};
      judul.forEach((h, i) => {
        if (!h) return;
        const v = r[i];
        data[h] = v instanceof Date ? isoTanggal(v) : v;
      });
      hasil.set(`${unit.id}|${acctno}`, {
        unit_id: unit.id,
        acctno,
        nama_debitur: teks(ambil(kol("nama debitur"))) || null,
        posisi: isoTanggal(ambil(kol("posisi"))),
        bulan: teks(ambil(kol("bulan"))) || null,
        limit_kredit: angka(ambil(kol("limit"))),
        produk: teks(ambil(kol("produk2"))) || null,
        cifno: nomor(ambil(kol("cifno"))) || null,
        nomor_aplikasi: teks(ambil(kol("nomor aplikasi"))) || null,
        sc_code: teks(ambil(kol("sc_code"))) || null,
        sc_desc: teks(ambil(kol("sc_desc"))) || null,
        nik: nomor(ambil(kol("nik"))) || null,
        status_ajk: teks(ambil(kol("status ajk"))) || null,
        kol: teks(ambil(kol("bikole_final"))) || null,
        status_rekening: teks(ambil(kol("status rekening pinjaman"))) || null,
        rekening_agf: nomor(ambil(kol("rekening agf"))) || null,
        saldo_agf: angka(ambil(iSaldo)),
        bade: angka(ambil(iBade)),
        label_posisi_saldo: iSaldo >= 0 ? judul[iSaldo].replace(/^saldo agf\s*/i, "") || null : null,
        data,
        nama_file: file.name,
      });
    });
  });

  if (!adaTabel) throw new Error("Kolom acctno dan sc_code tidak ditemukan. Pastikan file dari Region (Book KUM ... AJK).");
  const baris = [...hasil.values()];
  const jumlahPerUnit = {};
  baris.forEach((b) => (jumlahPerUnit[b.unit_id] = (jumlahPerUnit[b.unit_id] || 0) + 1));
  return { baris, jumlahPerUnit, dilewati };
}

/** Simpan isi file: data unit yang ada di file diganti seluruhnya. */
export async function simpanCoverAjk(baris) {
  for (let i = 0; i < baris.length; i += 500) {
    const { error } = await supabase
      .from("cover_ajk")
      .upsert(baris.slice(i, i + 500).map((b) => ({ ...b, updated_at: new Date().toISOString() })), { onConflict: "unit_id,acctno" });
    if (error) throw error;
  }
  // debitur yang tidak ada lagi di file (sudah tercover / lunas) dikeluarkan dari daftar unitnya
  const perUnit = new Map();
  baris.forEach((b) => perUnit.set(b.unit_id, [...(perUnit.get(b.unit_id) || []), b.acctno]));
  for (const [unitId, daftar] of perUnit) {
    const { data, error } = await supabase.from("cover_ajk").select("id, acctno").eq("unit_id", unitId);
    if (error) throw error;
    const ada = new Set(daftar);
    const lama = (data || []).filter((r) => !ada.has(r.acctno)).map((r) => r.id);
    if (lama.length) {
      const { error: e2 } = await supabase.from("cover_ajk").delete().in("id", lama);
      if (e2) throw e2;
    }
  }
}

/** Tanggal lahir dari NIK (DDMMYY; perempuan tanggal + 40). */
export function lahirDariNik(nik, acuan = new Date()) {
  const n = normRek(nik);
  if (n.length !== 16) return null;
  let d = Number(n.slice(6, 8));
  const m = Number(n.slice(8, 10));
  const yy = Number(n.slice(10, 12));
  if (d > 40) d -= 40;
  const yyKini = acuan.getFullYear() % 100;
  const y = yy > yyKini ? 1900 + yy : 2000 + yy;
  const t = new Date(Date.UTC(y, m - 1, d));
  if (!d || !m || t.getUTCMonth() !== m - 1 || t.getUTCDate() !== d) return null;
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

async function semuaHalaman(buat) {
  const hasil = [];
  for (let dari = 0; ; dari += 1000) {
    const { data, error } = await buat().range(dari, dari + 999);
    if (error) throw error;
    hasil.push(...(data || []));
    if (!data || data.length < 1000) return hasil;
  }
}

/** Muat data Cover AJK beserta PK dan RaportMU yang cocok (Admin semua unit, Pengawas unitnya). */
export async function muatCoverAjk(unitIds) {
  const baris = await semuaHalaman(() =>
    supabase.from("cover_ajk").select("*").in("unit_id", unitIds).order("posisi", { ascending: false }).order("nama_debitur"),
  );
  if (!baris.length) return { baris: [], pk: [], raport: [] };

  const [pk, raport] = await Promise.all([
    // hanya PK debitur Cover AJK (fungsi database; Pengawas tidak membaca tabel PK langsung)
    (async () => {
      const hasil = [];
      for (const id of unitIds) {
        const { data, error } = await supabase.rpc("cover_ajk_pk", { p_unit_id: id });
        if (error) throw error;
        hasil.push(...(data || []));
      }
      return hasil.sort((a, b) => String(b.tanggal_pk || "").localeCompare(String(a.tanggal_pk || "")));
    })(),
    (async () => {
      const reks = baris.map((b) => b.acctno);
      const hasil = [];
      for (let i = 0; i < reks.length; i += 150) {
        const { data, error } = await supabase.from("raportmu_aktif").select("data").in("data->>5", reks.slice(i, i + 150));
        if (error) throw error;
        hasil.push(...(data || []).map((r) => r.data));
      }
      return hasil;
    })(),
  ]);
  return { baris, pk, raport };
}

export const PLAN_AMFS_AWAL = "Plan 1 - KUM 20%";

/** Gabungkan satu baris dengan PK / RaportMU dan hitung premi MAGI dan AMFS. */
export function olahCoverAjk({ baris, pk, raport }, planAmfs = PLAN_AMFS_AWAL) {
  const pkPer = { rek: new Map(), nik: new Map(), cif: new Map(), apl: new Map() };
  pk.forEach((p) => {
    // PK terbaru didahulukan (sudah urut tanggal_pk menurun)
    const isi = (peta, k) => k && !peta.has(k) && peta.set(k, p);
    isi(pkPer.rek, normRek(p.rekening_kredit));
    isi(pkPer.nik, normRek(p.nomor_ktp));
    isi(pkPer.cif, normRek(p.cif));
    isi(pkPer.apl, teks(p.nomor_aplikasi).toUpperCase());
  });
  const raportPer = new Map(raport.map((r) => [normRek(r?.[5]), r]));

  return baris.map((b) => {
    const aplCover = teks(b.nomor_aplikasi).toUpperCase();
    // lewat NIK / CIF bisa kena PK pinjaman lain: hanya dipakai bila limitnya sama
    const limitSama = (x) => x && (!Number(b.limit_kredit) || Number(x.limit_kredit) === Number(b.limit_kredit));
    const lewatNik = pkPer.nik.get(normRek(b.nik));
    const lewatCif = pkPer.cif.get(normRek(b.cifno));
    const p =
      pkPer.rek.get(normRek(b.acctno)) ||
      pkPer.apl.get(aplCover) ||
      (limitSama(lewatNik) ? lewatNik : null) ||
      (limitSama(lewatCif) ? lewatCif : null) ||
      null;
    const r = raportPer.get(normRek(b.acctno)) || null;
    // RaportMU masih mencatat pinjaman lama bila nomor aplikasinya beda: tanggal dan tenornya tidak dipakai
    const aplRaport = teks(r?.[43]).toUpperCase();
    const raportSama = Boolean(r) && (!aplCover || !aplRaport || aplCover === aplRaport);
    const manual = b.order_amfs || {};

    const lahirPk = isoTanggal(p?.tanggal_lahir);
    const lahirNik = lahirDariNik(b.nik);
    const lahirManual = isoTanggal(manual.tanggal_lahir);
    const tanggalLahir = lahirManual || lahirPk || lahirNik;
    const mulaiPk = isoTanggal(p?.tanggal_pk);
    const mulaiRaport = raportSama ? isoTanggal(r?.[15]) : null;
    const mulaiManual = isoTanggal(manual.tanggal_mulai);
    const tanggalMulai = mulaiManual || mulaiPk || mulaiRaport;
    const tenorPk = Number(p?.jangka_waktu) || null;
    const tenorRaport = raportSama ? Number(r?.[37]) || null : null;
    const tenorManual = Number(manual.tenor) || null;
    const tenor = tenorManual || tenorPk || tenorRaport;
    const up = Number(b.limit_kredit) || Number(p?.limit_kredit) || 0;
    const usia = tanggalLahir && tanggalMulai ? hitungUsia(tanggalLahir, tanggalMulai) : null;

    const kurang = [!tanggalLahir && "tanggal lahir", !tanggalMulai && "tanggal mulai kredit", !tenor && "tenor", !up && "limit"].filter(Boolean);
    let magi = null;
    let amfs = null;
    if (!kurang.length) {
      const m = hitungMagi({ nilaiPertanggungan: up, tanggalLahir, jangkaWaktu: tenor, tanggalMulai });
      magi = { premi: m.premi, valid: m.premi !== null, pesan: m.pesan, tarif: m.tarif, akhir: m.akhir };
      const a = hitungAmfs({ tanggalLahir, tanggalMulai, masaKredit: tenor, uangPertanggungan: up, jenisKredit: planAmfs });
      amfs = { premi: a.premi, valid: a.valid, pesan: a.pesan, rate: a.rate, akhir: a.akhirAsuransi };
    }
    // AMFS tidak memenuhi (usia / tenor / UP): hanya MAGI (AII)
    const hanyaMagi = Boolean(amfs && !amfs.valid);

    return {
      ...b,
      pk: p,
      mks: teks(r?.[30]),
      tanggalLahir,
      raport: r,
      raportBeda: Boolean(r) && !raportSama,
      sumberLahir: lahirManual ? "Manual" : lahirPk ? "PK" : lahirNik ? "NIK" : "",
      tanggalMulai,
      sumberMulai: mulaiManual ? "Manual" : mulaiPk ? "PK" : mulaiRaport ? "RaportMU" : "",
      tenor,
      sumberTenor: tenorManual ? "Manual" : tenorPk ? "PK" : tenorRaport ? "RaportMU" : "",
      up,
      usia,
      kurang,
      magi,
      amfs,
      hanyaMagi,
    };
  });
}

/* ---------------- Data order AMFS (Form Pendaftaran Asuransi AMFS AJK) ---------------- */

export const OPSI_SPPK = ["N", "Y"];
export const SIMPAN_EMAIL_PIC = "josjis_cover_ajk_email_pic";

/** jenis kelamin dari NIK: tanggal lahir di NIK ditambah 40 untuk perempuan */
export function kelaminDariNik(nik) {
  const n = normRek(nik);
  if (n.length !== 16) return "";
  return Number(n.slice(6, 8)) > 40 ? "Perempuan" : "Laki-laki";
}

const judulKata = (s) =>
  teks(s)
    .toLowerCase()
    .replace(/(^|[\s./-])(\p{L})/gu, (m, a, c) => a + c.toUpperCase());

/** tanggal akhir kredit = tanggal mulai + tenor bulan */
export function tambahBulan(iso, bulan) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
  if (!m || !bulan) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]) - 1 + Number(bulan);
  const akhirBulan = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate();
  const d = Math.min(Number(m[3]), akhirBulan);
  const t = new Date(Date.UTC(y, mo, d));
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, "0")}-${String(t.getUTCDate()).padStart(2, "0")}`;
}

const alamatPk = (p) => {
  if (!p) return "";
  const rtrw = [p.rt && `RT ${teks(p.rt)}`, p.rw && `RW ${teks(p.rw)}`].filter(Boolean).join(" ");
  return [teks(p.alamat_jalan), rtrw, p.alamat_desa_kelurahan && `Desa ${judulKata(p.alamat_desa_kelurahan)}`, p.alamat_kecamatan && `Kec. ${judulKata(p.alamat_kecamatan)}`, p.alamat_kabupaten && `Kab. ${judulKata(p.alamat_kabupaten)}`]
    .filter(Boolean)
    .join(", ");
};
const alamatRaport = (r) =>
  [r?.[52], r?.[53], r?.[54]]
    .filter((v) => typeof v === "string")
    .map((v) => v.trim())
    .filter(Boolean)
    .join(", ");

const kelaminTeks = (v) => {
  const s = teks(v).toUpperCase();
  return s.startsWith("P") ? "Perempuan" : s.startsWith("L") ? "Laki-laki" : "";
};

/**
 * Isian bawaan formulir AMFS (dari PK, RaportMU, NIK, file Cover AJK) dan sumbernya.
 * Isian manual (order_amfs) didahulukan.
 */
export function isianOrderAmfs(b, emailPic = "") {
  const p = b.pk;
  const r = b.raportBeda ? null : b.raport;
  const m = b.order_amfs || {};
  const bunga = p?.bunga_per_tahun != null && p.bunga_per_tahun !== "" ? Number(p.bunga_per_tahun) : null;
  const bawaan = {
    nama: [teks(b.nama_debitur), "Cover AJK"],
    tempat_lahir: [judulKata(p?.tempat_lahir), "PK"],
    tanggal_lahir: [b.tanggalLahir || "", b.sumberLahir],
    nik: [normRek(b.nik), "Cover AJK"],
    jenis_kelamin: [kelaminTeks(p?.jenis_kelamin) || kelaminDariNik(b.nik), kelaminTeks(p?.jenis_kelamin) ? "PK" : "NIK"],
    // alamat debitur tetap sama walau RaportMU masih mencatat pinjaman lamanya
    alamat: [alamatPk(p) || alamatRaport(b.raport), alamatPk(p) ? "PK" : alamatRaport(b.raport) ? "RaportMU" : ""],
    pekerjaan: [judulKata(p?.profesi), "PK"],
    no_aplikasi: [teks(b.nomor_aplikasi), "Cover AJK"],
    nilai_kredit: [b.up ? String(Math.round(b.up)) : "", "Cover AJK"],
    tanggal_mulai: [b.tanggalMulai || "", b.sumberMulai],
    tenor: [b.tenor ? String(b.tenor) : "", b.sumberTenor],
    kode_unit: [teks(b.sc_code), "Cover AJK"],
    nama_unit: [teks(b.sc_desc), "Cover AJK"],
    suku_bunga: [bunga != null && Number.isFinite(bunga) ? String(Math.round(bunga * 100) / 100) : "", "PK"],
    sppk1: ["", ""],
    sppk2: ["", ""],
    sppk3: ["", ""],
    prev_policy: ["", ""],
    jenis_kredit: [teks(b.produk).toUpperCase().includes("KUR") ? "KUR" : teks(b.produk) ? "KUM" : "", "Cover AJK"],
    region: [teks(r?.[1] || b.raport?.[1]), "RaportMU"],
    email_pic: [teks(emailPic), "Pengaturan"],
  };
  const isi = {};
  const sumber = {};
  Object.entries(bawaan).forEach(([k, [v, s]]) => {
    const manual = m[k];
    if (manual !== undefined && manual !== null && String(manual).trim() !== "") {
      isi[k] = String(manual).trim();
      sumber[k] = "Manual";
    } else {
      isi[k] = v || "";
      sumber[k] = v ? s : "";
    }
  });
  isi.tanggal_akhir = tambahBulan(isi.tanggal_mulai, Number(isi.tenor)) || "";
  sumber.tanggal_akhir = isi.tanggal_akhir ? "Dihitung" : "";
  return { isi, sumber };
}

const pecahTgl = (iso) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
  return m ? [String(Number(m[3])), String(Number(m[2])), m[1]] : ["", "", ""];
};

/** Baris formulir sesuai nomor di Form Pendaftaran Asuransi AMFS AJK. wajib=false untuk isian tidak wajib. */
export function barisFormAmfs(isi) {
  const [dl, ml, yl] = pecahTgl(isi.tanggal_lahir);
  const [dm, mm, ym] = pecahTgl(isi.tanggal_mulai);
  const [da, ma, ya] = pecahTgl(isi.tanggal_akhir);
  return [
    ["1", "Nama Lengkap Debitur", isi.nama, "nama"],
    ["2", "Tempat Lahir Debitur", isi.tempat_lahir, "tempat_lahir"],
    ["3", "Tanggal Lahir", dl, "tanggal_lahir"],
    ["4", "Bulan Lahir", ml, "tanggal_lahir"],
    ["5", "Tahun Lahir", yl, "tanggal_lahir"],
    ["6", "NIK / No KTP", isi.nik, "nik"],
    ["7", "Jenis Kelamin", isi.jenis_kelamin, "jenis_kelamin"],
    ["8", "Alamat", isi.alamat, "alamat"],
    ["9", "Jenis Pekerjaan", isi.pekerjaan, "pekerjaan"],
    ["10", "No Aplikasi", isi.no_aplikasi, "no_aplikasi"],
    ["11", "Nilai Kredit", isi.nilai_kredit, "nilai_kredit"],
    ["12", "Tanggal Mulai Asuransi", dm, "tanggal_mulai"],
    ["13", "Bulan Mulai Asuransi", mm, "tanggal_mulai"],
    ["14", "Tahun Mulai Asuransi", ym, "tanggal_mulai"],
    ["15", "Tanggal Berakhir Kredit", da, "tanggal_akhir"],
    ["16", "Bulan Berakhir Kredit", ma, "tanggal_akhir"],
    ["17", "Tahun Berakhir Kredit", ya, "tanggal_akhir"],
    ["18", "Tenor Kredit", isi.tenor, "tenor"],
    ["19", "Kode Unit / Kode Cabang", isi.kode_unit, "kode_unit"],
    ["20", "Nama Unit / Nama Cabang", isi.nama_unit, "nama_unit"],
    ["21", "Suku Bunga Pinjaman Kredit", isi.suku_bunga, "suku_bunga"],
    ["22", "SPPK 1", isi.sppk1, "sppk1"],
    ["23", "SPPK 2", isi.sppk2, "sppk2"],
    ["24", "SPPK 3", isi.sppk3, "sppk3"],
    ["25", "No Polis Asuransi Lama", isi.prev_policy, "prev_policy", false],
    ["26", "Jenis Kredit", isi.jenis_kredit, "jenis_kredit"],
    ["27", "Region", isi.region, "region"],
    ["28", "Email PIC Aktif", isi.email_pic, "email_pic"],
  ].map(([no, label, nilai, kunci, wajib = true]) => ({ no, label, nilai: nilai || "", kunci, wajib }));
}

/** isian wajib yang masih kosong (nama isian, tanpa duplikat tanggal) */
export function kurangOrderAmfs(isi) {
  const nama = new Map();
  barisFormAmfs(isi).forEach((x) => !nama.has(x.kunci) && nama.set(x.kunci, x));
  return [...nama.values()].filter((x) => x.wajib && !String(isi[x.kunci] || "").trim()).map((x) => x.label);
}

export async function simpanOrderAmfs(id, nilai) {
  const bersih = Object.fromEntries(Object.entries(nilai).filter(([, v]) => v !== undefined && v !== null && String(v).trim() !== "").map(([k, v]) => [k, String(v).trim()]));
  const { data, error } = await supabase
    .from("cover_ajk")
    .update({ order_amfs: bersih, order_amfs_at: new Date().toISOString() })
    .eq("id", id)
    .select("id, order_amfs, order_amfs_at")
    .single();
  if (error) throw error;
  return data;
}

/** Hapus isian manual order AMFS (per debitur atau banyak sekaligus). Data Cover AJK-nya tetap. */
export async function hapusOrderAmfs(ids) {
  const daftar = [...new Set(ids)].filter(Boolean);
  for (let i = 0; i < daftar.length; i += 200) {
    const { error } = await supabase.from("cover_ajk").update({ order_amfs: {}, order_amfs_at: null }).in("id", daftar.slice(i, i + 200));
    if (error) throw error;
  }
  return daftar.length;
}
