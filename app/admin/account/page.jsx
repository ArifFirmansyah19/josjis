"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  LockKeyhole,
  MoreVertical,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  UnlockKeyhole,
  UserRound,
  X,
} from "lucide-react";

import { supabase } from "@/lib/supabase";
import { LapisKembali } from "@/lib/kembali";
import { konfirmasi } from "@/lib/konfirmasi";

const TABLE = "account_vault";

const EMPTY_FORM = {
  nama_aplikasi: "",
  url_aplikasi: "",
  username: "",
  password: "",
};

function toBase64(bytes) {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function fromBase64(value) {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);

  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }

  return bytes;
}

async function deriveKey(masterPassword, salt) {
  const encoder = new TextEncoder();

  const material = await crypto.subtle.importKey(
    "raw",
    encoder.encode(masterPassword),
    "PBKDF2",
    false,
    ["deriveKey"],
  );

  return crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt,
      iterations: 310000,
      hash: "SHA-256",
    },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

async function encryptPassword(password, masterPassword) {
  const encoder = new TextEncoder();
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(masterPassword, salt);

  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    encoder.encode(password),
  );

  return {
    secret_ciphertext: toBase64(new Uint8Array(encrypted)),
    secret_salt: toBase64(salt),
    secret_iv: toBase64(iv),
  };
}

async function decryptPassword(record, masterPassword) {
  const salt = fromBase64(record.secret_salt);
  const iv = fromBase64(record.secret_iv);
  const ciphertext = fromBase64(record.secret_ciphertext);
  const key = await deriveKey(masterPassword, salt);

  const decrypted = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv },
    key,
    ciphertext,
  );

  return new TextDecoder().decode(decrypted);
}

function normalizeUrl(value) {
  const trimmed = value.trim();

  if (!trimmed) return "";

  const url = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;

  try {
    const parsed = new URL(url);

    if (!["http:", "https:"].includes(parsed.protocol)) {
      throw new Error("Protokol URL tidak valid.");
    }

    return parsed.href;
  } catch {
    throw new Error("URL aplikasi tidak valid.");
  }
}

function formatDate(value) {
  if (!value) return "-";

  return new Date(value).toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function hostOf(url) {
  try {
    return new URL(url).host.replace(/^www\./, "");
  } catch {
    return url || "";
  }
}

const WARNA_AVATAR = ["bg-teal-100 text-teal-800", "bg-indigo-100 text-indigo-800", "bg-amber-100 text-amber-800", "bg-sky-100 text-sky-800", "bg-rose-100 text-rose-800", "bg-lime-100 text-lime-800", "bg-violet-100 text-violet-800"];
function warnaAvatar(nama) {
  let n = 0;
  for (const c of nama || "") n = (n * 31 + c.charCodeAt(0)) >>> 0;
  return WARNA_AVATAR[n % WARNA_AVATAR.length];
}

function waktuRelatif(value) {
  if (!value) return "-";
  const menit = Math.round((Date.now() - new Date(value).getTime()) / 60000);
  if (menit < 1) return "baru saja";
  if (menit < 60) return `${menit} menit lalu`;
  const jam = Math.round(menit / 60);
  if (jam < 24) return `${jam} jam lalu`;
  const hari = Math.round(jam / 24);
  if (hari < 7) return `${hari} hari lalu`;
  return formatDate(value);
}

const KUNCI_OTOMATIS_MS = 10 * 60 * 1000; // brankas terkunci sendiri setelah 10 menit tidak dipakai

export default function AccountPage() {
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [query, setQuery] = useState("");
  const [masterPassword, setMasterPassword] = useState("");
  const [masterInput, setMasterInput] = useState("");
  const [showMaster, setShowMaster] = useState(false);
  const [unlocking, setUnlocking] = useState(false);
  const vaultOpen = Boolean(masterPassword);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [showFormPassword, setShowFormPassword] = useState(false);

  const [revealed, setRevealed] = useState({});
  const [visiblePasswords, setVisiblePasswords] = useState({});
  const [menuId, setMenuId] = useState(null);
  const [toast, setToast] = useState(null); // { teks, galat }
  const [infoOpen, setInfoOpen] = useState(false);
  const toastTimer = useRef(null);
  const terakhirAktif = useRef(Date.now());

  const tampilkan = useCallback((teks, galat = false) => {
    window.clearTimeout(toastTimer.current);
    setToast({ teks, galat });
    toastTimer.current = window.setTimeout(() => setToast(null), galat ? 5000 : 2500);
  }, []);
  const notify = useCallback((m) => tampilkan(m), [tampilkan]);
  const reportError = useCallback((m) => tampilkan(m, true), [tampilkan]);

  const loadAccounts = useCallback(async () => {
    setLoading(true);
    const { data, error: queryError } = await supabase
      .from(TABLE)
      .select("id, nama_aplikasi, url_aplikasi, username, secret_ciphertext, secret_salt, secret_iv, created_at, updated_at")
      .order("nama_aplikasi", { ascending: true });

    if (queryError) {
      reportError(`Gagal mengambil data brankas: ${queryError.message}`);
      setAccounts([]);
    } else {
      setAccounts(data || []);
    }
    setLoading(false);
  }, [reportError]);

  useEffect(() => {
    loadAccounts();
  }, [loadAccounts]);

  const lockVault = useCallback(
    (pesan = "Brankas dikunci.") => {
      setMasterPassword("");
      setMasterInput("");
      setRevealed({});
      setVisiblePasswords({});
      setFormOpen(false);
      setEditing(null);
      setForm({ ...EMPTY_FORM });
      setMenuId(null);
      if (pesan) notify(pesan);
    },
    [notify],
  );

  // kunci otomatis bila tidak ada sentuhan/ketikan selama 10 menit atau tab disembunyikan lama
  useEffect(() => {
    if (!vaultOpen) return undefined;
    terakhirAktif.current = Date.now();
    const aktif = () => {
      terakhirAktif.current = Date.now();
    };
    const cek = () => {
      if (Date.now() - terakhirAktif.current > KUNCI_OTOMATIS_MS) lockVault("Brankas terkunci otomatis karena 10 menit tidak dipakai.");
    };
    const peristiwa = ["pointerdown", "keydown", "scroll"];
    peristiwa.forEach((e) => window.addEventListener(e, aktif, { passive: true }));
    document.addEventListener("visibilitychange", cek);
    const timer = window.setInterval(cek, 30_000);
    return () => {
      peristiwa.forEach((e) => window.removeEventListener(e, aktif));
      document.removeEventListener("visibilitychange", cek);
      window.clearInterval(timer);
    };
  }, [vaultOpen, lockVault]);

  useEffect(() => {
    if (!menuId) return undefined;
    const tutup = () => setMenuId(null);
    window.addEventListener("pointerdown", tutup);
    return () => window.removeEventListener("pointerdown", tutup);
  }, [menuId]);

  const filteredAccounts = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    if (!keyword) return accounts;
    return accounts.filter((item) =>
      [item.nama_aplikasi, item.url_aplikasi, item.username].some((value) => (value || "").toLowerCase().includes(keyword)),
    );
  }, [accounts, query]);

  async function unlockVault(event) {
    event.preventDefault();
    const calon = masterInput;
    if (!calon.trim()) {
      reportError("Masukkan master password terlebih dahulu.");
      return;
    }

    setUnlocking(true);
    try {
      // cocokkan dengan data yang ada; satu saja berhasil dibuka berarti master password benar
      const contoh = accounts.filter((a) => a.secret_ciphertext).slice(0, 5);
      if (contoh.length) {
        const hasil = await Promise.allSettled(contoh.map((a) => decryptPassword(a, calon)));
        if (!hasil.some((h) => h.status === "fulfilled")) {
          reportError("Master password salah. Coba lagi.");
          return;
        }
      }
      setMasterPassword(calon);
      setMasterInput("");
      setShowMaster(false);
      setRevealed({});
      setVisiblePasswords({});
      notify("Brankas terbuka.");
    } finally {
      setUnlocking(false);
    }
  }

  async function ambilPassword(item) {
    if (revealed[item.id] !== undefined) return revealed[item.id];
    const password = await decryptPassword(item, masterPassword);
    setRevealed((p) => ({ ...p, [item.id]: password }));
    return password;
  }

  async function revealPassword(item) {
    if (!vaultOpen) return;
    if (visiblePasswords[item.id]) {
      setVisiblePasswords((p) => ({ ...p, [item.id]: false }));
      return;
    }
    try {
      await ambilPassword(item);
      setVisiblePasswords((p) => ({ ...p, [item.id]: true }));
    } catch {
      reportError("Password tidak bisa dibuka. Mungkin disimpan dengan master password lain.");
    }
  }

  async function copyText(value, label) {
    try {
      await navigator.clipboard.writeText(value || "");
      notify(`${label} disalin.`);
    } catch {
      reportError("Gagal menyalin. Pastikan halaman dibuka melalui HTTPS.");
    }
  }

  async function copyPassword(item) {
    if (!vaultOpen) {
      reportError("Buka brankas dulu untuk menyalin password.");
      return;
    }
    try {
      const password = await ambilPassword(item);
      await copyText(password, "Password");
    } catch {
      reportError("Password tidak bisa dibuka. Mungkin disimpan dengan master password lain.");
    }
  }

  function openAddForm() {
    if (!vaultOpen) {
      reportError("Buka brankas dulu untuk menambah aplikasi.");
      return;
    }
    setEditing(null);
    setForm({ ...EMPTY_FORM });
    setShowFormPassword(false);
    setFormOpen(true);
  }

  async function openEditForm(item) {
    setMenuId(null);
    if (!vaultOpen) {
      reportError("Buka brankas dulu untuk mengubah aplikasi.");
      return;
    }
    try {
      const password = await ambilPassword(item);
      setEditing(item);
      setForm({
        nama_aplikasi: item.nama_aplikasi || "",
        url_aplikasi: item.url_aplikasi || "",
        username: item.username || "",
        password,
      });
      setShowFormPassword(false);
      setFormOpen(true);
    } catch {
      reportError("Password tidak bisa dibuka. Mungkin disimpan dengan master password lain.");
    }
  }

  async function saveAccount(event) {
    event.preventDefault();
    if (!vaultOpen) {
      reportError("Buka brankas terlebih dahulu.");
      return;
    }
    if (!form.nama_aplikasi.trim() || !form.username.trim() || !form.password) {
      reportError("Nama aplikasi, username, dan password wajib diisi.");
      return;
    }

    setSaving(true);
    try {
      const url = normalizeUrl(form.url_aplikasi);
      const encrypted = await encryptPassword(form.password, masterPassword);
      const payload = {
        nama_aplikasi: form.nama_aplikasi.trim(),
        url_aplikasi: url,
        username: form.username.trim(),
        ...encrypted,
        updated_at: new Date().toISOString(),
      };

      const result = editing
        ? await supabase.from(TABLE).update(payload).eq("id", editing.id)
        : await supabase.from(TABLE).insert(payload);
      if (result.error) throw result.error;

      if (editing) {
        setRevealed((p) => {
          const next = { ...p };
          delete next[editing.id];
          return next;
        });
      }
      setFormOpen(false);
      setEditing(null);
      setForm({ ...EMPTY_FORM });
      await loadAccounts();
      notify(editing ? "Perubahan disimpan." : "Aplikasi ditambahkan.");
    } catch (err) {
      reportError(err.message || "Gagal menyimpan data aplikasi.");
    } finally {
      setSaving(false);
    }
  }

  async function removeAccount(item) {
    setMenuId(null);
    if (!vaultOpen) {
      reportError("Buka brankas dulu untuk menghapus aplikasi.");
      return;
    }
    const confirmed = await konfirmasi(`Hapus "${item.nama_aplikasi}" dari brankas? Data yang dihapus tidak bisa dikembalikan.`);
    if (!confirmed) return;

    const { error: deleteError } = await supabase.from(TABLE).delete().eq("id", item.id);
    if (deleteError) {
      reportError(`Gagal menghapus: ${deleteError.message}`);
      return;
    }
    setRevealed((p) => {
      const next = { ...p };
      delete next[item.id];
      return next;
    });
    await loadAccounts();
    notify("Aplikasi dihapus dari brankas.");
  }

  const ubahForm = (kolom) => (event) => setForm((p) => ({ ...p, [kolom]: event.target.value }));
  const inputKelas =
    "w-full rounded-xl border border-zinc-300 bg-white px-4 py-3 text-base outline-none transition focus:border-teal-600 focus:ring-2 focus:ring-teal-100 sm:text-sm";

  return (
    <div className="mx-auto max-w-5xl space-y-4 pb-24 text-zinc-800 md:pb-6">
      {/* Judul */}
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-bold tracking-tight text-zinc-900 sm:text-2xl">Account Vault</h1>
          <p className="text-sm text-zinc-500">
            {loading ? "Memuat..." : `${accounts.length.toLocaleString("id-ID")} akun aplikasi tersimpan`}
          </p>
        </div>
        <button
          type="button"
          onClick={loadAccounts}
          disabled={loading}
          aria-label="Muat ulang daftar"
          className="flex h-11 w-11 items-center justify-center rounded-xl border border-zinc-200 bg-white text-zinc-600 shadow-sm transition hover:bg-zinc-50 disabled:opacity-50"
        >
          <RefreshCw size={17} className={loading ? "animate-spin" : ""} />
        </button>
      </div>

      {/* Brankas */}
      {vaultOpen ? (
        <div className="flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-3 pl-4">
          <ShieldCheck size={22} className="shrink-0 text-emerald-700" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-emerald-900">Brankas terbuka</p>
            <p className="text-xs text-emerald-800">Terkunci sendiri setelah 10 menit tidak dipakai.</p>
          </div>
          <button
            type="button"
            onClick={() => lockVault()}
            className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl bg-zinc-900 px-4 text-sm font-semibold text-white transition hover:bg-zinc-700"
          >
            <LockKeyhole size={16} />
            Kunci
          </button>
        </div>
      ) : (
        <form onSubmit={unlockVault} className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm">
          <div className="mb-3 flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-zinc-900 text-white">
              <LockKeyhole size={19} />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-bold text-zinc-900">Brankas terkunci</p>
              <p className="text-xs text-zinc-500">Masukkan master password untuk melihat, menyalin, dan menambah password.</p>
            </div>
          </div>
          <div className="flex gap-2">
            <div className="relative min-w-0 flex-1">
              <input
                type={showMaster ? "text" : "password"}
                autoComplete="current-password"
                value={masterInput}
                onChange={(event) => setMasterInput(event.target.value)}
                placeholder="Master password"
                aria-label="Master password"
                className={`${inputKelas} pr-12`}
              />
              <button
                type="button"
                onClick={() => setShowMaster((v) => !v)}
                aria-label={showMaster ? "Sembunyikan master password" : "Tampilkan master password"}
                className="absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100"
              >
                {showMaster ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
            <button
              type="submit"
              disabled={unlocking}
              className="inline-flex min-h-12 shrink-0 items-center gap-2 rounded-xl bg-teal-700 px-4 text-sm font-semibold text-white transition hover:bg-teal-800 disabled:opacity-60"
            >
              {unlocking ? <Loader2 size={17} className="animate-spin" /> : <UnlockKeyhole size={17} />}
              Buka
            </button>
          </div>
          {accounts.length === 0 && !loading ? (
            <p className="mt-3 text-xs leading-5 text-zinc-500">
              Pertama kali? Buat master password yang kuat dan simpan baik-baik. Master password tidak disimpan di mana pun, jadi tidak bisa
              dipulihkan bila lupa.
            </p>
          ) : null}
        </form>
      )}

      {/* Peringatan, ringkas */}
      <div className="rounded-xl border border-amber-200 bg-amber-50 text-amber-900">
        <button
          type="button"
          onClick={() => setInfoOpen((v) => !v)}
          aria-expanded={infoOpen}
          className="flex min-h-11 w-full items-center gap-2 px-3 text-left text-xs font-semibold"
        >
          <AlertTriangle size={16} className="shrink-0 text-amber-700" />
          <span className="flex-1">Akses halaman ini belum dibatasi. Jangan simpan kredensial kantor yang asli dulu.</span>
          <ChevronDown size={16} className={`shrink-0 transition ${infoOpen ? "rotate-180" : ""}`} />
        </button>
        {infoOpen ? (
          <p className="px-3 pb-3 pl-9 text-xs leading-5">
            Username tersimpan sebagai teks biasa. Password dienkripsi di browser dengan master password, tetapi enkripsi ini tidak menggantikan
            pembatasan akses database.
          </p>
        ) : null}
      </div>

      {/* Cari + tambah */}
      <div className="sticky top-0 z-20 -mx-1 flex gap-2 bg-[#eef3f0]/90 px-1 py-2 backdrop-blur">
        <div className="relative min-w-0 flex-1">
          <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Cari aplikasi atau username"
            aria-label="Cari aplikasi"
            className="w-full rounded-xl border border-zinc-200 bg-white py-3 pl-10 pr-4 text-base shadow-sm outline-none transition focus:border-teal-600 focus:ring-2 focus:ring-teal-100 sm:text-sm"
          />
        </div>
        <button
          type="button"
          onClick={openAddForm}
          aria-label="Tambah aplikasi"
          className={`inline-flex min-h-12 shrink-0 items-center gap-2 rounded-xl px-4 text-sm font-semibold shadow-sm transition ${
            vaultOpen ? "bg-teal-700 text-white hover:bg-teal-800" : "border border-zinc-200 bg-white text-zinc-400"
          }`}
        >
          <Plus size={18} />
          <span className="hidden sm:inline">Tambah aplikasi</span>
        </button>
      </div>

      {/* Daftar */}
      {loading && !accounts.length ? (
        <div className="flex items-center justify-center gap-2 py-16 text-sm text-zinc-500">
          <Loader2 size={18} className="animate-spin" />
          Memuat akun aplikasi...
        </div>
      ) : filteredAccounts.length === 0 ? (
        <div className="flex flex-col items-center rounded-2xl border border-dashed border-zinc-300 bg-white px-4 py-12 text-center">
          <KeyRound size={26} className="mb-3 text-zinc-400" />
          <p className="font-semibold text-zinc-800">{query ? `Tidak ada yang cocok dengan "${query}"` : "Belum ada aplikasi"}</p>
          <p className="mt-1 max-w-sm text-sm text-zinc-500">
            {query ? "Coba kata kunci lain." : "Buka brankas, lalu tekan Tambah untuk menyimpan akun aplikasi pertama."}
          </p>
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {filteredAccounts.map((item) => {
            const terlihat = visiblePasswords[item.id] && revealed[item.id] !== undefined;
            const awal = (item.nama_aplikasi || "?").trim().charAt(0).toUpperCase();
            return (
              <li key={item.id} className="min-w-0 rounded-2xl border border-zinc-200 bg-white shadow-sm">
                {/* kepala kartu */}
                <div className="flex items-center gap-3 p-3 pb-2">
                  <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-lg font-bold ${warnaAvatar(item.nama_aplikasi)}`} aria-hidden>
                    {awal}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-bold text-zinc-900">{item.nama_aplikasi}</p>
                    <p className="truncate text-xs text-zinc-500">
                      {item.url_aplikasi ? hostOf(item.url_aplikasi) : "Tanpa alamat web"} · diubah {waktuRelatif(item.updated_at)}
                    </p>
                  </div>
                  {item.url_aplikasi ? (
                    <a
                      href={item.url_aplikasi}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Buka ${item.nama_aplikasi}`}
                      className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl border border-zinc-200 px-3 text-xs font-semibold text-teal-800 hover:bg-teal-50"
                    >
                      Buka <ExternalLink size={13} />
                    </a>
                  ) : null}
                  <div className="relative shrink-0" onPointerDown={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      onClick={() => setMenuId((id) => (id === item.id ? null : item.id))}
                      aria-label={`Pilihan untuk ${item.nama_aplikasi}`}
                      aria-expanded={menuId === item.id}
                      className="flex h-10 w-10 items-center justify-center rounded-xl text-zinc-500 hover:bg-zinc-100"
                    >
                      <MoreVertical size={18} />
                    </button>
                    {menuId === item.id ? (
                      <div className="absolute right-0 top-11 z-30 w-40 overflow-hidden rounded-xl border border-zinc-200 bg-white py-1 shadow-xl">
                        <button
                          type="button"
                          onClick={() => openEditForm(item)}
                          className="flex min-h-11 w-full items-center gap-2 px-3 text-left text-sm text-zinc-800 hover:bg-zinc-50"
                        >
                          <Pencil size={15} /> Ubah
                        </button>
                        <button
                          type="button"
                          onClick={() => removeAccount(item)}
                          className="flex min-h-11 w-full items-center gap-2 px-3 text-left text-sm text-red-700 hover:bg-red-50"
                        >
                          <Trash2 size={15} /> Hapus
                        </button>
                      </div>
                    ) : null}
                  </div>
                </div>

                {/* username dan password: ketuk untuk menyalin */}
                <div className="grid grid-cols-1 gap-2 p-3 pt-1 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => item.username && copyText(item.username, "Username")}
                    className="flex min-h-12 min-w-0 items-center gap-2 rounded-xl bg-zinc-50 px-3 text-left transition hover:bg-zinc-100 active:bg-zinc-200"
                  >
                    <UserRound size={16} className="shrink-0 text-zinc-400" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[11px] text-zinc-500">Username</span>
                      <span className="block truncate text-sm font-semibold text-zinc-900">{item.username || "-"}</span>
                    </span>
                    <Copy size={15} className="shrink-0 text-zinc-400" />
                  </button>

                  <div className="flex min-h-12 min-w-0 items-center gap-1 rounded-xl bg-zinc-50 pl-3">
                    <KeyRound size={16} className="shrink-0 text-zinc-400" />
                    <button type="button" onClick={() => copyPassword(item)} className="min-w-0 flex-1 self-stretch py-1.5 pl-1 text-left">
                      <span className="block text-[11px] text-zinc-500">Password</span>
                      <span className={`block truncate text-sm font-semibold ${terlihat ? "font-mono text-zinc-900" : vaultOpen ? "tracking-widest text-zinc-700" : "text-zinc-400"}`}>
                        {terlihat ? revealed[item.id] : vaultOpen ? "••••••••" : "Terkunci"}
                      </span>
                    </button>
                    {vaultOpen ? (
                      <>
                        <button
                          type="button"
                          onClick={() => revealPassword(item)}
                          aria-label={terlihat ? "Sembunyikan password" : "Lihat password"}
                          className="flex h-11 w-10 shrink-0 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-200"
                        >
                          {terlihat ? <EyeOff size={16} /> : <Eye size={16} />}
                        </button>
                        <button
                          type="button"
                          onClick={() => copyPassword(item)}
                          aria-label="Salin password"
                          className="flex h-11 w-10 shrink-0 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-200"
                        >
                          <Copy size={15} />
                        </button>
                      </>
                    ) : (
                      <LockKeyhole size={15} className="mr-3 shrink-0 text-zinc-300" />
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {/* Pesan singkat */}
      {toast ? (
        <div
          role={toast.galat ? "alert" : "status"}
          className={`fixed inset-x-3 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-[110] mx-auto flex max-w-md items-start gap-2 rounded-xl px-4 py-3 text-sm font-medium shadow-xl md:bottom-6 ${
            toast.galat ? "bg-red-700 text-white" : "bg-zinc-900 text-white"
          }`}
        >
          {toast.galat ? <AlertTriangle size={17} className="mt-0.5 shrink-0" /> : <Check size={17} className="mt-0.5 shrink-0 text-emerald-300" />}
          <span className="flex-1">{toast.teks}</span>
          <button type="button" onClick={() => setToast(null)} aria-label="Tutup pesan" className="-mr-1 shrink-0 opacity-70 hover:opacity-100">
            <X size={16} />
          </button>
        </div>
      ) : null}

      {/* Tambah / ubah */}
      {formOpen ? (
        <div
          className="fixed inset-0 z-[100] flex items-end justify-center bg-zinc-950/50 backdrop-blur-sm sm:items-center sm:p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setFormOpen(false);
          }}
        >
          <LapisKembali tutup={() => setFormOpen(false)} />
          <form
            onSubmit={saveAccount}
            className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-2xl"
          >
            <div className="flex items-center justify-between border-b border-zinc-100 py-3 pl-5 pr-3">
              <h2 className="text-lg font-bold text-zinc-900">{editing ? "Ubah aplikasi" : "Tambah aplikasi"}</h2>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="flex h-11 w-11 items-center justify-center rounded-xl text-zinc-500 hover:bg-zinc-100"
                aria-label="Tutup"
              >
                <X size={20} />
              </button>
            </div>

            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
              <label className="block">
                <span className="mb-1.5 block text-sm font-semibold text-zinc-700">
                  Nama aplikasi <span className="text-red-600">*</span>
                </span>
                <input autoFocus value={form.nama_aplikasi} onChange={ubahForm("nama_aplikasi")} placeholder="Contoh: DMS JKK2 Maker" className={inputKelas} required />
              </label>

              <label className="block">
                <span className="mb-1.5 block text-sm font-semibold text-zinc-700">Alamat web</span>
                <input
                  type="text"
                  inputMode="url"
                  autoCapitalize="off"
                  value={form.url_aplikasi}
                  onChange={ubahForm("url_aplikasi")}
                  placeholder="contoh.co.id"
                  className={inputKelas}
                />
              </label>

              <label className="block">
                <span className="mb-1.5 block text-sm font-semibold text-zinc-700">
                  Username <span className="text-red-600">*</span>
                </span>
                <input autoComplete="off" autoCapitalize="off" value={form.username} onChange={ubahForm("username")} placeholder="Username akun aplikasi" className={inputKelas} required />
              </label>

              <label className="block">
                <span className="mb-1.5 block text-sm font-semibold text-zinc-700">
                  Password <span className="text-red-600">*</span>
                </span>
                <span className="relative block">
                  <input
                    type={showFormPassword ? "text" : "password"}
                    autoComplete="new-password"
                    autoCapitalize="off"
                    value={form.password}
                    onChange={ubahForm("password")}
                    placeholder="Password akun aplikasi"
                    className={`${inputKelas} pr-12`}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowFormPassword((v) => !v)}
                    aria-label={showFormPassword ? "Sembunyikan password" : "Tampilkan password"}
                    className="absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100"
                  >
                    {showFormPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </span>
                <span className="mt-1.5 block text-xs text-zinc-500">Dienkripsi dengan master password yang sedang dipakai.</span>
              </label>
            </div>

            <div className="flex gap-2 border-t border-zinc-100 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="min-h-12 flex-1 rounded-xl border border-zinc-200 text-sm font-semibold text-zinc-700 hover:bg-zinc-50"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex min-h-12 flex-[2] items-center justify-center gap-2 rounded-xl bg-teal-700 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
              >
                {saving ? <Loader2 size={16} className="animate-spin" /> : <Check size={17} />}
                {saving ? "Menyimpan..." : editing ? "Simpan perubahan" : "Simpan aplikasi"}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
