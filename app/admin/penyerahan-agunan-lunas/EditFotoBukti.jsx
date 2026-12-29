"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Camera, ImagePlus, Loader2, Save, Trash2, X } from "lucide-react";
import { LapisKembali } from "@/lib/kembali";
import { MAX_FOTO, ambilFotoDariPdf, kompresFoto, susunPdfBukti } from "@/lib/foto-bukti";
import { konfirmasiHapus } from "@/lib/konfirmasi";

const LABEL_PINDAH = ["Halaman awal PK pinjaman lama", "Sertifikat", "Halaman awal PK pinjaman baru / BAST-nya"];

const ukuran = (b) => (b < 1024 * 1024 ? `${Math.round(b / 1024)} KB` : `${(b / 1024 / 1024).toFixed(2)} MB`);
const judulKata = (v) =>
  String(v || "")
    .toLocaleLowerCase("id-ID")
    .replace(/(^|[\s'-])(\p{L})/gu, (m, a, c) => a + c.toLocaleUpperCase("id-ID"));

/**
 * Edit foto bukti serah terima: foto lama diambil dari PDF, bisa dihapus, diurutkan, dan ditambah.
 * Saat disimpan, PDF baru menggantikan PDF lama.
 */
export default function EditFotoBukti({ detail, ambilUrl, onClose, onTersimpan }) {
  const pindah = detail?.jenis === "PINDAH_PINJAMAN";
  const [foto, setFoto] = useState([]);
  const baru = !detail?.dokumen_path;
  const [memuat, setMemuat] = useState(baru ? "" : "Membuka PDF...");
  const [kompres, setKompres] = useState(0);
  const [simpan, setSimpan] = useState("");
  const [galat, setGalat] = useState("");
  const galeriRef = useRef(null);
  const kameraRef = useRef(null);
  const urlRef = useRef(new Set());

  const buatUrl = (blob) => {
    const u = URL.createObjectURL(blob);
    urlRef.current.add(u);
    return u;
  };

  useEffect(() => {
    let batal = false;
    const urls = urlRef.current;
    if (!detail.dokumen_path) {
      return () => {
        urls.forEach((u) => URL.revokeObjectURL(u));
        urls.clear();
      };
    }
    (async () => {
      try {
        const url = await ambilUrl(detail.dokumen_path);
        const hasil = await ambilFotoDariPdf(url, (n, t) => !batal && setMemuat(`Mengambil foto ${n} dari ${t}...`));
        if (batal) return;
        setFoto(hasil.map((f, i) => ({ ...f, id: `lama-${i}`, url: buatUrl(f.blob), lama: true })));
        setMemuat("");
      } catch (err) {
        console.error("Ambil foto dari PDF:", err);
        if (!batal) {
          setMemuat("");
          setGalat("Foto lama tidak bisa dibaca dari PDF. Anda tetap bisa mengunggah ulang semua foto.");
        }
      }
    })();
    return () => {
      batal = true;
      urls.forEach((u) => URL.revokeObjectURL(u));
      urls.clear();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detail.id]);

  async function tambah(files) {
    const daftar = Array.from(files || []);
    if (!daftar.length) return;
    const sisa = MAX_FOTO - foto.length;
    if (sisa <= 0) return setGalat(`Maksimal ${MAX_FOTO} foto.`);
    const diambil = daftar.slice(0, sisa);
    if (daftar.length > sisa) setGalat(`Hanya ${sisa} foto yang ditambahkan. Maksimal ${MAX_FOTO} foto.`);
    setKompres((n) => n + diambil.length);
    for (const file of diambil) {
      try {
        const r = await kompresFoto(file);
        setFoto((cur) => [...cur, { ...r, id: `${Date.now()}-${Math.random()}`, url: buatUrl(r.blob), name: file.name, label: "" }]);
      } catch (err) {
        setGalat(err.message || `Gagal memproses "${file.name}".`);
      } finally {
        setKompres((n) => n - 1);
      }
    }
  }

  const geser = (i, arah) =>
    setFoto((cur) => {
      const j = i + arah;
      if (j < 0 || j >= cur.length) return cur;
      const salin = cur.slice();
      [salin[i], salin[j]] = [salin[j], salin[i]];
      return salin;
    });
  const hapus = (id) => setFoto((cur) => cur.filter((f) => f.id !== id));
  const ubahLabel = (id, label) => setFoto((cur) => cur.map((f) => (f.id === id ? { ...f, label } : f)));

  const sibuk = Boolean(memuat) || kompres > 0 || Boolean(simpan);
  const total = foto.reduce((s, f) => s + f.blob.size, 0);

  async function simpanFoto() {
    if (!foto.length) return setGalat("Minimal satu foto bukti.");
    setGalat("");
    try {
      setSimpan("Menyusun PDF...");
      const caption = `${judulKata(detail.nama_debitur)} - ${pindah ? "Pindah ke pinjaman lain" : detail.nomor_bast || ""}`;
      const pdf = await susunPdfBukti(foto, caption);
      setSimpan("Mengunggah...");
      const fd = new FormData();
      fd.append("hanyaDokumen", "1");
      fd.append("dokumen", new File([pdf], "bukti.pdf", { type: "application/pdf" }));
      fd.append("namaFileAsli", foto.map((f) => f.name || "foto").join(", ").slice(0, 190));
      fd.append("jumlahFoto", String(foto.length));
      const res = await fetch(`/api/admin/penyerahan-agunan-lunas/${detail.id}`, { method: "PATCH", body: fd, credentials: "same-origin" });
      const hasil = await res.json().catch(() => null);
      if (!res.ok || !hasil?.success) throw new Error(hasil?.message || "Foto bukti gagal disimpan.");
      onTersimpan(hasil.data, hasil.storageCleanupWarning);
    } catch (err) {
      setGalat(err.message || "Foto bukti gagal disimpan.");
      setSimpan("");
    }
  }

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/50 sm:items-center sm:p-4">
      <LapisKembali tutup={() => !simpan && onClose()} />
      <section role="dialog" aria-modal="true" aria-label={baru ? "Unggah foto bukti" : "Edit foto bukti"} className="flex max-h-[100dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:max-h-[92vh] sm:rounded-2xl">
        <div className="flex items-start gap-3 border-b border-zinc-200 px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-[#174C40]">{baru ? "Unggah foto bukti" : "Edit foto bukti"}</p>
            <h2 className="break-words text-base font-bold text-zinc-900">{detail.nama_debitur}</h2>
            <p className="text-xs text-zinc-500">
              {foto.length} foto{foto.length ? ` · perkiraan ${ukuran(total)}` : ""} · maksimal {MAX_FOTO}
            </p>
          </div>
          <button type="button" onClick={onClose} disabled={Boolean(simpan)} aria-label="Tutup" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-zinc-500 hover:bg-zinc-100">
            <X size={20} />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          {galat ? <p className="mb-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{galat}</p> : null}
          {memuat ? (
            <div className="flex flex-col items-center gap-2 py-12 text-sm text-zinc-500">
              <Loader2 className="h-6 w-6 animate-spin text-[#174C40]" />
              {memuat}
            </div>
          ) : (
            <>
              <div className="mb-3 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => kameraRef.current?.click()}
                  disabled={sibuk || foto.length >= MAX_FOTO}
                  className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#174C40] px-3 text-sm font-semibold text-white disabled:opacity-50"
                >
                  <Camera size={18} /> Kamera
                </button>
                <button
                  type="button"
                  onClick={() => galeriRef.current?.click()}
                  disabled={sibuk || foto.length >= MAX_FOTO}
                  className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-[#174C40]/30 bg-emerald-50 px-3 text-sm font-semibold text-[#174C40] disabled:opacity-50"
                >
                  <ImagePlus size={18} /> Galeri / File
                </button>
                <input ref={kameraRef} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} onChange={(e) => (tambah(e.target.files), (e.target.value = ""))} />
                <input ref={galeriRef} type="file" accept="image/*" multiple className="sr-only" tabIndex={-1} onChange={(e) => (tambah(e.target.files), (e.target.value = ""))} />
              </div>
              {kompres ? (
                <p className="mb-3 flex items-center gap-2 text-xs text-zinc-500">
                  <Loader2 size={14} className="animate-spin" /> Mengompres {kompres} foto...
                </p>
              ) : null}
              {foto.length ? (
                <ol className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {foto.map((f, i) => (
                    <li key={f.id} className="overflow-hidden rounded-xl border border-zinc-200 bg-zinc-50">
                      <div className="relative aspect-[3/4] bg-zinc-100">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={f.url} alt={`Foto ${i + 1}`} className="h-full w-full object-contain" />
                        <span className="absolute left-1.5 top-1.5 rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-bold text-white">{i + 1}</span>
                        {f.lama ? null : <span className="absolute right-1.5 top-1.5 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white">Baru</span>}
                      </div>
                      {pindah ? (
                        <select value={f.label || ""} onChange={(e) => ubahLabel(f.id, e.target.value)} className="h-10 w-full border-t border-zinc-200 bg-white px-2 text-xs" aria-label={`Jenis foto ${i + 1}`}>
                          <option value="">Jenis foto...</option>
                          {LABEL_PINDAH.map((l) => (
                            <option key={l} value={l}>
                              {l}
                            </option>
                          ))}
                        </select>
                      ) : null}
                      <div className="grid grid-cols-3 border-t border-zinc-200 bg-white">
                        <button type="button" onClick={() => geser(i, -1)} disabled={i === 0 || sibuk} aria-label={`Geser foto ${i + 1} ke depan`} className="flex h-11 items-center justify-center text-zinc-600 disabled:opacity-30">
                          <ArrowUp size={16} />
                        </button>
                        <button type="button" onClick={() => geser(i, 1)} disabled={i === foto.length - 1 || sibuk} aria-label={`Geser foto ${i + 1} ke belakang`} className="flex h-11 items-center justify-center border-x border-zinc-200 text-zinc-600 disabled:opacity-30">
                          <ArrowDown size={16} />
                        </button>
                        <button type="button" onClick={async (klik) => { if (!(await konfirmasiHapus("foto bukti ini"))) return; (() => hapus(f.id))(klik); }} disabled={sibuk} aria-label={`Hapus foto ${i + 1}`} className="flex h-11 items-center justify-center text-red-600 disabled:opacity-30">
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="rounded-xl border border-dashed border-zinc-300 py-10 text-center text-sm text-zinc-500">Belum ada foto. Tambahkan dari kamera atau galeri.</p>
              )}
            </>
          )}
        </div>

        <div className="flex items-center gap-2 border-t border-zinc-200 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
          <p className="min-w-0 flex-1 text-xs text-zinc-500">{simpan || (baru ? "Foto digabung jadi satu PDF bukti." : "PDF bukti lama diganti dengan susunan foto ini.")}</p>
          <button type="button" onClick={onClose} disabled={Boolean(simpan)} className="h-11 shrink-0 rounded-xl border border-zinc-300 px-4 text-sm font-semibold text-zinc-700">
            Batal
          </button>
          <button
            type="button"
            onClick={simpanFoto}
            disabled={sibuk || !foto.length}
            className="inline-flex h-11 shrink-0 items-center gap-2 rounded-xl bg-[#174C40] px-4 text-sm font-semibold text-white disabled:opacity-50"
          >
            {simpan ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
            Simpan
          </button>
        </div>
      </section>
    </div>
  );
}
