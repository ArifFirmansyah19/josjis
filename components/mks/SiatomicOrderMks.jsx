"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Camera, Check, ImagePlus, Loader2, Lock, Search, Send, Trash2, Unlock, X } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { LapisKembali } from "@/lib/kembali";
import { konfirmasi } from "@/lib/konfirmasi";
import { konfirmasiHapus } from "@/lib/konfirmasi";

/*
 * Siatomic & request order agunan untuk MKS.
 * jenis "MANUAL": agunan biasa (nomor notasi). jenis "DMS": agunan yang dimigrasi lewat DMS (nomor folder dan rak).
 * - Melihat seluruh data Siatomic unitnya, termasuk yang dikunci MKS lain (tanpa detail order mereka).
 * - Memilih agunan, memberi alasan (wajib), melampirkan foto SS rekening pinjaman di BDS (opsional), lalu mengunci.
 * - Data langsung masuk ke halaman Siatomic & Order Agunan admin. Surat hanya dibuat Admin.
 */

const PER_HAL = 20;
const BUCKET = "siatomic-bukti";
const KETERANGAN = ["TOP UP", "LUNAS", "MIGRASI ULANG", "MIGRASI ULANG SAPU BERSIH"];
const KOLOM =
  "id, no_urut, label, debitur, rekening_pinjaman, agunan_utama, moral_obligation, status_dokumen, mbu, status, locked_by_user_id, locked_by_name, locked_at, jenis_migrasi, nomor_folder, nomor_rak";
const FILTER = [
  ["SEMUA", "Semua"],
  ["AVAILABLE", "Tersedia"],
  ["LOCKED", "Terkunci"],
  ["SAYA", "Order saya"],
];

const ada = (v) => String(v ?? "").trim() !== "" && String(v).trim() !== "-";
const bersih = (s) => String(s || "").replace(/[,()%*\\]/g, " ").trim();
const tgl = (iso) =>
  iso
    ? new Date(iso).toLocaleString("id-ID", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" })
    : "";
const nomorTampil = (r) => (r.jenis_migrasi === "DMS" && ada(r.nomor_folder) ? r.nomor_folder : ada(r.label) ? r.label : "belum diisi");

// foto -> JPEG ringan (maks. sisi 1800px)
async function kompres(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, gagal) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => gagal(new Error("Gambar tidak bisa dibaca."));
      i.src = url;
    });
    const skala = Math.min(1, 1800 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * skala);
    c.height = Math.round(img.naturalHeight * skala);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    for (const q of [0.85, 0.75, 0.65, 0.55]) {
      const blob = await new Promise((ok) => c.toBlob(ok, "image/jpeg", q));
      if (blob && blob.size <= 1.9 * 1024 * 1024) return blob;
    }
    return await new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.5));
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function unggahBukti(row, blobs, nama) {
  for (const blob of blobs) {
    const path = `${row.unit_id}/${row.id}/${crypto.randomUUID()}.jpg`;
    const { error: e1 } = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: "image/jpeg", upsert: false });
    if (e1) throw new Error(`Foto gagal diunggah: ${e1.message}`);
    const { error: e2 } = await supabase
      .from("siatomic_order_bukti")
      .insert({ siatomic_id: row.id, unit_id: row.unit_id, storage_path: path, file_name: `bukti-bds.jpg`, mime: "image/jpeg", size_bytes: blob.size, uploaded_by_nama: nama });
    if (e2) {
      await supabase.storage.from(BUCKET).remove([path]);
      throw new Error(`Foto gagal dicatat: ${e2.message}`);
    }
  }
}

/* ---------------- kartu ---------------- */

function StatusChip({ r, saya }) {
  if (r.status !== "LOCKED")
    return <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 ring-1 ring-emerald-200">Tersedia</span>;
  if (r.locked_by_user_id === saya)
    return <span className="rounded-full bg-[#174C40] px-2 py-0.5 text-[11px] font-semibold text-white">Order saya</span>;
  return (
    <span className="inline-flex max-w-full items-center gap-1 truncate rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-amber-200">
      <Lock size={10} className="shrink-0" />
      <span className="truncate">{r.locked_by_name || "Terkunci"}</span>
    </span>
  );
}

function Kartu({ r, saya, onBuka }) {
  return (
    <button
      type="button"
      onClick={() => onBuka(r)}
      className="flex w-full min-w-0 items-stretch gap-3 rounded-2xl bg-white p-2.5 text-left ring-1 ring-zinc-200/80 transition-colors hover:ring-[#174C40]/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#174C40]"
    >
      <span className="flex w-14 shrink-0 flex-col items-center justify-center rounded-xl bg-[#174C40] px-1 text-white">
        <span className="text-[10px] font-medium text-white/70">No</span>
        <span className="w-full truncate text-center text-[15px] font-bold leading-tight tabular-nums">{nomorTampil(r)}</span>
      </span>
      <span className="min-w-0 flex-1 py-0.5">
        <span className="block truncate text-[15px] font-semibold text-[#1c2321]">{r.debitur || "Tanpa nama"}</span>
        <span className="mt-0.5 block truncate text-[13px] tabular-nums text-[#6b7370]">{r.rekening_pinjaman || "Rekening belum ada"}</span>
        <span className="mt-0.5 block truncate text-[13px] text-[#1c2321]/80">{ada(r.agunan_utama) ? r.agunan_utama : "Agunan belum ada"}</span>
        <span className="mt-1.5 block">
          <StatusChip r={r} saya={saya} />
        </span>
      </span>
    </button>
  );
}

/* ---------------- lembar bawah ---------------- */

function Lembar({ judul, sub, onTutup, children, kaki }) {
  useEffect(() => {
    const esc = (e) => e.key === "Escape" && onTutup();
    window.addEventListener("keydown", esc);
    const lama = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", esc);
      document.body.style.overflow = lama;
    };
  }, [onTutup]);
  return (
    <div className="fixed inset-0 z-[150] flex items-end justify-center sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label={judul}>
      <LapisKembali tutup={onTutup} />
      <button type="button" aria-label="Tutup" onClick={onTutup} className="absolute inset-0 bg-zinc-950/40" />
      <div className="relative flex max-h-[92dvh] w-full min-w-0 max-w-lg flex-col overflow-hidden rounded-t-3xl bg-slate-50 shadow-xl sm:rounded-3xl">
        <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-zinc-300 sm:hidden" />
        <div className="flex items-start gap-3 px-5 pb-3 pt-3 sm:pt-5">
          <div className="min-w-0 flex-1">
            <p className="text-[17px] font-bold leading-snug text-[#1c2321] [overflow-wrap:anywhere]">{judul}</p>
            {sub ? <p className="mt-0.5 text-[13px] text-[#6b7370] [overflow-wrap:anywhere]">{sub}</p> : null}
          </div>
          <button type="button" onClick={onTutup} aria-label="Tutup" className="-mr-2 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-200/60">
            <X size={20} />
          </button>
        </div>
        <div className="min-w-0 flex-1 space-y-4 overflow-y-auto overflow-x-hidden px-4 pb-4">{children}</div>
        {kaki ? <div className="border-t border-zinc-200 bg-white p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">{kaki}</div> : null}
      </div>
    </div>
  );
}

function InfoAgunan({ r }) {
  const baris = [
    ["Nomor folder", r.nomor_folder],
    ["Nomor rak", r.nomor_rak],
    ["Rekening pinjaman", r.rekening_pinjaman],
    ["Agunan utama", r.agunan_utama],
    ["Moral obligasi", r.moral_obligation],
    ["Status dokumen", r.status_dokumen],
    ["MBU", r.mbu],
  ].filter(([, v]) => ada(v));
  return (
    <dl className="divide-y divide-zinc-100 rounded-2xl bg-white px-4 ring-1 ring-zinc-200/80">
      {baris.map(([k, v]) => (
        <div key={k} className="flex items-start justify-between gap-3 py-2.5">
          <dt className="w-[38%] shrink-0 text-[13px] text-[#6b7370]">{k}</dt>
          <dd className="min-w-0 flex-1 text-right text-[14px] font-medium text-[#1c2321] [overflow-wrap:anywhere]">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function PilihKeterangan({ nilai, onPilih }) {
  return (
    <div>
      <p className="px-1 pb-1.5 text-[13px] font-semibold text-[#174C40]">Alasan order</p>
      <div className="grid grid-cols-2 gap-2">
        {KETERANGAN.map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => onPilih(k)}
            aria-pressed={nilai === k}
            className={`min-h-11 rounded-xl px-3 text-[13px] font-semibold transition-colors ${
              nilai === k ? "bg-[#174C40] text-white" : "bg-white text-[#1c2321] ring-1 ring-zinc-200 hover:ring-zinc-300"
            }`}
          >
            {k === "MIGRASI ULANG SAPU BERSIH" ? "Migrasi ulang sapu bersih" : k.charAt(0) + k.slice(1).toLowerCase()}
          </button>
        ))}
      </div>
    </div>
  );
}

function PemilihFoto({ foto, setFoto, label = "Foto SS rekening pinjaman di BDS (opsional)" }) {
  const kamera = useRef(null);
  const galeri = useRef(null);
  async function tambah(e) {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    const baru = [];
    for (const f of files) {
      if (!f.type.startsWith("image/")) continue;
      try {
        const blob = await kompres(f);
        baru.push({ uid: crypto.randomUUID(), blob, url: URL.createObjectURL(blob) });
      } catch {
        /* lewati */
      }
    }
    setFoto((l) => [...l, ...baru]);
  }
  return (
    <div>
      <p className="px-1 pb-1.5 text-[13px] font-semibold text-[#174C40]">{label}</p>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => kamera.current?.click()} className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-white text-[13px] font-semibold text-[#1c2321] ring-1 ring-zinc-200 hover:ring-zinc-300">
          <Camera size={17} /> Ambil foto
        </button>
        <button type="button" onClick={() => galeri.current?.click()} className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-white text-[13px] font-semibold text-[#1c2321] ring-1 ring-zinc-200 hover:ring-zinc-300">
          <ImagePlus size={17} /> Dari galeri
        </button>
      </div>
      <input ref={kamera} type="file" accept="image/*" capture="environment" className="hidden" onChange={tambah} />
      <input ref={galeri} type="file" accept="image/*" multiple className="hidden" onChange={tambah} />
      {foto.length ? (
        <div className="mt-2 grid grid-cols-3 gap-2">
          {foto.map((f) => (
            <div key={f.uid} className="relative aspect-[3/4] overflow-hidden rounded-xl bg-zinc-200">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={f.url} alt="Bukti BDS" className="h-full w-full object-cover" />
              <button
                type="button"
                onClick={async (klik) => { if (!(await konfirmasiHapus("foto ini"))) return; (() => {
                  URL.revokeObjectURL(f.url);
                  setFoto((l) => l.filter((x) => x.uid !== f.uid));
                })(klik); }}
                aria-label="Hapus foto"
                className="absolute right-1 top-1 flex h-7 w-7 items-center justify-center rounded-full bg-black/55 text-white"
              >
                <X size={14} />
              </button>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/* --- order baru --- */
function SheetOrder({ r, nama, onTutup, onSelesai, toast }) {
  const [ket, setKet] = useState("");
  const [catatan, setCatatan] = useState("");
  const [foto, setFoto] = useState([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function kirim() {
    setErr("");
    if (!ket) return setErr("Pilih alasan order.");
    setBusy(true);
    try {
      const { error } = await supabase.rpc("mks_order_siatomic", { p_id: r.id, p_keterangan: ket, p_catatan: catatan || null });
      if (error) throw new Error(error.message);
      try {
        if (foto.length) await unggahBukti(r, foto.map((f) => f.blob), nama);
      } catch (e) {
        toast(`Agunan sudah dikunci, tapi ${e.message} Tambahkan foto lagi dari Order saya.`, "error");
        onSelesai();
        return;
      }
      toast("Order terkirim ke Admin.");
      onSelesai();
    } catch (e) {
      setErr(e.message || "Order gagal dikirim.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Lembar
      judul={r.debitur || "Order agunan"}
      sub={`No ${nomorTampil(r)} · ${r.rekening_pinjaman || "-"}`}
      onTutup={onTutup}
      kaki={
        <button type="button" onClick={kirim} disabled={busy || !ada(r.label)} className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#174C40] text-[15px] font-semibold text-white disabled:opacity-60">
          {busy ? <Loader2 size={17} className="animate-spin" /> : <Lock size={17} />}
          {ada(r.label) ? "Kunci & kirim ke Admin" : "Belum bisa diorder, nomornya belum diisi Admin"}
        </button>
      }
    >
      <InfoAgunan r={r} />
      <PilihKeterangan nilai={ket} onPilih={setKet} />
      <label className="block">
        <span className="block px-1 pb-1.5 text-[13px] font-semibold text-[#174C40]">Catatan untuk Admin (opsional)</span>
        <textarea value={catatan} onChange={(e) => setCatatan(e.target.value)} rows={2} placeholder="Contoh: debitur top up minggu depan" className="w-full rounded-xl bg-white px-3 py-2.5 text-[15px] outline-none ring-1 ring-zinc-200 focus:ring-2 focus:ring-[#174C40]" />
      </label>
      <PemilihFoto foto={foto} setFoto={setFoto} />
      {err ? <p className="rounded-xl bg-red-50 px-3 py-2 text-[13px] text-red-700 ring-1 ring-red-200">{err}</p> : null}
    </Lembar>
  );
}

/* --- order milik sendiri --- */
function SheetOrderSaya({ r, nama, onTutup, onSelesai, toast }) {
  const [order, setOrder] = useState(null);
  const [bukti, setBukti] = useState([]);
  const [ket, setKet] = useState("");
  const [catatan, setCatatan] = useState("");
  const [foto, setFoto] = useState([]);
  const [busy, setBusy] = useState("");

  const muat = useCallback(async () => {
    const [{ data: o }, { data: b }] = await Promise.all([
      supabase.from("siatomic_order").select("keterangan, catatan, created_at").eq("siatomic_id", r.id).maybeSingle(),
      supabase.from("siatomic_order_bukti").select("id, storage_path, created_at").eq("siatomic_id", r.id).order("created_at"),
    ]);
    setOrder(o || null);
    setKet(o?.keterangan || "");
    setCatatan(o?.catatan || "");
    const daftar = b || [];
    if (daftar.length) {
      const { data: urls } = await supabase.storage.from(BUCKET).createSignedUrls(daftar.map((x) => x.storage_path), 600);
      setBukti(daftar.map((x, i) => ({ ...x, url: urls?.[i]?.signedUrl || "" })));
    } else setBukti([]);
  }, [r.id]);

  useEffect(() => {
    muat();
  }, [muat]);

  async function simpan() {
    if (!ket) return toast("Pilih alasan order.", "error");
    setBusy("simpan");
    try {
      if (ket !== order?.keterangan || (catatan || "") !== (order?.catatan || "")) {
        const { error } = await supabase.rpc("mks_ubah_order_siatomic", { p_id: r.id, p_keterangan: ket, p_catatan: catatan || null });
        if (error) throw new Error(error.message);
      }
      if (foto.length) await unggahBukti(r, foto.map((f) => f.blob), nama);
      setFoto([]);
      await muat();
      toast("Perubahan tersimpan.");
    } catch (e) {
      toast(e.message || "Gagal menyimpan.", "error");
    } finally {
      setBusy("");
    }
  }

  async function hapusBukti(b) {
    if (!await konfirmasi("Hapus foto bukti ini?")) return;
    const { error } = await supabase.from("siatomic_order_bukti").delete().eq("id", b.id);
    if (error) return toast(error.message, "error");
    await supabase.storage.from(BUCKET).remove([b.storage_path]);
    setBukti((l) => l.filter((x) => x.id !== b.id));
  }

  async function batal() {
    if (!await konfirmasi(`Batalkan order ${r.debitur}? Kunci dilepas dan foto bukti dihapus.`)) return;
    setBusy("batal");
    try {
      const { data: paths, error } = await supabase.rpc("mks_batal_order_siatomic", { p_id: r.id });
      if (error) throw new Error(error.message);
      if (paths?.length) await supabase.storage.from(BUCKET).remove(paths);
      toast("Order dibatalkan.");
      onSelesai();
    } catch (e) {
      toast(e.message || "Gagal membatalkan.", "error");
    } finally {
      setBusy("");
    }
  }

  return (
    <Lembar
      judul={r.debitur || "Order saya"}
      sub={`Dikunci ${tgl(r.locked_at)}`}
      onTutup={onTutup}
      kaki={
        <div className="grid grid-cols-[auto_1fr] gap-2">
          <button type="button" onClick={batal} disabled={Boolean(busy)} className="flex h-12 items-center justify-center gap-1.5 rounded-xl px-4 text-[14px] font-semibold text-red-600 ring-1 ring-red-200 hover:bg-red-50 disabled:opacity-60">
            {busy === "batal" ? <Loader2 size={16} className="animate-spin" /> : <Unlock size={16} />}
            Batalkan
          </button>
          <button type="button" onClick={simpan} disabled={Boolean(busy)} className="flex h-12 items-center justify-center gap-2 rounded-xl bg-[#174C40] text-[15px] font-semibold text-white disabled:opacity-60">
            {busy === "simpan" ? <Loader2 size={17} className="animate-spin" /> : <Check size={17} />}
            Simpan perubahan
          </button>
        </div>
      }
    >
      <p className="flex items-start gap-2 rounded-2xl bg-emerald-50 px-4 py-3 text-[13px] text-emerald-900 ring-1 ring-emerald-200">
        <Send size={15} className="mt-0.5 shrink-0" />
        Order sudah diterima Admin. Surat dibuat oleh Admin.
      </p>
      <InfoAgunan r={r} />
      <PilihKeterangan nilai={ket} onPilih={setKet} />
      <label className="block">
        <span className="block px-1 pb-1.5 text-[13px] font-semibold text-[#174C40]">Catatan untuk Admin (opsional)</span>
        <textarea value={catatan} onChange={(e) => setCatatan(e.target.value)} rows={2} className="w-full rounded-xl bg-white px-3 py-2.5 text-[15px] outline-none ring-1 ring-zinc-200 focus:ring-2 focus:ring-[#174C40]" />
      </label>

      <div>
        <p className="px-1 pb-1.5 text-[13px] font-semibold text-[#174C40]">Foto bukti terkirim ({bukti.length})</p>
        {bukti.length ? (
          <div className="grid grid-cols-3 gap-2">
            {bukti.map((b) => (
              <div key={b.id} className="relative aspect-[3/4] overflow-hidden rounded-xl bg-zinc-200">
                {b.url ? (
                  <a href={b.url} target="_blank" rel="noreferrer">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={b.url} alt="Bukti BDS" className="h-full w-full object-cover" />
                  </a>
                ) : null}
                <button type="button" onClick={() => hapusBukti(b)} aria-label="Hapus foto" className="absolute right-1 top-1 flex h-7 w-7 items-center justify-center rounded-full bg-black/55 text-white">
                  <Trash2 size={13} />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <p className="rounded-xl bg-white px-3 py-2 text-[13px] text-[#6b7370] ring-1 ring-zinc-200">Tidak ada foto. Boleh ditambahkan di bawah.</p>
        )}
      </div>
      <PemilihFoto foto={foto} setFoto={setFoto} label="Tambah foto (opsional)" />
    </Lembar>
  );
}

/* --- dikunci MKS lain --- */
function SheetTerkunci({ r, onTutup }) {
  return (
    <Lembar judul={r.debitur || "Agunan terkunci"} sub={`No ${nomorTampil(r)} · ${r.rekening_pinjaman || "-"}`} onTutup={onTutup}>
      <p className="flex items-start gap-2 rounded-2xl bg-amber-50 px-4 py-3 text-[13px] text-amber-900 ring-1 ring-amber-200">
        <Lock size={15} className="mt-0.5 shrink-0" />
        <span>
          Sudah diorder oleh <b>{r.locked_by_name || "pengguna lain"}</b>
          {r.locked_at ? ` pada ${tgl(r.locked_at)}` : ""}. Agunan ini tidak bisa diorder sampai kuncinya dilepas.
        </span>
      </p>
      <InfoAgunan r={r} />
    </Lembar>
  );
}

/* ---------------- halaman ---------------- */

export default function SiatomicOrderMks({ unitId, namaMks, jenis = "MANUAL" }) {
  const [saya, setSaya] = useState(null);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState("SEMUA");
  const [hal, setHal] = useState(1);
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [jumlah, setJumlah] = useState({ tersedia: 0, terkunci: 0, saya: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [dipilih, setDipilih] = useState(null);
  const [notif, setNotif] = useState(null);
  const [muatUlang, setMuatUlang] = useState(0);
  const req = useRef(0);
  const atas = useRef(null);

  const toast = useCallback((teks, jenis = "ok") => {
    setNotif({ teks, jenis });
    window.setTimeout(() => setNotif(null), 4500);
  }, []);
  const tutup = useCallback(() => setDipilih(null), []);
  const selesai = useCallback(() => {
    setDipilih(null);
    setMuatUlang((n) => n + 1);
  }, []);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setSaya(data?.user?.id || null));
  }, []);

  useEffect(() => {
    setHal(1);
  }, [q, filter]);

  // ringkasan jumlah
  useEffect(() => {
    if (!saya) return;
    const hitung = (f) => {
      let x = supabase.from("siatomic_data").select("id", { count: "exact", head: true }).eq("unit_id", unitId).eq("jenis_migrasi", jenis);
      return f(x);
    };
    Promise.all([
      hitung((x) => x.eq("status", "AVAILABLE")),
      hitung((x) => x.eq("status", "LOCKED")),
      hitung((x) => x.eq("status", "LOCKED").eq("locked_by_user_id", saya)),
    ]).then(([a, b, c]) => setJumlah({ tersedia: a.count || 0, terkunci: b.count || 0, saya: c.count || 0 }));
  }, [saya, unitId, jenis, muatUlang]);

  useEffect(() => {
    if (!saya) return;
    const id = ++req.current;
    const t = window.setTimeout(async () => {
      setLoading(true);
      setError("");
      let query = supabase
        .from("siatomic_data")
        .select(`${KOLOM}, unit_id`, { count: "exact" })
        .eq("unit_id", unitId)
        .eq("jenis_migrasi", jenis)
        .order("status", { ascending: true })
        .order("no_urut", { ascending: true, nullsFirst: false })
        .range((hal - 1) * PER_HAL, hal * PER_HAL - 1);
      const s = bersih(q);
      if (s) query = query.or(`debitur.ilike.%${s}%,rekening_pinjaman.ilike.%${s}%,agunan_utama.ilike.%${s}%,label.ilike.%${s}%`);
      if (filter === "AVAILABLE") query = query.eq("status", "AVAILABLE");
      if (filter === "LOCKED") query = query.eq("status", "LOCKED");
      if (filter === "SAYA") query = query.eq("status", "LOCKED").eq("locked_by_user_id", saya);
      const { data, error: e, count } = await query;
      if (id !== req.current) return;
      if (e) setError("Data Siatomic belum bisa dimuat. Muat ulang halaman.");
      else {
        setRows(data || []);
        setTotal(count || 0);
      }
      setLoading(false);
    }, 250);
    return () => window.clearTimeout(t);
  }, [q, filter, hal, saya, unitId, jenis, muatUlang]);

  const halMaks = Math.max(1, Math.ceil(total / PER_HAL));
  const dari = total ? (hal - 1) * PER_HAL + 1 : 0;
  const sampai = Math.min(hal * PER_HAL, total);
  const keHal = (n) => {
    setHal(n);
    atas.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const jenisSheet = dipilih ? (dipilih.status !== "LOCKED" ? "order" : dipilih.locked_by_user_id === saya ? "saya" : "lain") : null;

  return (
    <div ref={atas} className="mx-auto w-full min-w-0 max-w-4xl overflow-x-clip px-3 pb-10 pt-4 sm:px-6">
      <Link href="/mks/dashboard" className="inline-flex items-center gap-1.5 rounded-lg py-1.5 pr-2 text-[13px] font-medium text-[#6b7370] hover:text-[#1c2321]">
        <ArrowLeft size={16} />
        Kembali ke dashboard
      </Link>
      <h1 className="mt-2 text-xl font-bold tracking-tight text-[#1c2321]">{jenis === "DMS" ? "Siatomic & Order DMS" : "Siatomic & Order Agunan Manual"}</h1>

      <div className="mt-3 grid grid-cols-3 gap-2">
        {[
          ["Tersedia", jumlah.tersedia, "AVAILABLE"],
          ["Terkunci", jumlah.terkunci, "LOCKED"],
          ["Order saya", jumlah.saya, "SAYA"],
        ].map(([l, n, f]) => (
          <button
            key={f}
            type="button"
            onClick={() => setFilter(f)}
            className={`rounded-2xl px-3 py-2.5 text-left ring-1 transition-colors ${filter === f ? "bg-[#174C40] text-white ring-[#174C40]" : "bg-white text-[#1c2321] ring-zinc-200"}`}
          >
            <span className={`block text-[11px] font-medium ${filter === f ? "text-white/75" : "text-[#6b7370]"}`}>{l}</span>
            <span className="block text-xl font-bold tabular-nums">{n.toLocaleString("id-ID")}</span>
          </button>
        ))}
      </div>

      <div className="sticky top-16 z-20 -mx-3 mt-3 space-y-2 bg-slate-50/95 px-3 py-2 backdrop-blur sm:-mx-6 sm:px-6">
        <div className="relative">
          <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Cari nama, rekening, agunan, atau nomor"
            className="h-12 w-full rounded-2xl bg-white pl-10 pr-11 text-[15px] text-[#1c2321] outline-none ring-1 ring-zinc-200 placeholder:text-zinc-400 focus:ring-2 focus:ring-[#174C40]"
          />
          {q ? (
            <button type="button" onClick={() => setQ("")} aria-label="Hapus pencarian" className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-zinc-400 hover:bg-zinc-100">
              <X size={16} />
            </button>
          ) : null}
        </div>
        <div className="flex gap-1.5 overflow-x-auto">
          {FILTER.map(([k, l]) => (
            <button
              key={k}
              type="button"
              onClick={() => setFilter(k)}
              aria-pressed={filter === k}
              className={`h-9 shrink-0 rounded-full px-4 text-[13px] font-medium transition-colors ${filter === k ? "bg-[#174C40] text-white" : "bg-white text-[#1c2321]/75 ring-1 ring-zinc-200"}`}
            >
              {l}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-2">
        {error ? (
          <p className="rounded-2xl bg-red-50 px-4 py-3 text-[13px] text-red-700 ring-1 ring-red-200">{error}</p>
        ) : loading && !rows.length ? (
          <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-2">
            {Array.from({ length: 6 }, (_, i) => (
              <div key={i} className="h-[92px] animate-pulse rounded-2xl bg-white ring-1 ring-zinc-200/80" />
            ))}
          </div>
        ) : !rows.length ? (
          <div className="rounded-2xl bg-white px-6 py-12 text-center ring-1 ring-zinc-200/80">
            <p className="text-[15px] font-semibold text-[#1c2321]">{filter === "SAYA" ? "Belum ada order dari Anda" : "Tidak ada yang cocok"}</p>
            {q || filter !== "SEMUA" ? (
              <button
                type="button"
                onClick={() => {
                  setQ("");
                  setFilter("SEMUA");
                }}
                className="mt-3 h-10 rounded-full bg-[#174C40] px-5 text-[13px] font-semibold text-white"
              >
                Tampilkan semua data
              </button>
            ) : null}
          </div>
        ) : (
          <div className={`grid grid-cols-1 gap-2.5 lg:grid-cols-2 [&>*]:min-w-0 ${loading ? "opacity-60" : ""}`}>
            {rows.map((r) => (
              <Kartu key={r.id} r={r} saya={saya} onBuka={setDipilih} />
            ))}
          </div>
        )}
      </div>

      {total > 0 ? (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <p className="text-[13px] text-[#6b7370]">
            {dari}–{sampai} dari {total.toLocaleString("id-ID")}
          </p>
          {halMaks > 1 ? (
            <div className="flex flex-1 justify-end gap-2 sm:flex-none">
              <button type="button" onClick={() => keHal(hal - 1)} disabled={hal <= 1} className="h-10 min-w-0 flex-1 rounded-full bg-white px-4 text-[13px] font-medium text-[#1c2321] ring-1 ring-zinc-200 disabled:opacity-40 sm:flex-none">
                Sebelumnya
              </button>
              <button type="button" onClick={() => keHal(hal + 1)} disabled={hal >= halMaks} className="h-10 min-w-0 flex-1 rounded-full bg-[#174C40] px-4 text-[13px] font-medium text-white disabled:opacity-40 sm:flex-none">
                Berikutnya
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      {jenisSheet === "order" ? <SheetOrder r={dipilih} nama={namaMks} onTutup={tutup} onSelesai={selesai} toast={toast} /> : null}
      {jenisSheet === "saya" ? <SheetOrderSaya r={dipilih} nama={namaMks} onTutup={tutup} onSelesai={selesai} toast={toast} /> : null}
      {jenisSheet === "lain" ? <SheetTerkunci r={dipilih} onTutup={tutup} /> : null}

      {notif ? (
        <div
          role="status"
          className={`fixed inset-x-3 bottom-4 z-[200] mx-auto max-w-md rounded-2xl px-4 py-3 text-[14px] font-medium text-white shadow-lg ${notif.jenis === "error" ? "bg-red-600" : "bg-[#174C40]"}`}
        >
          {notif.teks}
        </div>
      ) : null}
    </div>
  );
}
