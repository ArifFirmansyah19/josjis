"use client";

import { useState } from "react";
import { Eye, EyeOff, KeyRound, Loader2, LogOut, UserRound } from "lucide-react";

/* Pengaturan akun MKS: data akun dan ganti password (wajib memasukkan password lama). */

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

export default function PengaturanMks({ nama, unitNama, email }) {
  const [lama, setLama] = useState("");
  const [baru, setBaru] = useState("");
  const [ulang, setUlang] = useState("");
  const [busy, setBusy] = useState(false);
  const [pesan, setPesan] = useState(null); // { ok, teks }
  const [keluar, setKeluar] = useState(false);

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

  async function logout() {
    if (keluar) return;
    setKeluar(true);
    try {
      const res = await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" });
      const hasil = await res.json().catch(() => null);
      if (!res.ok || !hasil?.success) {
        alert(hasil?.error || "Logout gagal. Silakan coba lagi.");
        setKeluar(false);
        return;
      }
      window.location.replace("/login");
    } catch {
      alert("Tidak dapat terhubung ke server. Silakan coba lagi.");
      setKeluar(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-2xl space-y-4 px-3 py-5 sm:px-6">
      <div>
        <h1 className="text-lg font-bold tracking-tight text-zinc-900 sm:text-xl">Pengaturan</h1>
        <p className="mt-0.5 text-xs text-zinc-500">Data akun dan keamanan.</p>
      </div>

      <section className="space-y-3 rounded-xl border border-zinc-200 bg-white p-4">
        <p className="flex items-center gap-2 text-sm font-bold text-zinc-800">
          <UserRound size={16} /> Akun
        </p>
        <dl className="grid grid-cols-[110px_1fr] gap-y-2 text-sm">
          <dt className="text-zinc-500">Nama</dt>
          <dd className="font-semibold text-zinc-900">{nama}</dd>
          <dt className="text-zinc-500">Peran</dt>
          <dd className="text-zinc-900">MKS</dd>
          <dt className="text-zinc-500">Unit</dt>
          <dd className="text-zinc-900">{unitNama}</dd>
          {email ? (
            <>
              <dt className="text-zinc-500">Email login</dt>
              <dd className="break-all text-zinc-900">{email}</dd>
            </>
          ) : null}
        </dl>
        <p className="text-[11px] text-zinc-500">Perubahan nama atau unit dilakukan oleh Admin.</p>
      </section>

      <form onSubmit={simpan} className="space-y-3 rounded-xl border border-zinc-200 bg-white p-4">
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

      <button
        type="button"
        onClick={logout}
        disabled={keluar}
        className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-red-200 bg-white px-4 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:opacity-60 sm:w-auto"
      >
        {keluar ? <Loader2 size={15} className="animate-spin" /> : <LogOut size={15} />}
        Keluar dari akun
      </button>
    </div>
  );
}
