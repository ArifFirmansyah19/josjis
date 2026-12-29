import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import {
  canAccessSerahTerimaUnit,
  requireSerahTerimaAuth,
} from "@/lib/serah-terima-agunan-lunas-auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const STORAGE_BUCKET = "dokumen-paid-off";

function fail(message: string, status = 400) {
  return NextResponse.json(
    { success: false, message },
    { status, headers: { "Cache-Control": "private, no-store, max-age=0" } },
  );
}

function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return (
    !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}

function jakartaToday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(
    new Date(),
  );
}

async function resolveUnit(unitCode: string) {
  if (!/^[A-Z0-9_-]{2,20}$/.test(unitCode)) return null;

  const { data, error } = await supabaseAdmin
    .from("unit")
    .select("id, nama_unit, kode_unit")
    .eq("kode_unit", unitCode)
    .eq("status", "AKTIF")
    .maybeSingle();

  if (error) throw error;
  return data;
}

const normRek = (v: unknown) => String(v ?? "").replace(/\.0+$/, "").replace(/\D/g, "");
const teks = (v: unknown) => String(v ?? "").trim();
const angka = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

// Supabase membatasi 1.000 baris sekali ambil
async function ambilSemua(buat: () => any) {
  const hasil: any[] = [];
  for (let dari = 0; ; dari += 1000) {
    const { data, error } = await buat().range(dari, dari + 999);
    if (error) throw error;
    hasil.push(...(data || []));
    if (!data || data.length < 1000) return hasil;
  }
}

/** Satu baris pinjaman dari kolom RaportMU (urutan kolom sama dengan file RaportMU). */
function dariRaportmu(r: any[]) {
  return {
    nama: teks(r?.[6]),
    norek: normRek(r?.[5]),
    cif: normRek(r?.[36]),
    rekeningTabungan: normRek(r?.[25]),
    produk: teks(r?.[14]).toUpperCase(),
    limitJuta: angka(r?.[7]),
    badeJuta: angka(r?.[8]),
    kol: teks(r?.[11]),
    tunggakan: angka(r?.[24]),
    tenor: teks(r?.[37]),
    tanggalCair: teks(r?.[15]).slice(0, 10),
    mks: teks(r?.[30]),
    noAplikasi: teks(r?.[43]),
  };
}

/*
 * Daftar pinjaman = pinjaman aktif di RaportMU terakhir (raportmu_aktif, diganti tiap unggah file baru)
 * ditambah pinjaman yang sudah diproses Paid Off. Data PK dipakai bila ada (nomor PK, tanggal PK).
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const unitCode = (params.get("unitCode") || "").trim().toUpperCase();

  const [auth, unitResult] = await Promise.all([
    requireSerahTerimaAuth(),
    resolveUnit(unitCode).then(
      (data) => ({ data, error: null }),
      (error) => ({ data: null, error }),
    ),
  ]);
  if (!auth.ok) return fail(auth.error, auth.status);
  if (auth.role === "MKS") return fail("Menu ini hanya untuk Admin dan Pengawas.", 403);

  try {
    if (unitResult.error) throw unitResult.error;
    const unit = unitResult.data;
    if (!unit) return fail("Unit aktif tidak ditemukan.", 404);
    if (!canAccessSerahTerimaUnit(auth, unit.id)) {
      return fail("Anda tidak memiliki akses ke unit tersebut.", 403);
    }

    const [aktif, pkRows, lunasRows, infoRes] = await Promise.all([
      ambilSemua(() => supabaseAdmin.from("raportmu_aktif").select("id, rekening, nama, nama_mks, data").eq("unit_id", unit.id).order("id")),
      ambilSemua(() =>
        supabaseAdmin
          .from("pk")
          .select("id, nomor_pk, tanggal_pk, rekening_kredit, rekening_tabungan, cif, limit_kredit, jangka_waktu, jenis_pengajuan_kredit, status_pk")
          .eq("unit_id", unit.id)
          .order("id"),
      ),
      ambilSemua(() =>
        supabaseAdmin
          .from("pk_pelunasan")
          .select("id, pk_id, rekening, nama_debitur, data_pinjaman, jenis_paid_off, nominal_pelunasan, tanggal_paid_off, tanggal_bukti_diterima, bds_path, nama_file_asli, tipe_file, ukuran_file_bytes, proses_agunan, siatomic_ids, created_at")
          .eq("unit_id", unit.id)
          .order("id"),
      ),
      supabaseAdmin.from("raportmu_aktif_info").select("posisi, nama_file, diperbarui_at").maybeSingle(),
    ]);

    const pkByRek = new Map<string, any>();
    const pkById = new Map<string, any>();
    pkRows.forEach((p: any) => {
      pkById.set(p.id, p);
      const k = normRek(p.rekening_kredit);
      if (k) pkByRek.set(k, p);
    });
    const lunasByRek = new Map<string, any>();
    lunasRows.forEach((l: any) => {
      const k = l.rekening || normRek(pkById.get(l.pk_id)?.rekening_kredit);
      if (k) lunasByRek.set(k, l);
    });

    const paths = lunasRows.map((l: any) => l.bds_path).filter(Boolean);
    const urlByPath = new Map<string, string>();
    if (paths.length) {
      const { data: signed, error: signedError } = await supabaseAdmin.storage.from(STORAGE_BUCKET).createSignedUrls(paths, 600);
      if (signedError) console.error("Signed URL BDS:", signedError.message);
      for (const item of signed || []) if (item.path && item.signedUrl) urlByPath.set(item.path, item.signedUrl);
    }

    const susun = (r: any[], lunas: any) => {
      const d = dariRaportmu(r);
      const pk = pkByRek.get(d.norek) || (lunas?.pk_id ? pkById.get(lunas.pk_id) : null);
      return {
        id: d.norek,
        unitId: unit.id,
        nama: d.nama || lunas?.nama_debitur || "-",
        mks: d.mks || "-",
        norek: d.norek,
        rekening_kredit: d.norek,
        rekeningKredit: d.norek,
        rekening_tabungan: d.rekeningTabungan || pk?.rekening_tabungan || "",
        rekeningTabungan: d.rekeningTabungan || pk?.rekening_tabungan || "",
        nomor_rekening_tabungan: d.rekeningTabungan || pk?.rekening_tabungan || "",
        cif: d.cif || pk?.cif || "",
        noPk: pk?.nomor_pk || "",
        pkId: pk?.id || null,
        tanggalPk: pk?.tanggal_pk || d.tanggalCair || null,
        produk: d.produk || pk?.jenis_pengajuan_kredit || "",
        limit: d.limitJuta !== null ? d.limitJuta * 1000000 : pk?.limit_kredit ?? null,
        bade: d.badeJuta !== null ? d.badeJuta * 1000000 : null,
        kol: d.kol,
        tunggakan: d.tunggakan,
        tenor: d.tenor || pk?.jangka_waktu || "",
        noAplikasi: d.noAplikasi,
        status: lunas ? "LUNAS" : "AKTIF",
        pelunasan: lunas ? { ...lunas, bdsUrl: urlByPath.get(lunas.bds_path) || null } : null,
      };
    };

    const terpakai = new Set<string>();
    const data: any[] = aktif.map((row: any) => {
      const r = Array.isArray(row.data) ? row.data : [];
      const k = normRek(row.rekening || r[5]);
      terpakai.add(k);
      return susun(r, lunasByRek.get(k));
    });
    // sudah Paid Off dan tidak ada lagi di RaportMU terbaru
    lunasRows.forEach((l: any) => {
      const k = l.rekening || normRek(pkById.get(l.pk_id)?.rekening_kredit);
      if (!k || terpakai.has(k)) return;
      terpakai.add(k);
      const r = Array.isArray(l.data_pinjaman) ? l.data_pinjaman : [];
      const item = susun(r, l);
      if (!item.norek) Object.assign(item, { id: k, norek: k, rekening_kredit: k, rekeningKredit: k });
      data.push(item);
    });
    data.sort((a, b) => String(a.nama).localeCompare(String(b.nama), "id"));

    return NextResponse.json(
      {
        success: true,
        unit: { id: unit.id, name: unit.nama_unit, code: unit.kode_unit },
        sumber: infoRes.data || null,
        data,
        summary: {
          totalAktif: data.filter((d) => d.status === "AKTIF").length,
          totalLunas: data.filter((d) => d.status === "LUNAS").length,
        },
      },
      { headers: { "Cache-Control": "private, no-store, max-age=0" } },
    );
  } catch (error) {
    console.error("GET pelunasan gagal:", error);
    return fail("Terjadi kesalahan saat mengambil data pelunasan.", 500);
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireSerahTerimaAuth();
  if (!auth.ok) return fail(auth.error, auth.status);

  if (auth.role !== "ADMIN") {
    return fail("Hanya ADMIN aktif yang dapat memproses Paid Off.", 403);
  }

  try {
    const formData = await request.formData();
    const unitCode = String(formData.get("unitCode") || "").trim().toUpperCase();
    const rekening = normRek(formData.get("rekening"));
    // cukup nominal dan tanggal; tanpa jenis Paid Off dan foto BDS
    const jenisPaidOff = "PELUNASAN";
    const tanggalPaidOff = String(formData.get("tanggalPaidOff") || "").trim();
    const nominalPelunasan = String(formData.get("nominalPelunasan") || "").trim();
    const prosesAgunan = String(formData.get("prosesAgunan") || "TANPA_ORDER").trim().toUpperCase();
    let siatomicIds: string[] = [];
    try {
      const daftar = JSON.parse(String(formData.get("siatomicIds") || "[]"));
      if (Array.isArray(daftar)) siatomicIds = daftar.map(String).filter((v) => /^[0-9a-f-]{36}$/i.test(v)).slice(0, 50);
    } catch {
      siatomicIds = [];
    }

    if (!rekening) return fail("Rekening pinjaman tidak valid.");
    if (!["ORDER", "TANPA_ORDER"].includes(prosesAgunan)) return fail("Pilihan proses agunan tidak valid.");
    if (!validDate(tanggalPaidOff)) return fail("Tanggal pelunasan tidak valid.");

    // Nominal disimpan sebagai teks agar koma desimal dan jumlah digit aslinya tidak berubah.
    const nominalPattern = /^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,3})?$/;
    if (!nominalPattern.test(nominalPelunasan)) {
      return fail("Nominal pelunasan wajib diisi. Gunakan format angka Indonesia dan maksimal 3 angka di belakang koma.");
    }

    const unit = await resolveUnit(unitCode);
    if (!unit) return fail("Unit aktif tidak ditemukan.", 404);
    if (!canAccessSerahTerimaUnit(auth, unit.id)) return fail("Anda tidak memiliki akses ke unit tersebut.", 403);

    const { data: result, error: rpcError } = await supabaseAdmin.rpc("confirm_pelunasan_rekening", {
      p_admin_user_id: auth.userId,
      p_unit_id: unit.id,
      p_rekening: rekening,
      p_jenis_paid_off: jenisPaidOff,
      p_nominal_pelunasan: nominalPelunasan,
      p_tanggal_paid_off: tanggalPaidOff,
      p_tanggal_bukti_diterima: jakartaToday(),
      p_bds_path: null,
      p_nama_file_asli: null,
      p_tipe_file: null,
      p_ukuran_file_bytes: null,
      p_proses_agunan: prosesAgunan,
      p_siatomic_ids: prosesAgunan === "ORDER" ? siatomicIds : [],
    });

    if (rpcError) {
      console.error("Konfirmasi Paid Off gagal:", rpcError.message);
      return fail(rpcError.message || "Konfirmasi Paid Off gagal disimpan.", 409);
    }

    return NextResponse.json(
      { success: true, message: "Paid Off tersimpan.", data: result },
      { headers: { "Cache-Control": "private, no-store, max-age=0" } },
    );
  } catch (error) {
    console.error("POST pelunasan gagal:", error);
    return fail("Terjadi kesalahan saat memproses Paid Off.", 500);
  }
}
