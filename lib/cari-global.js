import { supabase } from "@/lib/supabase";

/* Pencarian di bar atas: nomor PK, nama debitur, SHM, NIK, CIF, dan rekening.
   Hak akses tetap mengikuti aturan database (RLS). */

const AMBIL = 20;

// Tanda yang punya arti khusus di filter PostgREST dibuang; spasi = boleh ada teks lain di antaranya
function bersih(teks) {
  return String(teks || "").replace(/[,()"\\*%_:]/g, " ").trim().split(/\s+/).filter(Boolean);
}

// "SHM NO. 102" -> "102": di Database PK nomor sertifikat disimpan tanpa jenisnya
function tanpaJenis(kata) {
  const sisa = [...kata];
  while (sisa.length > 1 && /^(shm|shgb|shp|skt|sporadik|bpkb|no|no\.|nomor|nopol)$/i.test(sisa[0])) sisa.shift();
  return sisa;
}

const pola = (kata) => `"%${kata.join("%")}%"`;
const atau = (kolom, p) => kolom.map((k) => `${k}.ilike.${p}`).join(",");

function alamat(path, param) {
  const q = new URLSearchParams();
  Object.entries(param).forEach(([k, v]) => v && q.set(k, v));
  return `${path}?${q}`;
}

const gabung = (...bagian) => bagian.filter(Boolean).join(" · ");

export async function cariGlobal(teks) {
  const kata = bersih(teks);
  if (kata.join("").length < 2) return [];
  const p = pola(kata);
  const pNomor = pola(tanpaJenis(kata));

  const jawaban = await Promise.all([
    supabase
      .from("pk")
      .select("id, unit_id, nama_debitur, nomor_pk, nomor_ktp, cif")
      .or(atau(["nama_debitur", "nomor_pk", "nomor_ktp", "cif", "rekening_kredit", "nomor_aplikasi", "nama_pasangan", "nik_pasangan"], p))
      .order("tanggal_pk", { ascending: false })
      .limit(AMBIL),
    supabase
      .from("pk_agunan")
      .select("id, jenis_agunan, nomor_sertifikat, nomor_bpkb, nomor_polisi, nama_pemilik, pk:pk!pk_agunan_pk_id_fkey!inner(id, unit_id, nama_debitur, nomor_pk)")
      .or(`${atau(["nama_pemilik", "nomor_ktp_pemilik"], p)},${atau(["nomor_sertifikat", "nomor_bpkb", "nomor_polisi"], pNomor)}`)
      .limit(AMBIL),
    supabase
      .from("agunan_lunas_data")
      .select("id, unit_id, nama_debitur, jaminan_utama, moral_obligasi, nomor_pk, nomor_rekening_pinjaman, status_pinjaman")
      .or(atau(["nama_debitur", "jaminan_utama", "moral_obligasi", "nomor_pk", "nik_debitur", "nik_pasangan", "nomor_rekening_pinjaman"], p))
      .order("nama_debitur")
      .limit(AMBIL * 2),
    supabase
      .from("siatomic_data")
      .select("id, unit_id, debitur, rekening_pinjaman, agunan_utama, label, status, jenis_migrasi")
      .or(atau(["debitur", "rekening_pinjaman", "agunan_utama", "moral_obligation", "label"], p))
      .order("debitur")
      .limit(AMBIL),
    supabase
      .from("pending_notaris")
      .select("id, unit_id, nama, cif, norek, nomor_covernote")
      .or(atau(["nama", "cif", "norek", "nomor_covernote"], p))
      .order("nama")
      .limit(AMBIL),
    supabase
      .from("pending_notaris_agunan")
      .select("id, jenis_agunan, nomor_agunan, pending:pending_notaris!pending_notaris_agunan_pending_id_fkey!inner(id, unit_id, nama, norek)")
      .or(atau(["nomor_agunan", "nama_pemilik"], p))
      .limit(AMBIL),
    supabase
      .from("serah_terima_agunan_lunas")
      .select("id, unit_id, nama_debitur, nomor_rekening_pinjaman, nomor_bast, nomor_pk")
      .or(atau(["nama_debitur", "nomor_rekening_pinjaman", "nomor_bast", "nomor_pk"], p))
      .order("created_at", { ascending: false })
      .limit(AMBIL),
    supabase
      .from("history_order_agunan_item")
      .select("id, unit_id, folder_id, debitur, rekening_pinjaman, agunan_utama, label")
      .or(atau(["debitur", "rekening_pinjaman", "agunan_utama", "label"], p))
      .order("tanggal_order", { ascending: false })
      .limit(AMBIL),
    // tabel blokir hanya bisa dibaca lewat API
    fetch("/api/request-buka-blokir?daftar=ringkas", { credentials: "same-origin", cache: "no-store" })
      .then(async (r) => {
        if (!r.ok) return { data: [] };
        const cocok = new RegExp(kata.map((k) => k.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*"), "i");
        const { rows } = await r.json();
        return {
          data: rows.filter((d) =>
            [d.nama_debitur, d.nomor_rekening_pinjaman, d.nomor_rekening_tabungan].some((v) => cocok.test(v || "")),
          ),
        };
      })
      .catch(() => ({ data: [] })),
  ]);

  if (jawaban.every((j) => j.error)) throw jawaban[0].error;
  jawaban.forEach((j) => j.error && console.error("Pencarian:", j.error.message));
  const [pk, pkAgunan, agunan, siatomic, pending, pendingAgunan, serah, history, blokir] = jawaban.map((j) => j.data || []);

  // agunan yang cocok digabung ke PK-nya supaya satu PK tampil sekali
  const petaPk = new Map();
  pk.forEach((d) =>
    petaPk.set(d.id, { data: d, info: gabung(d.nomor_pk, d.nomor_ktp && `NIK ${d.nomor_ktp}`, !d.nomor_ktp && d.cif && `CIF ${d.cif}`) }),
  );
  pkAgunan.forEach((a) => {
    const nomor = a.nomor_sertifikat || a.nomor_bpkb || a.nomor_polisi;
    const ket = gabung([a.jenis_agunan, nomor].filter(Boolean).join(" "), a.nama_pemilik && `a.n. ${a.nama_pemilik}`);
    const ada = petaPk.get(a.pk.id);
    if (ada) ada.info = gabung(ada.info, ket);
    else petaPk.set(a.pk.id, { data: a.pk, info: gabung(a.pk.nomor_pk, ket) });
  });

  const petaPending = new Map();
  pending.forEach((d) => petaPending.set(d.id, { data: d, info: gabung(d.norek && `Rek ${d.norek}`, d.nomor_covernote) }));
  pendingAgunan.forEach((a) => {
    const ada = petaPending.get(a.pending.id);
    if (ada) ada.info = gabung(ada.info, a.nomor_agunan);
    else petaPending.set(a.pending.id, { data: a.pending, info: a.nomor_agunan });
  });

  const barisAgunan = (status, path) =>
    agunan
      .filter((d) => (d.status_pinjaman === "OUTSTANDING") === (status === "OUTSTANDING"))
      .map((d) => ({
        id: d.id,
        unitId: d.unit_id,
        nama: d.nama_debitur,
        info: gabung(d.jaminan_utama || d.moral_obligasi, d.nomor_pk),
        href: alamat(path, { cari: d.nama_debitur }),
      }));

  return [
    {
      id: "pk",
      judul: "Data PK",
      baris: [...petaPk.values()].map(({ data: d, info }) => ({
        id: d.id,
        unitId: d.unit_id,
        nama: d.nama_debitur,
        info,
        href: alamat("/admin/pk", { cari: d.nama_debitur, buka: d.id }),
      })),
    },
    { id: "agunan", judul: "Agunan Aktif", baris: barisAgunan("OUTSTANDING", "/admin/agunan") },
    { id: "agunan-lunas", judul: "Agunan Lunas", baris: barisAgunan("PAID_OFF", "/admin/agunan-lunas") },
    {
      id: "siatomic",
      judul: "Siatomic & Order Agunan",
      baris: siatomic.map((d) => ({
        id: d.id,
        unitId: d.unit_id,
        nama: d.debitur,
        info: gabung(d.agunan_utama, d.rekening_pinjaman && `Rek ${d.rekening_pinjaman}`, d.label && d.label !== "-" && (d.jenis_migrasi === "DMS" ? d.label : `Label ${d.label}`)),
        href: alamat(d.jenis_migrasi === "DMS" ? "/admin/order-migrasi-dms" : "/admin/order-agunan", { cari: d.rekening_pinjaman || d.debitur, terkunci: d.status === "LOCKED" ? "1" : "" }),
      })),
    },
    {
      id: "pending",
      judul: "Pending Notaris",
      baris: [...petaPending.values()].map(({ data: d, info }) => ({
        id: d.id,
        unitId: d.unit_id,
        nama: d.nama,
        info,
        href: alamat("/admin/pending-notaris", { cari: d.norek || d.nama }),
      })),
    },
    {
      id: "serah",
      judul: "Serah Terima Agunan Lunas",
      baris: serah.map((d) => ({
        id: d.id,
        unitId: d.unit_id,
        nama: d.nama_debitur,
        info: gabung(d.nomor_bast, d.nomor_rekening_pinjaman && `Rek ${d.nomor_rekening_pinjaman}`),
        href: alamat("/admin/penyerahan-agunan-lunas", { cari: d.nama_debitur }),
      })),
    },
    {
      id: "history",
      judul: "History Order Agunan",
      baris: history.map((d) => ({
        id: d.id,
        unitId: d.unit_id,
        nama: d.debitur,
        info: gabung(d.agunan_utama, d.rekening_pinjaman && `Rek ${d.rekening_pinjaman}`),
        href: alamat("/admin/history-order-agunan", { cari: d.debitur, folder: d.folder_id }),
      })),
    },
    {
      id: "blokir",
      judul: "List Pembukaan Blokir",
      baris: blokir.map((d) => ({
        id: d.id,
        unitId: d.unit_id,
        nama: d.nama_debitur,
        info: gabung(d.tanggal, d.nomor_rekening_pinjaman && `Rek ${d.nomor_rekening_pinjaman}`),
        href: alamat("/admin/blokiran", { cari: d.nomor_rekening_pinjaman }),
      })),
    },
  ].filter((g) => g.baris.length);
}

/** Kode unit (JKK1 / JKK2) per id unit. */
let petaUnit = null;
export async function ambilPetaUnit() {
  if (petaUnit) return petaUnit;
  const { data, error } = await supabase.from("unit").select("id, kode_unit");
  if (error) throw error;
  petaUnit = Object.fromEntries((data || []).map((u) => [u.id, u.kode_unit]));
  return petaUnit;
}
