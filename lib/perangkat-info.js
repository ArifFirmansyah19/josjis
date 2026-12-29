/**
 * Membaca jenis perangkat, sistem, dan browser dari User-Agent (dan Client Hints bila dikirim).
 * Dipakai server saat mencatat perangkat aktif.
 */
export const LABEL_JENIS_PERANGKAT = { MOBILE: "HP", TABLET: "Tablet", LAPTOP: "Laptop/PC", DESKTOP: "Komputer" };
export function bacaPerangkat(ua = "", petunjuk = {}) {
  const s = String(ua || "");
  const model = String(petunjuk.model || "").trim();
  const versiPlatform = String(petunjuk.platformVersion || "").trim();

  let platform = "Lainnya";
  let jenis = "Komputer";

  if (/Android/i.test(s)) {
    const v = s.match(/Android\s([\d.]+)/i)?.[1];
    platform = `Android${versiPlatform ? ` ${versiPlatform.split(".")[0]}` : v ? ` ${v.split(".")[0]}` : ""}`;
    jenis = /Mobile/i.test(s) ? "HP" : "Tablet";
  } else if (/iPhone|iPod/i.test(s)) {
    const v = s.match(/OS (\d+)[_.](\d+)?/i);
    platform = `iOS${v ? ` ${v[1]}` : ""}`;
    jenis = "HP";
  } else if (/iPad/i.test(s) || (/Macintosh/i.test(s) && /Mobile/i.test(s))) {
    platform = "iPadOS";
    jenis = "Tablet";
  } else if (/Windows NT/i.test(s)) {
    const besar = Number(versiPlatform.split(".")[0] || 0);
    platform = besar >= 13 ? "Windows 11" : /Windows NT 10/i.test(s) ? "Windows 10/11" : "Windows";
    jenis = "Laptop/PC";
  } else if (/Mac OS X|Macintosh/i.test(s)) {
    platform = "macOS";
    jenis = "Laptop/PC";
  } else if (/CrOS/i.test(s)) {
    platform = "ChromeOS";
    jenis = "Laptop/PC";
  } else if (/Linux/i.test(s)) {
    platform = "Linux";
    jenis = "Laptop/PC";
  }

  let browser = "Browser";
  const cocok = (re, nama) => {
    const m = s.match(re);
    return m ? `${nama}${m[1] ? ` ${m[1].split(".")[0]}` : ""}` : null;
  };
  browser =
    cocok(/EdgA?\/([\d.]+)/, "Edge") ||
    cocok(/OPR\/([\d.]+)/, "Opera") ||
    cocok(/SamsungBrowser\/([\d.]+)/, "Samsung Internet") ||
    cocok(/(?:FxiOS|Firefox)\/([\d.]+)/, "Firefox") ||
    cocok(/CriOS\/([\d.]+)/, "Chrome") ||
    cocok(/Chrome\/([\d.]+)/, "Chrome") ||
    cocok(/Version\/([\d.]+).*Safari/, "Safari") ||
    browser;

  // nama perangkat: model HP dari Client Hints, atau dari User-Agent Android lama
  let nama = model;
  if (!nama && /Android/i.test(s)) {
    const m = s.match(/Android[^;)]*;\s*([^;)]+?)(?:\sBuild\/[^;)]*)?\)/i);
    const calon = m?.[1]?.trim();
    if (calon && calon !== "K" && !/^wv$/i.test(calon)) nama = calon;
  }
  if (!nama) nama = jenis === "Laptop/PC" ? "Laptop/PC" : /iPhone/i.test(s) ? "iPhone" : /iPad/i.test(s) ? "iPad" : `${jenis} ${platform}`;

  const kode = jenis === "HP" ? "MOBILE" : jenis === "Tablet" ? "TABLET" : "LAPTOP";
  return { nama_perangkat: nama.slice(0, 80), jenis_perangkat: kode, platform, browser };
}
