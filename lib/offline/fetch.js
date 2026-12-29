"use client";

import { ambil, hapus, semua, simpan } from "./db";

/**
 * Mode offline untuk Admin: semua permintaan data lewat sini.
 * - Membaca (GET): ambil dari server, simpan salinannya; saat offline pakai salinan terakhir.
 * - Mengubah (POST/PATCH/DELETE): saat offline disimpan di antrean lalu dikirim otomatis saat online.
 */

const SUPA = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").replace(/\/$/, "");
export const PERISTIWA = "josjis:offline";
let fetchAsli = null;

export const ambilFetchAsli = () => fetchAsli || window.fetch.bind(window);
export const sedangOffline = () => typeof navigator !== "undefined" && navigator.onLine === false;
const kabari = () => window.dispatchEvent(new CustomEvent(PERISTIWA));

function jenisAlamat(url) {
  if (SUPA && url.startsWith(`${SUPA}/rest/v1/rpc/`)) return "rpc";
  if (SUPA && url.startsWith(`${SUPA}/rest/v1/`)) return "rest";
  if (SUPA && url.startsWith(`${SUPA}/storage/v1/object/`)) return /\/object\/(sign|list|info)\//.test(url) ? "storage-baca" : "storage";
  if (url.startsWith(`${location.origin}/api/`) || url.startsWith("/api/")) {
    if (/\/api\/(auth|cron)\//.test(url) || /\/api\/admin\/data\//.test(url)) return null;
    return "api";
  }
  return null;
}

const namaTabel = (url) => {
  const m = url.match(/\/rest\/v1\/(?:rpc\/)?([^?/]+)/);
  return m ? decodeURIComponent(m[1]) : "";
};

function headersKeObjek(h) {
  const o = {};
  new Headers(h || {}).forEach((v, k) => (o[k] = v));
  return o;
}

async function bacaPermintaan(input, init = {}) {
  const req = input instanceof Request ? input : null;
  const url = req ? req.url : String(input instanceof URL ? input.href : input);
  const method = (init.method || req?.method || "GET").toUpperCase();
  const headers = headersKeObjek(init.headers || req?.headers);
  let body = init.body;
  if (body === undefined && req && !["GET", "HEAD"].includes(method)) body = await req.clone().blob();
  return { url: url.startsWith("/") ? `${location.origin}${url}` : url, method, headers, body };
}

// FormData tidak bisa disimpan langsung di IndexedDB
function bungkusBody(body) {
  if (body instanceof FormData) return { formdata: [...body.entries()] };
  if (body instanceof URLSearchParams) return { teks: body.toString() };
  return { isi: body ?? null };
}
export function bukaBody(b) {
  if (!b) return undefined;
  if (b.formdata) {
    const fd = new FormData();
    b.formdata.forEach(([k, v]) => fd.append(k, v));
    return fd;
  }
  if (b.teks !== undefined) return b.teks;
  return b.isi ?? undefined;
}

const kunciBaca = (p) =>
  [p.method, p.url, p.headers.accept || "", p.headers.range || "", p.headers.prefer || "", p.headers["accept-profile"] || ""].join("|");

async function simpanSalinan(p, res) {
  try {
    const isi = p.url.includes("/storage/v1/") ? await res.blob() : await res.text();
    await simpan("respon", {
      kunci: kunciBaca(p),
      url: p.url,
      tabel: namaTabel(p.url),
      status: res.status,
      headers: headersKeObjek(res.headers),
      isi,
      waktu: Date.now(),
    });
    // sesekali buang salinan yang sudah lebih dari 30 hari tidak dibuka
    if (Math.random() < 0.02) {
      const lama = (await semua("respon")).filter((r) => Date.now() - r.waktu > 30 * 86400000);
      for (const r of lama) await hapus("respon", r.kunci);
    }
  } catch {
    // penyimpanan penuh atau gagal: abaikan
  }
}

function jawaban(body, status, headers = {}) {
  const h = new Headers({ "x-josjis-offline": "1", ...headers });
  return new Response(status === 204 ? null : body, { status, headers: h });
}

// Terapkan perubahan offline ke salinan data supaya halaman langsung menampilkan hasilnya.
async function terapkanKeSalinan(p, baris) {
  const tabel = namaTabel(p.url);
  if (!tabel) return;
  const u = new URL(p.url, location.origin);
  const saring = [...u.searchParams.entries()].filter(([k, v]) => !["select", "order", "limit", "offset", "on_conflict", "columns"].includes(k) && v.startsWith("eq."));
  const cocok = (o) => saring.every(([k, v]) => String(o?.[k]) === decodeURIComponent(v.slice(3)));
  const salinan = (await semua("respon")).filter((r) => r.tabel === tabel && typeof r.isi === "string" && r.url.includes("/rest/v1/") && !r.url.includes("/rpc/"));
  for (const s of salinan) {
    let data;
    try {
      data = JSON.parse(s.isi);
    } catch {
      continue;
    }
    const tunggal = !Array.isArray(data);
    let arr = tunggal ? (data ? [data] : []) : data;
    if (p.method === "PATCH") arr = arr.map((o) => (cocok(o) ? { ...o, ...(baris[0] || {}) } : o));
    else if (p.method === "DELETE") arr = arr.filter((o) => !cocok(o));
    else if (p.method === "POST" && !tunggal) {
      const kunci = new Set(arr.map((o) => o?.id).filter(Boolean));
      arr = [...baris.filter((b) => !b.id || !kunci.has(b.id)), ...arr.map((o) => baris.find((b) => b.id && b.id === o?.id) || o)];
    }
    await simpan("respon", { ...s, isi: JSON.stringify(tunggal ? arr[0] ?? null : arr) });
  }
}

const LABEL_AKSI = { POST: "Tambah", PATCH: "Ubah", PUT: "Ubah", DELETE: "Hapus" };

async function masukAntrean(p, jenis) {
  let baris = [];
  if (typeof p.body === "string") {
    try {
      const j = JSON.parse(p.body);
      baris = Array.isArray(j) ? j : [j];
    } catch {
      baris = [];
    }
  }
  // klien membuat id lebih dulu untuk data baru, supaya perubahan berikutnya merujuk data yang sama
  const upsert = p.url.includes("on_conflict=") || (p.headers.prefer || "").includes("resolution=");
  if (jenis === "rest" && p.method === "POST" && !upsert && baris.length && baris.every((b) => b && typeof b === "object" && !("id" in b))) {
    const kirimId = baris.map((b) => ({ id: crypto.randomUUID(), ...b }));
    // hanya bila tabel memakai id uuid: terlihat dari salinan data yang sudah ada
    const contoh = (await semua("respon")).find((r) => r.tabel === namaTabel(p.url) && typeof r.isi === "string" && /"id":"[0-9a-f-]{36}"/.test(r.isi));
    if (contoh) {
      baris = kirimId;
      p.body = JSON.stringify(Array.isArray(JSON.parse(p.body)) ? baris : baris[0]);
    }
  }

  const { authorization, ...headers } = p.headers;
  const label = baris[0]?.nama_debitur || baris[0]?.nama || baris[0]?.keterangan || "";
  const ringkas =
    jenis === "rpc"
      ? `Proses ${namaTabel(p.url).replace(/_/g, " ")}`
      : jenis === "storage"
        ? "Unggah file"
        : jenis === "api"
          ? `Kirim ${new URL(p.url, location.origin).pathname.replace(/^\/api\/(admin\/)?/, "").replace(/[-/]/g, " ")}`
          : `${LABEL_AKSI[p.method] || p.method} ${namaTabel(p.url).replace(/_/g, " ")}${label ? `: ${label}` : ""}`;

  await simpan("antrean", {
    url: p.url,
    method: p.method,
    headers,
    body: bungkusBody(p.body),
    jenis,
    ringkas,
    halaman: location.pathname,
    waktu: Date.now(),
  });
  if (jenis === "rest") await terapkanKeSalinan(p, baris);
  kabari();

  if (jenis === "rest") {
    const prefer = p.headers.prefer || "";
    const objek = (p.headers.accept || "").includes("vnd.pgrst.object");
    if (prefer.includes("return=representation")) {
      return jawaban(JSON.stringify(objek ? baris[0] ?? null : baris), p.method === "POST" ? 201 : 200, { "content-type": "application/json" });
    }
    return jawaban(null, p.method === "POST" ? 201 : 204);
  }
  if (jenis === "rpc") return jawaban("null", 200, { "content-type": "application/json" });
  if (jenis === "storage") {
    const path = new URL(p.url, location.origin).pathname.replace(/^\/storage\/v1\/object\//, "");
    return jawaban(JSON.stringify({ Key: path, Id: crypto.randomUUID() }), 200, { "content-type": "application/json" });
  }
  return jawaban(JSON.stringify({ success: true, offline: true, message: "Disimpan offline, dikirim otomatis saat online." }), 200, {
    "content-type": "application/json",
  });
}

const gagalJaringan = (err) => err instanceof TypeError || err?.name === "TypeError" || sedangOffline();

async function fetchOffline(input, init) {
  const asli = fetchAsli;
  let p;
  try {
    p = await bacaPermintaan(input, init);
  } catch {
    return asli(input, init);
  }
  const jenis = jenisAlamat(p.url);
  if (!jenis) return asli(input, init);

  const baca = p.method === "GET" || p.method === "HEAD" || jenis === "storage-baca";
  if (baca) {
    if (!sedangOffline()) {
      try {
        const res = await asli(input, init);
        if (res.ok && p.method !== "POST") simpanSalinan(p, res.clone());
        return res;
      } catch (err) {
        if (!gagalJaringan(err)) throw err;
      }
    }
    const s = await ambil("respon", kunciBaca(p)).catch(() => null);
    if (s) return jawaban(s.isi, s.status, { ...s.headers, "x-josjis-salinan": String(s.waktu) });
    return jawaban(JSON.stringify({ message: "Offline: data ini belum pernah dibuka saat online." }), 503, { "content-type": "application/json" });
  }

  if (!sedangOffline()) {
    try {
      return await asli(input, init);
    } catch (err) {
      if (!gagalJaringan(err)) throw err;
    }
  }
  return masukAntrean(p, jenis);
}

/** Pasang sekali, hanya di browser (dipanggil tata letak Admin). */
export function pasangOffline() {
  if (typeof window === "undefined" || fetchAsli) return;
  if (!("indexedDB" in window)) return;
  fetchAsli = window.fetch.bind(window);
  window.fetch = fetchOffline;
}
