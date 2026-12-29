"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Camera, ChevronDown, CloudOff, KeyRound, Loader2, LogOut, Settings, SlidersHorizontal } from "lucide-react";
import { useUnit } from "@/components/UnitContext";
import { keluarAkun, namaPeran, unggahFoto, useAkun } from "@/lib/akun";
import FotoAkun from "./FotoAkun";

const BARIS = "flex min-h-11 w-full items-center gap-3 px-4 text-left text-sm text-zinc-700 hover:bg-zinc-50 disabled:opacity-60";

export default function MenuAkun() {
  const akun = useAkun();
  const { activeUnit } = useUnit();
  const [buka, setBuka] = useState(false);
  const [sibuk, setSibuk] = useState(""); // "foto" | "keluar"
  const [pesan, setPesan] = useState("");
  const wadah = useRef(null);
  const inputFoto = useRef(null);

  useEffect(() => {
    if (!buka) return undefined;
    const diLuar = (event) => {
      if (!wadah.current?.contains(event.target)) setBuka(false);
    };
    const esc = (event) => event.key === "Escape" && setBuka(false);
    document.addEventListener("pointerdown", diLuar);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", diLuar);
      document.removeEventListener("keydown", esc);
    };
  }, [buka]);

  const peran = namaPeran(akun?.role) || "Superadmin";

  async function pilihFoto(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setPesan("");
    setSibuk("foto");
    try {
      await unggahFoto(file);
      setBuka(false);
    } catch (err) {
      setPesan(err.message);
    } finally {
      setSibuk("");
    }
  }

  async function keluar() {
    setSibuk("keluar");
    if (!(await keluarAkun())) setSibuk("");
  }

  return (
    <div ref={wadah} className="relative">
      <button
        type="button"
        onClick={() => {
          setPesan("");
          setBuka((v) => !v);
        }}
        aria-label="Menu akun"
        aria-expanded={buka}
        className="flex h-11 items-center gap-2 rounded-xl px-1 transition hover:bg-zinc-100 sm:px-2"
      >
        <FotoAkun src={akun?.foto} />
        <span className="hidden text-left lg:block">
          <span className="block text-xs font-semibold text-zinc-900">{peran}</span>
          <span className="block text-[11px] text-zinc-500">{activeUnit?.code ?? ""}</span>
        </span>
        <ChevronDown className="hidden h-4 w-4 text-zinc-400 sm:block" />
      </button>

      {buka ? (
        <div className="absolute right-0 top-full z-50 mt-2 w-64 max-w-[calc(100vw-1rem)] rounded-xl border border-zinc-200 bg-white py-2 shadow-xl">
          <div className="flex items-center gap-3 border-b border-zinc-100 px-4 pb-3 pt-1">
            <FotoAkun src={akun?.foto} className="h-11 w-11" ikon="h-5 w-5" />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-zinc-900">{akun?.nama || peran}</p>
              <p className="text-xs text-zinc-500">{peran}</p>
            </div>
          </div>

          <div className="pt-1">
            <Link href="/admin/akun" onClick={() => setBuka(false)} className={BARIS}>
              <Settings size={16} className="text-zinc-400" /> Pengaturan akun
            </Link>
            <button type="button" onClick={() => inputFoto.current?.click()} disabled={Boolean(sibuk)} className={BARIS}>
              {sibuk === "foto" ? <Loader2 size={16} className="animate-spin" /> : <Camera size={16} className="text-zinc-400" />}
              {sibuk === "foto" ? "Mengunggah foto..." : "Unggah foto"}
            </button>
            <Link href="/admin/akun#password" onClick={() => setBuka(false)} className={BARIS}>
              <KeyRound size={16} className="text-zinc-400" /> Ubah password
            </Link>
            {!akun?.role || akun.role === "ADMIN" ? (
              <Link href="/admin/pengaturan" onClick={() => setBuka(false)} className={BARIS}>
                <SlidersHorizontal size={16} className="text-zinc-400" /> Pengaturan sistem
              </Link>
            ) : null}
            {!akun?.role || akun.role === "ADMIN" ? (
              <button
                type="button"
                onClick={() => {
                  setBuka(false);
                  window.dispatchEvent(new CustomEvent("josjis:buka-offline"));
                }}
                className={BARIS}
              >
                <CloudOff size={16} className="text-zinc-400" /> Mode offline
              </button>
            ) : null}
          </div>
          {pesan ? <p className="px-4 py-2 text-xs text-red-700">{pesan}</p> : null}
          <div className="mt-1 border-t border-zinc-100 pt-1">
            <button type="button" onClick={keluar} disabled={Boolean(sibuk)} className={`${BARIS} !text-red-600`}>
              {sibuk === "keluar" ? <Loader2 size={16} className="animate-spin" /> : <LogOut size={16} />} Keluar
            </button>
          </div>
          <input ref={inputFoto} type="file" accept="image/*" onChange={pilihFoto} className="hidden" aria-label="Pilih foto akun" />
        </div>
      ) : null}
    </div>
  );
}
