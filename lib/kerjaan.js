"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { fetchMksOptions, resolveUnit } from "@/app/admin/pk/components/pkData";
import { ambilDaftarDokumen, ambilPk, ambilProgres } from "@/app/admin/pemeriksaan/components/data";

/*
 * My Work: pekerjaan yang belum beres di satu unit, dikumpulkan dari data aslinya.
 * Tidak ada tabel pekerjaan tersendiri, jadi begitu datanya dibereskan, pekerjaannya hilang.
 *
 * tingkat: "merah" mendesak, "kuning" perlu perhatian, "biasa" hanya dipantau.
 */

const HARI = 86400000;
const hariIni = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());

/** Selisih hari kalender (WIB) sejak tanggal itu; null bila tanggalnya kosong. */
export function umurHari(tanggal) {
  if (!tanggal) return null;
  const t = String(tanggal);
  const iso = t.length === 10 ? t : new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date(t));
  return Math.max(0, Math.round((Date.parse(hariIni()) - Date.parse(iso)) / HARI));
}

const tingkatUmur = (umur, kuning, merah) => (umur !== null && umur > merah ? "merah" : umur !== null && umur > kuning ? "kuning" : "biasa");
const gabung = (...bagian) => bagian.filter(Boolean).join(", ");
const tautan = (path, param = {}) => {
  const isi = Object.entries(param).filter(([, v]) => v);
  return isi.length ? `${path}?${new URLSearchParams(isi)}` : path;
};

async function semua(buat) {
  const hasil = [];
  for (let dari = 0; ; dari += 1000) {
    const { data, error } = await buat().range(dari, dari + 999);
    if (error) throw error;
    hasil.push(...data);
    if (data.length < 1000) return hasil;
  }
}

async function api(url) {
  const res = await fetch(url, { cache: "no-store", credentials: "same-origin" });
  const hasil = await res.json().catch(() => null);
  if (!res.ok || !hasil) throw new Error(hasil?.error || "Data gagal dimuat.");
  return hasil;
}

/* ---------- tiap jenis pekerjaan ---------- */

async function blokir({ kode }) {
  const { rows } = await api(`/api/request-buka-blokir?${new URLSearchParams({ bulan: "semua", unit_kode: kode })}`);
  return (rows || [])
    .filter((r) => r.status_pengembalian !== "DONE")
    .map((r) => {
      const pengajuan = r.status_dibuka !== "DONE";
      const umur = umurHari(pengajuan ? r.tanggal : r.status_dibuka_at || r.tanggal);
      return {
        id: r.id,
        nama: r.nama_debitur,
        info: gabung(
          pengajuan ? "Pengajuan MKS, belum dibuka" : `Dibuka Rp ${Number(r.blokiran_dibuka).toLocaleString("id-ID")}`,
          r.nama_mks,
        ),
        umur,
        tingkat: umur >= 1 ? "merah" : "kuning",
        href: tautan("/admin/blokiran", { cari: r.nomor_rekening_pinjaman }),
        bisaDitutup: !pengajuan,
      };
    });
}

const halamanSiatomic = (s) => (s.jenis_migrasi === "DMS" ? "/admin/order-migrasi-dms" : "/admin/order-agunan");

const tanpaNomor = async ({ id }) =>
  (
    await semua(() =>
      supabase
        .from("siatomic_data")
        .select("id, debitur, rekening_pinjaman, jenis_migrasi, tanggal_migrasi, created_at")
        .eq("unit_id", id)
        .eq("label", "-")
        .order("id"),
    )
  ).map((s) => {
    const umur = umurHari(s.tanggal_migrasi || s.created_at);
    return {
      id: s.id,
      nama: s.debitur,
      info: s.jenis_migrasi === "DMS" ? "Nomor folder dan rak belum diisi" : "Nomor notasi belum diisi",
      umur,
      tingkat: tingkatUmur(umur, -1, 7),
      href: tautan(halamanSiatomic(s), { cari: s.rekening_pinjaman }),
    };
  });

async function orderAgunan({ id }) {
  const [siatomic, pk] = await Promise.all([
    semua(() =>
      supabase
        .from("siatomic_data")
        .select("id, debitur, rekening_pinjaman, agunan_utama, locked_by_name, locked_at, jenis_migrasi")
        .eq("unit_id", id)
        .eq("status", "LOCKED")
        .order("id"),
    ),
    semua(() =>
      supabase
        .from("pk_agunan")
        .select("id, jenis_agunan, nomor_sertifikat, status_order, updated_at, pk:pk!pk_agunan_pk_id_fkey!inner(id, unit_id, nama_debitur)")
        .eq("pk.unit_id", id)
        .in("status_order", ["PERLU_ORDER", "DALAM_PROSES"])
        .order("id"),
    ),
  ]);
  return [
    ...siatomic.map((s) => {
      const umur = umurHari(s.locked_at);
      return {
        id: `s-${s.id}`,
        nama: s.debitur,
        info: gabung(s.agunan_utama, s.locked_by_name && `diorder ${s.locked_by_name}`),
        umur,
        tingkat: tingkatUmur(umur, 3, 7),
        href: tautan(halamanSiatomic(s), { cari: s.rekening_pinjaman || s.debitur, terkunci: "1" }),
      };
    }),
    ...pk.map((a) => {
      const umur = umurHari(a.updated_at);
      return {
        id: `p-${a.id}`,
        nama: a.pk.nama_debitur,
        info: gabung(
          [a.jenis_agunan, a.nomor_sertifikat].filter(Boolean).join(" "),
          a.status_order === "PERLU_ORDER" ? "perlu diorder" : "dalam pengorderan",
          "dari Data PK",
        ),
        umur,
        tingkat: tingkatUmur(umur, 3, 7),
        href: tautan("/admin/pk", { cari: a.pk.nama_debitur, buka: a.pk.id }),
      };
    }),
  ];
}

const pendingNotaris = async ({ id }) =>
  (
    await semua(() =>
      supabase
        .from("pending_notaris")
        .select("id, nama, norek, nomor_covernote, tanggal_covernote, status_pending_pengikatan, posisi_agunan, notaris:notaris_id(nama_notaris)")
        .eq("unit_id", id)
        .in("status_pending_pengikatan", ["PENDING", "SELESAI_SEBAGIAN"])
        .order("id"),
    )
  ).map((p) => {
    const umur = umurHari(p.tanggal_covernote);
    return {
      id: p.id,
      nama: p.nama,
      info: gabung(
        p.status_pending_pengikatan === "SELESAI_SEBAGIAN" && "selesai sebagian",
        p.notaris?.nama_notaris,
        p.nomor_covernote ? `covernote ${p.nomor_covernote}` : "nomor covernote kosong",
      ),
      umur,
      tingkat: umur === null ? "kuning" : tingkatUmur(umur, 90, 180),
      href: tautan("/admin/pending-notaris", { cari: p.norek || p.nama }),
    };
  });

const migrasiUlang = async ({ id }) =>
  (
    await semua(() =>
      supabase.from("pending_notaris").select("id, nama, norek, posisi_agunan, updated_at").eq("unit_id", id).eq("migrasi_ulang", "Belum").order("id"),
    )
  ).map((p) => ({
    id: p.id,
    nama: p.nama,
    info: gabung("Pengikatan selesai, belum migrasi ulang", p.posisi_agunan),
    umur: umurHari(p.updated_at),
    tingkat: tingkatUmur(umurHari(p.updated_at), -1, 30),
    href: tautan("/admin/pending-notaris", { cari: p.norek || p.nama }),
  }));

const migrasiLegal = async ({ nilai }) =>
  ((await api(`/api/admin/daftar-migrasi-legal?unit=${nilai}`)).data || [])
    .filter((r) => r.status_migrasi !== "SELESAI")
    .map((r) => {
      const umur = umurHari(r.tanggal_migrasi || r.tanggal_order || r.created_at);
      return {
        id: r.id,
        nama: r.nama_debitur || r.nama_debitur_order,
        info: r.kekurangan || gabung(
          { BELUM_LENGKAP: "Belum lengkap", PENDING_NOTARIS: "Pending notaris", PENGORDERAN_MIGRASI_ULANG: "Pengorderan migrasi ulang" }[r.status_migrasi],
          { NOTARIS: "menunggu notaris", PENGORDERAN: "menunggu pengorderan" }[r.alasan_belum_migrasi],
          r.nomor_sertifikat && `SHM ${r.nomor_sertifikat}`,
        ),
        umur,
        tingkat: r.status_migrasi === "SIAP_MIGRASI" ? "merah" : tingkatUmur(umur, 14, 30),
        href: tautan("/admin/daftar-migrasi-legal", { cari: r.nama_debitur || r.nama_debitur_order }),
      };
    });

const agunanLunas = (status) => async ({ id }) =>
  (
    await semua(() =>
      supabase
        .from("agunan_lunas_data")
        .select("id, nama_debitur, jaminan_utama, moral_obligasi, nama_mks, created_at")
        .eq("unit_id", id)
        .eq("status_pinjaman", status)
        .order("id"),
    )
  ).map((a) => {
    const lunas = status === "PAID_OFF";
    const umur = umurHari(a.created_at);
    return {
      id: a.id,
      nama: a.nama_debitur,
      info: gabung(a.jaminan_utama || a.moral_obligasi, a.nama_mks),
      umur,
      tingkat: lunas ? tingkatUmur(umur, -1, 30) : "biasa",
      href: tautan(lunas ? "/admin/agunan-lunas" : "/admin/agunan", { cari: a.nama_debitur }),
    };
  });

const agf = async ({ id }) =>
  (
    await semua(() =>
      supabase.from("laporan_agf").select("id, nama_debitur, mks, tunggakan_bulat").eq("unit_id", id).eq("status", "BELUM_UPGRADE").order("id"),
    )
  ).map((a) => ({
    id: a.id,
    nama: a.nama_debitur,
    info: gabung(a.tunggakan_bulat && `Tunggakan Rp ${Number(a.tunggakan_bulat).toLocaleString("id-ID")}`, a.mks),
    umur: null,
    tingkat: "kuning",
    href: "/admin/laporan-agf",
  }));

// isian PK yang dianggap wajib
const WAJIB = [
  ["nomor_pk", "nomor PK"],
  ["tanggal_pk", "tanggal PK"],
  ["mks_id", "MKS"],
  ["nomor_ktp", "NIK"],
  ["tanggal_lahir", "tanggal lahir"],
  ["nomor_handphone", "nomor HP"],
  ["alamat_desa_kelurahan", "alamat"],
  ["cif", "CIF"],
  ["nomor_aplikasi", "nomor aplikasi"],
  ["rekening_kredit", "rekening pinjaman"],
  ["rekening_tabungan", "rekening tabungan"],
  ["limit_kredit", "limit"],
  ["jangka_waktu", "jangka waktu"],
  ["angsuran_kredit", "angsuran"],
];

async function dataPk({ id }) {
  const [pk, agunan] = await Promise.all([
    semua(() =>
      supabase
        .from("pk")
        .select(`id, nama_debitur, created_at, status_debitur, nama_pasangan, nik_pasangan, ${WAJIB.map(([k]) => k).join(", ")}`)
        .eq("unit_id", id)
        .or("status_pk.is.null,status_pk.not.in.(LUNAS,BATAL)")
        .order("id"),
    ),
    semua(() =>
      supabase.from("pk_agunan").select("id, pk_id, nama_pemilik, pk:pk!pk_agunan_pk_id_fkey!inner(unit_id)").eq("pk.unit_id", id).order("id"),
    ),
  ]);
  const milik = {};
  agunan.forEach((a) => (milik[a.pk_id] ??= []).push(a));
  return pk.flatMap((p) => {
    const kosong = WAJIB.filter(([k]) => !String(p[k] ?? "").trim() || Number(p[k]) === 0).map(([, nama]) => nama);
    if (/menikah/i.test(p.status_debitur || "") && (!p.nama_pasangan || !p.nik_pasangan)) kosong.push("data pasangan");
    if (!milik[p.id]) kosong.push("agunan");
    else if (milik[p.id].some((a) => !a.nama_pemilik)) kosong.push("pemilik agunan");
    if (!kosong.length) return [];
    const umur = umurHari(p.tanggal_pk || p.created_at);
    return [
      {
        id: p.id,
        nama: p.nama_debitur,
        info: `Belum diisi: ${kosong.slice(0, 4).join(", ")}${kosong.length > 4 ? `, dan ${kosong.length - 4} lainnya` : ""}`,
        umur,
        tingkat: tingkatUmur(umur, -1, 7),
        href: tautan("/admin/pk", { cari: p.nama_debitur, buka: p.id }),
      },
    ];
  });
}

async function ceklisPk({ id }) {
  const [pk, progres, grup, mks] = await Promise.all([ambilPk(id), ambilProgres(id), ambilDaftarDokumen(), fetchMksOptions(id)]);
  const dokumen = grup.flatMap((g) => g.dokumen.map((d) => d.id));
  const namaMks = Object.fromEntries(mks.map((m) => [m.value, m.label]));
  return pk.flatMap((p) => {
    const jumlah = dokumen.filter((d) => progres[p.id]?.has(d)).length;
    if (!dokumen.length || jumlah >= dokumen.length) return [];
    const umur = umurHari(p.tanggal_pk);
    return [
      {
        id: p.id,
        nama: p.nama_debitur,
        info: gabung(namaMks[p.mks_id], p.nomor_pk),
        umur,
        tingkat: tingkatUmur(umur, 7, 30),
        href: tautan("/admin/pemeriksaan", { cari: p.nama_debitur }),
        progres: { jumlah, total: dokumen.length },
        ceklis: { pk: p, namaMks: namaMks[p.mks_id], grup },
      },
    ];
  });
}

async function asuransi({ id }) {
  const baris = await semua(() =>
    supabase
      .from("pk_asuransi")
      .select("id, jenis_asuransi, order_status, payment_status, pk!inner(id, unit_id, nama_debitur, tanggal_pk, created_at, status_pk)")
      .eq("pk.unit_id", id)
      .order("id"),
  );
  const perPk = new Map();
  baris.forEach((a) => {
    if (["LUNAS", "BATAL"].includes(a.pk.status_pk)) return;
    const belum = [
      ["BELUM", "BELUM_DIORDER", "BELUM_ADVIS"].includes(a.order_status) && (a.order_status === "BELUM_ADVIS" ? "belum advis" : "belum diorder"),
      a.payment_status === "BELUM" && "belum dibayar",
    ].filter(Boolean);
    if (!belum.length) return;
    if (!perPk.has(a.pk.id)) perPk.set(a.pk.id, { pk: a.pk, isi: [] });
    perPk.get(a.pk.id).isi.push(`${a.jenis_asuransi} ${belum.join(" dan ")}`);
  });
  return [...perPk.values()].map(({ pk, isi }) => {
    const umur = umurHari(pk.tanggal_pk || pk.created_at);
    return {
      id: pk.id,
      nama: pk.nama_debitur,
      info: isi.sort().join(", "),
      umur,
      tingkat: tingkatUmur(umur, -1, 7),
      href: tautan("/admin/pk", { cari: pk.nama_debitur, buka: pk.id }),
    };
  });
}

export const KATEGORI = [
  { id: "blokir", judul: "Blokiran belum ditutup", aturan: "Mendesak bila sudah lewat satu hari", halaman: "/admin/blokiran", ambil: blokir },
  { id: "order", judul: "Agunan proses order", aturan: "Mendesak bila lebih dari 7 hari", halaman: "/admin/order-agunan", ambil: orderAgunan },
  { id: "notaris", judul: "Pending notaris", aturan: "Mendesak bila covernote lebih dari 180 hari", halaman: "/admin/pending-notaris", ambil: pendingNotaris },
  { id: "pk", judul: "Data PK belum lengkap", aturan: "Mendesak bila PK lebih dari 7 hari", halaman: "/admin/pk", ambil: dataPk },
  { id: "ceklis", judul: "Ceklis dokumen belum lengkap", aturan: "Mendesak bila PK lebih dari 30 hari", halaman: "/admin/pemeriksaan", ambil: ceklisPk },
  { id: "asuransi", judul: "Asuransi PK belum beres", aturan: "Mendesak bila PK lebih dari 7 hari", halaman: "/admin/pk", ambil: asuransi },
  { id: "legal", judul: "Migrasi legal belum selesai", aturan: "Mendesak bila agunannya sudah siap dimigrasi, atau lebih dari 30 hari", halaman: "/admin/daftar-migrasi-legal", ambil: migrasiLegal },
  { id: "nomor", judul: "Siatomic belum berlabel", aturan: "Mendesak bila lebih dari 7 hari", halaman: "/admin/order-agunan", ambil: tanpaNomor },
  { id: "ulang", judul: "Belum migrasi ulang", aturan: "Mendesak bila lebih dari 30 hari sejak data terakhir diubah", halaman: "/admin/pending-notaris", ambil: migrasiUlang },
  { id: "lunas", judul: "Agunan lunas belum diserahkan", aturan: "Mendesak bila tercatat lebih dari 30 hari", halaman: "/admin/agunan-lunas", ambil: agunanLunas("PAID_OFF") },
  { id: "agf", judul: "AGF cukup belum posting", aturan: "Belum dipilih untuk pendebetan", halaman: "/admin/laporan-agf", ambil: agf },
  { id: "aktif", judul: "Agunan aktif di unit", aturan: "Untuk dipantau, pinjamannya masih berjalan", halaman: "/admin/agunan", ambil: agunanLunas("OUTSTANDING") },
];

const URUT = { merah: 0, kuning: 1, biasa: 2 };

async function kumpulkan(nilai) {
  const unit = await resolveUnit({ value: nilai });
  if (!unit) throw new Error("Unit kerja tidak ditemukan.");
  const ctx = { id: unit.id, nilai, kode: nilai, unit };
  const hasil = await Promise.all(
    KATEGORI.map(async ({ ambil, ...k }) => {
      try {
        const item = await ambil(ctx);
        item.sort((a, b) => URUT[a.tingkat] - URUT[b.tingkat] || (b.umur ?? -1) - (a.umur ?? -1) || String(a.nama).localeCompare(String(b.nama), "id"));
        return { ...k, item, merah: item.filter((i) => i.tingkat === "merah").length };
      } catch (err) {
        console.error(`My Work, ${k.judul}:`, err);
        return { ...k, item: [], merah: 0, galat: true };
      }
    }),
  );
  return { unit, kategori: hasil, merah: hasil.reduce((n, k) => n + k.merah, 0), waktu: Date.now() };
}

/* ---------- dipakai bersama oleh halaman My Work dan lonceng di bar atas ---------- */

const simpanan = new Map(); // nilai unit -> hasil
const berjalan = new Map();
const pendengar = new Set();

function muat(nilai) {
  if (!berjalan.has(nilai)) {
    berjalan.set(
      nilai,
      kumpulkan(nilai)
        .then((hasil) => {
          simpanan.set(nilai, hasil);
          pendengar.forEach((f) => f());
        })
        .finally(() => berjalan.delete(nilai)),
    );
  }
  return berjalan.get(nilai);
}

/**
 * maksUmur: milidetik; data yang lebih lama dari itu dimuat ulang.
 * tunda: milidetik menunggu sebelum memuat, supaya data halaman didahulukan.
 */
export function useKerjaan(nilai, maksUmur, tunda = 0) {
  const [, segarkan] = useState(0);
  const [memuat, setMemuat] = useState(false);
  const [galat, setGalat] = useState("");

  const ulang = useCallback(async () => {
    setMemuat(true);
    setGalat("");
    try {
      await muat(nilai);
    } catch (err) {
      setGalat(err?.message || "Daftar pekerjaan gagal dimuat.");
    } finally {
      setMemuat(false);
    }
  }, [nilai]);

  useEffect(() => {
    const dengar = () => segarkan((n) => n + 1);
    pendengar.add(dengar);
    const ada = simpanan.get(nilai);
    let timer;
    if (!ada || Date.now() - ada.waktu > maksUmur) {
      if (tunda) {
        timer = window.setTimeout(() => {
          const kini = simpanan.get(nilai);
          if (!kini || Date.now() - kini.waktu > maksUmur) ulang();
        }, tunda);
      } else ulang();
    }
    return () => {
      window.clearTimeout(timer);
      pendengar.delete(dengar);
    };
  }, [nilai, maksUmur, tunda, ulang]);

  return { data: simpanan.get(nilai) || null, memuat, galat, ulang };
}
