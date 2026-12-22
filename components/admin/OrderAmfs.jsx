"use client";

import { useMemo, useState } from "react";
import { Check, ClipboardCopy, Copy, Loader2, Save, Trash2, X } from "lucide-react";
import { OPSI_SPPK, barisFormAmfs, hapusOrderAmfs, isianOrderAmfs, kurangOrderAmfs, simpanOrderAmfs } from "@/lib/cover-ajk";

/*
 * Data order AMFS per debitur, urut sesuai Form Pendaftaran Asuransi AMFS AJK.
 * Isian bawaan dari PK / RaportMU / NIK / file Cover AJK; yang diubah tersimpan sebagai isian manual.
 */

const kotak =
  "w-full rounded-lg border border-zinc-300 bg-white px-3 text-base text-zinc-900 outline-none focus:border-[#174C40] focus:ring-2 focus:ring-[#174C40]/20 sm:text-sm";

const BIDANG = [
  { k: "nama", l: "1. Nama lengkap debitur" },
  { k: "tempat_lahir", l: "2. Tempat lahir (sesuai KTP)" },
  { k: "tanggal_lahir", l: "3–5. Tanggal lahir", t: "date" },
  { k: "nik", l: "6. NIK / No KTP", num: true },
  { k: "jenis_kelamin", l: "7. Jenis kelamin", opsi: ["Laki-laki", "Perempuan"] },
  { k: "alamat", l: "8. Alamat (sesuai KTP)", area: true },
  { k: "pekerjaan", l: "9. Jenis pekerjaan", saran: ["Petani/Pekebun", "Wiraswasta", "Ibu Rumah Tangga"] },
  { k: "no_aplikasi", l: "10. No aplikasi" },
  { k: "nilai_kredit", l: "11. Nilai kredit (nominal lengkap)", num: true },
  { k: "tanggal_mulai", l: "12–14. Tanggal mulai asuransi", t: "date" },
  { k: "tenor", l: "18. Tenor kredit (bulan)", num: true },
  { k: "kode_unit", l: "19. Kode unit" },
  { k: "nama_unit", l: "20. Nama unit" },
  { k: "suku_bunga", l: "21. Suku bunga per tahun (mis. 12.6)", dec: true },
  { k: "sppk1", l: "22. SPPK 1 (riwayat penyakit kronis)", opsi: OPSI_SPPK },
  { k: "sppk2", l: "23. SPPK 2 (dirawat > 7 hari, 5 tahun terakhir)", opsi: OPSI_SPPK },
  { k: "sppk3", l: "24. SPPK 3 (hasil tes kesehatan tidak normal)", opsi: OPSI_SPPK },
  { k: "prev_policy", l: "25. No polis asuransi lama (tidak wajib)" },
  { k: "jenis_kredit", l: "26. Jenis kredit", opsi: ["KUM", "KUR"] },
  { k: "region", l: "27. Region" },
];

async function salin(teks) {
  try {
    await navigator.clipboard.writeText(teks);
    return true;
  } catch {
    return false;
  }
}

function TombolSalin({ teks, label }) {
  const [ok, setOk] = useState(false);
  return (
    <button
      type="button"
      disabled={!teks}
      onClick={async () => {
        if (await salin(teks)) {
          setOk(true);
          setTimeout(() => setOk(false), 1200);
        }
      }}
      aria-label={`Salin ${label}`}
      className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 disabled:opacity-30"
    >
      {ok ? <Check size={16} className="text-emerald-700" /> : <Copy size={15} />}
    </button>
  );
}

export function statusOrder(b, emailPic) {
  const { isi } = isianOrderAmfs(b, emailPic);
  return kurangOrderAmfs(isi);
}

export default function OrderAmfsModal({ b, emailPic, bisaUbah, onClose, onSaved }) {
  const awal = useMemo(() => isianOrderAmfs(b, emailPic), [b, emailPic]);
  // isian bawaan tanpa isian manual: yang sama dengan bawaan tidak disimpan
  const bawaan = useMemo(() => isianOrderAmfs({ ...b, order_amfs: {} }, emailPic).isi, [b, emailPic]);
  const [f, setF] = useState(() => ({ ...awal.isi }));
  const [tab, setTab] = useState(bisaUbah ? "isi" : "form");
  const [simpan, setSimpan] = useState(false);
  const [galat, setGalat] = useState("");
  const [salinSemua, setSalinSemua] = useState(false);
  const [yakinHapus, setYakinHapus] = useState(false);
  const adaManual = Object.keys(b.order_amfs || {}).length > 0;

  async function hapusData() {
    setSimpan(true);
    setGalat("");
    try {
      await hapusOrderAmfs([b.id]);
      onSaved({ id: b.id, order_amfs: {}, order_amfs_at: null }, "hapus");
    } catch (err) {
      console.error("Hapus order AMFS:", err);
      setGalat("Data gagal dihapus. Coba lagi.");
      setSimpan(false);
    }
  }

  // hanya isian yang beda dari bawaan dianggap manual
  const manual = useMemo(() => {
    const m = {};
    BIDANG.forEach(({ k }) => {
      const v = String(f[k] ?? "").trim();
      if (v && v !== String(bawaan[k] ?? "").trim()) m[k] = v;
    });
    return m;
  }, [f, bawaan]);
  const hasil = useMemo(() => isianOrderAmfs({ ...b, order_amfs: manual }, emailPic), [b, manual, emailPic]);
  const baris = barisFormAmfs(hasil.isi);
  const kurang = kurangOrderAmfs(hasil.isi);
  const set = (k, v) => setF((c) => ({ ...c, [k]: v }));

  async function simpanData() {
    setSimpan(true);
    setGalat("");
    try {
      const data = await simpanOrderAmfs(b.id, manual);
      onSaved(data);
    } catch (err) {
      console.error("Simpan order AMFS:", err);
      setGalat("Data gagal disimpan. Coba lagi.");
      setSimpan(false);
    }
  }

  const teksSemua = baris.map((x) => `${x.no}. ${x.label}: ${x.nilai || "-"}`).join("\n");

  return (
    <div className="fixed inset-0 z-[130] flex items-end justify-center bg-black/40 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label="Data order AMFS">
      <div className="flex max-h-[100dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-xl sm:max-h-[92vh] sm:rounded-2xl">
        <div className="flex items-start gap-3 border-b border-zinc-200 px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-[#174C40]">Data order AMFS AJK</p>
            <h2 className="break-words text-base font-bold text-zinc-900">{b.nama_debitur}</h2>
            <p className={`text-xs font-semibold ${kurang.length ? "text-amber-700" : "text-emerald-700"}`}>
              {kurang.length ? `Belum lengkap: ${kurang.join(", ")}` : "Lengkap, siap diorder"}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Tutup" className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100">
            <X size={20} />
          </button>
        </div>

        <div className="flex border-b border-zinc-200 px-2">
          {[
            ...(bisaUbah ? [["isi", "Lengkapi data"]] : []),
            ["form", "Urutan form (salin)"],
          ].map(([k, l]) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k)}
              className={`flex-1 border-b-2 py-2.5 text-sm font-semibold ${tab === k ? "border-[#174C40] text-[#174C40]" : "border-transparent text-zinc-500"}`}
            >
              {l}
            </button>
          ))}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
          {b.raportBeda ? (
            <p className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-xs leading-snug text-amber-900">
              RaportMU masih mencatat pinjaman lama ({b.raport?.[43]}). Tanggal mulai dan tenor diisi dari PK atau manual.
            </p>
          ) : null}

          {tab === "isi" ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {BIDANG.map((x) => {
                const sumber = hasil.sumber[x.k];
                const label = (
                  <span className="mb-1 flex items-center justify-between gap-2 text-xs font-semibold text-zinc-600">
                    <span>{x.l}</span>
                    {sumber ? (
                      <span className={`shrink-0 rounded px-1.5 text-[10px] font-semibold ${sumber === "Manual" ? "bg-sky-100 text-sky-800" : "bg-zinc-100 text-zinc-600"}`}>{sumber}</span>
                    ) : (
                      x.k !== "prev_policy" && <span className="shrink-0 rounded bg-amber-100 px-1.5 text-[10px] font-semibold text-amber-800">Kosong</span>
                    )}
                  </span>
                );
                return (
                  <label key={x.k} className={`block ${x.area ? "sm:col-span-2" : ""}`}>
                    {label}
                    {x.opsi ? (
                      <select value={f[x.k] || ""} onChange={(e) => set(x.k, e.target.value)} className={`${kotak} h-11`}>
                        <option value="">Pilih...</option>
                        {x.opsi.map((o) => (
                          <option key={o} value={o}>
                            {x.k.startsWith("sppk") ? (o === "N" ? "N (tidak ada)" : "Y (ada)") : o}
                          </option>
                        ))}
                      </select>
                    ) : x.area ? (
                      <textarea value={f[x.k] || ""} onChange={(e) => set(x.k, e.target.value)} rows={2} className={`${kotak} py-2`} />
                    ) : (
                      <input
                        type={x.t || "text"}
                        value={f[x.k] || ""}
                        onChange={(e) => set(x.k, x.num ? e.target.value.replace(/\D/g, "") : x.dec ? e.target.value.replace(",", ".").replace(/[^\d.]/g, "") : e.target.value)}
                        inputMode={x.num ? "numeric" : x.dec ? "decimal" : undefined}
                        className={`${kotak} h-11`}
                      />
                    )}
                    {x.saran && !f[x.k] ? (
                      <span className="mt-1 flex flex-wrap gap-1">
                        {x.saran.map((s) => (
                          <button key={s} type="button" onClick={() => set(x.k, s)} className="min-h-8 rounded-full border border-zinc-300 px-2.5 text-[11px] font-semibold text-zinc-700 hover:bg-zinc-50">
                            {s}
                          </button>
                        ))}
                      </span>
                    ) : null}
                  </label>
                );
              })}
              <div className="rounded-lg bg-zinc-50 px-3 py-2 text-xs text-zinc-600 sm:col-span-2">
                <p>
                  <b>15–17. Berakhir kredit:</b> {hasil.isi.tanggal_akhir || "-"} (tanggal mulai + tenor)
                </p>
                <p className="mt-0.5">
                  <b>28. Email PIC:</b> {hasil.isi.email_pic || "belum diisi"} (diatur di atas daftar Cover AJK, berlaku untuk semua debitur)
                </p>
                <p className="mt-0.5">SPPK: pilih N bila debitur tidak punya kondisi tersebut.</p>
              </div>
            </div>
          ) : (
            <>
              <button
                type="button"
                onClick={async () => {
                  if (await salin(teksSemua)) {
                    setSalinSemua(true);
                    setTimeout(() => setSalinSemua(false), 1500);
                  }
                }}
                className="mb-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-zinc-300 bg-white text-sm font-semibold text-zinc-700 hover:bg-zinc-50"
              >
                {salinSemua ? <Check size={16} className="text-emerald-700" /> : <ClipboardCopy size={16} />}
                {salinSemua ? "Tersalin" : "Salin semua isian"}
              </button>
              <ol className="divide-y divide-zinc-100 rounded-xl border border-zinc-200">
                {baris.map((x) => (
                  <li key={x.no} className="flex items-center gap-2 px-3 py-2">
                    <span className="w-6 shrink-0 text-right text-xs font-bold text-zinc-400">{x.no}</span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] text-zinc-500">{x.label}</p>
                      <p className={`break-words text-sm font-semibold ${x.nilai ? "text-zinc-900" : x.wajib ? "text-amber-700" : "text-zinc-400"}`}>
                        {x.nilai || (x.wajib ? "Belum diisi" : "-")}
                      </p>
                    </div>
                    <TombolSalin teks={x.nilai} label={x.label} />
                  </li>
                ))}
              </ol>
              <p className="mt-2 text-[11px] text-zinc-500">No 29 (Email PIC AMFS) dan 30 (promo) dipilih langsung di form.</p>
            </>
          )}
        </div>

        {bisaUbah ? (
          <div className="flex items-center gap-2 border-t border-zinc-200 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
            {yakinHapus ? (
              <>
                <p className="min-w-0 flex-1 text-xs font-semibold text-red-700">Hapus semua isian manual debitur ini? Isian kembali ke data PK / RaportMU.</p>
                <button type="button" onClick={() => setYakinHapus(false)} disabled={simpan} className="h-11 shrink-0 rounded-lg border border-zinc-300 px-3 text-sm font-semibold text-zinc-700 hover:bg-zinc-50">
                  Batal
                </button>
                <button
                  type="button"
                  onClick={hapusData}
                  disabled={simpan}
                  className="inline-flex h-11 shrink-0 items-center gap-2 rounded-lg bg-red-600 px-4 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                >
                  {simpan ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />}
                  Hapus
                </button>
              </>
            ) : (
              <>
            {adaManual ? (
              <button
                type="button"
                onClick={() => setYakinHapus(true)}
                disabled={simpan}
                aria-label="Hapus data order debitur ini"
                className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-lg border border-red-200 px-3 text-sm font-semibold text-red-700 hover:bg-red-50"
              >
                <Trash2 size={16} />
                <span className="hidden sm:inline">Hapus</span>
              </button>
            ) : null}
            {galat ? <p className="min-w-0 flex-1 text-xs text-red-700">{galat}</p> : <p className="min-w-0 flex-1 text-xs text-zinc-500">Simpan menyimpan isian ke database.</p>}
            <button
              type="button"
              onClick={simpanData}
              disabled={simpan}
              className="inline-flex h-11 shrink-0 items-center gap-2 rounded-lg bg-[#174C40] px-5 text-sm font-semibold text-white hover:bg-[#123d33] disabled:opacity-60"
            >
              {simpan ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
              Simpan
            </button>
              </>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}

/** Excel semua debitur: satu baris per debitur, kolom urut sesuai nomor form. */
export async function unduhExcelOrderAmfs(daftar, emailPic, namaUnit) {
  const XLSX = await import("xlsx");
  const judul = ["Status", ...barisFormAmfs(isianOrderAmfs(daftar[0] || {}, emailPic).isi).map((x) => `${x.no}. ${x.label}`)];
  const data = daftar.map((b) => {
    const { isi } = isianOrderAmfs(b, emailPic);
    const kurang = kurangOrderAmfs(isi);
    return [kurang.length ? `Kurang: ${kurang.join(", ")}` : "Lengkap", ...barisFormAmfs(isi).map((x) => x.nilai)];
  });
  const ws = XLSX.utils.aoa_to_sheet([judul, ...data]);
  ws["!cols"] = judul.map((j, i) => ({ wch: i === 0 ? 28 : i === 9 ? 40 : Math.max(10, Math.min(28, j.length)) }));
  // NIK, rekening, aplikasi sebagai teks
  const range = XLSX.utils.decode_range(ws["!ref"]);
  for (let r = 1; r <= range.e.r; r += 1) {
    for (let c = 1; c <= range.e.c; c += 1) {
      const sel = ws[XLSX.utils.encode_cell({ r, c })];
      if (sel) {
        sel.t = "s";
        sel.v = String(sel.v ?? "");
      }
    }
  }
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Order AMFS");
  const d = new Date();
  const stempel = `${String(d.getDate()).padStart(2, "0")}${String(d.getMonth() + 1).padStart(2, "0")}${d.getFullYear()}`;
  XLSX.writeFile(wb, `Data Order AMFS ${String(namaUnit || "").trim()} ${stempel}.xlsx`.replace(/\s+/g, " "));
}
