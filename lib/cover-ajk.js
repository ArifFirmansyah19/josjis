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
    const p =
      pkPer.rek.get(normRek(b.acctno)) ||
      pkPer.nik.get(normRek(b.nik)) ||
      pkPer.cif.get(normRek(b.cifno)) ||
      pkPer.apl.get(teks(b.nomor_aplikasi).toUpperCase()) ||
      null;
    const r = raportPer.get(normRek(b.acctno)) || null;

    const lahirPk = isoTanggal(p?.tanggal_lahir);
    const lahirNik = lahirDariNik(b.nik);
    const tanggalLahir = lahirPk || lahirNik;
    const mulaiPk = isoTanggal(p?.tanggal_pk);
    const mulaiRaport = isoTanggal(r?.[15]);
    const tanggalMulai = mulaiPk || mulaiRaport;
    const tenorPk = Number(p?.jangka_waktu) || null;
    const tenorRaport = Number(r?.[37]) || null;
    const tenor = tenorPk || tenorRaport;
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
      sumberLahir: lahirPk ? "PK" : lahirNik ? "NIK" : "",
      tanggalMulai,
      sumberMulai: mulaiPk ? "PK" : mulaiRaport ? "RaportMU" : "",
      tenor,
      sumberTenor: tenorPk ? "PK" : tenorRaport ? "RaportMU" : "",
      up,
      usia,
      kurang,
      magi,
      amfs,
      hanyaMagi,
    };
  });
}
