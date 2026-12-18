"use client";

import { forwardRef, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  Download,
  RotateCcw,
  Plus,
  Trash2,
  Loader2,
  FileText,
  Copy,
  ListChecks,
  X,
  Search,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { useUnit } from "@/components/UnitContext";
import { LapisKembali } from "@/lib/kembali";

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const uid = () => crypto.randomUUID();

const buatAgunan = () => ({
  id: uid(),
  jenis: "SHM",
  nomor: "",
  namaPemilik: "",
});

const buatDebitur = () => ({
  id: uid(),
  nama: "",
  tanggalOrder: "",
  order: "APHT",
  agunan: [buatAgunan()],
});

const toTitleCase = (value) =>
  String(value ?? "")
    .toLocaleLowerCase("id-ID")
    .replace(
      /(^|[\s'-])(\p{L})/gu,
      (_, separator, letter) => separator + letter.toLocaleUpperCase("id-ID"),
    );

const formatTanggal = (value) => {
  if (!value) return "";

  const [tahun, bulan, hari] = value.split("-");
  return `${hari}/${bulan}/${tahun}`;
};

const hariTanggal = (value) => {
  if (!value) return { hari: "", tanggal: "" };

  const date = new Date(`${value}T00:00:00`);

  return {
    hari: date.toLocaleDateString("id-ID", { weekday: "long" }),
    tanggal: date.toLocaleDateString("id-ID", {
      day: "2-digit",
      month: "long",
      year: "numeric",
    }),
  };
};

// Contoh hasil: "SHM NO 658 AN AZIZA" (huruf besar, mengikuti template Word).
const buatUraianAgunan = (agunan = []) =>
  agunan
    .map((a) => {
      const jenis = (a.jenis || "").trim().toUpperCase();
      const nomor = (a.nomor || "").trim().toUpperCase();
      const pemilik = (a.namaPemilik || "").trim().toUpperCase();

      return [jenis, "NO", nomor, pemilik ? `AN ${pemilik}` : ""]
        .filter(Boolean)
        .join(" ");
    })
    .join("\n");

const JENIS_SERTIFIKAT = ["SHM", "SHGB", "SHGU", "SHP", "NIB", "BPKB", "LAINNYA"];

// Data Pending Notaris menyimpan agunan sebagai satu teks, misalnya
// "APHT/SHM No. 2706/Dwi Karya Bakti An. Suwarto".
// Fungsi ini memecahnya menjadi jenis order, jenis sertifikat, nomor, dan pemilik.
function uraiAgunanPending(a) {
  let teks = String(a.nomor_agunan || "").trim();
  let order = "";

  const mo = teks.match(
    /^(APHT\s*\+\s*ROYA|APHT|SKMHT|ROYA|BALIK NAMA)\s*\/\s*(.*)$/i,
  );

  if (mo) {
    order = mo[1].toUpperCase().replace(/\s+/g, " ");
    teks = mo[2];
  }

  let jenis = String(a.jenis_agunan || "").trim().toUpperCase();
  let nomor = teks;
  let pemilik = String(a.nama_pemilik || "").trim();

  const mj = teks.match(/^(SHM|SHGB|SHGU|SHP|NIB|BPKB)\b\s*(?:No\.?|Nomor)?\s*(.*)$/i);

  if (mj) {
    jenis = mj[1].toUpperCase();
    nomor = mj[2];
  }

  const mp = nomor.match(/^(.*?)\s+an\.?\s+(.+)$/i);

  if (mp) {
    nomor = mp[1];
    if (!pemilik) pemilik = mp[2];
  }

  if (!JENIS_SERTIFIKAT.includes(jenis)) jenis = "LAINNYA";

  return {
    order,
    agunan: {
      id: uid(),
      pendingId: a.id,
      jenis,
      nomor: nomor.trim(),
      namaPemilik: toTitleCase(pemilik).trim(),
    },
  };
}

function tentukanOrder(daftar) {
  const unik = [...new Set(daftar.filter(Boolean))];

  if (!unik.length) return "APHT";
  if (unik.length === 2 && unik.includes("APHT") && unik.includes("ROYA"))
    return "APHT + ROYA";

  return unik[0];
}

const inputClass =
  "min-h-11 w-full min-w-0 rounded-xl border border-gray-300 bg-white px-3.5 py-2.5 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

const Field = ({ label, children }) => (
  <label className="block min-w-0 space-y-1.5">
    <span className="text-sm font-medium text-gray-700">{label}</span>
    {children}
  </label>
);

/* ============================================================
 * KERTAS BAST — dipakai dua kali dari data yang sama:
 * 1) pratinjau yang terlihat, 2) salinan tersembunyi untuk dibuat PDF.
 * ============================================================ */
const BastPaper = forwardRef(function BastPaper({ d, preview = false }, ref) {
  const {
    nomorSurat,
    hari,
    tanggalPanjang,
    lokasiUnit,
    mka,
    unitKerja,
    unitLabel,
    namaPihakKedua,
    ktpNotaris,
    jabatanPihakKedua,
    alamatNotaris,
    debitur,
  } = d;

  return (
    <div ref={ref} className={`bast-paper${preview ? " bast-preview" : ""}`}>
      {/* JUDUL DAN LOGO */}
      <div className="bast-header">
        <div className="bast-title-area">
          <div className="bast-title">BERITA ACARA</div>
          <div className="bast-title bast-title-bold">
            SERAH TERIMA DOKUMEN
          </div>
          <div className="bast-nomor">Nomor : {nomorSurat}</div>
        </div>

        <div className="bast-company">
          <img
            src="/images/mandiri-logo.png"
            alt="Logo Bank Mandiri"
            crossOrigin="anonymous"
            className="bast-logo"
          />

          <div className="bast-company-name">
            PT BANK MANDIRI (Persero) Tbk.
          </div>
          <div>Mandiri Mitra Usaha</div>
          <div>{lokasiUnit}</div>
          <div>Jl. Batanghari RT.06/02</div>
          <div>Ds. Purwasari Kec. Pelepat Ilir</div>
          <div>Bungo - Jambi</div>
          <div>Telp.: 07477326156 / Fax.:</div>
        </div>
      </div>

      {/* PEMBUKAAN */}
      <p className="bast-paragraph bast-opening">
        Pada hari ini {hari} tanggal {tanggalPanjang} bertempat di PT Bank
        Mandiri (Persero) Tbk. Kantor Cabang Mikro / Mandiri Mitra Usaha Jambi
        Kuamang Kuning beralamat di Jalan Batang Hari RT/TW 006/002, Desa
        Purwasari, Kec. Pelepat Ilir, Kab. Bungo - Jambi, telah dilakukan
        serah terima dokumen antara:
      </p>

      {/* PIHAK PERTAMA */}
      <div className="bast-identity bast-party-one">
        <div className="bast-identity-row">
          <span>I.</span>
          <span>Nama</span>
          <span>:</span>
          <span>{mka?.nama || "................................"}</span>
        </div>

        <div className="bast-identity-row">
          <span></span>
          <span>NIP</span>
          <span>:</span>
          <span>{mka?.nip || "................................"}</span>
        </div>

        <div className="bast-identity-row">
          <span></span>
          <span>Unit Kerja</span>
          <span>:</span>
          <span>{unitKerja}</span>
        </div>

        <div className="bast-identity-closing">
          Selanjutnya disebut “PIHAK PERTAMA”
        </div>
      </div>

      {/* PIHAK KEDUA */}
      <div className="bast-identity bast-party-two">
        <div className="bast-identity-row">
          <span>II.</span>
          <span>Nama</span>
          <span>:</span>
          <span>{namaPihakKedua || "................................"}</span>
        </div>

        <div className="bast-identity-row">
          <span></span>
          <span>KTP</span>
          <span>:</span>
          <span>{ktpNotaris || "................................"}</span>
        </div>

        <div className="bast-identity-row">
          <span></span>
          <span>Jabatan</span>
          <span>:</span>
          <span>{jabatanPihakKedua}</span>
        </div>

        <div className="bast-identity-row">
          <span></span>
          <span>Alamat</span>
          <span>:</span>
          <span>{alamatNotaris || "................................"}</span>
        </div>

        <div className="bast-identity-closing">
          Selanjutnya disebut “PIHAK KEDUA”
        </div>
      </div>

      <div className="bast-intro-table">
        Atas Dokumen dengan Keterangan sebagai berikut:
      </div>

      {/* KETENTUAN */}
      <div className="bast-clauses">
        <div className="bast-clause">
          <span>1.</span>
          <span>
            Bahwa PIHAK PERTAMA telah menyerahkan kepada PIHAK KEDUA{" "}
            <strong>dokumen asli</strong> milik {debitur.length} debitur.
          </span>
        </div>

        <div className="bast-clause">
          <span>2.</span>
          <span>
            Bahwa mulai sejak tanggal serah terima ini maka PIHAK KEDUA
            bertanggung jawab untuk menyelesaikan proses Roya, Balik Nama,
            SKMHT dan APHT tersebut.
          </span>
        </div>

        <div className="bast-clause">
          <span>3.</span>
          <span>
            PIHAK KEDUA akan menyerahkan kembali sertifikat tersebut kepada
            pihak pertama setelah selesainya proses Roya, Balik Nama, SKMHT
            dan APHT tersebut sesuai penjelasan jangka waktu yang tertera di
            Cover Note.
          </span>
        </div>
      </div>

      {/* TABEL DOKUMEN */}
      <table className="bast-table">
        <colgroup>
          <col className="col-no" />
          <col className="col-nama" />
          <col className="col-tanggal" />
          <col className="col-order" />
          <col className="col-uraian" />
        </colgroup>

        <thead>
          <tr>
            <th>NO</th>
            <th>NAMA</th>
            <th>TGL ORDER</th>
            <th>ORDER</th>
            <th>URAIAN SERTIPIKAT</th>
          </tr>
        </thead>

        <tbody>
          {debitur.map((item, index) => (
            <tr key={item.id}>
              <td className="bast-center">{index + 1}</td>
              <td className="bast-center">{item.nama.toUpperCase()}</td>
              <td className="bast-center">
                {formatTanggal(item.tanggalOrder)}
              </td>
              <td className="bast-center">{item.order}</td>
              <td className="bast-uraian">{buatUraianAgunan(item.agunan)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* PENUTUP + TANDA TANGAN: selalu berpindah halaman bersama-sama */}
      <div className="bast-akhir">
      <p className="bast-closing">
        Demikian Berita Acara Serah Terima Agunan ini dibuat dengan sebenarnya
        dan ditandatangani di tempat pada hari dan tanggal tersebut di atas.
      </p>

      {/* TANDA TANGAN */}
      <div className="bast-signatures">
        <div className="bast-signature-party">
          <div className="bast-signature-heading">PIHAK PERTAMA</div>

          <div>PT BANK MANDIRI (Persero) Tbk.</div>
          <div>KCM {unitLabel}</div>

          <div className="bast-signature-space" />

          <div className="bast-signature-name">{mka?.nama || ""}</div>

          <div className="bast-signature-unit">MKA</div>
        </div>

        <div className="bast-signature-party bast-signature-second">
          <div className="bast-signature-heading">PIHAK KEDUA</div>

          <div className="bast-signature-space" />
        </div>
      </div>
      </div>
    </div>
  );
});

const PAPER_PX = 794; // lebar A4 (210 mm) pada 96 dpi
const PAGE_PX = 1122.5; // tinggi A4 (297 mm) pada 96 dpi
const PAD_PX = 45.35; // ruang kosong kertas atas/bawah (12 mm)

// Membagi isi surat menjadi halaman. Baris tabel, butir, dan tanda tangan
// tidak dipotong di tengah, dan halaman tanpa isi tidak dibuat.
// Dipakai oleh pratinjau dan PDF supaya hasilnya sama.
function hitungPotongan(paper, skala = 1) {
  const atas = paper.getBoundingClientRect().top;

  const blok = [
    ...paper.querySelectorAll(
      ".bast-table tbody tr, .bast-clause, .bast-akhir, .bast-identity, .bast-paragraph, .bast-intro-table",
    ),
  ].map((el) => {
    const r = el.getBoundingClientRect();

    return { top: (r.top - atas) / skala, bottom: (r.bottom - atas) / skala };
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

function PreviewKertas({ children }) {
  const wrapRef = useRef(null);
  const innerRef = useRef(null);
  const [mode, setMode] = useState("fit");
  const [scale, setScale] = useState(1);
  const [tinggi, setTinggi] = useState(PAGE_PX);
  const [potongan, setPotongan] = useState([]);

  useEffect(() => {
    const ukur = () => {
      const lebar = wrapRef.current?.clientWidth || PAPER_PX;

      const skala = mode === "fit" ? Math.min(1, lebar / PAPER_PX) : 1;
      const kertas = innerRef.current?.querySelector(".bast-paper");

      setScale(skala);
      setTinggi(innerRef.current?.offsetHeight || PAGE_PX);
      setPotongan(kertas ? hitungPotongan(kertas, skala) : []);
    };

    ukur();

    const ro = new ResizeObserver(ukur);

    if (wrapRef.current) ro.observe(wrapRef.current);
    if (innerRef.current) ro.observe(innerRef.current);

    return () => ro.disconnect();
  }, [mode]);

  const halaman = Math.max(1, potongan.length);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs text-gray-500">
          {halaman} halaman · garis putus-putus = perkiraan batas halaman
        </span>

        <div className="inline-flex rounded-lg border border-gray-200 bg-white p-0.5 text-xs font-medium sm:hidden">
          {[
            ["fit", "Sesuai layar"],
            ["asli", "Ukuran asli"],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-pressed={mode === key}
              onClick={() => setMode(key)}
              className={`rounded-md px-3 py-1.5 ${
                mode === key ? "bg-gray-900 text-white" : "text-gray-600"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-gray-100 p-2 sm:p-4">
        <div ref={wrapRef} className="w-full">
          <div
            className="relative mx-auto"
            style={{ width: PAPER_PX * scale, height: tinggi * scale }}
          >
            <div
              ref={innerRef}
              style={{
                width: PAPER_PX,
                transform: `scale(${scale})`,
                transformOrigin: "top left",
              }}
            >
              {children}
            </div>

            {potongan.slice(0, -1).map((p, i) => (
              <div
                key={i}
                aria-hidden="true"
                className="pointer-events-none absolute left-0 right-0 border-t border-dashed border-gray-400"
                style={{ top: p.y1 * scale }}
              >
                <span className="absolute right-1 top-0.5 rounded bg-gray-100/90 px-1 text-[10px] text-gray-500">
                  Halaman {i + 2}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============================================================
 * PEMILIH DATA PENDING NOTARIS (ceklis)
 * 10 data per halaman, diambil per halaman dari server.
 * ============================================================ */
const PICKER_PAGE = 10;

function PendingPicker({
  unitId,
  notarisList,
  notarisAktif,
  sudahDipakai,
  onAdd,
  onClose,
}) {
  const [q, setQ] = useState("");
  const [qAktif, setQAktif] = useState("");
  const [filterNotaris, setFilterNotaris] = useState(notarisAktif || "");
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
    let alive = true;

    async function muat() {
      setLoading(true);
      setErr("");

      let query = supabase
        .from("pending_notaris")
        .select(
          "id,nama,norek,produk,pk_id,notaris_id,nomor_covernote,status_pending_pengikatan,pending_notaris_agunan(id,jenis_agunan,nomor_agunan,nama_pemilik,status_pengikatan)",
          { count: "exact" },
        )
        .eq("unit_id", unitId)
        .in("status_pending_pengikatan", ["PENDING", "SELESAI_SEBAGIAN"]);

      if (filterNotaris) query = query.eq("notaris_id", filterNotaris);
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
    }

    muat();

    return () => {
      alive = false;
    };
  }, [unitId, filterNotaris, qAktif, page]);

  const namaNotaris = (id) =>
    notarisList.find((n) => n.id === id)?.nama_notaris || "Tanpa notaris";

  const daftarDipilih = Object.values(dipilih);
  // Satu BAST hanya untuk satu Notaris, jadi pilihan pertama mengunci notarisnya.
  const kunci = daftarDipilih.length
    ? daftarDipilih[0].row.notaris_id || ""
    : null;

  const bisaDipilih = (row) =>
    (row.pending_notaris_agunan || []).filter(
      (a) => a.status_pengikatan !== "SELESAI" && !sudahDipakai.has(a.id),
    );

  const terkunci = (row) => kunci !== null && (row.notaris_id || "") !== kunci;

  const toggleAgunan = (row, a) => {
    setDipilih((old) => {
      const next = { ...old };

      if (next[a.id]) delete next[a.id];
      else next[a.id] = { row, a };

      return next;
    });
  };

  const toggleRow = (row) => {
    const daftar = bisaDipilih(row);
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
      <div className="flex max-h-[92vh] w-full flex-col rounded-t-2xl bg-white shadow-xl sm:max-w-2xl sm:rounded-2xl">
        <div className="flex items-start justify-between gap-3 border-b p-4">
          <div>
            <h3 className="font-semibold text-gray-900">
              Ambil dari Pending Notaris
            </h3>
            <p className="mt-0.5 text-xs text-gray-500">
              Centang debitur atau agunan yang diserahkan ke Notaris. Tanggal
              order diambil dari tanggal perjanjian kredit di database PK.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"
          >
            <X size={18} />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-2 border-b p-3 sm:grid-cols-2">
          <div className="relative">
            <Search
              size={16}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
            />
            <input
              className={`${inputClass} pl-9`}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Cari nama debitur"
            />
          </div>

          <select
            className={inputClass}
            value={filterNotaris}
            onChange={(e) => {
              setFilterNotaris(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Semua notaris</option>
            {notarisList.map((n) => (
              <option key={n.id} value={n.id}>
                {n.nama_notaris}
              </option>
            ))}
          </select>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-3">
          {err && (
            <div className="mb-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {err}
            </div>
          )}

          {loading && !rows.length ? (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-gray-500">
              <Loader2 size={18} className="animate-spin" />
              Memuat data...
            </div>
          ) : !rows.length ? (
            <p className="py-10 text-center text-sm text-gray-500">
              Tidak ada data pending notaris yang cocok.
            </p>
          ) : (
            <ul className={`space-y-2 ${loading ? "opacity-60" : ""}`}>
              {rows.map((row) => {
                const daftar = bisaDipilih(row);
                const semua =
                  daftar.length > 0 && daftar.every((a) => dipilih[a.id]);
                const sebagian = daftar.some((a) => dipilih[a.id]);
                const nonaktif = terkunci(row) || daftar.length === 0;

                return (
                  <li
                    key={row.id}
                    className={`rounded-xl border p-3 ${
                      nonaktif
                        ? "border-gray-100 bg-gray-50 opacity-60"
                        : "border-gray-200 bg-white"
                    }`}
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
                        onChange={() => toggleRow(row)}
                      />

                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold text-gray-900">
                          {row.nama}
                        </span>
                        <span className="block text-xs text-gray-500">
                          {row.produk || "-"} · {row.norek || "-"} ·{" "}
                          {namaNotaris(row.notaris_id)}
                        </span>
                        {terkunci(row) && (
                          <span className="mt-1 block text-xs text-amber-700">
                            Beda notaris dengan pilihan sebelumnya.
                          </span>
                        )}
                        {!terkunci(row) && daftar.length === 0 && (
                          <span className="mt-1 block text-xs text-gray-500">
                            Semua agunan sudah selesai atau sudah dipilih.
                          </span>
                        )}
                      </span>
                    </label>

                    {(row.pending_notaris_agunan || []).length > 0 && (
                      <ul className="mt-2 space-y-1 pl-8">
                        {row.pending_notaris_agunan.map((a) => {
                          const pakai =
                            a.status_pengikatan === "SELESAI" ||
                            sudahDipakai.has(a.id);

                          return (
                            <li key={a.id}>
                              <label
                                className={`flex items-start gap-2 text-xs ${
                                  pakai || nonaktif
                                    ? "text-gray-400"
                                    : "cursor-pointer text-gray-700"
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  className="mt-0.5 h-4 w-4 shrink-0"
                                  checked={Boolean(dipilih[a.id])}
                                  disabled={pakai || terkunci(row)}
                                  onChange={() => toggleAgunan(row, a)}
                                />
                                <span className="min-w-0 break-words">
                                  {a.nomor_agunan || a.jenis_agunan || "-"}
                                  {a.status_pengikatan === "SELESAI" &&
                                    " (selesai)"}
                                  {sudahDipakai.has(a.id) && " (sudah ditambahkan)"}
                                </span>
                              </label>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="space-y-3 border-t p-3">
          <div className="flex items-center justify-between gap-2 text-xs text-gray-500">
            <span>
              {total} debitur · halaman {page} dari {jumlahHalaman}
            </span>

            <div className="flex gap-1">
              <button
                type="button"
                disabled={page <= 1 || loading}
                onClick={() => setPage((p) => p - 1)}
                aria-label="Halaman sebelumnya"
                className="rounded-lg border border-gray-200 p-2 disabled:opacity-40"
              >
                <ChevronLeft size={16} />
              </button>
              <button
                type="button"
                disabled={page >= jumlahHalaman || loading}
                onClick={() => setPage((p) => p + 1)}
                aria-label="Halaman berikutnya"
                className="rounded-lg border border-gray-200 p-2 disabled:opacity-40"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3">
            <span className="text-sm text-gray-700">
              {daftarDipilih.length} agunan dipilih
              {kunci !== null && (
                <span className="block text-xs text-gray-500">
                  Notaris: {namaNotaris(kunci)}
                </span>
              )}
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
              {menambah ? "Menambahkan..." : "Tambahkan ke BAST"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function BastNotarisPage() {
  const paperRef = useRef(null);
  const [showPicker, setShowPicker] = useState(false);

  const [units, setUnits] = useState([]);
  const [pegawai, setPegawai] = useState([]);
  const [notarisList, setNotarisList] = useState([]);

  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState("");

  const { activeUnit } = useUnit();
  const [unitId, setUnitId] = useState("");
  const [tanggal, setTanggal] = useState(today());

  // Nomor surat
  const [nomorMode, setNomorMode] = useState("template");
  const [nomor, setNomor] = useState("500");
  const [tahun, setTahun] = useState(String(new Date().getFullYear()));
  const [nomorManual, setNomorManual] = useState("");

  // MKA
  const [mkaId, setMkaId] = useState("");

  // Notaris
  const [notarisId, setNotarisId] = useState("");
  const [namaNotaris, setNamaNotaris] = useState("");
  const [ktpNotaris, setKtpNotaris] = useState("");
  const [jabatanNotaris, setJabatanNotaris] = useState("Notaris/PPAT");
  const [alamatNotaris, setAlamatNotaris] = useState("");

  // Debitur dan agunan
  const [debitur, setDebitur] = useState([buatDebitur()]);

  // Memuat master data
  useEffect(() => {
    let active = true;

    async function loadData() {
      setLoading(true);
      setError("");

      const [unitRes, pegawaiRes, notarisRes] = await Promise.all([
        supabase
          .from("unit")
          .select("id,nama_unit,kode_unit")
          .in("kode_unit", ["JKK1", "JKK2"])
          .eq("status", "AKTIF")
          .order("kode_unit"),

        supabase
          .from("pegawai")
          .select("id,nama,nip,jabatan,jenis_pegawai,unit_id")
          .eq("aktif", true),

        supabase
          .from("notaris")
          .select("id,nama_notaris,nik,jabatan,kabupaten,provinsi")
          .order("nama_notaris"),
      ]);

      if (!active) return;

      const failure = unitRes.error || pegawaiRes.error || notarisRes.error;

      if (failure) {
        setError(failure.message);
      } else {
        setUnits(unitRes.data || []);
        setPegawai(pegawaiRes.data || []);
        setNotarisList(notarisRes.data || []);
      }

      setLoading(false);
    }

    loadData();

    return () => {
      active = false;
    };
  }, []);

  // mengikuti unit aktif di bar atas
  useEffect(() => {
    const aktif = units.find((u) => u.kode_unit === activeUnit.value) || units[0];
    if (aktif) setUnitId(aktif.id);
  }, [units, activeUnit.value]);

  const unit = units.find((u) => u.id === unitId);

  const pegawaiUnit = pegawai.filter((p) => p.unit_id === unitId);

  const mkaList = pegawaiUnit.filter((p) => p.jenis_pegawai === "MKA");

  const mka = mkaList.find((p) => p.id === mkaId) || mkaList[0];

  const notaris = notarisList.find((n) => n.id === notarisId);

  const namaPihakKedua = notaris?.nama_notaris || namaNotaris;

  const jabatanPihakKedua =
    notaris?.jabatan || jabatanNotaris || "Notaris/PPAT";

  const { hari, tanggal: tanggalPanjang } = hariTanggal(tanggal);

  const lokasiUnit =
    unit?.kode_unit === "JKK2"
      ? "Jambi Kuamang Kuning 2"
      : "Jambi Kuamang Kuning 1";

  const unitLabel =
    unit?.kode_unit === "JKK2" ? "Kuamang Kuning 2" : "Kuamang Kuning 1";

  const nomorSurat =
    nomorMode === "manual"
      ? nomorManual.trim()
      : `CSB.R02.JBI.JKK/${nomor || "___"}/${tahun || "____"}`;

  const docProps = {
    nomorSurat,
    hari,
    tanggalPanjang,
    lokasiUnit,
    mka,
    unitKerja: `MKA ${unitLabel}`,
    unitLabel,
    namaPihakKedua,
    ktpNotaris,
    jabatanPihakKedua,
    alamatNotaris,
    debitur,
  };

  const sudahDipakai = new Set(
    debitur.flatMap((item) =>
      item.agunan.map((a) => a.pendingId).filter(Boolean),
    ),
  );

  const tambahDariPending = async (terpilih) => {
    if (!terpilih.length) return;

    const perDebitur = new Map();

    terpilih.forEach(({ row, a }) => {
      if (!perDebitur.has(row.id)) perDebitur.set(row.id, { row, daftar: [] });
      perDebitur.get(row.id).daftar.push(a);
    });

    // Tanggal order = tanggal perjanjian kredit (tanggal PK) debitur.
    // Dicari lewat pk_id, lalu lewat nomor rekening kredit bila pk_id kosong.
    const barisUnik = [...perDebitur.values()].map((v) => v.row);
    const pkIds = [...new Set(barisUnik.map((r) => r.pk_id).filter(Boolean))];
    const noreks = [...new Set(barisUnik.map((r) => r.norek).filter(Boolean))];
    const tglById = {};
    const tglByNorek = {};

    try {
      const [byId, byNorek] = await Promise.all([
        pkIds.length
          ? supabase
              .from("pk")
              .select("id,rekening_kredit,tanggal_pk")
              .in("id", pkIds)
          : { data: [] },
        noreks.length
          ? supabase
              .from("pk")
              .select("id,rekening_kredit,tanggal_pk")
              .in("rekening_kredit", noreks)
              .order("tanggal_pk", { ascending: false })
          : { data: [] },
      ]);

      (byId.data || []).forEach((p) => {
        if (p.tanggal_pk) tglById[p.id] = String(p.tanggal_pk).slice(0, 10);
      });

      (byNorek.data || []).forEach((p) => {
        if (p.tanggal_pk && !tglByNorek[p.rekening_kredit])
          tglByNorek[p.rekening_kredit] = String(p.tanggal_pk).slice(0, 10);
      });
    } catch (err) {
      console.error("Gagal mengambil tanggal PK:", err);
    }

    const baru = [];

    perDebitur.forEach(({ row, daftar }) => {
      const hasil = daftar.map(uraiAgunanPending);

      baru.push({
        id: uid(),
        pendingId: row.id,
        nama: toTitleCase(row.nama || ""),
        tanggalOrder: tglById[row.pk_id] || tglByNorek[row.norek] || "",
        order: tentukanOrder(hasil.map((h) => h.order)),
        agunan: hasil.map((h) => h.agunan),
      });
    });

    setDebitur((lama) => {
      const kosong =
        lama.length === 1 &&
        !lama[0].nama.trim() &&
        lama[0].agunan.every((a) => !a.nomor.trim() && !a.namaPemilik.trim());

      return [...(kosong ? [] : lama), ...baru];
    });

    const idNotaris = terpilih[0].row.notaris_id;

    if (idNotaris && notarisList.some((n) => n.id === idNotaris)) {
      setNotarisId(idNotaris);
    }

    setShowPicker(false);
  };

  // Otomatis memilih MKA berdasarkan unit aktif
  useEffect(() => {
    if (!mkaList.length) {
      setMkaId("");
      return;
    }

    if (!mkaList.some((p) => p.id === mkaId)) {
      setMkaId(mkaList[0].id);
    }
  }, [unitId, pegawai, mkaId]);

  // Mengisi data Notaris dari master
  useEffect(() => {
    if (!notaris) return;

    setNamaNotaris(notaris.nama_notaris || "");
    setKtpNotaris(notaris.nik || "");
    setJabatanNotaris(notaris.jabatan || "Notaris/PPAT");
    setAlamatNotaris(
      [notaris.kabupaten, notaris.provinsi].filter(Boolean).join(", "),
    );
  }, [notarisId, notaris]);

  const updateDebitur = (id, field, value) => {
    setDebitur((items) =>
      items.map((item) =>
        item.id === id ? { ...item, [field]: value } : item,
      ),
    );
  };

  const updateAgunan = (debiturId, agunanId, field, value) => {
    setDebitur((items) =>
      items.map((item) =>
        item.id === debiturId
          ? {
              ...item,
              agunan: item.agunan.map((a) =>
                a.id === agunanId ? { ...a, [field]: value } : a,
              ),
            }
          : item,
      ),
    );
  };

  const tambahDebitur = () => {
    setDebitur((items) => [...items, buatDebitur()]);
  };

  const hapusDebitur = (id) => {
    setDebitur((items) => items.filter((item) => item.id !== id));
  };

  const tambahAgunan = (debiturId) => {
    setDebitur((items) =>
      items.map((item) =>
        item.id === debiturId
          ? { ...item, agunan: [...item.agunan, buatAgunan()] }
          : item,
      ),
    );
  };

  const hapusAgunan = (debiturId, agunanId) => {
    setDebitur((items) =>
      items.map((item) =>
        item.id === debiturId
          ? {
              ...item,
              agunan: item.agunan.filter((a) => a.id !== agunanId),
            }
          : item,
      ),
    );
  };

  const resetForm = () => {
    setTanggal(today());

    setNomorMode("template");
    setNomor("500");
    setTahun(String(new Date().getFullYear()));
    setNomorManual("");

    setMkaId(mkaList[0]?.id || "");

    setNotarisId("");
    setNamaNotaris("");
    setKtpNotaris("");
    setJabatanNotaris("Notaris/PPAT");
    setAlamatNotaris("");

    setDebitur([buatDebitur()]);
    setError("");
  };

  // Membuat PDF
  const downloadPDF = async () => {
    if (!paperRef.current) {
      setError("Dokumen belum siap dibuat.");
      return;
    }

    if (!unitId || !tanggal) {
      setError("Unit dan tanggal serah terima harus diisi.");
      return;
    }

    if (!nomorSurat.trim()) {
      setError("Nomor surat harus diisi.");
      return;
    }

    if (nomorMode === "template" && (!nomor.trim() || !tahun.trim())) {
      setError("Nomor urut dan tahun surat harus diisi.");
      return;
    }

    if (!mka) {
      setError("Data MKA belum tersedia untuk unit ini.");
      return;
    }

    if (!namaPihakKedua.trim()) {
      setError("Nama Notaris/PPAT harus diisi.");
      return;
    }

    if (!debitur.length || debitur.some((item) => !item.nama.trim())) {
      setError("Nama seluruh debitur harus diisi.");
      return;
    }

    if (
      debitur.some(
        (item) =>
          !item.tanggalOrder ||
          !item.order ||
          !item.agunan.length ||
          item.agunan.some(
            (a) => !a.jenis || !a.nomor.trim() || !a.namaPemilik.trim(),
          ),
      )
    ) {
      setError(
        "Lengkapi tanggal order, jenis order, serta jenis, nomor, dan nama pada setiap agunan.",
      );
      return;
    }

    setDownloading(true);
    setError("");

    try {
      const logo = paperRef.current.querySelector(".bast-logo");

      if (logo && !logo.complete) {
        await new Promise((resolve, reject) => {
          logo.onload = resolve;
          logo.onerror = () => reject(new Error("Logo Mandiri gagal dimuat."));
        });
      }

      if (logo && logo.complete && logo.naturalWidth === 0) {
        throw new Error(
          "Logo Mandiri tidak ditemukan. Periksa public/images/mandiri-logo.png.",
        );
      }

      const safeNomor = nomorSurat.replace(/[^\w.-]/g, "_");

      const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
        import("html2canvas-pro"),
        import("jspdf"),
      ]);

      const kertas = paperRef.current;
      const potongan = hitungPotongan(kertas);

      const canvas = await html2canvas(kertas, {
        scale: 3,
        useCORS: true,
        allowTaint: false,
        backgroundColor: "#ffffff",
        logging: false,
        scrollX: 0,
        scrollY: 0,
        windowWidth: 794,
        windowHeight: 1123,
      });

      const f = canvas.width / kertas.getBoundingClientRect().width;
      const lebarHalaman = canvas.width;
      const tinggiHalaman = Math.round((lebarHalaman * 297) / 210);

      const pdf = new jsPDF({
        unit: "mm",
        format: "a4",
        orientation: "portrait",
        compress: true,
      });

      potongan.forEach((p, index) => {
        const halaman = document.createElement("canvas");

        halaman.width = lebarHalaman;
        halaman.height = tinggiHalaman;

        const ctx = halaman.getContext("2d");

        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, lebarHalaman, tinggiHalaman);

        const sy = Math.round(p.y0 * f);
        const sh = Math.max(1, Math.round((p.y1 - p.y0) * f));

        ctx.drawImage(
          canvas,
          0,
          sy,
          lebarHalaman,
          sh,
          0,
          Math.round(p.tujuan * f),
          lebarHalaman,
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

      pdf.save(`BAST_Notaris_${safeNomor}.pdf`);
    } catch (err) {
      console.error("Gagal membuat PDF:", err);
      setError(err?.message || "Gagal membuat PDF.");
    } finally {
      setDownloading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-64 items-center justify-center gap-2 text-gray-500">
        <Loader2 className="animate-spin" size={20} />
        Memuat data...
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-5xl space-y-4 p-3 sm:space-y-5 sm:p-5 lg:p-6">
      {/* HEADER HALAMAN */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-gray-900">BAST Notaris</h1>
          <p className="mt-1 text-sm text-gray-500">
            Berita acara serah terima dokumen kepada Notaris/PPAT.
          </p>
        </div>
      </div>

      {/* DATA SURAT */}
      <section className="rounded-2xl border border-gray-200 bg-white p-3 shadow-sm sm:p-5">
        <div className="mb-4 flex items-center gap-2">
          <div className="rounded-lg bg-blue-50 p-2 text-blue-700">
            <FileText size={18} />
          </div>
          <div>
            <h2 className="font-semibold text-gray-900">Data Berita Acara</h2>
            <p className="text-xs text-gray-500">
              Informasi surat dan pegawai.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Unit">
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

          <Field label="Tanggal serah terima">
            <input
              type="date"
              className={inputClass}
              value={tanggal}
              onChange={(e) => setTanggal(e.target.value)}
            />
          </Field>

          <Field label="Pegawai PIHAK PERTAMA (MKA)">
            <select
              className={inputClass}
              value={mkaId}
              onChange={(e) => setMkaId(e.target.value)}
            >
              {mkaList.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nama} — {p.nip || "-"}
                </option>
              ))}
            </select>
          </Field>
        </div>

        {/* NOMOR SURAT */}
        <div className="mt-5 border-t border-gray-200 pt-4">
          <p className="mb-3 text-sm font-semibold text-gray-800">
            Nomor Surat
          </p>

          <div className="mb-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setNomorMode("template")}
              className={`min-h-10 rounded-lg border px-4 text-sm font-medium ${
                nomorMode === "template"
                  ? "border-blue-700 bg-blue-50 text-blue-700"
                  : "border-gray-300 bg-white text-gray-600"
              }`}
            >
              Gunakan Template
            </button>

            <button
              type="button"
              onClick={() => setNomorMode("manual")}
              className={`min-h-10 rounded-lg border px-4 text-sm font-medium ${
                nomorMode === "manual"
                  ? "border-blue-700 bg-blue-50 text-blue-700"
                  : "border-gray-300 bg-white text-gray-600"
              }`}
            >
              Input Manual
            </button>
          </div>

          {nomorMode === "template" ? (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label="Nomor urut">
                  <input
                    className={inputClass}
                    value={nomor}
                    onChange={(e) => setNomor(e.target.value)}
                    placeholder="Contoh: 500"
                  />
                </Field>

                <Field label="Tahun">
                  <input
                    className={inputClass}
                    value={tahun}
                    onChange={(e) => setTahun(e.target.value)}
                    placeholder="Contoh: 2026"
                  />
                </Field>
              </div>

              <div className="mt-3 rounded-xl bg-gray-50 p-3">
                <p className="text-xs text-gray-500">
                  Nomor surat yang digunakan
                </p>
                <p className="mt-1 break-all font-semibold text-gray-800">
                  {nomorSurat}
                </p>
              </div>
            </>
          ) : (
            <>
              <Field label="Nomor surat lengkap">
                <input
                  className={inputClass}
                  value={nomorManual}
                  onChange={(e) => setNomorManual(e.target.value)}
                  placeholder="Ketik nomor surat lengkap sesuai format terbaru"
                />
              </Field>

              <div className="mt-3 rounded-xl bg-gray-50 p-3">
                <p className="text-xs text-gray-500">
                  Nomor surat yang digunakan
                </p>
                <p className="mt-1 break-all font-semibold text-gray-800">
                  {nomorSurat || "Belum diisi"}
                </p>
              </div>
            </>
          )}
        </div>
      </section>

      {/* DATA NOTARIS */}
      <section className="rounded-2xl border border-gray-200 bg-white p-3 shadow-sm sm:p-5">
        <h2 className="mb-1 font-semibold text-gray-900">
          Data Notaris / PPAT
        </h2>
        <p className="mb-4 text-xs text-gray-500">
          Pilih dari master atau isi secara manual.
        </p>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Pilih dari Master Notaris">
            <select
              className={inputClass}
              value={notarisId}
              onChange={(e) => setNotarisId(e.target.value)}
            >
              <option value="">Input manual</option>
              {notarisList.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.nama_notaris} — {n.kabupaten || ""}
                </option>
              ))}
            </select>
          </Field>

          <Field label="Nama Notaris">
            <input
              className={inputClass}
              value={namaNotaris}
              onChange={(e) => {
                setNotarisId("");
                setNamaNotaris(e.target.value);
              }}
              placeholder="Nama lengkap Notaris"
            />
          </Field>

          <Field label="NIK / Nomor KTP">
            <input
              className={inputClass}
              value={ktpNotaris}
              onChange={(e) => setKtpNotaris(e.target.value)}
              placeholder="Nomor NIK"
            />
          </Field>

          <Field label="Jabatan">
            <input
              className={inputClass}
              value={jabatanNotaris}
              onChange={(e) => setJabatanNotaris(e.target.value)}
              placeholder="Notaris/PPAT"
            />
          </Field>

          <div className="sm:col-span-2">
            <Field label="Alamat Notaris">
              <textarea
                className={inputClass}
                rows={2}
                value={alamatNotaris}
                onChange={(e) => setAlamatNotaris(e.target.value)}
                placeholder="Alamat lengkap Notaris"
              />
            </Field>
          </div>
        </div>
      </section>

      {/* DEBITUR DAN AGUNAN */}
      <section className="space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-semibold text-gray-900">Debitur dan Agunan</h2>
            <p className="text-xs text-gray-500">
              Setiap debitur dapat memiliki lebih dari satu agunan.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:flex">
            <button
              type="button"
              onClick={() => setShowPicker(true)}
              disabled={!unitId}
              className="flex min-h-11 items-center justify-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 text-sm font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-50"
            >
              <ListChecks size={17} />
              Ambil dari Pending Notaris
            </button>

            <button
              type="button"
              onClick={tambahDebitur}
              className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 text-sm font-semibold text-white"
            >
              <Plus size={17} />
              Tambah Debitur
            </button>
          </div>
        </div>

        {debitur.map((item, index) => (
          <div
            key={item.id}
            className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm"
          >
            <div className="flex items-center justify-between gap-2 border-b bg-gray-50 px-3 py-3 sm:px-4">
              <div>
                <p className="font-semibold text-gray-900">
                  Debitur {index + 1}
                </p>
                <p className="text-xs text-gray-500">
                  {item.agunan.length} agunan
                </p>
              </div>

              {debitur.length > 1 && (
                <button
                  type="button"
                  onClick={() => hapusDebitur(item.id)}
                  className="flex min-h-9 items-center gap-1 rounded-lg px-2 text-sm font-medium text-red-600 hover:bg-red-50"
                >
                  <Trash2 size={15} />
                  Hapus
                </button>
              )}
            </div>

            <div className="space-y-4 p-3 sm:p-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label="Nama debitur">
                  <input
                    className={inputClass}
                    value={item.nama}
                    onChange={(e) =>
                      updateDebitur(
                        item.id,
                        "nama",
                        toTitleCase(e.target.value),
                      )
                    }
                    placeholder="Nama lengkap debitur"
                  />
                </Field>

                <div>
                  <Field label="Tanggal order (tanggal perjanjian kredit)">
                    <input
                      type="date"
                      className={inputClass}
                      value={item.tanggalOrder}
                      onChange={(e) =>
                        updateDebitur(item.id, "tanggalOrder", e.target.value)
                      }
                    />
                  </Field>

                  {item.pendingId && !item.tanggalOrder && (
                    <p className="mt-1.5 text-xs text-amber-700">
                      Tanggal perjanjian kredit belum ada di database PK. Isi
                      manual.
                    </p>
                  )}
                </div>

                <div className="sm:col-span-2">
                  <Field label="Jenis order">
                    <select
                      className={inputClass}
                      value={item.order}
                      onChange={(e) =>
                        updateDebitur(item.id, "order", e.target.value)
                      }
                    >
                      {[
                        ...new Set([
                          "APHT",
                          "SKMHT",
                          "ROYA",
                          "BALIK NAMA",
                          "APHT + ROYA",
                          "LAINNYA",
                          item.order,
                        ]),
                      ].map((v) => (
                        <option key={v} value={v}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>
              </div>

              {/* AGUNAN */}
              <div className="border-t pt-4">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-gray-800">
                      Agunan
                    </h3>
                    <p className="text-xs text-gray-500">
                      Isi data sertifikat yang akan diserahkan.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => tambahAgunan(item.id)}
                    className="flex min-h-9 items-center gap-1 rounded-lg border border-blue-200 px-3 text-xs font-semibold text-blue-700 hover:bg-blue-50"
                  >
                    <Plus size={15} />
                    Tambah
                  </button>
                </div>

                <div className="space-y-3">
                  {item.agunan.map((a, agunanIndex) => (
                    <div
                      key={a.id}
                      className="rounded-xl border border-gray-200 bg-gray-50 p-3"
                    >
                      <div className="mb-3 flex items-center justify-between">
                        <span className="text-xs font-semibold text-gray-600">
                          Agunan {agunanIndex + 1}
                        </span>

                        {item.agunan.length > 1 && (
                          <button
                            type="button"
                            onClick={() => hapusAgunan(item.id, a.id)}
                            className="flex items-center gap-1 text-xs font-medium text-red-600"
                          >
                            <Trash2 size={14} />
                            Hapus
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <Field label="Jenis sertifikat">
                          <select
                            className={inputClass}
                            value={a.jenis}
                            onChange={(e) =>
                              updateAgunan(
                                item.id,
                                a.id,
                                "jenis",
                                e.target.value,
                              )
                            }
                          >
                            {[...new Set([...JENIS_SERTIFIKAT, a.jenis])].map(
                              (v) => (
                              <option key={v} value={v}>
                                {v}
                              </option>
                            ))}
                          </select>
                        </Field>

                        <Field label="Nomor sertifikat">
                          <input
                            className={inputClass}
                            value={a.nomor}
                            onChange={(e) =>
                              updateAgunan(
                                item.id,
                                a.id,
                                "nomor",
                                e.target.value,
                              )
                            }
                            placeholder="Contoh: 112"
                          />
                        </Field>

                        <Field label="Atas nama">
                          <div className="space-y-2">
                            <input
                              className={inputClass}
                              value={a.namaPemilik}
                              onChange={(e) =>
                                updateAgunan(
                                  item.id,
                                  a.id,
                                  "namaPemilik",
                                  toTitleCase(e.target.value),
                                )
                              }
                              placeholder="Nama pada sertifikat"
                            />

                            <button
                              type="button"
                              onClick={() =>
                                updateAgunan(
                                  item.id,
                                  a.id,
                                  "namaPemilik",
                                  item.nama,
                                )
                              }
                              disabled={!item.nama.trim()}
                              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 text-xs font-semibold text-blue-700 hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              <Copy size={13} />
                              Samakan dengan Nama Debitur
                            </button>
                          </div>
                        </Field>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        ))}
      </section>

      {/* PRATINJAU */}
      <section className="rounded-2xl border border-gray-200 bg-white p-3 shadow-sm sm:p-5"
      >
        <div className="mb-3">
          <h2 className="font-semibold text-gray-900">Pratinjau Surat</h2>
          <p className="text-xs text-gray-500">
            Tampilan ini sama dengan PDF yang akan diunduh.
          </p>
        </div>

        <PreviewKertas>
          <BastPaper d={docProps} preview />
        </PreviewKertas>
      </section>

      {/* TOMBOL DI BAWAH */}
      <div className="sticky bottom-2 z-10 space-y-2 rounded-2xl border border-gray-200 bg-white/95 p-3 shadow-lg backdrop-blur">
        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <div className="grid grid-cols-2 gap-2 sm:flex sm:justify-end">
          <button
            type="button"
            onClick={resetForm}
            disabled={downloading}
            className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-gray-300 bg-white px-5 text-sm font-medium text-gray-700 disabled:opacity-60"
          >
            <RotateCcw size={16} />
            Reset
          </button>

          <button
            type="button"
            onClick={downloadPDF}
            disabled={downloading}
            className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-blue-700 px-5 text-sm font-semibold text-white disabled:opacity-60"
          >
            {downloading ? (
              <>
                <Loader2 size={16} className="animate-spin" />
                Membuat PDF...
              </>
            ) : (
              <>
                <Download size={16} />
                Download PDF
              </>
            )}
          </button>
        </div>
      </div>

      {/* SALINAN TERSEMBUNYI UNTUK PDF */}
      <BastPaper ref={paperRef} d={docProps} />

      {showPicker && (
        <PendingPicker
          unitId={unitId}
          notarisList={notarisList}
          notarisAktif={notarisId}
          sudahDipakai={sudahDipakai}
          onAdd={tambahDariPending}
          onClose={() => setShowPicker(false)}
        />
      )}

      <style jsx global>{`
        .bast-paper {
          position: fixed;
          top: 0;
          left: -20000px;
          display: block;
          width: 210mm;
          min-height: 297mm;
          padding: 12mm 13mm 12mm;
          box-sizing: border-box;
          background: #ffffff;
          color: #000000;
          font-family: Arial, Helvetica, sans-serif;
          font-size: 10.5pt;
          line-height: 1.3;
          z-index: -1;
        }

        .bast-paper * {
          box-sizing: border-box;
        }

        /* HEADER */
        .bast-header {
          position: relative;
          width: 100%;
          min-height: 43mm;
          margin-bottom: 2mm;
          padding-top: 0;
        }

        /* JUDUL DITURUNKAN, TETAP DI TENGAH */
        .bast-title-area {
          width: 100%;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: flex-start;
          text-align: center;
          padding-top: 14mm;
        }

        .bast-title {
          width: 100%;
          text-align: center;
          font-size: 12pt;
          line-height: 1.35;
          font-weight: normal;
        }

        .bast-title-bold {
          font-weight: bold;
          text-decoration: underline;
          text-underline-offset: 1px;
        }

        .bast-nomor {
          margin-top: 2mm;
          text-align: center;
          font-size: 10pt;
          line-height: 1.3;
        }

        /* LOGO MANDIRI DIPERBESAR */
        .bast-company {
          position: absolute;
          top: -8mm;
          right: 0;
          width: 65mm;
          text-align: right;
          font-size: 6.5pt;
          line-height: 1.22;
          font-weight: bold;
          z-index: 10;
        }

        .bast-logo {
          display: block;
          width: 65mm;
          height: 25mm;
          object-fit: contain;
          object-position: right center;
          margin: 0 0 1mm auto;
        }

        .bast-company-name {
          font-weight: bold;
          font-size: 6.5pt;
        }

        /* PEMBUKAAN */
        .bast-paragraph {
          text-align: justify;
          line-height: 1.4;
          margin: 0;
          font-size: 10.5pt;
        }

        .bast-opening {
          margin-top: 0;
          margin-bottom: 4mm;
        }

        /* IDENTITAS PIHAK */
        .bast-identity {
          font-size: 10.5pt;
          line-height: 1.35;
        }

        .bast-party-one {
          margin-top: 2mm;
        }

        .bast-party-two {
          margin-top: 3mm;
        }

        .bast-identity-row {
          display: grid;
          grid-template-columns: 8mm 25mm 4mm minmax(0, 1fr);
          align-items: start;
          min-height: 5mm;
        }

        .bast-identity-row > span:last-child {
          overflow-wrap: anywhere;
        }

        .bast-identity-closing {
          margin-top: 1mm;
        }

        .bast-intro-table {
          margin-top: 4mm;
          margin-bottom: 2mm;
          font-size: 10.5pt;
        }

        /* KETENTUAN */
        .bast-clauses {
          margin-top: 1mm;
          margin-bottom: 3mm;
          font-size: 10.5pt;
          text-align: justify;
          line-height: 1.35;
        }

        .bast-clause {
          display: grid;
          grid-template-columns: 7mm minmax(0, 1fr);
          align-items: start;
          margin-bottom: 1.5mm;
        }

        .bast-clause > span:first-child {
          text-align: left;
        }

        .bast-clause > span:last-child {
          text-align: justify;
        }

        /* TABEL */
        .bast-table {
          width: 100%;
          border-collapse: collapse;
          table-layout: fixed;
          font-family: "Times New Roman", serif;
          font-size: 9pt;
          margin-top: 3mm;
          color: #000000;
          border: 0.35px solid #777777;
        }

        .bast-table th,
        .bast-table td {
          border: 0.35px solid #777777;
          padding: 1.8mm 1.3mm;
          vertical-align: top;
          overflow-wrap: anywhere;
          word-break: normal;
        }

        .bast-table th {
          background: #92d050;
          text-align: center;
          vertical-align: middle;
          font-weight: bold;
          font-size: 9pt;
          padding: 2mm 1mm;
        }

        .bast-table .col-no {
          width: 6%;
        }

        .bast-table .col-nama {
          width: 21%;
        }

        .bast-table .col-tanggal {
          width: 13%;
        }

        .bast-table .col-order {
          width: 25%;
        }

        .bast-table .col-uraian {
          width: 35%;
        }

        .bast-table td {
          line-height: 1.3;
        }

        .bast-center {
          text-align: center;
          vertical-align: top !important;
        }

        .bast-uraian {
          white-space: pre-line;
          text-align: left;
          vertical-align: top !important;
          line-height: 1.4;
        }

        /* PENUTUP */
        .bast-akhir {
          break-inside: avoid;
          page-break-inside: avoid;
        }

        .bast-closing {
          margin-top: 4mm;
          margin-bottom: 0;
          font-size: 10.5pt;
          text-align: justify;
          line-height: 1.4;
        }

        /* TANDA TANGAN */
        .bast-signatures {
          display: grid;
          grid-template-columns: 1fr 1fr;
          column-gap: 22mm;
          width: 100%;
          margin-top: 11mm;
          text-align: center;
          font-size: 10pt;
          page-break-inside: avoid;
          break-inside: avoid;
        }

        .bast-signature-party {
          min-width: 0;
          text-align: center;
        }

        .bast-signature-heading {
          font-weight: bold;
          margin-bottom: 1mm;
        }

        .bast-signature-unit {
          font-size: 10pt;
          font-weight: normal;
        }

        .bast-signature-space {
          height: 23mm;
        }

        .bast-signature-name {
          display: inline-block;
          min-width: 35mm;
          font-weight: bold;
          text-decoration: underline;
          text-underline-offset: 2px;
        }

        /* Pratinjau: tampil di halaman, bukan di luar layar */
        .bast-paper.bast-preview {
          position: relative;
          top: auto;
          left: auto;
          z-index: auto;
          box-shadow: 0 1px 6px rgba(0, 0, 0, 0.25);
        }

        @media print {
          .bast-paper {
            position: static;
            left: auto;
            top: auto;
            z-index: auto;
          }
        }
      `}</style>
    </div>
  );
}
