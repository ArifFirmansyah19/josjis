import { supabaseAdmin } from "@/lib/supabase-admin";

import { ambilKonteksMksUnitTunggal } from "@/lib/mks-konteks";

import RoleDashboardMks from "@/components/RoleDashboardMks";

export const dynamic = "force-dynamic";

function getJakartaMonth() {

  const parts = new Intl.DateTimeFormat("en-CA", {

    timeZone: "Asia/Jakarta",

    year: "numeric",

    month: "2-digit",

  }).formatToParts(new Date());

  const year = parts.find((part) => part.type === "year")?.value;

  const month = parts.find((part) => part.type === "month")?.value;

  return `${year}-${month}`;

}

function isValidMonth(value) {

  return typeof value === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);

}

function getMonthLabel(value) {

  const [year, month] = value.split("-").map(Number);

  return new Intl.DateTimeFormat("id-ID", {

    month: "long",

    year: "numeric",

    timeZone: "Asia/Jakarta",

  }).format(new Date(Date.UTC(year, month - 1, 1, 12)));

}

function getDebtorKey(row) {

  const cif = String(row.cif ?? "").trim();

  const nik = String(row.nomor_ktp ?? "").trim();

  const nama = String(row.nama_debitur ?? "")

    .trim()

    .replace(/\s+/g, " ")

    .toUpperCase();

  if (cif) return `CIF:${cif}`;

  if (nik) return `NIK:${nik}`;

  if (nama) return `NAMA:${nama}`;

  return null;

}

export default async function MKSDashboardPage({ searchParams }) {

  // Sesi, unit, dan identitas MKS divalidasi di server.
  const { unit, mksId, namaMks, nip } = await ambilKonteksMksUnitTunggal();

  // Filter bulan. Format URL: ?bulan=2026-10

  const params = await searchParams;

  const requestedMonth = Array.isArray(params?.bulan)

    ? params.bulan[0]

    : params?.bulan;

  const bulan = isValidMonth(requestedMonth)

    ? requestedMonth

    : getJakartaMonth();

  const [year, month] = bulan.split("-").map(Number);

  const tanggalMulai = `${year}-${String(month).padStart(2, "0")}-01`;

  const nextMonthDate = new Date(Date.UTC(year, month, 1));

  const tanggalAkhir = nextMonthDate.toISOString().slice(0, 10);

  // Statistik awal. Tetap nol jika data MKS belum tersedia.

  let jumlahPKBulan = 0;

  let jumlahKUR = 0;

  let jumlahKUM = 0;

  let totalKUR = 0;

  let totalKUM = 0;

  let jumlahDebitur = 0;
  let bulanKUR = 0;
  let bulanKUM = 0;
  let bulanTotalKUR = 0;
  let bulanTotalKUM = 0;
  let jumlahPKTotal = 0;

  if (mksId) {

    // Seluruh query statistik dibatasi ke MKS dan unit yang sama.

    // PK bulan terpilih (default bulan berjalan): jumlah NoA dan limit per jenis,
    // dan seluruh PK untuk ringkasan sepanjang waktu, diambil bersamaan.
    const [
      { data: pkBulan, error: countError },
      { data: daftarPK, error: pkError },
    ] = await Promise.all([
      supabaseAdmin
        .from("pk")
        .select("id, jenis_pengajuan_kredit, limit_kredit")
        .eq("unit_id", unit.id)
        .eq("mks_id", mksId)
        .gte("tanggal_pk", tanggalMulai)
        .lt("tanggal_pk", tanggalAkhir),
      supabaseAdmin
        .from("pk")
        .select(
          "id, cif, nomor_ktp, nama_debitur, jenis_pengajuan_kredit, limit_kredit",
        )
        .eq("unit_id", unit.id)
        .eq("mks_id", mksId),
    ]);

    if (countError) {
      throw new Error("Gagal menghitung PK pada bulan terpilih.");
    }

    jumlahPKBulan = (pkBulan ?? []).length;
    for (const row of pkBulan ?? []) {
      const jenis = String(row.jenis_pengajuan_kredit ?? "").trim().toUpperCase();
      const limit = Number(row.limit_kredit) || 0;
      if (jenis === "KUR") {
        bulanKUR += 1;
        bulanTotalKUR += limit;
      } else if (jenis === "KUM") {
        bulanKUM += 1;
        bulanTotalKUM += limit;
      }
    }

    if (pkError) {

      throw new Error("Gagal memuat statistik KUM, KUR, dan debitur.");

    }

    jumlahPKTotal = (daftarPK ?? []).length;

    const identitasDebitur = new Set();

    for (const row of daftarPK ?? []) {

      const jenis = String(row.jenis_pengajuan_kredit ?? "")

        .trim()

        .toUpperCase();

      const limit = Number(row.limit_kredit) || 0;

      if (jenis === "KUR") {

        jumlahKUR += 1;

        totalKUR += limit;

      } else if (jenis === "KUM") {

        jumlahKUM += 1;

        totalKUM += limit;

      }

      const key = getDebtorKey(row);

      if (key) {

        identitasDebitur.add(key);

      }

    }

    jumlahDebitur = identitasDebitur.size;

  }

  // Siapkan pilihan 24 bulan terakhir berdasarkan waktu Jakarta.

  const currentMonth = getJakartaMonth();

  const [currentYear, currentMonthNumber] = currentMonth.split("-").map(Number);

  const pilihanBulan = Array.from({ length: 24 }, (_, index) => {

    const date = new Date(

      Date.UTC(currentYear, currentMonthNumber - 1 - index, 1),

    );

    return date.toISOString().slice(0, 7);

  });

  // Pastikan bulan pilihan tetap tersedia meski lebih lama dari 24 bulan.

  if (!pilihanBulan.includes(bulan)) {

    pilihanBulan.push(bulan);

    pilihanBulan.sort((a, b) => b.localeCompare(a));

  }

  const monthOptions = pilihanBulan.map((value) => ({
    value,
    label: getMonthLabel(value),
  }));

  const stats = {
    jumlahPKBulan,
    jumlahPKTotal,
    jumlahDebitur,
    jumlahKUR,
    jumlahKUM,
    totalKUR,
    totalKUM,
    bulanKUR,
    bulanKUM,
    bulanTotalKUR,
    bulanTotalKUM,
  };

  return (
    <RoleDashboardMks
      role="MKS"
      nama={namaMks}
      nip={nip}
      unit={unit.nama_unit}
      unitCode={unit.kode_unit}
      selectedMonth={bulan}
      monthOptions={monthOptions}
      stats={stats}
    />
  );
}
