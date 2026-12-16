"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import JSZip from "jszip";
import {
  AlertCircle,
  Check,
  Clock3,
  Download,
  Eye,
  FileSpreadsheet,
  Loader2,
  MessageCircle,
  RefreshCw,
  Trash2,
  UploadCloud,
  Users,
} from "lucide-react";

import { supabase } from "@/lib/supabase";
import { useUnit } from "@/components/UnitContext";

/* ==== LOGIKA EXCEL (diuji terpisah, tanpa React) ==== */

const UNIT_FILE = [
  {
    value: "JKK1",
    nama: "Jambi Kuamang Kuning 1",
    id: "e2b50285-3bd4-4f78-bbde-c299f92ae1e8",
  },
  {
    value: "JKK2",
    nama: "Jambi Kuamang Kuning 2",
    id: "0baec32b-1845-45f3-bcc0-d2202b0b5976",
  },
];
const KODE_KAWASAN = "K04110";
const ADA_REK_SUPOSE = "Tidak";
const STATUS_DEBITUR = ["Menikah", "Belum Menikah", "Janda", "Duda"];
const XLSX_MIME =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const SATU_HARI = 24 * 60 * 60 * 1000;
const BUCKET_SEMENTARA = "update-japs-temp";
const BATAS_DETIK = 10 * 60;

const normalisasi = (v) =>
  String(v ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

function decodeXml(s) {
  return String(s)
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/g, "&");
}

function escXml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function kolomKeIndeks(col) {
  let n = 0;
  for (const ch of col) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n;
}

function atribut(teks, nama) {
  const m = new RegExp(`\\b${nama}="([^"]*)"`).exec(teks);
  return m ? decodeXml(m[1]) : "";
}

function bacaSharedStrings(xml) {
  const hasil = [];
  const re = /<si\b[^>]*?(?:\/>|>([\s\S]*?)<\/si>)/g;
  let m;
  while ((m = re.exec(xml))) {
    let teks = "";
    if (m[1]) {
      const tr = /<t\b[^>]*>([\s\S]*?)<\/t>/g;
      let x;
      while ((x = tr.exec(m[1]))) teks += x[1];
    }
    hasil.push(decodeXml(teks));
  }
  return hasil;
}

function bacaSheet(xml, ss) {
  const baris = new Map();
  const rowRe = /<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g;
  let rm;
  while ((rm = rowRe.exec(xml))) {
    const nomor = Number(atribut(rm[1], "r"));
    if (!nomor || !rm[2]) continue;
    const sel = new Map();
    const cRe = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
    let cm;
    while ((cm = cRe.exec(rm[2]))) {
      if (cm[2] == null) continue;
      const ref = /\br="([A-Z]+)\d+"/.exec(cm[1]);
      if (!ref) continue;
      const tipe = atribut(cm[1], "t");
      let nilai = "";
      if (tipe === "inlineStr") {
        const tr = /<t\b[^>]*>([\s\S]*?)<\/t>/g;
        let x;
        while ((x = tr.exec(cm[2]))) nilai += x[1];
        nilai = decodeXml(nilai);
      } else {
        const v = /<v>([\s\S]*?)<\/v>/.exec(cm[2]);
        if (v) nilai = tipe === "s" ? (ss[Number(v[1])] ?? "") : decodeXml(v[1]);
      }
      sel.set(ref[1], nilai);
    }
    baris.set(nomor, sel);
  }
  return baris;
}

function daftarSheet(workbookXml, relsXml) {
  const rel = {};
  const relRe = /<Relationship\b([^>]*?)\/>/g;
  let r;
  while ((r = relRe.exec(relsXml))) {
    rel[atribut(r[1], "Id")] = atribut(r[1], "Target");
  }
  const hasil = [];
  const shRe = /<sheet\b([^>]*?)\/>/g;
  let s;
  while ((s = shRe.exec(workbookXml))) {
    const target = rel[atribut(s[1], "r:id")];
    if (!target) continue;
    hasil.push({
      nama: atribut(s[1], "name"),
      tersembunyi: /^(hidden|veryHidden)$/.test(atribut(s[1], "state")),
      path: target.startsWith("/")
        ? target.slice(1)
        : `xl/${target.replace(/^\.\//, "")}`,
    });
  }
  return hasil;
}

const KOLOM_WAJIB = {
  unit: "unit",
  nama: "nama debitur",
  kawasan: "kode kawasan",
  agen: "kode agen",
  rekening: "ada rekening supose",
  status: "status debitur",
};

function cariJudul(baris) {
  for (let rn = 1; rn <= 8; rn++) {
    const sel = baris.get(rn);
    if (!sel) continue;
    const label = new Map();
    for (const [col, v] of sel) label.set(normalisasi(v), col);
    const kolom = {};
    let lengkap = true;
    for (const [kunci, teks] of Object.entries(KOLOM_WAJIB)) {
      // ejaan "SUPOSE" pada contoh dan "SUPPOSE" dianggap sama
      const col =
        label.get(teks) ||
        (kunci === "rekening" ? label.get("ada rekening suppose") : undefined);
      if (!col) {
        lengkap = false;
        break;
      }
      kolom[kunci] = col;
    }
    if (lengkap) {
      for (const [teks, col] of label) {
        if (teks === "jenis produk akuisisi") kolom.produk = col;
      }
      return { nomor: rn, kolom };
    }
  }
  return null;
}

async function bacaWorkbook(buf) {
  const zip = await JSZip.loadAsync(buf);
  const wbFile = zip.file("xl/workbook.xml");
  const relFile = zip.file("xl/_rels/workbook.xml.rels");
  if (!wbFile || !relFile) throw new Error("File bukan Excel .xlsx yang valid.");

  const sheets = daftarSheet(
    await wbFile.async("string"),
    await relFile.async("string"),
  );
  const ssFile = zip.file("xl/sharedStrings.xml");
  const ss = ssFile ? bacaSharedStrings(await ssFile.async("string")) : [];

  // Sheet DETAIL dulu, lalu sheet tampak lainnya. Sheet tersembunyi dilewati.
  const urut = [...sheets]
    .filter((s) => !s.tersembunyi)
    .sort((a, b) => (normalisasi(b.nama) === "detail") - (normalisasi(a.nama) === "detail"));

  for (const sheet of urut) {
    const f = zip.file(sheet.path);
    if (!f) continue;
    const baris = bacaSheet(await f.async("string"), ss);
    const judul = cariJudul(baris);
    if (!judul) continue;

    const { kolom } = judul;
    const petaUnit = new Map(UNIT_FILE.map((u) => [normalisasi(u.nama), u.value]));
    const rows = [];
    const unitMirip = new Set();
    for (const rn of [...baris.keys()].sort((a, b) => a - b)) {
      if (rn <= judul.nomor) continue;
      const sel = baris.get(rn);
      const unit = sel.get(kolom.unit) ?? "";
      if (normalisasi(unit).includes("kuamang")) unitMirip.add(unit.trim());
      const unitBaris = petaUnit.get(normalisasi(unit));
      if (!unitBaris) continue;
      rows.push({
        row: rn,
        unit: unitBaris,
        nama: String(sel.get(kolom.nama) ?? "").trim(),
        produk: kolom.produk ? String(sel.get(kolom.produk) ?? "").trim() : "",
      });
    }
    return {
      sheetPath: sheet.path,
      sheetNama: sheet.nama,
      kolom,
      judulBaris: judul.nomor,
      rows,
      unitMirip: [...unitMirip],
    };
  }
  throw new Error(
    "Kolom UNIT, NAMA DEBITUR, KODE KAWASAN, KODE AGEN, ADA REKENING SUPOSE, dan STATUS DEBITUR tidak ditemukan. Pastikan memakai format file Update JAPS.",
  );
}

function isiSel(xmlBaris, col, rn, jenis, nilai) {
  const ref = `${col}${rn}`;
  const re = new RegExp(`<c r="${ref}"([^>]*?)(?:\\/>|>[\\s\\S]*?<\\/c>)`);
  const ada = re.exec(xmlBaris);
  const gaya = ada ? (/\bs="\d+"/.exec(ada[1]) || [""])[0] : "";
  const s = gaya ? ` ${gaya}` : "";
  const sel =
    jenis === "angka"
      ? `<c r="${ref}"${s}><v>${nilai}</v></c>`
      : `<c r="${ref}"${s} t="inlineStr"><is><t>${escXml(nilai)}</t></is></c>`;
  if (ada) return xmlBaris.replace(re, () => sel);

  const idx = kolomKeIndeks(col);
  const cre = /<c r="([A-Z]+)\d+"/g;
  let cm;
  let pos = -1;
  while ((cm = cre.exec(xmlBaris))) {
    if (kolomKeIndeks(cm[1]) > idx) {
      pos = cm.index;
      break;
    }
  }
  if (pos < 0) pos = xmlBaris.lastIndexOf("</row>");
  return xmlBaris.slice(0, pos) + sel + xmlBaris.slice(pos);
}

/* Hanya sel Q, S, U, V pada baris terpilih yang diubah. Sheet lain, rumus,
 * validasi data, dan format tidak disentuh. */
async function tulisWorkbook(buf, info, isian) {
  const zip = await JSZip.loadAsync(buf);
  let xml = await zip.file(info.sheetPath).async("string");
  const { kolom } = info;

  for (const item of isian) {
    const re = new RegExp(
      `<row r="${item.row}"[^>]*?(?<!/)>[\\s\\S]*?<\\/row>`,
    );
    const ada = re.exec(xml);
    if (!ada) throw new Error(`Baris ${item.row} tidak ditemukan di file.`);
    let baris = ada[0];
    baris = isiSel(baris, kolom.kawasan, item.row, "teks", KODE_KAWASAN);
    baris = /^\d+$/.test(item.kodeAgen)
      ? isiSel(baris, kolom.agen, item.row, "angka", item.kodeAgen)
      : isiSel(baris, kolom.agen, item.row, "teks", item.kodeAgen);
    baris = isiSel(baris, kolom.rekening, item.row, "teks", ADA_REK_SUPOSE);
    baris = isiSel(baris, kolom.status, item.row, "teks", item.status);
    xml = xml.replace(re, () => baris);
  }
  zip.file(info.sheetPath, xml);

  // Agar kolom rumus (kawasan, nama agen) dihitung ulang saat file dibuka.
  const wbFile = zip.file("xl/workbook.xml");
  const wb = (await wbFile.async("string")).replace(
    /<calcPr\b([^>]*?)\/>/,
    (m, a) => (/fullCalcOnLoad=/.test(a) ? m : `<calcPr${a} fullCalcOnLoad="1"/>`),
  );
  zip.file("xl/workbook.xml", wb);

  return zip.generateAsync({
    type: "blob",
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
    mimeType: XLSX_MIME,
  });
}

/* ==== AKHIR LOGIKA EXCEL ==== */

const K_FILE = "josjis:update-japs:file";
const K_SEL = "josjis:update-japs:sel";

function bufKeBase64(buf) {
  const bytes = new Uint8Array(buf);
  let biner = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    biner += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  }
  return btoa(biner);
}

function base64KeBuf(b64) {
  const biner = atob(b64);
  const bytes = new Uint8Array(biner.length);
  for (let i = 0; i < biner.length; i++) bytes[i] = biner.charCodeAt(i);
  return bytes.buffer;
}

function hapusPenyimpanan() {
  try {
    sessionStorage.removeItem(K_FILE);
    sessionStorage.removeItem(K_SEL);
  } catch {
    /* penyimpanan tidak tersedia */
  }
}

function bacaPenyimpanan() {
  try {
    const mentah = sessionStorage.getItem(K_FILE);
    if (!mentah) return null;
    const data = JSON.parse(mentah);
    if (!data || Date.now() > data.expiresAt) {
      hapusPenyimpanan();
      return data ? { kedaluwarsa: true } : null;
    }
    return data;
  } catch {
    return null;
  }
}

function jamTanggal(ms) {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(ms));
}

function Toast({ toast, onClose }) {
  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(onClose, 4500);
    return () => clearTimeout(t);
  }, [toast, onClose]);

  if (!toast) return null;
  const merah = toast.tipe === "error";
  return (
    <div className="fixed inset-x-3 top-4 z-[80] mx-auto max-w-md">
      <div
        role="status"
        className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm shadow-lg ${
          merah
            ? "border-red-200 bg-red-50 text-red-800"
            : "border-emerald-200 bg-emerald-50 text-emerald-800"
        }`}
      >
        {merah ? (
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
        ) : (
          <Check className="mt-0.5 h-4 w-4 shrink-0" />
        )}
        <span className="min-w-0 break-words">{toast.pesan}</span>
      </div>
    </div>
  );
}

function Tile({ label, nilai, ikon: Ikon, aksen }) {
  return (
    <div className="flex flex-col items-start gap-2 rounded-2xl border border-zinc-200 bg-white p-3 shadow-sm sm:flex-row sm:items-center sm:gap-3 sm:p-4">
      <div className={`rounded-xl p-2 sm:p-2.5 ${aksen}`}>
        <Ikon className="h-5 w-5" />
      </div>
      <div className="min-w-0">
        <p className="text-xs text-zinc-500">{label}</p>
        <p className="text-xl font-bold text-zinc-900">{nilai}</p>
      </div>
    </div>
  );
}

const selectClass =
  "h-11 w-full min-w-0 rounded-xl border border-zinc-200 bg-white px-3 text-sm text-zinc-900 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100 disabled:bg-zinc-50";

export default function UpdateJapsPage() {
  const { activeUnit } = useUnit();
  const aktif = activeUnit?.value;
  const unitAktif = UNIT_FILE.find((u) => u.value === aktif) || null;

  const [info, setInfo] = useState(null);
  const [meta, setMeta] = useState(null);
  const [pilihan, setPilihan] = useState({});
  const [mksList, setMksList] = useState([]);
  const [mksError, setMksError] = useState("");
  const [memuatMks, setMemuatMks] = useState(true);
  const [membaca, setMembaca] = useState(false);
  const [error, setError] = useState("");
  const [sibuk, setSibuk] = useState("");
  const [toast, setToast] = useState(null);
  const [seret, setSeret] = useState(false);
  const [fileSiap, setFileSiap] = useState(null);
  const [bisaBagikan, setBisaBagikan] = useState(true);
  const [shareGagal, setShareGagal] = useState(false);
  const [ponsel, setPonsel] = useState(null);

  const bufRef = useRef(null);
  const inputRef = useRef(null);
  const tutupToast = useCallback(() => setToast(null), []);
  const tampilToast = (pesan, tipe = "ok") => setToast({ pesan, tipe });

  const muatMks = useCallback(async () => {
    setMemuatMks(true);
    setMksError("");
    try {
      const [mks, pegawai] = await Promise.all([
        supabase.from("mks").select("id,pegawai_id,kode_agen"),
        supabase
          .from("pegawai")
          .select("id,nama,aktif,unit_id")
          .in(
            "unit_id",
            UNIT_FILE.map((u) => u.id),
          ),
      ]);
      if (mks.error) throw mks.error;
      if (pegawai.error) throw pegawai.error;

      const peta = new Map((pegawai.data || []).map((p) => [p.id, p]));
      const unitDariId = new Map(UNIT_FILE.map((u) => [u.id, u.value]));
      const daftar = (mks.data || [])
        .map((m) => ({ m, p: peta.get(m.pegawai_id) }))
        .filter(({ p }) => p && p.aktif !== false)
        .map(({ m, p }) => ({
          id: m.id,
          nama: p.nama,
          unit: unitDariId.get(p.unit_id),
          kodeAgen: String(m.kode_agen || "").trim(),
        }))
        .sort((a, b) => a.nama.localeCompare(b.nama));
      setMksList(daftar);
    } catch (e) {
      setMksError(e?.message || "Daftar MKS gagal dimuat.");
    } finally {
      setMemuatMks(false);
    }
  }, []);

  useEffect(() => {
    muatMks();
  }, [muatMks]);

  /* Pulihkan file yang tersimpan sementara (sessionStorage, maksimal 1 hari). */
  useEffect(() => {
    let batal = false;
    (async () => {
      const data = bacaPenyimpanan();
      if (!data) return;
      if (data.kedaluwarsa) {
        tampilToast("File sementara sudah lewat 1 hari dan dihapus.", "error");
        return;
      }
      try {
        const buf = base64KeBuf(data.b64);
        const hasil = await bacaWorkbook(buf);
        if (batal) return;
        let simpan = {};
        try {
          simpan = JSON.parse(sessionStorage.getItem(K_SEL) || "{}") || {};
        } catch {
          simpan = {};
        }
        bufRef.current = buf;
        setInfo(hasil);
        setPilihan(simpan);
        setMeta({
          nama: data.nama,
          savedAt: data.savedAt,
          expiresAt: data.expiresAt,
          tersimpan: true,
        });
      } catch {
        hapusPenyimpanan();
      }
    })();
    return () => {
      batal = true;
    };
  }, []);

  /* Simpan pilihan MKS dan status agar tidak hilang saat halaman dimuat ulang. */
  useEffect(() => {
    if (!meta?.tersimpan) return;
    try {
      sessionStorage.setItem(K_SEL, JSON.stringify(pilihan));
    } catch {
      /* diabaikan */
    }
  }, [pilihan, meta]);

  const buang = useCallback(() => {
    hapusPenyimpanan();
    bufRef.current = null;
    setInfo(null);
    setMeta(null);
    setPilihan({});
    setError("");
  }, []);

  /* Hapus otomatis saat melewati batas 1 hari. */
  useEffect(() => {
    if (!meta?.expiresAt) return undefined;
    const sisa = Math.min(meta.expiresAt - Date.now(), 2 ** 31 - 1);
    const t = setTimeout(
      () => {
        buang();
        tampilToast("File sementara sudah lewat 1 hari dan dihapus.", "error");
      },
      Math.max(sisa, 0),
    );
    return () => clearTimeout(t);
  }, [meta?.expiresAt, buang]);

  const prosesFile = async (file) => {
    if (!file) return;
    setError("");
    if (!/\.xlsx$/i.test(file.name)) {
      setError("Gunakan file Excel berformat .xlsx.");
      return;
    }
    setMembaca(true);
    try {
      const buf = await file.arrayBuffer();
      const hasil = await bacaWorkbook(buf);
      bufRef.current = buf;

      const sekarang = Date.now();
      const baru = {
        nama: file.name,
        savedAt: sekarang,
        expiresAt: sekarang + SATU_HARI,
        tersimpan: false,
      };
      hapusPenyimpanan();
      try {
        sessionStorage.setItem(
          K_FILE,
          JSON.stringify({ ...baru, b64: bufKeBase64(buf) }),
        );
        baru.tersimpan = true;
      } catch {
        tampilToast(
          "File terlalu besar untuk disimpan sementara. Tetap bisa diproses selama halaman ini terbuka.",
          "error",
        );
      }
      setInfo(hasil);
      setMeta(baru);
      setPilihan({});
      const jumlahAktif = hasil.rows.filter((r) => r.unit === aktif).length;
      tampilToast(
        jumlahAktif > 0
          ? `Ditemukan ${jumlahAktif} data ${unitAktif?.nama || "unit aktif"}.`
          : `Tidak ada data ${unitAktif?.nama || "unit aktif"} di file ini.`,
        jumlahAktif > 0 ? "ok" : "error",
      );
    } catch (e) {
      setError(e?.message || "File tidak bisa dibaca.");
    } finally {
      setMembaca(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const mksPeta = useMemo(
    () => new Map(mksList.map((m) => [m.id, m])),
    [mksList],
  );
  const mksAktif = useMemo(
    () => mksList.filter((m) => m.unit === aktif),
    [mksList, aktif],
  );

  const semuaBaris = useMemo(
    () =>
      (info?.rows || []).map((r) => {
        const p = pilihan[r.row] || {};
        const mks = p.mksId ? mksPeta.get(p.mksId) : null;
        return {
          ...r,
          mksId: p.mksId || "",
          status: p.status || "",
          mks,
          kodeAgen: mks?.kodeAgen || "",
          lengkap: Boolean(mks && mks.kodeAgen && p.status),
        };
      }),
    [info, pilihan, mksPeta],
  );

  const baris = useMemo(
    () => semuaBaris.filter((b) => b.unit === aktif),
    [semuaBaris, aktif],
  );
  const barisLain = useMemo(
    () => semuaBaris.filter((b) => b.unit !== aktif),
    [semuaBaris, aktif],
  );
  const unitLain = UNIT_FILE.find((u) => u.value !== aktif);

  const jumlahLengkap = baris.filter((b) => b.lengkap).length;
  const semuaLengkap = baris.length > 0 && jumlahLengkap === baris.length;
  /* Yang ditulis ke Excel: baris lengkap milik unit aktif dan unit lain. */
  const barisTulis = semuaBaris.filter((b) => b.lengkap);

  const ubah = (rn, patch) =>
    setPilihan((prev) => ({ ...prev, [rn]: { ...prev[rn], ...patch } }));

  useEffect(() => {
    setPonsel(/Android|iPhone|iPad|iPod/i.test(navigator.userAgent));
    try {
      const uji = new File(["x"], "uji.xlsx", { type: XLSX_MIME });
      setBisaBagikan(Boolean(navigator.canShare?.({ files: [uji] })));
    } catch {
      setBisaBagikan(false);
    }
  }, []);

  /* Siapkan file hasil lebih awal supaya tombol kirim langsung bisa dipakai. */
  const tandaTulis = barisTulis
    .map((b) => `${b.row}:${b.kodeAgen}:${b.status}`)
    .join("|");
  useEffect(() => {
    if (!info || !bufRef.current || !semuaLengkap) {
      setFileSiap(null);
      return undefined;
    }
    let batal = false;
    (async () => {
      try {
        const blob = await tulisWorkbook(
          bufRef.current,
          info,
          barisTulis.map((b) => ({
            row: b.row,
            kodeAgen: b.kodeAgen,
            status: b.status,
          })),
        );
        if (!batal) {
          setFileSiap(
            new File([blob], meta?.nama || "Update JAPS.xlsx", {
              type: XLSX_MIME,
            }),
          );
        }
      } catch {
        if (!batal) setFileSiap(null);
      }
    })();
    return () => {
      batal = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [info, semuaLengkap, tandaTulis, meta?.nama]);

  const buatFile = async () => {
    const blob = await tulisWorkbook(
      bufRef.current,
      info,
      barisTulis.map((b) => ({
        row: b.row,
        kodeAgen: b.kodeAgen,
        status: b.status,
      })),
    );
    // Nama file tetap sama dengan file yang diunggah.
    return { blob, nama: meta?.nama || "Update JAPS.xlsx" };
  };

  const unduh = (blob, nama) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = nama;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  const aksiUnduh = async () => {
    if (!semuaLengkap || sibuk) return;
    setSibuk("unduh");
    try {
      const { blob, nama } = await buatFile();
      unduh(blob, nama);
      tampilToast("Excel berhasil dibuat dan diunduh.");
    } catch (e) {
      tampilToast(e?.message || "Excel gagal dibuat.", "error");
    } finally {
      setSibuk("");
    }
  };

  /* Kirim file langsung: panggilan menu bagikan dibuat segera setelah klik
   * (file sudah disiapkan sebelumnya) agar tidak ditolak browser. */
  const aksiWhatsApp = async () => {
    if (!semuaLengkap || sibuk) return;
    if (!bisaBagikan) {
      setShareGagal(true);
      tampilToast(
        "Browser ini tidak bisa mengirim file langsung ke WhatsApp. Buka dari HP (Chrome atau Safari), atau pakai tombol tautan.",
        "error",
      );
      return;
    }
    if (!fileSiap) {
      tampilToast("File sedang disiapkan. Coba tekan lagi sebentar.", "error");
      return;
    }
    try {
      await navigator.share({ files: [fileSiap] });
    } catch (e) {
      if (e?.name === "AbortError") return;
      setShareGagal(true);
      tampilToast(
        `Menu bagikan gagal dibuka (${e?.name || "error"}${e?.message ? `: ${e.message}` : ""}). Coba tombol tautan.`,
        "error",
      );
    }
  };

  const aksiTautan = async () => {
    if (!semuaLengkap || sibuk) return;
    setSibuk("tautan");
    // Jendela dibuka lebih dulu agar tidak diblokir browser; isinya diisi
    // setelah file selesai diunggah.
    const jendela = window.open("", "_blank");
    let path = "";
    try {
      const { blob, nama } = await buatFile();
      path = `${Date.now()}_${Math.random().toString(36).slice(2, 10)}.xlsx`;

      const up = await supabase.storage
        .from(BUCKET_SEMENTARA)
        .upload(path, blob, { contentType: XLSX_MIME, upsert: false });
      if (up.error) throw up.error;

      const tautan = await supabase.storage
        .from(BUCKET_SEMENTARA)
        .createSignedUrl(path, BATAS_DETIK, { download: nama });
      if (tautan.error) throw tautan.error;

      // Pesan hanya berisi tautan file. File dihapus otomatis oleh server
      // setelah 10 menit; hapus lebih awal juga dicoba dari halaman ini.
      const tujuan = `https://wa.me/?text=${encodeURIComponent(tautan.data.signedUrl)}`;
      if (jendela && !jendela.closed) jendela.location.href = tujuan;
      else window.location.href = tujuan;

      const hapusPath = path;
      setTimeout(() => {
        supabase.storage.from(BUCKET_SEMENTARA).remove([hapusPath]);
      }, BATAS_DETIK * 1000);
      tampilToast(
        "WhatsApp dibuka dengan tautan file. Tautan berlaku 10 menit, lalu file dihapus otomatis.",
      );
    } catch (e) {
      if (jendela && !jendela.closed) jendela.close();
      if (path) supabase.storage.from(BUCKET_SEMENTARA).remove([path]);
      tampilToast(e?.message || "File gagal disiapkan untuk WhatsApp.", "error");
    } finally {
      setSibuk("");
    }
  };

  return (
    <main className="mx-auto w-full max-w-[1200px] min-w-0 space-y-5 px-3 pb-8 sm:px-5 lg:px-7">
      <Toast toast={toast} onClose={tutupToast} />

      <div className="flex flex-col gap-3 rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-blue-50 p-2.5">
            <FileSpreadsheet className="h-5 w-5 text-blue-700" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight text-zinc-900 sm:text-xl">
              Update JAPS
            </h1>
            <p className="mt-0.5 text-xs text-zinc-500">
              {unitAktif?.nama || activeUnit?.name || "-"} · isi MKS dan status
              debitur pada Excel
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={muatMks}
          disabled={memuatMks}
          className="flex h-11 items-center justify-center gap-2 rounded-xl border border-zinc-200 bg-white px-4 text-sm font-semibold text-zinc-700 transition hover:bg-zinc-50 disabled:opacity-50"
        >
          {memuatMks ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <RefreshCw className="h-4 w-4" />
          )}
          Muat ulang MKS
        </button>
      </div>

      {mksError && (
        <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span className="break-words">{mksError}</span>
        </div>
      )}

      <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm sm:p-5">
        {meta ? (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-3">
              <div className="rounded-xl bg-emerald-50 p-2.5">
                <FileSpreadsheet className="h-5 w-5 text-emerald-700" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-zinc-900">
                  {meta.nama}
                </p>
                <p className="mt-0.5 flex items-center gap-1.5 text-xs text-zinc-500">
                  <Clock3 className="h-3.5 w-3.5 shrink-0" />
                  {meta.tersimpan
                    ? `Tersimpan sementara sampai ${jamTanggal(meta.expiresAt)}`
                    : "Tidak tersimpan sementara, hilang jika halaman ditutup"}
                </p>
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                disabled={membaca}
                className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-zinc-200 px-4 text-sm font-semibold text-zinc-700 transition hover:bg-zinc-50 sm:flex-none"
              >
                <UploadCloud className="h-4 w-4" />
                Ganti file
              </button>
              <button
                type="button"
                onClick={buang}
                className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-red-200 px-4 text-sm font-semibold text-red-700 transition hover:bg-red-50 sm:flex-none"
              >
                <Trash2 className="h-4 w-4" />
                Hapus
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setSeret(true);
            }}
            onDragLeave={() => setSeret(false)}
            onDrop={(e) => {
              e.preventDefault();
              setSeret(false);
              prosesFile(e.dataTransfer.files?.[0]);
            }}
            disabled={membaca}
            className={`flex w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-10 text-center transition ${
              seret
                ? "border-blue-400 bg-blue-50"
                : "border-zinc-300 hover:border-blue-300 hover:bg-zinc-50"
            }`}
          >
            {membaca ? (
              <Loader2 className="h-7 w-7 animate-spin text-blue-600" />
            ) : (
              <UploadCloud className="h-7 w-7 text-blue-600" />
            )}
            <span className="text-sm font-semibold text-zinc-900">
              {membaca ? "Membaca file..." : "Unggah file Update JAPS (.xlsx)"}
            </span>
            <span className="text-xs text-zinc-500">
              Ketuk untuk memilih file, atau tarik file ke sini.
            </span>
          </button>
        )}

        <input
          ref={inputRef}
          type="file"
          accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          className="hidden"
          onChange={(e) => prosesFile(e.target.files?.[0])}
        />
      </section>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span className="break-words">{error}</span>
        </div>
      )}

      {info && !unitAktif && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          Unit aktif belum dikenali. Pilih Jambi Kuamang Kuning 1 atau 2 pada
          pengaturan unit.
        </div>
      )}

      {info && unitAktif && baris.length === 0 && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <p className="font-semibold">
            Tidak ada data dengan UNIT “{unitAktif.nama}”.
          </p>
          <p className="mt-1 text-xs">
            {barisLain.length > 0
              ? `File ini berisi ${barisLain.length} data ${unitLain?.nama}. Ganti unit aktif untuk mengisinya.`
              : info.unitMirip.length > 0
                ? `Unit mirip di file: ${info.unitMirip.join(", ")}.`
                : "Tidak ada unit Kuamang Kuning di file ini."}
          </p>
        </div>
      )}

      {info && unitAktif && baris.length > 0 && (
        <>
          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            <Tile
              label="Data unit ini"
              nilai={baris.length}
              ikon={Users}
              aksen="bg-blue-50 text-blue-700"
            />
            <Tile
              label="Sudah lengkap"
              nilai={jumlahLengkap}
              ikon={Check}
              aksen="bg-emerald-50 text-emerald-700"
            />
            <Tile
              label="Belum lengkap"
              nilai={baris.length - jumlahLengkap}
              ikon={AlertCircle}
              aksen="bg-amber-50 text-amber-700"
            />
          </div>

          <section className="space-y-3">
            <div>
              <h2 className="text-sm font-bold text-zinc-900">
                Isi data debitur
              </h2>
              <p className="mt-1 text-xs text-zinc-500">
                Kode Kawasan <b>{KODE_KAWASAN}</b> dan Ada Rekening Suppose{" "}
                <b>{ADA_REK_SUPOSE}</b> terisi otomatis. Kode Agen mengikuti
                MKS yang dipilih.
              </p>
            </div>

            <div className="space-y-3">
              {baris.map((b, i) => (
                <div
                  key={b.row}
                  className="grid gap-3 rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm md:grid-cols-[minmax(0,1.3fr)_minmax(0,1.2fr)_minmax(0,0.6fr)_minmax(0,1fr)] md:items-end"
                >
                  <div className="min-w-0">
                    <p className="text-xs text-zinc-500">
                      {i + 1}. Baris Excel {b.row}
                      {b.produk ? ` · ${b.produk}` : ""}
                    </p>
                    <p className="mt-0.5 break-words text-sm font-bold text-zinc-900">
                      {b.nama || "(tanpa nama)"}
                    </p>
                  </div>

                  <label className="block min-w-0">
                    <span className="mb-1 block text-xs font-medium text-zinc-600">
                      Nama MKS
                    </span>
                    <select
                      className={selectClass}
                      value={b.mksId}
                      disabled={memuatMks}
                      onChange={(e) => ubah(b.row, { mksId: e.target.value })}
                    >
                      <option value="">
                        {memuatMks ? "Memuat MKS..." : "Pilih MKS"}
                      </option>
                      {mksAktif.map((m) => (
                        <option key={m.id} value={m.id} disabled={!m.kodeAgen}>
                          {m.nama}
                          {m.kodeAgen ? "" : " (belum ada kode agen)"}
                        </option>
                      ))}
                    </select>
                  </label>

                  <div className="min-w-0">
                    <span className="mb-1 block text-xs font-medium text-zinc-600">
                      Kode Agen
                    </span>
                    <div className="flex h-11 items-center rounded-xl bg-zinc-50 px-3 text-sm font-semibold tabular-nums text-zinc-900">
                      {b.kodeAgen || "-"}
                    </div>
                  </div>

                  <label className="block min-w-0">
                    <span className="mb-1 block text-xs font-medium text-zinc-600">
                      Status Debitur
                    </span>
                    <select
                      className={selectClass}
                      value={b.status}
                      onChange={(e) => ubah(b.row, { status: e.target.value })}
                    >
                      <option value="">Pilih status</option>
                      {STATUS_DEBITUR.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              ))}
            </div>
          </section>

          <section className="space-y-3">
            <div className="flex items-center gap-2">
              <Eye className="h-4 w-4 text-zinc-500" />
              <h2 className="text-sm font-bold text-zinc-900">
                Preview isian Excel
              </h2>
            </div>
            <div className="overflow-x-auto rounded-2xl border border-zinc-200 bg-white shadow-sm">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="bg-zinc-50 text-xs text-zinc-500">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Baris</th>
                    <th className="px-4 py-2.5 font-medium">Nama Debitur</th>
                    <th className="px-4 py-2.5 font-medium">Kode Kawasan</th>
                    <th className="px-4 py-2.5 font-medium">Kode Agen</th>
                    <th className="px-4 py-2.5 font-medium">Ada Rek. Suppose</th>
                    <th className="px-4 py-2.5 font-medium">Status Debitur</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {baris.map((b) => (
                    <tr key={b.row}>
                      <td className="px-4 py-2.5 tabular-nums text-zinc-500">
                        {b.row}
                      </td>
                      <td className="px-4 py-2.5 font-medium text-zinc-900">
                        {b.nama}
                        {b.mks && (
                          <span className="block text-xs font-normal text-zinc-500">
                            MKS {b.mks.nama}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 tabular-nums">
                        {b.lengkap ? (
                          KODE_KAWASAN
                        ) : (
                          <span className="text-zinc-400">-</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 tabular-nums">
                        {b.kodeAgen || <span className="text-zinc-400">-</span>}
                      </td>
                      <td className="px-4 py-2.5">
                        {b.lengkap ? (
                          ADA_REK_SUPOSE
                        ) : (
                          <span className="text-zinc-400">-</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5">
                        {b.status || <span className="text-zinc-400">-</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-zinc-500">
              Hanya baris yang sudah lengkap ditulis ke Excel, pada kolom Kode
              Kawasan, Kode Agen, Ada Rekening Suppose, dan Status Debitur. Data
              lain di file tetap utuh.
            </p>
          </section>

          <div className="sticky bottom-3 z-20 rounded-2xl border border-zinc-200 bg-white/95 p-3 shadow-lg backdrop-blur">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <p className="px-1 text-xs text-zinc-500">
                {semuaLengkap
                  ? "Data sudah lengkap. File siap diunduh atau dikirim ke WhatsApp."
                  : `Lengkapi MKS dan status untuk ${baris.length - jumlahLengkap} data lagi.`}
              </p>
              <div className="grid grid-cols-2 gap-2 sm:flex">
                <button
                  type="button"
                  onClick={aksiUnduh}
                  disabled={!semuaLengkap || Boolean(sibuk)}
                  className="flex h-11 items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {sibuk === "unduh" ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Download className="h-4 w-4" />
                  )}
                  Unduh Excel
                </button>
                <button
                  type="button"
                  onClick={ponsel === false ? aksiTautan : aksiWhatsApp}
                  disabled={!semuaLengkap || Boolean(sibuk)}
                  className="flex h-11 items-center justify-center gap-2 rounded-xl bg-green-700 px-5 text-sm font-semibold text-white transition hover:bg-green-800 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {sibuk === "tautan" ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <MessageCircle className="h-4 w-4" />
                  )}
                  {ponsel === false ? "Kirim ke WA (tautan)" : "Kirim ke WA"}
                </button>
                {ponsel && (shareGagal || !bisaBagikan) && (
                  <button
                    type="button"
                    onClick={aksiTautan}
                    disabled={!semuaLengkap || Boolean(sibuk)}
                    className="col-span-2 flex h-11 items-center justify-center gap-2 rounded-xl border border-green-700 px-5 text-sm font-semibold text-green-800 transition hover:bg-green-50 disabled:cursor-not-allowed disabled:opacity-40 sm:col-auto"
                  >
                    {sibuk === "tautan" ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <MessageCircle className="h-4 w-4" />
                    )}
                    Kirim tautan (10 menit)
                  </button>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </main>
  );
}
