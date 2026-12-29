"use client";

import { useEffect } from "react";

const KUNCI = "josjis_kunci_perangkat";
const JEDA = 60_000;

function kunciPerangkat() {
  try {
    let k = window.localStorage.getItem(KUNCI);
    if (!k) {
      k = window.crypto?.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
      window.localStorage.setItem(KUNCI, k);
    }
    return k;
  } catch {
    return "";
  }
}

let petunjuk = null;
async function ambilPetunjuk() {
  if (petunjuk) return petunjuk;
  petunjuk = {};
  try {
    const d = await navigator.userAgentData?.getHighEntropyValues?.(["model", "platformVersion"]);
    if (d) petunjuk = { model: d.model || "", versi: d.platformVersion || "" };
  } catch {
    // browser tanpa Client Hints
  }
  return petunjuk;
}

/** Memberi tahu server bahwa pengguna sedang aktif dan perangkat apa yang dipakai. Tidak menampilkan apa pun. */
export default function DetakAktif() {
  useEffect(() => {
    let terakhir = 0;
    const kirim = async () => {
      if (document.visibilityState !== "visible" || Date.now() - terakhir < JEDA / 2) return;
      terakhir = Date.now();
      try {
        const p = await ambilPetunjuk();
        await fetch("/api/auth/aktif", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ kunci: kunciPerangkat(), ...p }),
          keepalive: true,
        });
      } catch {
        // jaringan putus: coba lagi di detak berikutnya
      }
    };
    const awal = window.setTimeout(kirim, 3000);
    const timer = window.setInterval(kirim, JEDA);
    const saatTampil = () => kirim();
    document.addEventListener("visibilitychange", saatTampil);
    return () => {
      window.clearTimeout(awal);
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", saatTampil);
    };
  }, []);
  return null;
}
