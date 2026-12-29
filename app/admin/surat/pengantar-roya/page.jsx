"use client";

import {
  memo,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Eye,
  FileText,
  ListChecks,
  Loader2,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useUnit } from "@/components/UnitContext";
import { supabase } from "@/lib/supabase";
import { LapisKembali } from "@/lib/kembali";
import PickerAgunanLunas from "./PickerAgunanLunas";
import { konfirmasiHapus } from "@/lib/konfirmasi";

/* ============================================================
 * PENGANTAR ROYA
 * Template: surat permohonan roya Hak Tanggungan ke Kantor Pertanahan.
 * Data bisa diisi manual atau diambil dari Pending Notaris.
 * ============================================================ */

const NOMOR_PREFIX = "CSB.R02.JBI.JKK/";
const PAPER_PX = 794; // lebar A4 pada 96 dpi
const PAGE_PX = 1122.5; // tinggi A4 pada 96 dpi
const PAD_PX = 48; // margin atas/bawah 0,5 inci seperti template Word
const PICKER_PAGE = 10;

const JENIS_SERTIFIKAT = ["SHM", "SHM NIB"];
const PERINGKAT = ["I", "II", "III", "IV", "V", "VI"];

const uid = () =>
  typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID()
    : String(Math.random()).slice(2);

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const cx = (...c) => c.filter(Boolean).join(" ");

function titleCase(value) {
  return String(value ?? "")
    .toLocaleLowerCase("id-ID")
    .replace(
      /(^|[\s'-])(\p{L})/gu,
      (_, sep, letter) => sep + letter.toLocaleUpperCase("id-ID"),
    );
}

const digits = (v) => String(v ?? "").replace(/\D/g, "");

function formatLuas(value) {
  const d = digits(value);
  return d ? new Intl.NumberFormat("id-ID").format(Number(d)) : "";
}

/* 2026-11-10 -> 10 November 2026 */
function tanggalPanjang(value) {
  if (!value) return "";
  const [y, m, d] = value.split("-").map(Number);
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(y, m - 1, d));
}

/* 2026-04-20 -> 20/04/2026 */
function tanggalPendek(value) {
  if (!value) return "";
  const [y, m, d] = value.split("-");
  return `${d}/${m}/${y}`;
}

const buatAgunan = () => ({
  id: uid(),
  jenisSertifikat: "SHM",
  nomorSertifikat: "",
  namaPemilik: "",
  luas: "",
  desa: "",
  kecamatan: "",
  kabupaten: "",
  provinsi: "Jambi",
  tanggalTerbit: "",
  peringkat: "I",
  nomorHakTanggungan: "",
  tanggalApht: "",
});

function teksLokasi(item) {
  return [
    item.desa && `Desa ${item.desa}`,
    item.kecamatan && `Kec. ${item.kecamatan}`,
    item.kabupaten && `Kab. ${item.kabupaten}`,
    item.provinsi && `Prov. ${item.provinsi}`,
  ]
    .filter(Boolean)
    .join(", ");
}

/* Nama pada perihal mengikuti nama pada sertifikat (agunan). */
function namaPerihal(agunan) {
  const nama = [
    ...new Set(agunan.map((a) => a.namaPemilik.trim()).filter(Boolean)),
  ];
  if (!nama.length) return "................";
  if (nama.length === 1) return nama[0];
  return `${nama.slice(0, -1).join(", ")} dan ${nama.at(-1)}`;
}

/* ============================================================
 * DOKUMEN SURAT (satu alur, dipotong per halaman oleh hitungPotongan)
 * ============================================================ */
function RoyaDocument({ form, nomor }) {
  const rows = form.agunan;

  return (
    <article className="roya-doc">
      <div className="roya-logo">
        <img src="/images/mandiri-logo.png" alt="Logo Bank Mandiri" />
      </div>
      <div className="roya-alamat">
        <p>PT. Bank Mandiri (Persero) Tbk</p>
        <p>Jl. Batang Hari Kuamang Kuning I SP.A</p>
        <p>Desa Purwosari – Pelepat Ilir</p>
        <p>Telp. (0747) 7326157</p>
        <p>Fax. (0747) 7326156</p>
        <p>Kab Bungo</p>
      </div>

      <table className="roya-blok roya-kop">
        <tbody>
          <tr>
            <td>Nomor</td>
            <td>:</td>
            <td>{nomor}</td>
          </tr>
          <tr>
            <td>Tanggal</td>
            <td>:</td>
            <td>{tanggalPanjang(form.tanggal)}</td>
          </tr>
          <tr>
            <td>Lampiran</td>
            <td>:</td>
            <td>-</td>
          </tr>
        </tbody>
      </table>

      <div className="roya-blok roya-kepada">
        <p>Kepada Yth,</p>
        <p>Kepala Kantor Pertanahan</p>
        <p>Kabupaten {form.kabupatenTujuan || "................"}</p>
      </div>

      <table className="roya-blok roya-perihal">
        <tbody>
          <tr>
            <td>Perihal</td>
            <td>:</td>
            <td>
              Permohonan Roya Sertifikat atas nama {namaPerihal(rows)}
            </td>
          </tr>
        </tbody>
      </table>

      <p className="roya-blok roya-isi roya-pembuka">
        Dengan ini kami beritahukan bahwa hak atas tanah beserta segala sesuatu
        yang berada di atasnya sebagaimana tersebut pada Tabel di bawah ini :
      </p>

      <table className="roya-tabel">
        <colgroup>
          <col style={{ width: "4.5%" }} />
          <col style={{ width: "5.9%" }} />
          <col style={{ width: "7%" }} />
          <col style={{ width: "10.7%" }} />
          <col style={{ width: "15.8%" }} />
          <col style={{ width: "8.7%" }} />
          <col style={{ width: "11.3%" }} />
          <col style={{ width: "5.3%" }} />
          <col style={{ width: "7%" }} />
          <col style={{ width: "13.3%" }} />
          <col style={{ width: "10.5%" }} />
        </colgroup>
        <thead>
          <tr>
            <th rowSpan={2}>No</th>
            <th colSpan={6}>Agunan</th>
            <th colSpan={2}>Tanggal</th>
            <th colSpan={3}>Pengikatan</th>
          </tr>
          <tr>
            <th>Jenis</th>
            <th>
              Luas/
              <br />
              Unit
            </th>
            <th>
              Lokasi
              <br />
              Tanah
            </th>
            <th>
              Bukti Kepemilikan
              <br />
              Hak Atas Tanah
            </th>
            <th>
              Atas
              <br />
              Nama
            </th>
            <th>Terbit</th>
            <th>
              Jth
              <br />
              Tmp
            </th>
            <th>Jenis</th>
            <th>Dokumen</th>
            <th>Tgl</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((item, i) => (
            <tr key={item.id}>
              <td className="roya-c">{i + 1}</td>
              <td>{item.jenisSertifikat}</td>
              <td>{item.luas ? `${formatLuas(item.luas)} M2` : ""}</td>
              <td>{teksLokasi(item)}</td>
              <td>
                {item.jenisSertifikat} No.{" "}
                {item.nomorSertifikat || "........"}
              </td>
              <td>{item.namaPemilik}</td>
              <td>{tanggalPendek(item.tanggalTerbit)}</td>
              <td className="roya-c">-</td>
              <td>APHT</td>
              <td>
                - Hak Tanggungan {item.peringkat} No{" "}
                {item.nomorHakTanggungan || "........"}
              </td>
              <td>{tanggalPendek(item.tanggalApht)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <p className="roya-blok roya-isi roya-isi-1">
        Kredit telah lunas dan tidak lagi menjadi agunan kredit dari Jaminan
        pada PT Bank Mandiri (Persero) Tbk. Sehubungan dengan hal tersebut, kami
        harapkan bantuan Saudara untuk me-<b>roya</b> (melepas beban) Hak
        Tanggungan yang telah melekat dan membebani bukti-bukti kepemilikan hak
        atas tanah dengan bukti pembebanan Sertifikat Hak Tanggungan
        sebagaimana tersebut dalam tabel di atas. Demikian, permohonan roya Hak
        Tanggungan terhadap hak atas tanah tersebut di atas, kami sampaikan.
      </p>

      <p className="roya-blok roya-isi roya-isi-2">
        Atas perhatian dan kerjasama Saudara diucapkan terima kasih.
      </p>

      <div className="roya-blok roya-ttd">
        <p>PT BANK MANDIRI (PERSERO), Tbk</p>
        <p>Kuamang Kuning</p>
        <div className="roya-ruang" />
        <p className="roya-nama">{titleCase(form.penyNama) || " "}</p>
        <p>{form.penyJabatan || "Penyelia Unit"}</p>
      </div>
    </article>
  );
}

const RoyaDocumentMemo = memo(RoyaDocument);

/* ============================================================
 * PEMOTONGAN HALAMAN (dipakai preview dan PDF)
 * Paragraf, baris tabel, dan blok tanda tangan tidak dipotong; yang tidak
 * muat pindah utuh ke halaman berikutnya, dengan margin seperti di Word.
 * ============================================================ */
function hitungPotongan(paper, skala = 1) {
  const atas = paper.getBoundingClientRect().top;
  const blok = [
    ...paper.querySelectorAll(".roya-blok, .roya-tabel tbody tr"),
  ].map((el) => {
    const r = el.getBoundingClientRect();
    const kepala =
      el.tagName === "TR" && el.parentElement.firstElementChild === el
        ? el.closest("table")?.querySelector("thead")
        : null;
    const top = kepala ? kepala.getBoundingClientRect().top : r.top;
    return { top: (top - atas) / skala, bottom: (r.bottom - atas) / skala };
  });

  const dasar = blok.reduce((m, b) => Math.max(m, b.bottom), 0);
  const halaman = [];
  let y0 = 0;

  while (y0 < dasar - 1 && halaman.length < 30) {
    const pertama = halaman.length === 0;
    const kapasitas = pertama ? PAGE_PX - PAD_PX : PAGE_PX - 2 * PAD_PX;
    let y1 = y0 + kapasitas;

    if (y1 >= dasar) {
      y1 = dasar;
    } else {
      const menabrak = blok.filter(
        (b) => b.top < y1 && b.bottom > y1 && b.top > y0 + 40,
      );
      if (menabrak.length) y1 = Math.min(...menabrak.map((b) => b.top));
    }

    halaman.push({ y0, y1, tujuan: pertama ? 0 : PAD_PX });
    y0 = y1;
  }

  return halaman.length ? halaman : [{ y0: 0, y1: PAGE_PX, tujuan: 0 }];
}

async function buatPdfRoya(kertas, namaFile) {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
    import("html2canvas-pro"),
    import("jspdf"),
  ]);

  const logo = kertas.querySelector("img");
  if (logo && !logo.complete)
    await new Promise((resolve) => {
      logo.onload = resolve;
      logo.onerror = resolve;
    });

  const potongan = hitungPotongan(kertas);
  const canvas = await html2canvas(kertas, {
    scale: 3,
    useCORS: true,
    allowTaint: false,
    backgroundColor: "#ffffff",
    logging: false,
    scrollX: 0,
    scrollY: 0,
    windowWidth: PAPER_PX,
    windowHeight: 1123,
  });

  const f = canvas.width / kertas.getBoundingClientRect().width;
  const lebar = canvas.width;
  const tinggi = Math.round((lebar * 297) / 210);
  const pdf = new jsPDF({
    unit: "mm",
    format: "a4",
    orientation: "portrait",
    compress: true,
  });

  potongan.forEach((p, index) => {
    const halaman = document.createElement("canvas");
    halaman.width = lebar;
    halaman.height = tinggi;
    const ctx = halaman.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, lebar, tinggi);
    const sy = Math.round(p.y0 * f);
    const sh = Math.max(1, Math.round((p.y1 - p.y0) * f));
    ctx.drawImage(
      canvas,
      0,
      sy,
      lebar,
      sh,
      0,
      Math.round(p.tujuan * f),
      lebar,
      sh,
    );
    if (index > 0) pdf.addPage("a4", "portrait");
    pdf.addImage(
      halaman.toDataURL("image/jpeg", 0.95),
      "JPEG",
      0,
      0,
      210,
      297,
      undefined,
      "FAST",
    );
  });

  pdf.save(namaFile);
}

/* ============================================================
 * PREVIEW: tiap halaman A4 tampil sebagai lembar sendiri
 * ============================================================ */
function RoyaPreview({ form, nomor }) {
  const hostRef = useRef(null);
  const ukurRef = useRef(null);
  const [hostWidth, setHostWidth] = useState(0);
  const [fit, setFit] = useState(true);
  const [potongan, setPotongan] = useState([
    { y0: 0, y1: PAGE_PX, tujuan: 0 },
  ]);

  useEffect(() => {
    const el = hostRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    setHostWidth(el.clientWidth);
    const observer = new ResizeObserver(([entry]) =>
      setHostWidth(entry.contentRect.width),
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const wadah = ukurRef.current;
    if (!wadah) return;
    const hitung = () => {
      const kertas = wadah.querySelector(".roya-doc");
      if (kertas) setPotongan(hitungPotongan(kertas, 1));
    };
    hitung();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(hitung);
    observer.observe(wadah);
    return () => observer.disconnect();
  }, [form, nomor]);

  const scale = fit
    ? Math.min(1, Math.max(0.3, (hostWidth || PAPER_PX) / PAPER_PX))
    : 1;
  const tinggiTotal = potongan.length * 1123 + (potongan.length - 1) * 14;

  return (
    <div className="rounded-2xl border border-zinc-200 bg-white p-3 shadow-sm sm:p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-sm font-bold text-zinc-900">
            <Eye size={16} className="text-blue-700" />
            Preview surat
          </h2>
          <p className="mt-0.5 truncate text-xs text-zinc-500">
            {nomor} • {potongan.length} halaman A4
          </p>
        </div>
        <div className="inline-flex shrink-0 overflow-hidden rounded-lg border border-zinc-200 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setFit(true)}
            className={cx(
              "px-2.5 py-1.5",
              fit ? "bg-blue-700 text-white" : "bg-white text-zinc-600",
            )}
          >
            Pas layar
          </button>
          <button
            type="button"
            onClick={() => setFit(false)}
            className={cx(
              "px-2.5 py-1.5",
              !fit ? "bg-blue-700 text-white" : "bg-white text-zinc-600",
            )}
          >
            Ukuran asli
          </button>
        </div>
      </div>

      <div
        ref={hostRef}
        className="max-h-[78dvh] overflow-auto rounded-xl bg-zinc-200 p-2"
      >
        <div
          style={{
            width: PAPER_PX * scale,
            height: tinggiTotal * scale,
            margin: "0 auto",
          }}
        >
          <div
            style={{
              width: PAPER_PX,
              transform: `scale(${scale})`,
              transformOrigin: "top left",
            }}
          >
            {potongan.map((p, i) => (
              <div key={i} className="roya-halaman">
                <div
                  style={{
                    position: "absolute",
                    left: 0,
                    top: p.tujuan,
                    width: PAPER_PX,
                    height: p.y1 - p.y0,
                    overflow: "hidden",
                  }}
                >
                  <div
                    style={{
                      position: "absolute",
                      left: 0,
                      top: -p.y0,
                      width: PAPER_PX,
                    }}
                  >
                    <RoyaDocumentMemo form={form} nomor={nomor} />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="roya-ukur" ref={ukurRef} aria-hidden="true">
        <RoyaDocumentMemo form={form} nomor={nomor} />
      </div>
    </div>
  );
}

/* ============================================================
 * KOMPONEN FORM
 * ============================================================ */
const inputClass =
  "min-h-11 w-full min-w-0 rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

function Field({ label, hint, children, className }) {
  return (
    <label className={cx("block min-w-0", className)}>
      <span className="mb-1 block text-xs font-semibold text-zinc-700">
        {label}
      </span>
      {children}
      {hint && <span className="mt-1 block text-xs text-zinc-500">{hint}</span>}
    </label>
  );
}

function Card({ title, desc, action, children }) {
  return (
    <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-sm font-bold text-zinc-900">{title}</h2>
          {desc && <p className="mt-0.5 text-xs text-zinc-500">{desc}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

/* Memecah nomor_agunan pending, misalnya "APHT/SHM No. 2706/Dwi Karya An. Suwarto". */
function uraiAgunanPending(a) {
  let teks = String(a.nomor_agunan || "").trim();
  const mo = teks.match(
    /^(APHT\s*\+\s*ROYA|APHT|SKMHT|ROYA|BALIK NAMA)\s*\/\s*(.*)$/i,
  );
  if (mo) teks = mo[2];

  let jenis = String(a.jenis_agunan || "").trim().toUpperCase();
  let nomor = teks;
  let pemilik = String(a.nama_pemilik || "").trim();

  const mj = teks.match(
    /^(SHM NIB|SHM|SHGB|SHGU|SHP|NIB|BPKB)\b\s*(?:No\.?|Nomor)?\s*(.*)$/i,
  );
  if (mj) {
    jenis = mj[1].toUpperCase();
    nomor = mj[2];
  }
  const mp = nomor.match(/^(.*?)\s+an\.?\s+(.+)$/i);
  if (mp) {
    nomor = mp[1];
    if (!pemilik) pemilik = mp[2];
  }
  // "2706/Dwi Karya Bakti" -> nomor 2706, desa Dwi Karya Bakti
  let desa = "";
  const ms = nomor.match(/^([^/]+)\/\s*(.+)$/);
  if (ms) {
    nomor = ms[1];
    desa = ms[2];
  }
  jenis = /NIB/.test(jenis) ? "SHM NIB" : "SHM";
  return {
    jenis,
    nomor: nomor.trim(),
    desa: titleCase(desa).trim(),
    pemilik: titleCase(pemilik).trim(),
  };
}

/* Nomor HT dari "Hak Tanggungan I No 00755/2026" -> "00755/2026". */
function nomorDariPengikatan(value) {
  const v = String(value || "").trim();
  const m = v.match(/No\.?\s*(.+)$/i);
  return (m ? m[1] : v).trim();
}

/* ============================================================
 * PEMILIH DATA PENDING NOTARIS
 * 10 data per halaman. Satu surat untuk satu debitur.
 * ============================================================ */
function PendingPicker({ unitId, onAdd, onClose }) {
  const [q, setQ] = useState("");
  const [qAktif, setQAktif] = useState("");
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");
  const [dipilih, setDipilih] = useState({}); // id agunan -> { row, a }
  const [menambah, setMenambah] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      setQAktif(q.trim().replace(/[%,()]/g, " "));
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    if (!unitId) return;
    let alive = true;
    (async () => {
      setLoading(true);
      setErr("");
      let query = supabase
        .from("pending_notaris")
        .select(
          "id,nama,norek,produk,pk_id,notaris_id,nomor_covernote,status_pending_pengikatan,pending_notaris_agunan(id,pk_agunan_id,jenis_agunan,nomor_agunan,nama_pemilik,status_pengikatan)",
          { count: "exact" },
        )
        .eq("unit_id", unitId);
      if (qAktif) query = query.ilike("nama", `%${qAktif}%`);
      const dari = (page - 1) * PICKER_PAGE;
      const { data, count, error } = await query
        .order("urutan_tampil", { ascending: false })
        .range(dari, dari + PICKER_PAGE - 1);
      if (!alive) return;
      if (error) {
        setErr(error.message);
        setRows([]);
        setTotal(0);
      } else {
        setRows(data || []);
        setTotal(count || 0);
      }
      setLoading(false);
    })();
    return () => {
      alive = false;
    };
  }, [unitId, qAktif, page]);

  const daftarDipilih = Object.values(dipilih);
  const kunci = daftarDipilih.length ? daftarDipilih[0].row.id : null;
  const terkunci = (row) => kunci !== null && row.id !== kunci;

  const toggle = (row, a) =>
    setDipilih((old) => {
      const next = { ...old };
      if (next[a.id]) delete next[a.id];
      else next[a.id] = { row, a };
      return next;
    });

  const toggleSemua = (row) => {
    const daftar = row.pending_notaris_agunan || [];
    const semua = daftar.length > 0 && daftar.every((a) => dipilih[a.id]);
    setDipilih((old) => {
      const next = { ...old };
      daftar.forEach((a) => {
        if (semua) delete next[a.id];
        else next[a.id] = { row, a };
      });
      return next;
    });
  };

  const jumlahHalaman = Math.max(1, Math.ceil(total / PICKER_PAGE));

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-4">
      <LapisKembali tutup={onClose} />
      <div className="flex max-h-[92dvh] w-full flex-col rounded-t-2xl bg-white shadow-xl sm:max-w-2xl sm:rounded-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-zinc-200 p-4">
          <div>
            <h3 className="font-semibold text-zinc-900">
              Ambil dari Pending Notaris
            </h3>
            <p className="mt-0.5 text-xs text-zinc-500">
              Centang agunan yang akan di-roya. Surat dibuat untuk satu
              debitur; luas, lokasi, dan pengikatan terisi dari data agunan PK
              jika tersedia.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="rounded-lg p-2 text-zinc-500 hover:bg-zinc-100"
          >
            <X size={18} />
          </button>
        </div>

        <div className="border-b border-zinc-200 p-3">
          <div className="relative">
            <Search
              size={16}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400"
            />
            <input
              className={`${inputClass} pl-9`}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Cari nama debitur"
            />
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-3">
          {err && (
            <div className="mb-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {err}
            </div>
          )}
          {loading && !rows.length ? (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-zinc-500">
              <Loader2 size={18} className="animate-spin" />
              Memuat data...
            </div>
          ) : !rows.length ? (
            <p className="py-10 text-center text-sm text-zinc-500">
              Tidak ada data pending notaris yang cocok.
            </p>
          ) : (
            <ul className={cx("space-y-2", loading && "opacity-60")}>
              {rows.map((row) => {
                const daftar = row.pending_notaris_agunan || [];
                const semua =
                  daftar.length > 0 && daftar.every((a) => dipilih[a.id]);
                const sebagian = daftar.some((a) => dipilih[a.id]);
                const nonaktif = terkunci(row) || daftar.length === 0;
                return (
                  <li
                    key={row.id}
                    className={cx(
                      "rounded-xl border p-3",
                      nonaktif
                        ? "border-zinc-100 bg-zinc-50 opacity-60"
                        : "border-zinc-200 bg-white",
                    )}
                  >
                    <label className="flex cursor-pointer items-start gap-3">
                      <input
                        type="checkbox"
                        className="mt-1 h-5 w-5 shrink-0"
                        checked={semua}
                        ref={(el) => {
                          if (el) el.indeterminate = !semua && sebagian;
                        }}
                        disabled={nonaktif}
                        onChange={() => toggleSemua(row)}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold text-zinc-900">
                          {row.nama}
                        </span>
                        <span className="block text-xs text-zinc-500">
                          {row.produk || "-"} · {row.norek || "-"}
                        </span>
                        {terkunci(row) && (
                          <span className="mt-1 block text-xs text-amber-700">
                            Surat roya hanya untuk satu debitur.
                          </span>
                        )}
                      </span>
                    </label>
                    {daftar.length > 0 && (
                      <ul className="mt-2 space-y-1 pl-8">
                        {daftar.map((a) => (
                          <li key={a.id}>
                            <label
                              className={cx(
                                "flex items-start gap-2 text-xs",
                                terkunci(row)
                                  ? "text-zinc-400"
                                  : "cursor-pointer text-zinc-700",
                              )}
                            >
                              <input
                                type="checkbox"
                                className="mt-0.5 h-4 w-4 shrink-0"
                                checked={Boolean(dipilih[a.id])}
                                disabled={terkunci(row)}
                                onChange={() => toggle(row, a)}
                              />
                              <span className="min-w-0 break-words">
                                {a.nomor_agunan || a.jenis_agunan || "-"}
                              </span>
                            </label>
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="space-y-3 border-t border-zinc-200 p-3">
          <div className="flex items-center justify-between gap-2 text-xs text-zinc-500">
            <span>
              {total} debitur · halaman {page} dari {jumlahHalaman}
            </span>
            <div className="flex gap-1">
              <button
                type="button"
                disabled={page <= 1 || loading}
                onClick={() => setPage((p) => p - 1)}
                aria-label="Halaman sebelumnya"
                className="rounded-lg border border-zinc-200 p-2 disabled:opacity-40"
              >
                <ChevronLeft size={16} />
              </button>
              <button
                type="button"
                disabled={page >= jumlahHalaman || loading}
                onClick={() => setPage((p) => p + 1)}
                aria-label="Halaman berikutnya"
                className="rounded-lg border border-zinc-200 p-2 disabled:opacity-40"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm text-zinc-700">
              {daftarDipilih.length} agunan dipilih
            </span>
            <button
              type="button"
              disabled={!daftarDipilih.length || menambah}
              onClick={async () => {
                setMenambah(true);
                await onAdd(daftarDipilih);
                setMenambah(false);
              }}
              className="min-h-11 rounded-xl bg-blue-700 px-5 text-sm font-semibold text-white disabled:opacity-50"
            >
              {menambah ? "Mengisi..." : "Isi ke surat"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============================================================
 * HALAMAN
 * ============================================================ */
export default function PengantarRoyaPage() {
  const { activeUnit } = useUnit();

  const [units, setUnits] = useState([]);
  const [pegawai, setPegawai] = useState([]);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState("");

  const [unitId, setUnitId] = useState("");
  const [tanggal, setTanggal] = useState(today());
  const [nomor, setNomor] = useState("");
  const [nomorTouched, setNomorTouched] = useState(false);
  const [tahun, setTahun] = useState(String(new Date().getFullYear()));
  const [kabupatenTujuan, setKabupatenTujuan] = useState("Bangko");
  const [agunan, setAgunan] = useState([buatAgunan()]);

  const [showPicker, setShowPicker] = useState(false);
  const [showPickerHt, setShowPickerHt] = useState(false);
  const [tab, setTab] = useState("isi"); // khusus layar kecil
  const [toast, setToast] = useState(null);
  const printRef = useRef(null);
  const toastTimer = useRef(null);

  const notify = useCallback((type, message) => {
    clearTimeout(toastTimer.current);
    setToast({ type, message, id: Date.now() });
    toastTimer.current = setTimeout(() => setToast(null), 4500);
  }, []);

  useEffect(() => () => clearTimeout(toastTimer.current), []);

  /* Unit penerbit dan data pegawai. */
  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      setError("");
      const [unitRes, pegawaiRes] = await Promise.all([
        supabase
          .from("unit")
          .select("id,nama_unit,kode_unit")
          .eq("status", "AKTIF")
          .order("kode_unit"),
        supabase
          .from("pegawai")
          .select("id,nama,nip,jabatan,jenis_pegawai,unit_id")
          .eq("aktif", true),
      ]);
      if (!active) return;
      if (unitRes.error || pegawaiRes.error) {
        setError(unitRes.error?.message || pegawaiRes.error?.message);
      } else {
        const daftar = unitRes.data || [];
        setUnits(daftar);
        setPegawai(pegawaiRes.data || []);
        const aktif = daftar.find((u) => u.kode_unit === activeUnit?.value);
        if (daftar.length) setUnitId((aktif || daftar[0]).id);
      }
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [activeUnit?.value]);

  const unit = units.find((u) => u.id === unitId);
  const penyelia = useMemo(
    () =>
      pegawai.find((p) => p.unit_id === unitId && p.jenis_pegawai === "PENGAWAS"),
    [pegawai, unitId],
  );

  /* Saran nomor urut surat keluar berikutnya. */
  useEffect(() => {
    if (nomorTouched || !unit?.kode_unit || !/^\d{4}$/.test(tahun)) return;
    let alive = true;
    supabase
      .rpc("peek_next_nomor_surat", {
        p_kode_unit: unit.kode_unit,
        p_tahun: Number(tahun),
      })
      .then(({ data, error: err }) => {
        if (alive && !err && data) setNomor(String(data));
      });
    return () => {
      alive = false;
    };
  }, [unit?.kode_unit, tahun, nomorTouched]);

  const nomorSurat = `${NOMOR_PREFIX}${nomor || "........"}/${tahun || "........"}`;

  const dokumenForm = useMemo(
    () => ({
      tanggal,
      kabupatenTujuan,
      agunan,
      penyNama: penyelia?.nama || "",
      penyJabatan: penyelia?.jabatan || "Penyelia Unit",
    }),
    [tanggal, kabupatenTujuan, agunan, penyelia],
  );
  const previewForm = useDeferredValue(dokumenForm);

  function updateAgunan(id, field, value) {
    setAgunan((cur) =>
      cur.map((it) => (it.id === id ? { ...it, [field]: value } : it)),
    );
  }

  function sesuaikanDenganAgunanPertama(id) {
    setAgunan((cur) => {
      if (cur.length < 2) return cur;
      const s = cur[0];
      return cur.map((it) =>
        it.id !== id
          ? it
          : {
              ...it,
              jenisSertifikat: s.jenisSertifikat,
              nomorSertifikat: s.nomorSertifikat,
              namaPemilik: s.namaPemilik,
              luas: s.luas,
              desa: s.desa,
              kecamatan: s.kecamatan,
              kabupaten: s.kabupaten,
              provinsi: s.provinsi,
              tanggalTerbit: s.tanggalTerbit,
            },
      );
    });
  }

  const tambahAgunan = () => setAgunan((cur) => [...cur, buatAgunan()]);
  const hapusAgunan = (id) =>
    setAgunan((cur) =>
      cur.length > 1 ? cur.filter((it) => it.id !== id) : cur,
    );

  function resetForm() {
    setTanggal(today());
    setNomorTouched(false);
    setTahun(String(new Date().getFullYear()));
    setKabupatenTujuan("Bangko");
    setAgunan([buatAgunan()]);
  }

  /* Isi otomatis dari Agunan Lunas yang ditandai Ada HT. */
  function isiDariAgunanLunas({ row, agunan: daftar }) {
    const baru = daftar.map((a) => ({
      ...buatAgunan(),
      jenisSertifikat: JENIS_SERTIFIKAT.includes(a.jenis) ? a.jenis : "SHM",
      nomorSertifikat: a.nomor || "",
      namaPemilik: titleCase(a.atas_nama || ""),
      luas: digits(String(a.luas || "").split(",")[0]),
      desa: titleCase(a.desa || ""),
      kecamatan: titleCase(a.kecamatan || ""),
      kabupaten: titleCase(a.kabupaten || ""),
      provinsi: titleCase(a.provinsi || "") || "Jambi",
      tanggalTerbit: a.tanggal_pembukuan || "",
      peringkat: PERINGKAT.includes(a.peringkat) ? a.peringkat : "I",
      nomorHakTanggungan: a.nomor_ht || "",
      tanggalApht: a.tanggal_apht || "",
    }));
    if (!baru.length) return;
    setAgunan(baru);
    const kab = baru.find((a) => a.kabupaten)?.kabupaten;
    if (kab) setKabupatenTujuan(kab);
    setShowPickerHt(false);
    const kosong = baru.some(
      (a) => !a.luas || !a.desa || !a.kecamatan || !a.kabupaten || !a.tanggalTerbit || !a.nomorHakTanggungan || !a.tanggalApht,
    );
    notify(
      "ok",
      `Data ${titleCase(row.nama_debitur)} terisi dari Agunan Lunas.${kosong ? " Ada kolom yang masih kosong, silakan dilengkapi." : ""}`,
    );
  }

  /* Isi otomatis dari Pending Notaris. */
  async function isiDariPending(pilihan) {
    try {
      const row = pilihan[0].row;
      const ids = pilihan.map((p) => p.a.pk_agunan_id).filter(Boolean);
      let detail = {};
      if (ids.length) {
        const { data, error: err } = await supabase
          .from("pk_agunan")
          .select(
            "id,jenis_agunan,nama_pemilik,nomor_sertifikat,tanggal_terbit_sertifikat,luas_tanah,desa_kelurahan,kecamatan,kabupaten,jenis_pengikatan,nomor_pengikatan,tanggal_pengikatan",
          )
          .in("id", ids);
        if (err) throw err;
        detail = Object.fromEntries((data || []).map((d) => [d.id, d]));
      }

      const baru = pilihan.map(({ a }) => {
        const u = uraiAgunanPending(a);
        const d = a.pk_agunan_id ? detail[a.pk_agunan_id] : null;
        return {
          ...buatAgunan(),
          jenisSertifikat: u.jenis,
          nomorSertifikat: d?.nomor_sertifikat || u.nomor,
          namaPemilik: titleCase(d?.nama_pemilik || u.pemilik),
          luas:
            d?.luas_tanah != null ? String(Math.round(Number(d.luas_tanah))) : "",
          desa: titleCase(d?.desa_kelurahan || u.desa || ""),
          kecamatan: titleCase(d?.kecamatan || ""),
          kabupaten: titleCase(d?.kabupaten || ""),
          tanggalTerbit: d?.tanggal_terbit_sertifikat || "",
          nomorHakTanggungan: d?.nomor_pengikatan
            ? nomorDariPengikatan(d.nomor_pengikatan)
            : "",
          tanggalApht: d?.tanggal_pengikatan || "",
        };
      });

      setAgunan(baru);
      setShowPicker(false);
      notify(
        "ok",
        `Data ${titleCase(row.nama)} terisi. Lengkapi kolom yang masih kosong.`,
      );
    } catch (e) {
      notify("error", e?.message || "Data pending gagal diambil.");
    }
  }

  async function downloadPDF() {
    if (downloading) return;
    const gagal = (m) => notify("error", m);
    if (!unitId) return gagal("Pilih unit penerbit terlebih dahulu.");
    if (!penyelia?.nama)
      return gagal(
        "Data Penyelia untuk unit ini belum tersedia. Lengkapi data pegawai terlebih dahulu.",
      );
    if (!tanggal) return gagal("Tanggal surat harus diisi.");
    if (!nomor.trim() || !tahun.trim())
      return gagal("Nomor urut dan tahun surat harus diisi.");
    if (!kabupatenTujuan.trim()) return gagal("Kabupaten tujuan harus diisi.");
    if (
      agunan.some(
        (it) =>
          !it.namaPemilik.trim() ||
          !it.nomorSertifikat.trim() ||
          !it.nomorHakTanggungan.trim(),
      )
    )
      return gagal(
        "Lengkapi nama pemilik, nomor sertifikat, dan nomor Hak Tanggungan pada setiap agunan.",
      );

    setDownloading(true);
    try {
      const kertas = printRef.current?.querySelector(".roya-doc");
      if (!kertas) throw new Error("Dokumen belum siap.");
      const aman =
        agunan[0].namaPemilik
          .replace(/[^\p{L}\p{N} ._-]/gu, " ")
          .replace(/\s+/g, " ")
          .trim() || "Debitur";
      await buatPdfRoya(kertas, `Pengantar Roya (${aman}).pdf`);
      notify("ok", "PDF pengantar roya berhasil dibuat.");
    } catch (e) {
      console.error("PDF roya:", e);
      notify("error", "PDF gagal dibuat. Muat ulang halaman lalu coba lagi.");
    } finally {
      setDownloading(false);
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-64 items-center justify-center gap-3 text-sm text-zinc-500">
        <Loader2 className="animate-spin" size={20} />
        Memuat data unit dan Penyelia...
      </div>
    );
  }

  return (
    <main className="min-h-dvh bg-zinc-50 pb-28 text-zinc-900">
      <div className="mx-auto w-full max-w-[1500px] px-3 py-4 sm:px-6 sm:py-6">
        <header className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="flex items-center gap-2 text-xl font-bold sm:text-2xl">
              <FileText size={22} className="text-blue-700" />
              Pengantar Roya
            </h1>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setShowPickerHt(true)}
              disabled={!unitId}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 text-sm font-semibold text-blue-800 hover:bg-blue-100 disabled:opacity-50"
            >
              <Search size={17} />
              Cari Agunan Lunas (HT)
            </button>
            <button
              type="button"
              onClick={() => setShowPicker(true)}
              disabled={!unitId}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
            >
              <ListChecks size={17} />
              Ambil dari Pending Notaris
            </button>
          </div>
        </header>

        {error && (
          <div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {/* Tab layar kecil */}
        <div className="mb-4 grid grid-cols-2 gap-1 rounded-xl bg-zinc-200 p-1 text-sm font-semibold lg:hidden">
          {[
            ["isi", "Isi data"],
            ["preview", "Preview"],
          ].map(([k, l]) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k)}
              className={cx(
                "min-h-11 rounded-lg",
                tab === k ? "bg-white shadow-sm" : "text-zinc-600",
              )}
            >
              {l}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,460px)_minmax(0,1fr)] lg:items-start">
          <div
            className={cx(
              "min-w-0 space-y-4",
              tab === "isi" ? "block" : "hidden lg:block",
            )}
          >
            <Card title="Informasi Surat" desc="Identitas surat dan unit penerbit.">
              <div className="grid grid-cols-2 gap-3">
                <Field label="Unit penerbit" className="col-span-2">
                  <select
                    className={inputClass}
                    value={unitId}
                    onChange={(e) => setUnitId(e.target.value)}
                  >
                    {units.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.nama_unit}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Nomor urut surat">
                  <input
                    className={inputClass}
                    value={nomor}
                    onChange={(e) => {
                      setNomorTouched(true);
                      setNomor(e.target.value);
                    }}
                    placeholder="541"
                  />
                </Field>
                <Field label="Tahun surat">
                  <input
                    className={inputClass}
                    inputMode="numeric"
                    value={tahun}
                    onChange={(e) =>
                      setTahun(e.target.value.replace(/\D/g, "").slice(0, 4))
                    }
                    placeholder="2026"
                  />
                </Field>
                <Field label="Tanggal surat">
                  <input
                    type="date"
                    className={inputClass}
                    value={tanggal}
                    onChange={(e) => setTanggal(e.target.value)}
                  />
                </Field>
                <Field label="Kabupaten tujuan Kantor Pertanahan">
                  <input
                    className={inputClass}
                    value={kabupatenTujuan}
                    onChange={(e) =>
                      setKabupatenTujuan(titleCase(e.target.value))
                    }
                    placeholder="Contoh: Bangko"
                  />
                </Field>
              </div>
            </Card>

            <div>
              <div className="mb-3 flex items-end justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-zinc-900">
                    Data Sertifikat dan Pengikatan
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={tambahAgunan}
                  className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl bg-blue-50 px-3 text-sm font-semibold text-blue-700 hover:bg-blue-100"
                >
                  <Plus size={16} />
                  Tambah Agunan
                </button>
              </div>

              <div className="space-y-4">
                {agunan.map((item, index) => (
                  <Card
                    key={item.id}
                    title={`Agunan ${index + 1}`}
                    desc="Data sertifikat dan pengikatan agunan ini."
                    action={
                      <div className="flex flex-wrap justify-end gap-2">
                        {index > 0 && (
                          <button
                            type="button"
                            onClick={() => sesuaikanDenganAgunanPertama(item.id)}
                            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-2.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                          >
                            <Copy size={14} />
                            Samakan dengan Agunan 1
                          </button>
                        )}
                        {agunan.length > 1 && (
                          <button
                            type="button"
                            onClick={async (klik) => { if (!(await konfirmasiHapus("agunan ini"))) return; (() => hapusAgunan(item.id))(klik); }}
                            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-red-200 px-2.5 text-xs font-medium text-red-600 hover:bg-red-50"
                          >
                            <Trash2 size={14} />
                            Hapus
                          </button>
                        )}
                      </div>
                    }
                  >
                    <div className="grid grid-cols-2 gap-3">
                      <Field label="Jenis sertifikat">
                        <select
                          className={inputClass}
                          value={item.jenisSertifikat}
                          onChange={(e) =>
                            updateAgunan(item.id, "jenisSertifikat", e.target.value)
                          }
                        >
                          {JENIS_SERTIFIKAT.map((j) => (
                            <option key={j} value={j}>
                              {j}
                            </option>
                          ))}
                        </select>
                      </Field>
                      <Field label="Nomor sertifikat">
                        <input
                          className={inputClass}
                          value={item.nomorSertifikat}
                          onChange={(e) =>
                            updateAgunan(item.id, "nomorSertifikat", e.target.value)
                          }
                          placeholder="Contoh: 534"
                        />
                      </Field>
                      <Field label="Nama pada sertifikat" className="col-span-2">
                        <input
                          className={inputClass}
                          value={item.namaPemilik}
                          onChange={(e) =>
                            updateAgunan(
                              item.id,
                              "namaPemilik",
                              titleCase(e.target.value),
                            )
                          }
                          placeholder="Nama pemilik sertifikat"
                        />
                      </Field>
                      <Field label="Luas tanah">
                        <div className="flex">
                          <input
                            className={`${inputClass} rounded-r-none`}
                            inputMode="numeric"
                            value={formatLuas(item.luas)}
                            onChange={(e) =>
                              updateAgunan(item.id, "luas", digits(e.target.value))
                            }
                            placeholder="Contoh: 20.000"
                          />
                          <div className="flex shrink-0 items-center rounded-r-xl border border-l-0 border-zinc-300 bg-zinc-100 px-3 text-sm font-semibold text-zinc-600">
                            M2
                          </div>
                        </div>
                      </Field>
                      <Field label="Tanggal terbit sertifikat">
                        <input
                          type="date"
                          className={inputClass}
                          value={item.tanggalTerbit}
                          onChange={(e) =>
                            updateAgunan(item.id, "tanggalTerbit", e.target.value)
                          }
                        />
                      </Field>
                    </div>

                    <h4 className="mb-3 mt-5 border-t border-zinc-100 pt-4 text-sm font-semibold text-zinc-800">
                      Lokasi Tanah
                    </h4>
                    <div className="grid grid-cols-2 gap-3">
                      <Field label="Desa">
                        <input
                          className={inputClass}
                          value={item.desa}
                          onChange={(e) =>
                            updateAgunan(item.id, "desa", titleCase(e.target.value))
                          }
                          placeholder="Contoh: Batang Hari"
                        />
                      </Field>
                      <Field label="Kecamatan">
                        <input
                          className={inputClass}
                          value={item.kecamatan}
                          onChange={(e) =>
                            updateAgunan(
                              item.id,
                              "kecamatan",
                              titleCase(e.target.value),
                            )
                          }
                          placeholder="Nama kecamatan"
                        />
                      </Field>
                      <Field label="Kabupaten sertifikat">
                        <input
                          className={inputClass}
                          value={item.kabupaten}
                          onChange={(e) =>
                            updateAgunan(
                              item.id,
                              "kabupaten",
                              titleCase(e.target.value),
                            )
                          }
                          placeholder="Nama kabupaten"
                        />
                      </Field>
                      <Field label="Provinsi">
                        <input
                          className={inputClass}
                          value={item.provinsi}
                          onChange={(e) =>
                            updateAgunan(
                              item.id,
                              "provinsi",
                              titleCase(e.target.value),
                            )
                          }
                          placeholder="Nama provinsi"
                        />
                      </Field>
                    </div>

                    <h4 className="mb-3 mt-5 border-t border-zinc-100 pt-4 text-sm font-semibold text-zinc-800">
                      Data Pengikatan Hak Tanggungan
                    </h4>
                    <div className="grid grid-cols-2 gap-3">
                      <Field label="Jenis pengikatan">
                        <input
                          className={`${inputClass} bg-zinc-50`}
                          value="APHT"
                          readOnly
                        />
                      </Field>
                      <Field label="Peringkat Hak Tanggungan">
                        <select
                          className={inputClass}
                          value={item.peringkat}
                          onChange={(e) =>
                            updateAgunan(item.id, "peringkat", e.target.value)
                          }
                        >
                          {PERINGKAT.map((v) => (
                            <option key={v} value={v}>
                              {v}
                            </option>
                          ))}
                        </select>
                      </Field>
                      <Field label="Nomor Hak Tanggungan">
                        <input
                          className={inputClass}
                          value={item.nomorHakTanggungan}
                          onChange={(e) =>
                            updateAgunan(
                              item.id,
                              "nomorHakTanggungan",
                              e.target.value,
                            )
                          }
                          placeholder="Contoh: 00755/2026"
                        />
                      </Field>
                      <Field label="Tanggal APHT">
                        <input
                          type="date"
                          className={inputClass}
                          value={item.tanggalApht}
                          onChange={(e) =>
                            updateAgunan(item.id, "tanggalApht", e.target.value)
                          }
                        />
                      </Field>
                    </div>
                  </Card>
                ))}
              </div>
            </div>

            <Card
              title="Penandatangan Surat"
              desc="Nama Penyelia mengikuti unit yang dipilih."
            >
              <div className="rounded-xl bg-zinc-50 p-4">
                <div className="text-xs font-medium uppercase tracking-wide text-zinc-500">
                  Penyelia Unit
                </div>
                <div className="mt-1 text-base font-semibold text-zinc-900">
                  {titleCase(penyelia?.nama) || "Data Penyelia belum tersedia"}
                </div>
                <div className="mt-1 text-sm text-zinc-500">
                  {penyelia?.jabatan || "Penyelia Unit"}
                </div>
              </div>
            </Card>
          </div>

          <aside
            className={cx(
              "min-w-0 lg:sticky lg:top-4",
              tab === "preview" ? "block" : "hidden lg:block",
            )}
          >
            <RoyaPreview form={previewForm} nomor={nomorSurat} />
          </aside>
        </div>
      </div>

      {/* Tombol unduh dan reset di bawah */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-zinc-200 bg-white/95 px-3 py-3 backdrop-blur sm:px-6">
        <div className="mx-auto flex max-w-[1500px] items-center justify-end gap-2">
          <button
            type="button"
            onClick={resetForm}
            disabled={downloading}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-zinc-300 bg-white px-4 text-sm font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-60"
          >
            <RotateCcw size={16} />
            Reset
          </button>
          <button
            type="button"
            onClick={downloadPDF}
            disabled={downloading}
            className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-blue-700 px-5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60 sm:flex-none"
          >
            {downloading ? (
              <Loader2 size={17} className="animate-spin" />
            ) : (
              <Download size={17} />
            )}
            {downloading ? "Membuat PDF..." : "Download PDF"}
          </button>
        </div>
      </div>

      {showPickerHt && unitId && (
        <PickerAgunanLunas
          unitId={unitId}
          onAdd={isiDariAgunanLunas}
          onClose={() => setShowPickerHt(false)}
        />
      )}

      {showPicker && unitId && (
        <PendingPicker
          unitId={unitId}
          onAdd={isiDariPending}
          onClose={() => setShowPicker(false)}
        />
      )}

      {/* Salinan dokumen untuk PDF (di luar layar) */}
      <div className="roya-print" ref={printRef} aria-hidden="true">
        <RoyaDocument form={dokumenForm} nomor={nomorSurat} />
      </div>

      {toast && (
        <div className="pointer-events-none fixed inset-x-3 top-3 z-[300] flex justify-center sm:inset-x-auto sm:right-4 sm:justify-end">
          <div
            key={toast.id}
            role={toast.type === "error" ? "alert" : "status"}
            className={cx(
              "pointer-events-auto flex w-full max-w-md items-start gap-3 rounded-2xl border p-3.5 shadow-xl",
              toast.type === "error"
                ? "border-red-200 bg-red-50 text-red-900"
                : "border-emerald-200 bg-emerald-50 text-emerald-900",
            )}
          >
            {toast.type === "error" ? (
              <AlertCircle size={18} className="mt-0.5 shrink-0" />
            ) : (
              <CheckCircle2 size={18} className="mt-0.5 shrink-0" />
            )}
            <p className="min-w-0 flex-1 break-words text-sm">{toast.message}</p>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Tutup"
              className="shrink-0 rounded-lg p-1 opacity-60 hover:opacity-100"
            >
              <X size={15} />
            </button>
          </div>
        </div>
      )}

      <style jsx global>{`
        .roya-doc {
          position: relative;
          box-sizing: border-box;
          width: 794px;
          min-height: 1123px;
          margin: 0;
          padding: 48px 120px;
          background: #fff;
          color: #000;
          font-family: Arial, Helvetica, sans-serif;
          font-size: 13.33px;
          line-height: 1.3;
        }
        .roya-halaman {
          position: relative;
          width: 794px;
          height: 1123px;
          overflow: hidden;
          background: #fff;
          box-shadow: 0 1px 6px rgba(0, 0, 0, 0.22);
        }
        .roya-halaman + .roya-halaman {
          margin-top: 14px;
        }
        .roya-ukur {
          position: fixed;
          left: -20000px;
          top: 0;
          width: 794px;
          visibility: hidden;
          pointer-events: none;
        }
        .roya-print {
          position: fixed;
          left: -20000px;
          top: 0;
          width: 794px;
          background: #fff;
          pointer-events: none;
        }

        /* File logo 800x600 punya ruang transparan di sekelilingnya, jadi
           hanya bagian gambarnya (770x224) yang ditampilkan. */
        .roya-logo {
          position: absolute;
          z-index: 2;
          top: 34px;
          right: 40px;
          width: 232px;
          height: 45px;
          overflow: hidden;
        }
        .roya-logo img {
          position: absolute;
          left: -3px;
          top: -38px;
          width: 162px;
          height: auto;
          max-width: none;
        }
        .roya-alamat {
          position: absolute;
          top: 83px;
          right: 40px;
          width: 232px;
          font-family: "Times New Roman", Times, serif;
          font-weight: bold;
          font-size: 10.67px;
          line-height: 1.2;
        }
        .roya-alamat p {
          margin: 0;
        }

        .roya-doc table {
          border-collapse: collapse;
        }
        .roya-kop {
          margin-top: 48px;
        }
        .roya-kop td,
        .roya-perihal td {
          padding: 0;
          vertical-align: top;
        }
        .roya-kop td:first-child {
          width: 96px;
        }
        .roya-kop td:nth-child(2),
        .roya-perihal td:nth-child(2) {
          width: 12px;
        }
        .roya-perihal {
          font-weight: bold;
        }
        .roya-perihal td:first-child {
          width: 76px;
        }
        .roya-kepada {
          font-weight: bold;
          line-height: 1.2;
        }
        .roya-kepada p {
          margin: 0;
        }
        .roya-doc .roya-kepada {
          margin-top: 46px;
        }
        .roya-doc .roya-perihal {
          margin-top: 24px;
        }
        .roya-doc .roya-pembuka {
          margin-top: 46px;
        }
        .roya-isi {
          text-align: justify;
          line-height: 1.38;
          margin-bottom: 0;
        }
        .roya-doc .roya-isi-1 {
          margin-top: 10px;
        }
        .roya-doc .roya-isi-2 {
          margin-top: 12px;
        }

        /* Tabel melebar ke margin kiri-kanan seperti template Word. */
        .roya-tabel {
          width: 706px;
          margin: 14px -76px 0;
          table-layout: fixed;
          font-size: 10.67px;
          line-height: 1.3;
        }
        .roya-tabel th,
        .roya-tabel td {
          border: 1px solid #000;
          padding: 2px 6px;
          vertical-align: top;
          overflow-wrap: anywhere;
          text-align: left;
        }
        .roya-tabel th {
          font-weight: normal;
          text-align: center;
          padding: 1px 4px;
        }
        .roya-tabel td.roya-c {
          text-align: center;
        }
        .roya-tabel tbody td {
          padding-top: 4px;
          padding-bottom: 14px;
        }

        .roya-doc .roya-ttd {
          margin-top: 40px;
          font-weight: bold;
        }
        .roya-ttd p {
          margin: 0;
        }
        .roya-ruang {
          height: 66px;
        }
        .roya-nama {
          text-decoration: underline;
        }
      `}</style>
    </main>
  );
}
