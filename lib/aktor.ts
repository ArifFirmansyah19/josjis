import "server-only";

import { AsyncLocalStorage } from "node:async_hooks";

/**
 * Pengguna yang sedang dilayani oleh permintaan server ini.
 * Dipasang setelah sesi aplikasi terbukti sah, lalu diteruskan ke database lewat header
 * supaya Audit Log tahu siapa yang mengubah data walaupun server memakai kunci service role.
 */
const penyimpan = new AsyncLocalStorage<{ authId: string }>();

export function tandaiAktor(authId: string | null | undefined) {
  if (!authId) return;
  try {
    penyimpan.enterWith({ authId });
  } catch {
    // tidak boleh mengganggu permintaan
  }
}

export function aktorSaatIni(): string | null {
  return penyimpan.getStore()?.authId ?? null;
}

/** IP dan perangkat dari permintaan yang sedang berjalan, bila ada. */
export async function asalPermintaan(): Promise<{ ip: string | null; ua: string | null }> {
  try {
    const { headers } = await import("next/headers");
    const h = await headers();
    const ip = (h.get("x-forwarded-for") || h.get("x-real-ip") || "").split(",")[0].trim() || null;
    return { ip, ua: h.get("user-agent") };
  } catch {
    return { ip: null, ua: null };
  }
}

/** fetch untuk klien service role: menambahkan identitas pengguna ke setiap permintaan database. */
export const fetchDenganAktor: typeof fetch = async (input, init) => {
  const authId = aktorSaatIni();
  if (!authId) return fetch(input, init);

  const headers = new Headers(init?.headers || (input instanceof Request ? input.headers : undefined));
  headers.set("x-josjis-aktor", authId);
  const { ip, ua } = await asalPermintaan();
  if (ip) headers.set("x-josjis-ip", ip);
  if (ua) headers.set("x-josjis-ua", ua.slice(0, 400));
  return fetch(input, { ...init, headers });
};
