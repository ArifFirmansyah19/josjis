"use client";

import { useState } from "react";
import { Eye, EyeOff, KeyRound, Loader2 } from "lucide-react";

/* Ganti password sendiri (wajib memasukkan password lama). Dipakai Admin dan MKS. */

function InputPassword({ label, value, onChange, autoComplete }) {
  const [lihat, setLihat] = useState(false);
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-semibold text-zinc-600">{label}</span>
      <div className="relative">
        <input
          type={lihat ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={autoComplete}
          className="h-11 w-full rounded-lg border border-zinc-300 bg-white px-3 pr-11 text-base outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100 sm:h-10 sm:text-sm"
        />
        <button
          type="button"
          onClick={() => setLihat((v) => !v)}
          aria-label={lihat ? "Sembunyikan password" : "Tampilkan password"}
          className="absolute right-1 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-md text-zinc-500 hover:bg-zinc-100"
        >
          {lihat ? <EyeOff size={16} /> : <Eye size={16} />}
        </button>
      </div>
    </label>
  );
}

export default function GantiPassword() {
  const [lama, setLama] = useState("");
  const [baru, setBaru] = useState("");
  const [ulang, setUlang] = useState("");
  const [busy, setBusy] = useState(false);
  const [pesan, setPesan] = useState(null); // { ok, teks }

  async function simpan(e) {
    e.preventDefault();
    setPesan(null);
    if (!lama || !baru) return setPesan({ ok: false, teks: "Isi password lama dan password baru." });
    if (baru.length < 12) return setPesan({ ok: false, teks: "Password baru minimal 12 karakter." });
    if (baru !== ulang) return setPesan({ ok: false, teks: "Ulangi password baru belum sama." });
    if (baru === lama) return setPesan({ ok: false, teks: "Password baru harus berbeda dari password lama." });
    setBusy(true);
    try {
      const res = await fetch("/api/auth/ubah-password", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ passwordLama: lama, passwordBaru: baru }),
      });
      const hasil = await res.json().catch(() => null);
      if (!res.ok || !hasil?.success) {
        setPesan({ ok: false, teks: hasil?.error || "Password gagal diganti." });
      } else {
        setPesan({ ok: true, teks: "Password berhasil diganti. Gunakan password baru saat login berikutnya." });
        setLama("");
        setBaru("");
        setUlang("");
      }
    } catch {
      setPesan({ ok: false, teks: "Tidak dapat terhubung ke server." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form id="password" onSubmit={simpan} className="scroll-mt-24 space-y-3 rounded-xl border border-zinc-200 bg-white p-4">
      <p className="flex items-center gap-2 text-sm font-bold text-zinc-800">
        <KeyRound size={16} /> Ganti password
      </p>
      <InputPassword label="Password lama" value={lama} onChange={setLama} autoComplete="current-password" />
      <InputPassword label="Password baru (minimal 12 karakter)" value={baru} onChange={setBaru} autoComplete="new-password" />
      <InputPassword label="Ulangi password baru" value={ulang} onChange={setUlang} autoComplete="new-password" />
      {pesan ? (
        <p className={`rounded-lg px-3 py-2 text-sm ${pesan.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700"}`}>{pesan.teks}</p>
      ) : null}
      <button
        type="submit"
        disabled={busy}
        className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#174C40] px-4 text-sm font-semibold text-white hover:bg-[#123d33] disabled:opacity-60 sm:w-auto"
      >
        {busy ? <Loader2 size={15} className="animate-spin" /> : <KeyRound size={15} />}
        Simpan password baru
      </button>
    </form>
  );
}
