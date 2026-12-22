"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, ClipboardList, FileSpreadsheet, Trash2, Loader2, MessageCircle, RefreshCw, Search, ShieldCheck, Upload, X } from "lucide-react";
import { useDaftarUnit, useUnit } from "@/components/UnitContext";
import { supabase } from "@/lib/supabase";
import { JENIS_KREDIT } from "@/app/admin/rumus/amfs/amfsHitung";
import { PLAN_AMFS_AWAL, SIMPAN_EMAIL_PIC, hapusOrderAmfs, bacaFileCoverAjk, muatCoverAjk, olahCoverAjk, simpanCoverAjk } from "@/lib/cover-ajk";
import OrderAmfsModal, { statusOrder, unduhExcelOrderAmfs } from "@/components/admin/OrderAmfs";
import { kirimGambarWa, namaFileSgp, TANPA_GAMBAR } from "@/app/admin/raportmu/components/kirimGambar";

const SIMPAN_PLAN = "josjis_cover_ajk_plan_amfs";
const rupiah = (n) => (n === null || n === undefined ? "-" : `Rp ${Math.round(Number(n)).toLocaleString("id-ID")}`);
const juta = (n) => (n ? `${(Number(n) / 1e6).toLocaleString("id-ID", { maximumFractionDigits: 2 })} jt` : "-");
const BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const tgl = (iso) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
  return m ? `${Number(m[3])} ${BULAN[Number(m[2]) - 1]} ${m[1]}` : "-";
};
// "5_2026" -> "Mei 2026"
const namaBulan = (b) => {
  const m = /^(\d{1,2})_(\d{4})$/.exec(String(b || ""));
  return m ? `${BULAN[Number(m[1]) - 1]} ${m[2]}` : b || "-";
};
const urutBulan = (b) => {
  const m = /^(\d{1,2})_(\d{4})$/.exec(String(b || ""));
  return m ? Number(m[2]) * 100 + Number(m[1]) : 0;
};
const isian =
  "h-11 w-full rounded-lg border border-zinc-300 bg-white px-3 text-base text-zinc-900 outline-none focus:border-[#174C40] focus:ring-2 focus:ring-[#174C40]/20 sm:text-sm";

function Data({ label, isi, sumber, lebar }) {
  return (
    <div className={`min-w-0 ${lebar ? "col-span-2" : ""}`}>
      <dt className="text-[11px] font-medium text-zinc-500">{label}</dt>
      <dd className="break-words text-sm font-semibold tabular-nums text-zinc-900">
        {isi}
        {sumber ? <span className="ml-1 text-[11px] font-normal text-zinc-500">({sumber})</span> : null}
      </dd>
    </div>
  );
}

function KotakPremi({ nama, hasil, dipakai, catatan }) {
  if (!hasil) return null;
  return (
    <div
      className={`min-w-0 rounded-lg px-3 py-2.5 ${
        hasil.valid ? (dipakai ? "bg-emerald-50 ring-1 ring-emerald-200" : "bg-zinc-50") : "bg-zinc-50"
      }`}
    >
      <p className="text-[11px] font-semibold text-zinc-600">{nama}</p>
      {hasil.valid ? (
        <p className="text-base font-bold tabular-nums text-zinc-900">{rupiah(hasil.premi)}</p>
      ) : (
        <p className="text-sm font-semibold text-zinc-500">Tidak memenuhi</p>
      )}
      <p className="mt-0.5 break-words text-[11px] leading-snug text-zinc-500">{hasil.valid ? catatan : hasil.pesan}</p>
    </div>
  );
}

const angkaRp = (n) => (n === null || n === undefined ? "-" : Math.round(Number(n)).toLocaleString("id-ID"));

/** Tabel debitur terpilih, dipotret lalu dikirim ke WhatsApp (sama seperti Tagihan Kol > 1). */
function KirimTabel({ baris, unitNama, plan, onClose }) {
  const tabel = useRef(null);
  const [kirim, setKirim] = useState(false);
  const [galat, setGalat] = useState("");
  const daftarMks = [...new Set(baris.map((b) => b.mks).filter(Boolean))];
  const mks = daftarMks.length === 1 ? daftarMks[0] : daftarMks.length ? `${daftarMks.length} MKS` : "-";
  const total = (f) => baris.reduce((n, b) => n + (Number(f(b)) || 0), 0);

  async function kirimWa() {
    setKirim(true);
    setGalat("");
    try {
      const ok = await kirimGambarWa({
        elemen: tabel.current,
        namaFile: `Cover-AJK-${namaFileSgp(daftarMks.length === 1 ? daftarMks[0] : "ALL")}.png`,
        judul: `Cover AJK - ${mks}`,
        teks: `${unitNama} • ${mks}`,
        pesan: [`*COVER AJK*`, "", `*Unit:* ${unitNama}`, `*MKS:* ${mks}`, `*Jumlah:* ${baris.length} debitur`].join("\n"),
      });
      if (!ok) setGalat(TANPA_GAMBAR);
    } catch (err) {
      if (err?.name !== "AbortError") setGalat(err?.message || "Gambar gagal dibuat atau dikirim.");
    } finally {
      setKirim(false);
    }
  }

  const th = "whitespace-nowrap border border-zinc-300 bg-zinc-100 px-2.5 py-1.5 text-left font-semibold text-zinc-800";
  const td = "whitespace-nowrap border border-zinc-200 px-2.5 py-1.5 text-zinc-800";
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label="Kirim foto tabel">
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-t-2xl bg-white sm:rounded-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-zinc-200 px-4 py-3">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-zinc-900">Kirim foto tabel</h2>
            <p className="text-xs text-zinc-500">{baris.length} debitur · {mks}</p>
          </div>
          <button type="button" onClick={onClose} disabled={kirim} aria-label="Tutup" className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-zinc-600 hover:bg-zinc-100">
            <X size={18} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-auto bg-zinc-50 p-3">
          <div ref={tabel} className="inline-block min-w-full bg-white p-3">
            <div className="mb-2 flex items-end justify-between gap-4 border-b border-zinc-200 pb-2">
              <div>
                <div className="text-sm font-semibold text-zinc-900">Cover AJK · Debitur KUM belum tercover</div>
                <div className="text-xs text-zinc-600">
                  {unitNama} • {mks}
                </div>
              </div>
              <div className="text-xs text-zinc-600">{baris.length} debitur</div>
            </div>
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr>
                  {["No", "Rekening", "Nama", "Booking", "Limit", "Tenor", "Usia", "Premi AII MAGI", `Premi AMFS (${plan.replace("Plan 1 - ", "")})`, "Rek AGF", "Saldo AGF", "MKS"].map((h) => (
                    <th key={h} className={th}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {baris.map((b, i) => (
                  <tr key={b.id}>
                    <td className={`${td} text-center`}>{i + 1}</td>
                    <td className={td}>{b.acctno}</td>
                    <td className={td}>{b.nama_debitur}</td>
                    <td className={td}>{namaBulan(b.bulan)}</td>
                    <td className={`${td} text-right`}>{angkaRp(b.up)}</td>
                    <td className={`${td} text-right`}>{b.tenor ? `${b.tenor} bln` : "-"}</td>
                    <td className={`${td} text-right`}>{b.usia === null ? "-" : `${b.usia} th`}</td>
                    <td className={`${td} text-right`}>{b.magi?.valid ? angkaRp(b.magi.premi) : "Tidak memenuhi"}</td>
                    <td className={`${td} text-right`}>{b.amfs?.valid ? angkaRp(b.amfs.premi) : "Tidak memenuhi"}</td>
                    <td className={td}>{b.rekening_agf || "-"}</td>
                    <td className={`${td} text-right`}>{angkaRp(b.saldo_agf)}</td>
                    <td className={td}>{b.mks || "-"}</td>
                  </tr>
                ))}
                <tr>
                  <td className={`${td} font-semibold`} colSpan={4}>
                    Jumlah
                  </td>
                  <td className={`${td} text-right font-semibold`}>{angkaRp(total((b) => b.up))}</td>
                  <td className={td} colSpan={2} />
                  <td className={`${td} text-right font-semibold`}>{angkaRp(total((b) => (b.magi?.valid ? b.magi.premi : 0)))}</td>
                  <td className={`${td} text-right font-semibold`}>{angkaRp(total((b) => (b.amfs?.valid ? b.amfs.premi : 0)))}</td>
                  <td className={td} colSpan={3} />
                </tr>
              </tbody>
            </table>
          </div>
        </div>
        <div className="space-y-2 border-t border-zinc-200 p-3">
          {galat ? (
            <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              {galat}
            </p>
          ) : null}
          <button
            type="button"
            onClick={kirimWa}
            disabled={kirim}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-[#174C40] text-sm font-semibold text-white hover:bg-[#123d33] disabled:opacity-60"
          >
            {kirim ? <Loader2 size={16} className="animate-spin" /> : <MessageCircle size={16} />}
            {kirim ? "Membuat gambar..." : "Kirim ke WhatsApp"}
          </button>
        </div>
      </div>
    </div>
  );
}

function Kartu({ b, plan, dipilih, onPilih, onTandai, menandai, kurangOrder, onOrder }) {
  const lengkap = !b.kurang.length;
  const warna = b.ditandai ? "border-emerald-400 bg-emerald-50" : "border-zinc-200 bg-white";
  return (
    <article className={`flex min-w-0 flex-col rounded-xl border p-4 ${warna} ${dipilih ? "ring-2 ring-emerald-600" : ""}`}>
      <div className="flex items-start justify-between gap-2">
        <label className="-m-2 flex size-11 shrink-0 cursor-pointer items-center justify-center">
          <input
            type="checkbox"
            checked={dipilih}
            onChange={onPilih}
            aria-label={`Pilih ${b.nama_debitur || b.acctno} untuk dikirim`}
            className="size-5 accent-emerald-700"
          />
        </label>
        <div className="min-w-0 flex-1">
          <h3 className="break-words text-sm font-bold text-zinc-900">{b.nama_debitur || "-"}</h3>
          <p className="mt-0.5 break-all font-mono text-xs text-zinc-600">{b.acctno}</p>
        </div>
        <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
          {b.status_ajk || "Tidak Cover AJK"}
        </span>
      </div>

      <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] font-medium">
        <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-zinc-700">Booking {namaBulan(b.bulan)}</span>
        {b.kol ? <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-zinc-700">Kol {b.kol}</span> : null}
        <span className={`rounded-full px-2 py-0.5 ${b.pk ? "bg-sky-100 text-sky-800" : "bg-zinc-100 text-zinc-600"}`}>
          {b.pk ? "Ada di PK" : "Tidak ada di PK"}
        </span>
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2">
        <Data label="Limit (UP)" isi={rupiah(b.up)} />
        <Data label="Baki debet" isi={rupiah(b.bade)} />
        <Data label="Tanggal lahir" isi={tgl(b.tanggalLahir)} sumber={b.sumberLahir} />
        <Data label="Usia masuk" isi={b.usia === null ? "-" : `${b.usia} tahun`} />
        <Data label="Mulai kredit" isi={tgl(b.tanggalMulai)} sumber={b.sumberMulai} />
        <Data label="Tenor" isi={b.tenor ? `${b.tenor} bulan` : "-"} sumber={b.sumberTenor} />
        <Data label="Rekening AGF" isi={b.rekening_agf || "-"} />
        <Data label={`Saldo AGF${b.label_posisi_saldo ? ` ${b.label_posisi_saldo}` : ""}`} isi={rupiah(b.saldo_agf)} />
        <Data label="NIK" isi={b.nik || "-"} />
        <Data label="MKS" isi={b.mks || "-"} />
        {b.pk?.nomor_pk ? <Data label="Nomor PK" isi={b.pk.nomor_pk} lebar /> : null}
      </dl>
      {b.raportBeda && !b.pk ? (
        <p className="mt-2 flex gap-1.5 rounded-lg bg-amber-50 px-2.5 py-2 text-xs leading-snug text-amber-900">
          <AlertTriangle size={14} className="mt-0.5 shrink-0" />
          RaportMU masih pinjaman lama ({b.raport?.[43]}). Isi tanggal mulai dan tenor di Data order AMFS.
        </p>
      ) : null}

      <div className="mt-3 border-t border-zinc-100 pt-3">
        <p className="mb-2 text-xs font-semibold text-zinc-700">Premi kalkulator</p>
        {lengkap ? (
          <>
            <div className={`grid gap-2 ${b.hanyaMagi ? "grid-cols-1" : "grid-cols-2"}`}>
              <KotakPremi
                nama="AII MAGI"
                hasil={b.magi}
                dipakai={b.hanyaMagi}
                catatan={b.magi?.tarif ? `Tarif ${(b.magi.tarif * 100).toLocaleString("id-ID", { maximumFractionDigits: 3 })}%` : ""}
              />
              {b.hanyaMagi ? null : (
                <KotakPremi
                  nama="AMFS"
                  hasil={b.amfs}
                  catatan={`${plan.replace("Plan 1 - ", "")} · rate ${Number(b.amfs?.rate || 0).toLocaleString("id-ID")}‰`}
                />
              )}
            </div>
            {b.hanyaMagi ? (
              <p className="mt-2 flex gap-1.5 text-xs leading-snug text-amber-800">
                <AlertTriangle size={14} className="mt-0.5 shrink-0" />
                AMFS tidak memenuhi ({b.amfs?.pesan}), jadi memakai AII MAGI saja.
              </p>
            ) : null}
          </>
        ) : (
          <p className="text-xs text-red-700">Belum bisa dihitung: {b.kurang.join(", ")} tidak ditemukan.</p>
        )}
      </div>

      <button
        type="button"
        onClick={onOrder}
        className={`mt-3 flex min-h-11 w-full items-center gap-2 rounded-lg border px-3 text-left text-sm font-semibold ${
          kurangOrder.length ? "border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100" : "border-sky-300 bg-sky-50 text-sky-900 hover:bg-sky-100"
        }`}
      >
        <ClipboardList size={17} className="shrink-0" />
        <span className="flex-1">Data order AMFS</span>
        <span className="shrink-0 text-xs font-bold">{kurangOrder.length ? `Kurang ${kurangOrder.length}` : "Lengkap"}</span>
      </button>

      <label
        className={`mt-2 flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border px-3 text-sm font-semibold ${
          b.ditandai ? "border-emerald-500 bg-emerald-600 text-white" : "border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50"
        }`}
      >
        <input
          type="checkbox"
          checked={Boolean(b.ditandai)}
          disabled={menandai}
          onChange={onTandai}
          className="size-5 accent-emerald-800"
          aria-label={`Tandai ${b.nama_debitur || b.acctno}`}
        />
        <span className="flex-1">{b.ditandai ? "Sudah ditandai" : "Tandai"}</span>
        {menandai ? <Loader2 size={16} className="animate-spin" /> : b.ditandai ? <CheckCircle2 size={18} /> : null}
      </label>
    </article>
  );
}

/** peran ADMIN: unggah dan lihat semua unit. PENGAWAS: lihat dan kirim untuk unitnya saja. */
export default function CoverAjk({ peran = "ADMIN" }) {
  const bisaUnggah = peran === "ADMIN";
  const { activeUnit } = useUnit();
  const units = useDaftarUnit();
  const input = useRef(null);
  const [sumber, setSumber] = useState(null); // { baris, pk, raport }
  const [memuat, setMemuat] = useState(true);
  const [proses, setProses] = useState(false);
  const [pesan, setPesan] = useState(null);
  const [cari, setCari] = useState("");
  const [bulan, setBulan] = useState("");
  const [saring, setSaring] = useState("");
  const [plan, setPlan] = useState(PLAN_AMFS_AWAL);
  const [mksPilih, setMksPilih] = useState("");
  const [dipilih, setDipilih] = useState(() => new Set());
  const [bukaKirim, setBukaKirim] = useState(false);
  const [menandai, setMenandai] = useState(() => new Set());
  const [emailPic, setEmailPic] = useState("");
  const [orderId, setOrderId] = useState(null);

  useEffect(() => {
    try {
      setEmailPic(localStorage.getItem(SIMPAN_EMAIL_PIC) || "");
    } catch {}
  }, []);
  const ubahEmailPic = (v) => {
    setEmailPic(v);
    try {
      localStorage.setItem(SIMPAN_EMAIL_PIC, v);
    } catch {}
  };

  useEffect(() => {
    try {
      const p = localStorage.getItem(SIMPAN_PLAN);
      if (p && JENIS_KREDIT.includes(p)) setPlan(p);
    } catch {}
  }, []);
  const ubahPlan = (p) => {
    setPlan(p);
    try {
      localStorage.setItem(SIMPAN_PLAN, p);
    } catch {}
  };

  // id unit belum ada di daftar awal: cari dari kodenya
  const [unitIdCari, setUnitIdCari] = useState(null);
  useEffect(() => {
    if (activeUnit?.id || !activeUnit?.value) return;
    let batal = false;
    supabase
      .from("unit")
      .select("id")
      .eq("kode_unit", activeUnit.value)
      .maybeSingle()
      .then(({ data }) => !batal && setUnitIdCari(data?.id || null));
    return () => {
      batal = true;
    };
  }, [activeUnit?.id, activeUnit?.value]);
  const unitId = activeUnit?.id || unitIdCari;
  const muat = useCallback(async () => {
    if (!unitId) return;
    setMemuat(true);
    try {
      setSumber(await muatCoverAjk([unitId]));
    } catch (err) {
      console.error("Cover AJK:", err);
      setPesan({ teks: "Data gagal dimuat. Periksa koneksi, lalu muat ulang.", galat: true });
    } finally {
      setMemuat(false);
    }
  }, [unitId]);
  useEffect(() => {
    muat();
  }, [muat]);

  async function impor(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setProses(true);
    setPesan(null);
    try {
      const hasil = await bacaFileCoverAjk(file, units);
      if (!hasil.baris.length) throw new Error("Tidak ada debitur untuk unit di Master Unit pada file ini.");
      await simpanCoverAjk(hasil.baris);
      const rincian = units
        .filter((u) => hasil.jumlahPerUnit[u.id])
        .map((u) => `${u.shortName || u.name} ${hasil.jumlahPerUnit[u.id]}`)
        .join(", ");
      setPesan({ teks: `${hasil.baris.length} debitur tersimpan (${rincian}). Data unit lain di file tidak diambil.` });
      await muat();
    } catch (err) {
      console.error("Impor Cover AJK:", err);
      setPesan({ teks: err.message || "File gagal dibaca.", galat: true });
    } finally {
      setProses(false);
    }
  }

  const semua = useMemo(() => (sumber ? olahCoverAjk(sumber, plan) : []), [sumber, plan]);

  // centang "Tandai": tersimpan di database, kartu berubah hijau
  async function tandai(b) {
    const nilai = !b.ditandai;
    const ganti = (v) =>
      setSumber((cur) => (cur ? { ...cur, baris: cur.baris.map((r) => (r.id === b.id ? { ...r, ditandai: v } : r)) } : cur));
    ganti(nilai);
    setMenandai((cur) => new Set(cur).add(b.id));
    const { error } = await supabase.rpc("tandai_cover_ajk", { p_id: b.id, p_tandai: nilai });
    setMenandai((cur) => {
      const baru = new Set(cur);
      baru.delete(b.id);
      return baru;
    });
    if (error) {
      ganti(!nilai);
      setPesan({ teks: `Tanda ${b.nama_debitur} gagal disimpan. Coba lagi.`, galat: true });
    }
  }
  const kurangOrderPer = useMemo(() => new Map(semua.map((b) => [b.id, statusOrder(b, emailPic)])), [semua, emailPic]);
  const orderBuka = orderId ? semua.find((b) => b.id === orderId) : null;
  function orderTersimpan(data, jenis) {
    setSumber((cur) => (cur ? { ...cur, baris: cur.baris.map((r) => (r.id === data.id ? { ...r, ...data } : r)) } : cur));
    setOrderId(null);
    setPesan({ teks: jenis === "hapus" ? "Data order AMFS debitur ini dihapus." : "Data order AMFS tersimpan." });
  }
  const [yakinHapusSemua, setYakinHapusSemua] = useState(false);
  const [menghapus, setMenghapus] = useState(false);
  async function hapusSemuaOrder(daftar) {
    setMenghapus(true);
    try {
      const ids = daftar.map((b) => b.id);
      const n = await hapusOrderAmfs(ids);
      const set = new Set(ids);
      setSumber((cur) => (cur ? { ...cur, baris: cur.baris.map((r) => (set.has(r.id) ? { ...r, order_amfs: {}, order_amfs_at: null } : r)) } : cur));
      setPesan({ teks: `Data order AMFS ${n} debitur dihapus. Isian kembali ke data PK / RaportMU.` });
    } catch (err) {
      console.error("Hapus semua order AMFS:", err);
      setPesan({ teks: "Data order AMFS gagal dihapus. Coba lagi.", galat: true });
    } finally {
      setMenghapus(false);
      setYakinHapusSemua(false);
    }
  }

  const daftarMks = useMemo(
    () => [...new Set(semua.map((b) => b.mks).filter(Boolean))].sort((a, b) => a.localeCompare(b, "id")),
    [semua],
  );
  const daftarBulan = useMemo(
    () => [...new Set(semua.map((b) => b.bulan).filter(Boolean))].sort((a, b) => urutBulan(b) - urutBulan(a)),
    [semua],
  );
  const tampil = useMemo(() => {
    const q = cari.trim().toLowerCase();
    return semua
      .filter((b) => !bulan || b.bulan === bulan)
      .filter((b) => !mksPilih || b.mks === mksPilih)
      .filter((b) =>
        !saring
          ? true
          : saring === "PK"
            ? Boolean(b.pk)
            : saring === "NON_PK"
              ? !b.pk
              : saring === "TANDAI"
                ? Boolean(b.ditandai)
                : saring === "BELUM_TANDAI"
                  ? !b.ditandai
                  : saring === "MAGI"
                ? b.hanyaMagi
                : saring === "KURANG"
                  ? b.kurang.length > 0
                  : saring === "ORDER_LENGKAP"
                    ? !kurangOrderPer.get(b.id)?.length
                    : saring === "ORDER_KURANG"
                      ? kurangOrderPer.get(b.id)?.length > 0
                      : true,
      )
      .filter((b) => !q || [b.nama_debitur, b.acctno, b.nik, b.mks, b.rekening_agf].some((v) => String(v || "").toLowerCase().includes(q)))
      .sort((a, b) => urutBulan(b.bulan) - urutBulan(a.bulan) || String(a.nama_debitur).localeCompare(String(b.nama_debitur), "id"));
  }, [semua, cari, bulan, saring, mksPilih, kurangOrderPer]);

  // ganti unit / muat ulang: pilihan lama dibuang
  useEffect(() => setDipilih(new Set()), [sumber]);
  const terpilih = useMemo(() => semua.filter((b) => dipilih.has(b.id)), [semua, dipilih]);
  const semuaTampilDipilih = tampil.length > 0 && tampil.every((b) => dipilih.has(b.id));
  const ubahPilih = (id) =>
    setDipilih((cur) => {
      const baru = new Set(cur);
      if (baru.has(id)) baru.delete(id);
      else baru.add(id);
      return baru;
    });
  const pilihSemuaTampil = () =>
    setDipilih((cur) => {
      const baru = new Set(cur);
      tampil.forEach((b) => (semuaTampilDipilih ? baru.delete(b.id) : baru.add(b.id)));
      return baru;
    });

  const ringkas = useMemo(() => {
    const jumlah = (arr, f) => arr.reduce((n, b) => n + (Number(f(b)) || 0), 0);
    return {
      noa: tampil.length,
      limit: jumlah(tampil, (b) => b.up),
      magi: jumlah(tampil, (b) => (b.magi?.valid ? b.magi.premi : 0)),
      amfs: jumlah(tampil, (b) => (b.amfs?.valid ? b.amfs.premi : 0)),
      pk: tampil.filter((b) => b.pk).length,
      tandai: tampil.filter((b) => b.ditandai).length,
      hanyaMagi: tampil.filter((b) => b.hanyaMagi).length,
    };
  }, [tampil]);

  const posisi = semua.reduce((m, b) => (b.posisi && b.posisi > m ? b.posisi : m), "");

  return (
    <div className="mx-auto w-full max-w-6xl space-y-4">
      <input ref={input} type="file" accept=".xlsx,.xls,.xlsb" className="hidden" onChange={impor} aria-label="File Cover AJK" />

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className={`min-w-0 flex-1 ${bisaUnggah ? "basis-60" : ""}`}>
          <h1 className="flex items-center gap-2 text-lg font-bold tracking-tight text-zinc-900 sm:text-xl">
            <ShieldCheck size={20} className="text-[#174C40]" /> Cover AJK
          </h1>
          <p className="mt-0.5 text-sm text-zinc-600">
            Debitur KUM belum tercover AJK · {activeUnit?.name}
            {semua.length ? ` · ${semua.length} debitur, file ${semua[0].nama_file || "-"}` : ""}
          </p>
        </div>
        <div className={`flex gap-2 ${bisaUnggah ? "w-full sm:w-auto" : "shrink-0"}`}>
          {bisaUnggah ? (
          <button
            type="button"
            onClick={() => input.current?.click()}
            disabled={proses}
            className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-[#174C40] px-4 text-sm font-semibold text-white hover:bg-[#123d33] disabled:opacity-60 sm:flex-none"
          >
            {proses ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />}
            {proses ? "Membaca file..." : "Unggah Excel"}
          </button>
          ) : null}
          <button
            type="button"
            onClick={muat}
            disabled={memuat}
            aria-label="Muat ulang"
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg border border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50 disabled:opacity-60"
          >
            <RefreshCw size={16} className={memuat ? "animate-spin" : ""} />
          </button>
        </div>
      </div>

      {pesan ? (
        <p
          role={pesan.galat ? "alert" : "status"}
          className={`rounded-xl border px-4 py-3 text-sm ${
            pesan.galat ? "border-red-200 bg-red-50 text-red-800" : "border-emerald-200 bg-emerald-50 text-emerald-800"
          }`}
        >
          {pesan.teks}
        </p>
      ) : null}

      {memuat && !sumber ? (
        <div className="flex min-h-48 items-center justify-center gap-2 rounded-xl border border-zinc-200 bg-white text-sm text-zinc-500">
          <Loader2 size={18} className="animate-spin" /> Memuat data...
        </div>
      ) : !semua.length ? (
        <div className="rounded-xl border border-dashed border-zinc-300 bg-white px-4 py-12 text-center">
          <ShieldCheck className="mx-auto h-8 w-8 text-zinc-300" />
          <p className="mt-3 text-sm font-semibold text-zinc-800">Belum ada data Cover AJK untuk unit ini</p>
          <p className="mt-1 text-xs text-zinc-500">
            {bisaUnggah
              ? "Unggah file Excel dari Region (Book KUM ... AJK). Hanya debitur unit di Master Unit yang diambil."
              : "Data muncul setelah Admin mengunggah file dari Region."}
          </p>
        </div>
      ) : (
        <>
          <section className="grid grid-cols-2 gap-2 lg:grid-cols-4" aria-label="Ringkasan">
            <div className="min-w-0 rounded-xl border border-zinc-200 bg-white px-3.5 py-3">
              <p className="text-xs text-zinc-500">Debitur</p>
              <p className="text-lg font-bold tabular-nums text-zinc-900">{ringkas.noa} NoA</p>
              <p className="text-xs text-zinc-500">Limit {juta(ringkas.limit)}</p>
              <p className="text-xs font-semibold text-emerald-700">{ringkas.tandai} sudah ditandai</p>
            </div>
            <div className="min-w-0 rounded-xl border border-zinc-200 bg-white px-3.5 py-3">
              <p className="text-xs text-zinc-500">Ditemukan di PK</p>
              <p className="text-lg font-bold tabular-nums text-zinc-900">{ringkas.pk} NoA</p>
              <p className="text-xs text-zinc-500">Sisanya dari RaportMU dan NIK</p>
            </div>
            <div className="min-w-0 rounded-xl border border-zinc-200 bg-white px-3.5 py-3">
              <p className="text-xs text-zinc-500">Total premi AII MAGI</p>
              <p className="break-words text-base font-bold tabular-nums text-zinc-900 sm:text-lg">{rupiah(ringkas.magi)}</p>
            </div>
            <div className="min-w-0 rounded-xl border border-zinc-200 bg-white px-3.5 py-3">
              <p className="text-xs text-zinc-500">Total premi AMFS</p>
              <p className="break-words text-base font-bold tabular-nums text-zinc-900 sm:text-lg">{rupiah(ringkas.amfs)}</p>
              <p className="text-xs text-zinc-500">{ringkas.hanyaMagi} NoA hanya bisa AII MAGI</p>
            </div>
          </section>

          <section className="grid grid-cols-1 gap-2 rounded-xl border border-zinc-200 bg-white p-3 sm:grid-cols-2 lg:grid-cols-5">
            <label className="relative block sm:col-span-2 lg:col-span-1">
              <span className="sr-only">Cari debitur</span>
              <Search size={16} className="pointer-events-none absolute left-3 top-3.5 text-zinc-400" />
              <input value={cari} onChange={(e) => setCari(e.target.value)} placeholder="Cari nama, rekening, NIK, MKS" className={`${isian} pl-9`} />
            </label>
            <select value={bulan} onChange={(e) => setBulan(e.target.value)} className={isian} aria-label="Bulan booking">
              <option value="">Semua bulan booking</option>
              {daftarBulan.map((b) => (
                <option key={b} value={b}>
                  {namaBulan(b)}
                </option>
              ))}
            </select>
            <select value={mksPilih} onChange={(e) => setMksPilih(e.target.value)} className={isian} aria-label="MKS">
              <option value="">Semua MKS</option>
              {daftarMks.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
            <select value={saring} onChange={(e) => setSaring(e.target.value)} className={isian} aria-label="Saring">
              <option value="">Semua debitur</option>
              <option value="TANDAI">Sudah ditandai</option>
              <option value="BELUM_TANDAI">Belum ditandai</option>
              <option value="PK">Ada di PK</option>
              <option value="NON_PK">Tidak ada di PK</option>
              <option value="MAGI">Hanya AII MAGI</option>
              <option value="KURANG">Belum bisa dihitung</option>
              <option value="ORDER_LENGKAP">Data order AMFS lengkap</option>
              <option value="ORDER_KURANG">Data order AMFS kurang</option>
            </select>
            <select value={plan} onChange={(e) => ubahPlan(e.target.value)} className={isian} aria-label="Jenis kredit kalkulator AMFS">
              {JENIS_KREDIT.map((j) => (
                <option key={j} value={j}>
                  AMFS {j.replace("Plan 1 - ", "")}
                </option>
              ))}
            </select>
          </section>

          <section className="grid gap-2 rounded-xl border border-sky-200 bg-sky-50/60 p-3 sm:grid-cols-[1fr_auto] sm:items-end">
            <label className="block min-w-0">
              <span className="mb-1 block text-xs font-semibold text-sky-900">Email PIC aktif untuk order AMFS (no 28, semua debitur)</span>
              <input
                type="email"
                value={emailPic}
                onChange={(e) => ubahEmailPic(e.target.value.trim())}
                placeholder="nama@bankmandiri.co.id;nama@gmail.com"
                className={isian}
              />
            </label>
            <button
              type="button"
              onClick={() => unduhExcelOrderAmfs(tampil, emailPic, activeUnit?.name)}
              disabled={!tampil.length}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-sky-300 bg-white px-4 text-sm font-semibold text-sky-900 hover:bg-sky-50 disabled:opacity-50"
            >
              <FileSpreadsheet size={16} /> Unduh data order ({tampil.length})
            </button>
            {bisaUnggah && tampil.some((b) => Object.keys(b.order_amfs || {}).length) ? (
              yakinHapusSemua ? (
                <div className="flex flex-wrap items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-2 sm:col-span-2">
                  <p className="min-w-0 basis-full text-xs font-semibold text-red-800 sm:flex-1 sm:basis-auto">
                    Hapus isian manual order AMFS {tampil.filter((b) => Object.keys(b.order_amfs || {}).length).length} debitur yang tampil? Data Cover AJK-nya tetap ada.
                  </p>
                  <button type="button" onClick={() => setYakinHapusSemua(false)} disabled={menghapus} className="h-11 flex-1 rounded-lg border border-zinc-300 bg-white px-3 text-sm font-semibold text-zinc-700 sm:flex-none">
                    Batal
                  </button>
                  <button
                    type="button"
                    onClick={() => hapusSemuaOrder(tampil.filter((b) => Object.keys(b.order_amfs || {}).length))}
                    disabled={menghapus}
                    className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-red-600 px-4 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60 sm:flex-none"
                  >
                    {menghapus ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />} Hapus semua
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setYakinHapusSemua(true)}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-red-200 bg-white px-4 text-sm font-semibold text-red-700 hover:bg-red-50 sm:col-span-2 sm:justify-self-end"
                >
                  <Trash2 size={16} /> Hapus semua data order
                </button>
              )
            ) : null}
            <p className="text-[11px] text-sky-900/80 sm:col-span-2">
              {tampil.filter((b) => !kurangOrderPer.get(b.id)?.length).length} dari {tampil.length} debitur datanya sudah lengkap untuk form AMFS.
              Tempat lahir dan SPPK 1–3 belum ada di data mana pun, jadi diisi lewat tombol Data order AMFS di tiap kartu.
            </p>
          </section>

          <p className="text-xs text-zinc-600">
            {tampil.length} debitur ditampilkan{posisi ? ` · data posisi ${tgl(posisi)}` : ""}. Usia dan tenor dari PK atau isian manual; bila tidak
            ada, dari RaportMU (hanya bila nomor aplikasinya sama) dan tanggal lahir dari NIK. Premi AMFS sebelum diskon usia.
          </p>

          {tampil.length ? (
            <>
              <label className="flex min-h-11 items-center gap-3 rounded-xl border border-zinc-200 bg-white px-4 text-sm font-semibold text-zinc-700">
                <input type="checkbox" checked={semuaTampilDipilih} onChange={pilihSemuaTampil} className="size-5 accent-emerald-700" />
                Pilih semua yang tampil untuk dikirim ({tampil.length})
              </label>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
                {tampil.map((b) => (
                  <Kartu
                    key={b.id}
                    b={b}
                    plan={plan}
                    dipilih={dipilih.has(b.id)}
                    onPilih={() => ubahPilih(b.id)}
                    onTandai={() => tandai(b)}
                    menandai={menandai.has(b.id)}
                    kurangOrder={kurangOrderPer.get(b.id) || []}
                    onOrder={() => setOrderId(b.id)}
                  />
                ))}
              </div>
            </>
          ) : (
            <p className="rounded-xl border border-dashed border-zinc-300 bg-white px-4 py-10 text-center text-sm text-zinc-600">
              Tidak ada debitur yang cocok dengan pencarian ini.
            </p>
          )}
        </>
      )}

      {dipilih.size ? (
        <div className="sticky bottom-3 z-40 flex items-center gap-2 rounded-xl border border-emerald-800 bg-emerald-900 p-2 pl-4 text-white shadow-lg">
          <p className="min-w-0 flex-1 text-sm font-semibold">{terpilih.length} dipilih</p>
          <button
            type="button"
            onClick={() => setDipilih(new Set())}
            aria-label="Hapus pilihan"
            className="h-11 shrink-0 rounded-lg px-2.5 text-sm font-semibold text-emerald-50 hover:bg-emerald-800"
          >
            <X size={18} className="sm:hidden" aria-hidden="true" />
            <span className="sr-only sm:not-sr-only">Hapus pilihan</span>
          </button>
          <button
            type="button"
            onClick={() => setBukaKirim(true)}
            className="inline-flex h-11 shrink-0 items-center gap-2 rounded-lg bg-white px-4 text-sm font-bold text-emerald-900 hover:bg-emerald-50"
          >
            <MessageCircle size={16} /> Kirim foto tabel
          </button>
        </div>
      ) : null}

      {orderBuka ? (
        <OrderAmfsModal b={orderBuka} emailPic={emailPic} bisaUbah={bisaUnggah} onClose={() => setOrderId(null)} onSaved={orderTersimpan} />
      ) : null}

      {bukaKirim && terpilih.length ? (
        <KirimTabel
          baris={terpilih.slice().sort((a, b) => String(a.mks).localeCompare(String(b.mks), "id") || String(a.nama_debitur).localeCompare(String(b.nama_debitur), "id"))}
          unitNama={activeUnit?.name || ""}
          plan={plan}
          onClose={() => setBukaKirim(false)}
        />
      ) : null}
    </div>
  );
}
