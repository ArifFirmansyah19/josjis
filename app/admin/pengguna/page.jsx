"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Laptop,
  Loader2,
  LogOut,
  MoreVertical,
  Pencil,
  Plus,
  Power,
  RefreshCw,
  Search,
  Smartphone,
  Tablet,
  Trash2,
  X,
} from "lucide-react";
import { useUnit } from "@/components/UnitContext";
import { LapisKembali } from "@/lib/kembali";
import { supabase } from "@/lib/supabase";
import { konfirmasi } from "@/lib/konfirmasi";

const EMPLOYEE_ROLES = ["MKS", "PENGAWAS"];
const BATAS_ONLINE_MS = 3 * 60 * 1000; // detak terakhir kurang dari 3 menit = online

function waktuLalu(value) {
  if (!value) return "";
  const menit = Math.max(0, Math.round((Date.now() - new Date(value).getTime()) / 60000));
  if (menit < 1) return "baru saja";
  if (menit < 60) return `${menit} menit lalu`;
  const jam = Math.round(menit / 60);
  if (jam < 24) return `${jam} jam lalu`;
  const hari = Math.round(jam / 24);
  if (hari < 30) return `${hari} hari lalu`;
  return new Date(value).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
}

/** Status kehadiran akun: online, login (tab tertutup), offline, nonaktif, belum ada akun. */
function statusAkun(user) {
  if (!user.account_exists) return { kode: "tanpa", label: "Belum punya akun", titik: "bg-zinc-300", teks: "text-zinc-500" };
  if (!user.aktif) return { kode: "nonaktif", label: "Akun nonaktif", titik: "bg-red-500", teks: "text-red-700" };
  const seen = user.last_seen_at ? new Date(user.last_seen_at).getTime() : 0;
  if (user.sesi && seen && Date.now() - seen < BATAS_ONLINE_MS)
    return { kode: "online", label: "Online sekarang", titik: "bg-emerald-500", teks: "text-emerald-700" };
  if (user.sesi)
    return { kode: "diam", label: `Masih login · aktif ${waktuLalu(user.last_seen_at || user.sesi.created_at)}`, titik: "bg-amber-400", teks: "text-amber-700" };
  const terakhir = user.last_seen_at || user.last_login_at;
  return { kode: "offline", label: terakhir ? `Offline · terakhir ${waktuLalu(terakhir)}` : "Belum pernah login", titik: "bg-zinc-300", teks: "text-zinc-500" };
}

const IKON_PERANGKAT = { MOBILE: Smartphone, TABLET: Tablet, LAPTOP: Laptop, DESKTOP: Laptop };

function perangkatTerakhir(user) {
  return [...(user.devices || [])]
    .filter((d) => d.aktif)
    .sort((a, b) => new Date(b.last_seen_at || 0) - new Date(a.last_seen_at || 0))[0];
}

function teksPerangkat(d) {
  if (!d) return "";
  return [d.nama_perangkat, d.platform !== d.nama_perangkat ? d.platform : null, d.browser].filter(Boolean).join(" · ");
}

const FILTER = [
  { id: "semua", label: "Semua" },
  { id: "online", label: "Online" },
  { id: "offline", label: "Offline" },
  { id: "nonaktif", label: "Nonaktif" },
];

export default function PenggunaPage() {
  const { activeUnit } = useUnit();

  const [users, setUsers] = useState([]);
  const [unitData, setUnitData] = useState(null);
  const [units, setUnits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [actionId, setActionId] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("semua");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState(null);
  const [, setDetik] = useState(0);

  const [editingUser, setEditingUser] = useState(null);
  const [creatingUser, setCreatingUser] = useState(false);
  const [deletingUser, setDeletingUser] = useState(null);
  const [detailUser, setDetailUser] = useState(null);
  const [pindahDari, setPindahDari] = useState(null); // user MKS atau "" untuk pilih sendiri

  const loadData = useCallback(
    async (refresh = false) => {
      if (!activeUnit?.value) {
        setUsers([]);
        setUnitData(null);
        setLoading(false);
        setRefreshing(false);
        return;
      }

      refresh ? setRefreshing(true) : setLoading(true);
      setError("");

      try {
        const response = await fetch("/api/admin/pengguna", { method: "GET", cache: "no-store" });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Gagal memuat pengguna.");

        const employeeList = result.pegawai || [];
        const accountList = result.pengguna || [];
        const profileList = result.profiles || [];
        const deviceList = result.perangkat || [];
        const mksList = result.mks || [];
        const unitList = result.units || [];
        const sesiList = result.sesi || [];

        setUnits(unitList.filter((unit) => !unit.archived_at && String(unit.status || "").toUpperCase() === "AKTIF"));

        const currentUnit = unitList.find((unit) => unit.kode_unit === activeUnit.value);
        if (!currentUnit) {
          setUnitData(null);
          setUsers([]);
          throw new Error("Unit aktif tidak ditemukan.");
        }
        setUnitData(currentUnit);

        const sesiDari = (authId) => (authId ? sesiList.find((s) => s.user_id === authId) || null : null);

        const employeeUsers = employeeList
          .filter(
            (employee) =>
              employee.unit_id === currentUnit.id && EMPLOYEE_ROLES.includes(String(employee.jenis_pegawai || "").toUpperCase()),
          )
          .map((employee) => {
            const account = accountList.find((item) => item.pegawai_id === employee.id);
            const profile = account ? profileList.find((item) => item.user_id === account.auth_user_id) : null;
            const mks = mksList.find((item) => item.pegawai_id === employee.id);

            return {
              id: account?.id || `employee-${employee.id}`,
              pegawai_id: employee.id,
              auth_user_id: account?.auth_user_id || null,
              role: String(account?.role || employee.jenis_pegawai || "").toUpperCase(),
              username: account?.username || employee.nip || "",
              email: profile?.email_utama || "",
              aktif: account ? account.aktif : employee.aktif,
              account_exists: Boolean(account),
              wajib_ganti_password: Boolean(profile?.wajib_ganti_password),
              pegawai: employee,
              unit: currentUnit,
              mks: mks || null,
              last_login_at: account?.last_login_at || null,
              last_seen_at: account?.last_seen_at || null,
              created_at: account?.created_at || null,
              sesi: sesiDari(account?.auth_user_id),
              devices: account ? deviceList.filter((device) => device.pengguna_id === account.id) : [],
            };
          });

        const superadmins = accountList
          .filter((account) => String(account.role || "").toUpperCase() === "SUPERADMIN")
          .map((account) => {
            const profile = profileList.find((item) => item.user_id === account.auth_user_id);
            const employee = employeeList.find((item) => item.id === account.pegawai_id);
            return {
              ...account,
              role: "SUPERADMIN",
              pegawai: employee || null,
              email: profile?.email_utama || "",
              account_exists: true,
              wajib_ganti_password: Boolean(profile?.wajib_ganti_password),
              sesi: sesiDari(account.auth_user_id),
              devices: deviceList.filter((device) => device.pengguna_id === account.id),
            };
          });

        setUsers([...employeeUsers, ...superadmins]);
      } catch (err) {
        console.error(err);
        setError(err?.message || "Gagal memuat data pengguna.");
        setUsers([]);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [activeUnit?.value],
  );

  useEffect(() => {
    loadData();
  }, [loadData]);

  // perbarui status online tiap menit tanpa memuat ulang halaman
  useEffect(() => {
    const t = window.setInterval(() => {
      setDetik((n) => n + 1);
      if (document.visibilityState === "visible") loadData(true);
    }, 60_000);
    return () => window.clearInterval(t);
  }, [loadData]);

  useEffect(() => {
    if (!notice) return undefined;
    const t = window.setTimeout(() => setNotice(null), notice.type === "error" ? 6000 : 3000);
    return () => window.clearTimeout(t);
  }, [notice]);

  const searched = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter((user) =>
      [user.pegawai?.nama, user.pegawai?.nip, user.pegawai?.jabatan, user.role, user.username, user.email, user.mks?.kode_agen]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(q),
    );
  }, [users, search]);

  const stats = useMemo(() => {
    const unitOnly = users.filter((u) => u.role !== "SUPERADMIN");
    const kode = unitOnly.map((u) => statusAkun(u).kode);
    return {
      semua: unitOnly.length,
      online: kode.filter((k) => k === "online").length,
      offline: kode.filter((k) => k === "offline" || k === "diam" || k === "tanpa").length,
      nonaktif: kode.filter((k) => k === "nonaktif").length,
    };
  }, [users]);

  function notify(message, type = "success") {
    setNotice({ message, type });
  }

  async function handleSave(form) {
    setSaving(true);
    setError("");
    try {
      if (form.mode === "create") {
        const response = await fetch("/api/admin/pengguna", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            pegawai_id: form.pegawai_id,
            email: form.email.trim(),
            password_awal: form.password_awal,
            unit_ids: [unitData.id],
          }),
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Gagal membuat akun.");
        setCreatingUser(false);
        await loadData(true);
        notify(result.message || "Akun berhasil dibuat.");
        return;
      }

      const response = await fetch(`/api/admin/pengguna/${form.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nama: form.nama,
          nip: form.nip,
          jabatan: form.jabatan,
          jenis_pegawai: form.jenis_pegawai,
          email: form.email.trim(),
          unit_id: form.unit_id,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Gagal menyimpan perubahan.");
      setEditingUser(null);
      setDetailUser(null);
      await loadData(true);
      notify(result.message || "Data berhasil diperbarui.");
    } catch (err) {
      notify(err?.message || "Terjadi kesalahan.", "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(user) {
    if (!user?.id || !user.account_exists) return;
    if (user.role === "SUPERADMIN" || user.role === "ADMIN") {
      notify("Akun Admin dan SUPERADMIN tidak dapat dihapus di sini.", "error");
      return;
    }
    setActionId(user.id);
    try {
      const response = await fetch(`/api/admin/pengguna/${user.id}`, { method: "DELETE" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Penghapusan akun gagal.");
      setDeletingUser(null);
      setDetailUser(null);
      await loadData(true);
      notify(result.message || "Akun login dihapus. Data pegawai tetap disimpan.");
    } catch (err) {
      notify(err?.message || "Gagal menghapus akun.", "error");
    } finally {
      setActionId("");
    }
  }

  async function handleToggle(user, tanpaTanya = false) {
    if (!user?.account_exists || user.role === "SUPERADMIN") return false;
    if (
      !tanpaTanya &&
      !await konfirmasi(
        user.aktif
          ? `Nonaktifkan akun ${user.pegawai?.nama || user.username}? Ia langsung keluar dari semua perangkat dan tidak bisa login sampai diaktifkan lagi.`
          : `Aktifkan lagi akun ${user.pegawai?.nama || user.username}?`,
      )
    )
      return false;

    setActionId(user.id);
    try {
      const response = await fetch(`/api/admin/pengguna/${user.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ aktif: !user.aktif }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Gagal mengubah status akun.");
      await loadData(true);
      setDetailUser(null);
      notify(result.message || "Status akun diperbarui.");
      return true;
    } catch (err) {
      notify(err?.message || "Gagal mengubah status.", "error");
      return false;
    } finally {
      setActionId("");
    }
  }

  async function keluarkanPerangkat(user, device) {
    if (!await konfirmasi(`Keluarkan ${user.pegawai?.nama || user.username} dari ${device.nama_perangkat || "perangkat ini"}? Ia harus login ulang.`)) return;
    setActionId(device.id);
    try {
      const response = await fetch(`/api/admin/perangkat/${device.id}`, { method: "PATCH" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Gagal mengeluarkan perangkat.");
      await loadData(true);
      setDetailUser(null);
      notify("Perangkat dikeluarkan. Pengguna harus login ulang.");
    } catch (err) {
      notify(err?.message || "Gagal mengeluarkan perangkat.", "error");
    } finally {
      setActionId("");
    }
  }

  const availableEmployees = users.filter((user) => user.role !== "SUPERADMIN" && !user.account_exists && user.pegawai_id);
  const daftarMks = users.filter((u) => u.role === "MKS" && u.mks?.id);

  const unitUsers = searched
    .filter((user) => user.role !== "SUPERADMIN")
    .filter((user) => {
      if (filter === "semua") return true;
      const k = statusAkun(user).kode;
      if (filter === "online") return k === "online";
      if (filter === "nonaktif") return k === "nonaktif";
      return k === "offline" || k === "diam" || k === "tanpa";
    })
    .sort((a, b) => {
      const urut = { online: 0, diam: 1, offline: 2, tanpa: 3, nonaktif: 4 };
      return urut[statusAkun(a).kode] - urut[statusAkun(b).kode] || String(a.pegawai?.nama || "").localeCompare(String(b.pegawai?.nama || ""), "id");
    });
  const superadmins = searched.filter((user) => user.role === "SUPERADMIN");

  return (
    <main className="mx-auto w-full min-w-0 max-w-6xl space-y-4 pb-24 md:pb-6">
      {notice ? (
        <div
          role={notice.type === "error" ? "alert" : "status"}
          className={`fixed inset-x-3 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-[120] mx-auto flex max-w-md items-start gap-2 rounded-xl px-4 py-3 text-sm font-medium text-white shadow-xl md:bottom-6 ${
            notice.type === "error" ? "bg-red-700" : "bg-zinc-900"
          }`}
        >
          {notice.type === "error" ? <AlertCircle size={18} className="mt-0.5 shrink-0" /> : <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-emerald-300" />}
          <p className="flex-1">{notice.message}</p>
          <button type="button" onClick={() => setNotice(null)} aria-label="Tutup pesan" className="opacity-70 hover:opacity-100">
            <X size={16} />
          </button>
        </div>
      ) : null}

      <header className="flex flex-wrap items-center gap-2">
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-bold text-zinc-900 sm:text-2xl">Kelola Pengguna</h1>
          <p className="text-sm text-zinc-500">{unitData?.nama_unit || activeUnit?.label || "Memuat unit..."}</p>
        </div>
        <button
          type="button"
          onClick={() => loadData(true)}
          disabled={loading || refreshing}
          aria-label="Muat ulang"
          className="flex h-11 w-11 items-center justify-center rounded-xl border border-zinc-200 bg-white text-zinc-600 shadow-sm hover:bg-zinc-50 disabled:opacity-50"
        >
          <RefreshCw size={17} className={refreshing ? "animate-spin" : ""} />
        </button>
      </header>

      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        <button
          type="button"
          onClick={() => setCreatingUser(true)}
          disabled={!unitData || availableEmployees.length === 0}
          title={availableEmployees.length === 0 ? "Semua pegawai sudah punya akun" : undefined}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 text-sm font-semibold text-white shadow-sm hover:bg-teal-800 disabled:bg-zinc-300"
        >
          <Plus size={17} />
          Tambah akun
        </button>
        <button
          type="button"
          onClick={() => setPindahDari("")}
          disabled={daftarMks.length < 2}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-zinc-200 bg-white px-4 text-sm font-semibold text-zinc-800 shadow-sm hover:bg-zinc-50 disabled:opacity-50"
        >
          <ArrowRightLeft size={17} />
          Pindah kelolaan
        </button>
      </div>

      {error ? <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div> : null}

      <div className="sticky top-0 z-20 -mx-1 space-y-2 bg-[#eef3f0]/90 px-1 py-2 backdrop-blur">
        <div className="relative">
          <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400" />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Cari nama, NIP, atau kode agen"
            aria-label="Cari pengguna"
            className="w-full rounded-xl border border-zinc-200 bg-white py-3 pl-10 pr-4 text-base shadow-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100 sm:text-sm"
          />
        </div>
        <div className="flex gap-2 overflow-x-auto pb-0.5" role="tablist" aria-label="Saring status">
          {FILTER.map((f) => (
            <button
              key={f.id}
              type="button"
              role="tab"
              aria-selected={filter === f.id}
              onClick={() => setFilter(f.id)}
              className={`inline-flex min-h-10 shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-semibold transition ${
                filter === f.id ? "border-zinc-900 bg-zinc-900 text-white" : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
              }`}
            >
              {f.id === "online" ? <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden /> : null}
              {f.id === "nonaktif" ? <span className="h-2 w-2 rounded-full bg-red-500" aria-hidden /> : null}
              {f.label}
              <span className={`tabular-nums ${filter === f.id ? "text-white/70" : "text-zinc-400"}`}>{stats[f.id]}</span>
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <p className="flex items-center justify-center gap-2 rounded-xl bg-white p-8 text-sm text-zinc-500">
          <Loader2 size={17} className="animate-spin" /> Memuat pengguna...
        </p>
      ) : unitUsers.length === 0 ? (
        <p className="rounded-xl border border-dashed border-zinc-300 bg-white p-8 text-center text-sm text-zinc-500">
          {search ? `Tidak ada pengguna yang cocok dengan "${search}".` : "Tidak ada pengguna di kelompok ini."}
        </p>
      ) : (
        <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {unitUsers.map((user) => (
            <UserCard
              key={user.id}
              user={user}
              busy={actionId === user.id}
              onView={() => setDetailUser(user)}
              onEdit={() => setEditingUser(user)}
              onDelete={() => setDeletingUser(user)}
              onToggle={() => handleToggle(user)}
              onPindah={user.role === "MKS" && user.mks?.id && daftarMks.length > 1 ? () => setPindahDari(user) : null}
            />
          ))}
        </ul>
      )}

      {superadmins.length > 0 ? (
        <section className="space-y-3 pt-2">
          <h2 className="text-sm font-bold text-zinc-500">Administrator utama</h2>
          <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {superadmins.map((user) => (
              <UserCard key={user.id} user={user} busy={false} onView={() => setDetailUser(user)} />
            ))}
          </ul>
        </section>
      ) : null}

      {editingUser ? (
        <EditUserModal
          user={editingUser}
          units={units}
          currentUnitId={unitData?.id}
          saving={saving}
          onClose={() => setEditingUser(null)}
          onSave={handleSave}
        />
      ) : null}

      {creatingUser ? (
        <CreateAccountModal
          employees={availableEmployees}
          unitName={unitData?.nama_unit || ""}
          saving={saving}
          onClose={() => setCreatingUser(false)}
          onSave={handleSave}
        />
      ) : null}

      {deletingUser ? (
        <DeleteAccountModal
          user={deletingUser}
          busy={actionId === deletingUser.id}
          onClose={() => setDeletingUser(null)}
          onConfirm={() => handleDelete(deletingUser)}
        />
      ) : null}

      {detailUser ? (
        <DetailModal
          user={detailUser}
          busyId={actionId}
          onClose={() => setDetailUser(null)}
          onEdit={() => {
            setEditingUser(detailUser);
            setDetailUser(null);
          }}
          onDelete={() => {
            setDeletingUser(detailUser);
            setDetailUser(null);
          }}
          onToggle={() => handleToggle(detailUser)}
          onKeluarkan={(device) => keluarkanPerangkat(detailUser, device)}
        />
      ) : null}

      {pindahDari !== null ? (
        <PindahKelolaanModal
          daftarMks={daftarMks}
          awal={pindahDari || null}
          onClose={() => setPindahDari(null)}
          onSelesai={async (hasil, nonaktifkan, mksLama) => {
            setPindahDari(null);
            if (nonaktifkan && mksLama?.account_exists && mksLama.aktif) await handleToggle(mksLama, true);
            await loadData(true);
            notify(`Kelolaan ${hasil.dari} dipindahkan ke ${hasil.ke}.`);
          }}
        />
      ) : null}
    </main>
  );
}

function UserCard({ user, busy, onView, onEdit, onDelete, onToggle, onPindah }) {
  const [menu, setMenu] = useState(false);
  const isAdmin = ["ADMIN", "SUPERADMIN"].includes(user.role);
  const status = statusAkun(user);
  const device = perangkatTerakhir(user);
  const IkonPerangkat = IKON_PERANGKAT[device?.jenis_perangkat] || Smartphone;
  const jumlahPerangkat = (user.devices || []).filter((d) => d.aktif).length;

  useEffect(() => {
    if (!menu) return undefined;
    const tutup = () => setMenu(false);
    window.addEventListener("pointerdown", tutup);
    return () => window.removeEventListener("pointerdown", tutup);
  }, [menu]);

  return (
    <li className={`min-w-0 rounded-2xl border bg-white shadow-sm ${status.kode === "nonaktif" ? "border-red-100" : "border-zinc-200"}`}>
      <div className="flex items-start gap-3 p-3 pb-2">
        <button type="button" onClick={onView} className="relative shrink-0" aria-label={`Lihat detail ${user.pegawai?.nama || user.username}`}>
          <span
            className={`flex h-12 w-12 items-center justify-center rounded-2xl text-base font-bold ${
              status.kode === "nonaktif" ? "bg-zinc-100 text-zinc-400" : user.role === "PENGAWAS" ? "bg-indigo-100 text-indigo-800" : "bg-teal-100 text-teal-800"
            }`}
          >
            {initials(user.pegawai?.nama || user.username)}
          </span>
          <span className={`absolute -bottom-0.5 -right-0.5 h-4 w-4 rounded-full border-[3px] border-white ${status.titik}`} aria-hidden />
        </button>

        <button type="button" onClick={onView} className="min-w-0 flex-1 text-left">
          <span className="flex items-center gap-2">
            <span className={`truncate font-bold ${status.kode === "nonaktif" ? "text-zinc-500" : "text-zinc-900"}`}>
              {user.pegawai?.nama || user.username || "Pengguna"}
            </span>
            <span
              className={`shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-bold ${
                user.role === "PENGAWAS" ? "bg-indigo-50 text-indigo-700" : user.role === "MKS" ? "bg-teal-50 text-teal-800" : "bg-zinc-100 text-zinc-700"
              }`}
            >
              {user.role === "SUPERADMIN" ? "ADMIN" : user.role}
            </span>
          </span>
          <span className="block truncate text-xs text-zinc-500">
            {user.pegawai?.nip || user.username || "-"}
            {user.mks?.kode_agen ? ` · Agen ${user.mks.kode_agen}` : ""}
          </span>
          <span className={`mt-1 block truncate text-xs font-semibold ${status.teks}`}>{status.label}</span>
        </button>

        {!isAdmin && user.account_exists ? (
          <div className="relative shrink-0" onPointerDown={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setMenu((v) => !v)}
              aria-label={`Pilihan untuk ${user.pegawai?.nama || user.username}`}
              aria-expanded={menu}
              className="flex h-10 w-10 items-center justify-center rounded-xl text-zinc-500 hover:bg-zinc-100"
            >
              <MoreVertical size={18} />
            </button>
            {menu ? (
              <div className="absolute right-0 top-11 z-30 w-56 overflow-hidden rounded-xl border border-zinc-200 bg-white py-1 shadow-xl">
                <MenuItem icon={<Pencil size={15} />} onClick={() => { setMenu(false); onEdit(); }}>Ubah data</MenuItem>
                {onPindah ? <MenuItem icon={<ArrowRightLeft size={15} />} onClick={() => { setMenu(false); onPindah(); }}>Pindahkan kelolaan</MenuItem> : null}
                <MenuItem icon={<Trash2 size={15} />} danger onClick={() => { setMenu(false); onDelete(); }}>Hapus akun login</MenuItem>
              </div>
            ) : null}
          </div>
        ) : !isAdmin && onEdit ? (
          <button type="button" onClick={onEdit} aria-label="Ubah data pegawai" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-zinc-500 hover:bg-zinc-100">
            <Pencil size={16} />
          </button>
        ) : null}
      </div>

      <div className="flex items-center gap-2 px-3 pb-3">
        <button
          type="button"
          onClick={onView}
          className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-xl bg-zinc-50 px-3 text-left hover:bg-zinc-100"
        >
          <IkonPerangkat size={16} className="shrink-0 text-zinc-400" />
          <span className="min-w-0 flex-1 truncate text-xs text-zinc-700">
            {device ? teksPerangkat(device) : user.account_exists ? "Belum ada perangkat tercatat" : "Akun belum dibuat"}
          </span>
          {jumlahPerangkat > 1 ? <span className="shrink-0 rounded-full bg-zinc-200 px-2 text-[11px] font-bold text-zinc-700">{jumlahPerangkat}</span> : null}
        </button>
        {!isAdmin && user.account_exists ? (
          <button
            type="button"
            onClick={onToggle}
            disabled={busy}
            className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold disabled:opacity-50 ${
              user.aktif ? "border-zinc-200 bg-white text-zinc-700 hover:border-red-200 hover:bg-red-50 hover:text-red-700" : "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
            }`}
          >
            {busy ? <Loader2 size={15} className="animate-spin" /> : <Power size={15} />}
            {user.aktif ? "Nonaktifkan" : "Aktifkan"}
          </button>
        ) : null}
      </div>
      {user.wajib_ganti_password && user.account_exists ? (
        <p className="border-t border-amber-100 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">Belum mengganti password awal</p>
      ) : null}
    </li>
  );
}

function MenuItem({ icon, children, onClick, danger = false }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex min-h-11 w-full items-center gap-2 px-3 text-left text-sm ${danger ? "text-red-700 hover:bg-red-50" : "text-zinc-800 hover:bg-zinc-50"}`}
    >
      {icon}
      {children}
    </button>
  );
}

function DetailModal({ user, busyId, onClose, onEdit, onDelete, onToggle, onKeluarkan }) {
  const status = statusAkun(user);
  const bisaKelola = user.account_exists && !["SUPERADMIN", "ADMIN"].includes(user.role);
  const perangkat = [...(user.devices || [])].sort(
    (a, b) => Number(b.aktif) - Number(a.aktif) || new Date(b.last_seen_at || 0) - new Date(a.last_seen_at || 0),
  );

  return (
    <Modal title={user.pegawai?.nama || user.username || "Detail pengguna"} onClose={onClose}>
      <div className="space-y-4">
        <div className="flex items-center gap-2 rounded-xl bg-zinc-50 px-3 py-2.5">
          <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${status.titik}`} aria-hidden />
          <span className={`flex-1 text-sm font-semibold ${status.teks}`}>{status.label}</span>
          {user.last_login_at ? <span className="text-xs text-zinc-500">Login {waktuLalu(user.last_login_at)}</span> : null}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <MiniInfo label="NIP" value={user.pegawai?.nip || "-"} />
          <MiniInfo label="Peran" value={user.role === "SUPERADMIN" ? "ADMIN" : user.role} />
          <MiniInfo label="Jabatan" value={user.pegawai?.jabatan || "-"} />
          <MiniInfo label="Kode agen" value={user.mks?.kode_agen || "-"} />
          <div className="col-span-2">
            <MiniInfo label="Email login" value={user.email || "-"} />
          </div>
        </div>

        <section>
          <h3 className="mb-2 text-sm font-bold text-zinc-900">Perangkat yang dipakai</h3>
          {perangkat.length === 0 ? (
            <p className="rounded-xl border border-dashed border-zinc-300 p-4 text-center text-xs text-zinc-500">
              Belum ada perangkat tercatat. Perangkat muncul setelah pengguna membuka JOSJIS.
            </p>
          ) : (
            <ul className="space-y-2">
              {perangkat.map((d) => {
                const Ikon = IKON_PERANGKAT[d.jenis_perangkat] || Smartphone;
                const online = d.aktif && d.last_seen_at && Date.now() - new Date(d.last_seen_at).getTime() < BATAS_ONLINE_MS && user.sesi;
                return (
                  <li key={d.id} className={`flex items-center gap-3 rounded-xl border p-3 ${d.aktif ? "border-zinc-200" : "border-zinc-100 bg-zinc-50 opacity-70"}`}>
                    <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-zinc-100 text-zinc-700">
                      <Ikon size={19} />
                      {online ? <span className="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full border-2 border-white bg-emerald-500" aria-hidden /> : null}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-zinc-900">{d.nama_perangkat || "Perangkat"}</span>
                      <span className="block truncate text-xs text-zinc-500">{[d.platform, d.browser].filter(Boolean).join(" · ")}</span>
                      <span className="block truncate text-xs text-zinc-400">
                        {d.aktif
                          ? `${online ? "Sedang dipakai" : `Terakhir ${waktuLalu(d.last_seen_at)}`}${d.last_ip ? ` · IP ${d.last_ip}` : ""}`
                          : `Dikeluarkan ${waktuLalu(d.revoked_at)}`}
                      </span>
                    </span>
                    {d.aktif && bisaKelola ? (
                      <button
                        type="button"
                        onClick={() => onKeluarkan(d)}
                        disabled={busyId === d.id}
                        className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg border border-zinc-200 px-3 text-xs font-semibold text-zinc-700 hover:border-red-200 hover:bg-red-50 hover:text-red-700 disabled:opacity-50"
                      >
                        {busyId === d.id ? <Loader2 size={14} className="animate-spin" /> : <LogOut size={14} />}
                        Keluarkan
                      </button>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {bisaKelola ? (
          <div className="grid grid-cols-2 gap-2 border-t border-zinc-100 pt-4">
            <button type="button" onClick={onEdit} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-zinc-200 text-sm font-semibold text-zinc-800 hover:bg-zinc-50">
              <Pencil size={15} /> Ubah data
            </button>
            <button
              type="button"
              onClick={onToggle}
              className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl text-sm font-semibold ${
                user.aktif ? "bg-red-600 text-white hover:bg-red-700" : "bg-emerald-600 text-white hover:bg-emerald-700"
              }`}
            >
              <Power size={15} /> {user.aktif ? "Nonaktifkan" : "Aktifkan"}
            </button>
            <button type="button" onClick={onDelete} className="col-span-2 min-h-10 text-xs font-semibold text-red-700 hover:underline">
              Hapus akun login
            </button>
          </div>
        ) : null}
      </div>
    </Modal>
  );
}

const BAGIAN_KELOLAAN = [
  ["pk", "Data PK"],
  ["pinjaman_aktif", "Pinjaman aktif (RaportMU)"],
  ["pipeline", "Pipeline"],
  ["migrasi_legal", "Migrasi legal"],
  ["order_agunan", "Order agunan berjalan"],
  ["buka_blokir", "Buka blokir berjalan"],
  ["laporan_agf", "Laporan AGF"],
  ["agunan_lunas", "Agunan lunas belum diserahkan"],
];

function PindahKelolaanModal({ daftarMks, awal, onClose, onSelesai }) {
  const [dari, setDari] = useState(awal?.mks?.id || "");
  const [ke, setKe] = useState("");
  const [ringkas, setRingkas] = useState(null);
  const [memuat, setMemuat] = useState(false);
  const [nonaktifkan, setNonaktifkan] = useState(true);
  const [yakin, setYakin] = useState(false);
  const [proses, setProses] = useState(false);
  const [galat, setGalat] = useState("");

  const mksDari = daftarMks.find((u) => u.mks.id === dari);
  const mksKe = daftarMks.find((u) => u.mks.id === ke);
  const total = ringkas ? BAGIAN_KELOLAAN.reduce((n, [k]) => n + Number(ringkas[k] || 0), 0) : 0;

  useEffect(() => {
    let batal = false;
    setRingkas(null);
    setGalat("");
    if (!dari) return undefined;
    setMemuat(true);
    supabase.rpc("ringkas_kelolaan_mks", { p_mks: dari }).then(({ data, error }) => {
      if (batal) return;
      setMemuat(false);
      if (error) setGalat(error.message);
      else setRingkas(data || {});
    });
    return () => {
      batal = true;
    };
  }, [dari]);

  async function pindahkan() {
    if (!dari || !ke || !yakin) return;
    setProses(true);
    setGalat("");
    const { data, error } = await supabase.rpc("pindah_kelolaan_mks", { p_dari: dari, p_ke: ke });
    setProses(false);
    if (error) {
      setGalat(error.message || "Pemindahan gagal.");
      return;
    }
    await onSelesai(data, nonaktifkan, mksDari);
  }

  const pilihKelas =
    "w-full rounded-xl border border-zinc-300 bg-white px-3 py-3 text-base outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100 sm:text-sm";

  return (
    <Modal title="Pindah kelolaan MKS" onClose={onClose}>
      <div className="space-y-4">
        <p className="text-sm text-zinc-600">
          Dipakai saat MKS resign atau diganti. Semua kelolaan MKS lama pindah ke MKS pengganti, dan unggahan RaportMU berikutnya yang masih
          memakai nama MKS lama otomatis masuk ke pengganti.
        </p>

        <label className="block">
          <span className="mb-1.5 block text-sm font-semibold text-zinc-700">MKS lama</span>
          <select value={dari} onChange={(e) => { setDari(e.target.value); setYakin(false); if (e.target.value === ke) setKe(""); }} className={pilihKelas}>
            <option value="">Pilih MKS</option>
            {daftarMks.map((u) => (
              <option key={u.mks.id} value={u.mks.id}>
                {u.pegawai?.nama} {u.mks.kode_agen ? `(${u.mks.kode_agen})` : ""}
              </option>
            ))}
          </select>
        </label>

        <div className="flex justify-center text-zinc-400" aria-hidden>
          <ArrowRightLeft size={18} className="rotate-90" />
        </div>

        <label className="block">
          <span className="mb-1.5 block text-sm font-semibold text-zinc-700">MKS pengganti</span>
          <select value={ke} onChange={(e) => { setKe(e.target.value); setYakin(false); }} className={pilihKelas}>
            <option value="">Pilih MKS pengganti</option>
            {daftarMks
              .filter((u) => u.mks.id !== dari)
              .map((u) => (
                <option key={u.mks.id} value={u.mks.id}>
                  {u.pegawai?.nama} {u.mks.kode_agen ? `(${u.mks.kode_agen})` : ""}
                  {u.account_exists && !u.aktif ? " · nonaktif" : ""}
                </option>
              ))}
          </select>
        </label>

        {dari ? (
          <section className="rounded-xl border border-zinc-200">
            <p className="border-b border-zinc-100 px-3 py-2 text-xs font-semibold text-zinc-500">Yang akan dipindahkan</p>
            {memuat ? (
              <p className="flex items-center gap-2 p-3 text-sm text-zinc-500">
                <Loader2 size={15} className="animate-spin" /> Menghitung...
              </p>
            ) : ringkas ? (
              <ul className="divide-y divide-zinc-100">
                {BAGIAN_KELOLAAN.map(([k, label]) => (
                  <li key={k} className="flex items-center justify-between px-3 py-2 text-sm">
                    <span className={Number(ringkas[k]) ? "text-zinc-800" : "text-zinc-400"}>{label}</span>
                    <span className={`font-semibold tabular-nums ${Number(ringkas[k]) ? "text-zinc-900" : "text-zinc-300"}`}>
                      {Number(ringkas[k] || 0).toLocaleString("id-ID")}
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}
          </section>
        ) : null}

        {mksDari?.account_exists && mksDari.aktif ? (
          <label className="flex min-h-11 items-start gap-3 rounded-xl bg-zinc-50 p-3">
            <input type="checkbox" checked={nonaktifkan} onChange={(e) => setNonaktifkan(e.target.checked)} className="mt-0.5 h-5 w-5 accent-teal-700" />
            <span className="text-sm text-zinc-700">Nonaktifkan juga akun {mksDari.pegawai?.nama} setelah dipindah</span>
          </label>
        ) : null}

        {dari && ke ? (
          <label className="flex min-h-11 items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3">
            <input type="checkbox" checked={yakin} onChange={(e) => setYakin(e.target.checked)} className="mt-0.5 h-5 w-5 accent-amber-600" />
            <span className="text-sm text-amber-900">
              Saya yakin memindahkan {total.toLocaleString("id-ID")} data dari {mksDari?.pegawai?.nama} ke {mksKe?.pegawai?.nama}.
            </span>
          </label>
        ) : null}

        {galat ? <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{galat}</p> : null}

        <div className="flex gap-2 border-t border-zinc-100 pt-4">
          <button type="button" onClick={onClose} className="min-h-12 flex-1 rounded-xl border border-zinc-200 text-sm font-semibold text-zinc-700 hover:bg-zinc-50">
            Batal
          </button>
          <button
            type="button"
            onClick={pindahkan}
            disabled={!dari || !ke || !yakin || proses}
            className="inline-flex min-h-12 flex-[2] items-center justify-center gap-2 rounded-xl bg-teal-700 text-sm font-semibold text-white hover:bg-teal-800 disabled:bg-zinc-300"
          >
            {proses ? <Loader2 size={16} className="animate-spin" /> : <ArrowRightLeft size={16} />}
            Pindahkan kelolaan
          </button>
        </div>
      </div>
    </Modal>
  );
}

function EditUserModal({
  user,
  units,
  currentUnitId,
  saving,
  onClose,
  onSave,
}) {
  const [nama, setNama] = useState(user.pegawai?.nama || "");
  const [nip, setNip] = useState(user.pegawai?.nip || "");
  const [jabatan, setJabatan] = useState(user.pegawai?.jabatan || "");
  const [role, setRole] = useState(user.pegawai?.jenis_pegawai || user.role);
  const [email, setEmail] = useState(user.email || "");
  const [unitId, setUnitId] = useState(user.unit?.id || currentUnitId || "");

  async function submit(event) {
    event.preventDefault();

    if (!user.account_exists) {
      window.alert(
        "Pegawai ini belum memiliki akun. Buat akun terlebih dahulu.",
      );
      return;
    }

    await onSave({
      mode: "edit",
      id: user.id,
      nama,
      nip,
      jabatan,
      jenis_pegawai: role,
      email,
      unit_id: unitId,
    });
  }

  return (
    <Modal title="Edit Data Pegawai dan Akun" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Nama lengkap">
          <input
            required
            value={nama}
            onChange={(e) => setNama(e.target.value)}
          />
        </Field>
        <Field label="NIP">
          <input
            required
            value={nip}
            onChange={(e) => setNip(e.target.value)}
          />
        </Field>
        <Field label="Jabatan">
          <input
            required
            value={jabatan}
            onChange={(e) => setJabatan(e.target.value)}
          />
        </Field>
        <Field label="Jenis pegawai">
          <select value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="MKS">MKS</option>
            <option value="PENGAWAS">PENGAWAS</option>
          </select>
        </Field>
        <Field label="Email login">
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </Field>
        <Field label="Unit penugasan">
          <select
            required
            value={unitId}
            onChange={(e) => setUnitId(e.target.value)}
          >
            <option value="">Pilih unit</option>
            {units.map((unit) => (
              <option key={unit.id} value={unit.id}>
                {unit.nama_unit}
              </option>
            ))}
          </select>
        </Field>

        <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800">
          Perubahan NIP dan jenis pegawai dapat berdampak pada relasi data lain.
          Pastikan data sudah benar sebelum menyimpan.
        </p>

        <ModalActions saving={saving} onClose={onClose} />
      </form>
    </Modal>
  );
}

function CreateAccountModal({ employees, unitName, saving, onClose, onSave }) {
  const [pegawaiId, setPegawaiId] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  async function submit(event) {
    event.preventDefault();

    if (!pegawaiId || password.length < 12) {
      window.alert("Pilih pegawai dan gunakan password minimal 12 karakter.");
      return;
    }

    await onSave({
      mode: "create",
      pegawai_id: pegawaiId,
      email,
      password_awal: password,
    });
  }

  return (
    <Modal title="Tambah Akun" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <p className="rounded-lg bg-teal-50 p-3 text-sm text-teal-900">
          Unit: {unitName}
        </p>

        <Field label="Pegawai">
          <select
            required
            value={pegawaiId}
            onChange={(e) => setPegawaiId(e.target.value)}
          >
            <option value="">Pilih pegawai</option>
            {employees.map((user) => (
              <option key={user.pegawai_id} value={user.pegawai_id}>
                {user.pegawai?.nama} — {user.pegawai?.nip} ({user.role})
              </option>
            ))}
          </select>
        </Field>

        <Field label="Email utama">
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </Field>

        <Field label="Password awal (minimal 12 karakter)">
          <div className="relative">
            <input
              type={showPassword ? "text" : "password"}
              required
              minLength={12}
              maxLength={256}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="pr-11"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-3 top-3 text-zinc-500"
              aria-label="Tampilkan atau sembunyikan password"
            >
              {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </div>
        </Field>

        <ModalActions
          saving={saving}
          onClose={onClose}
          submitLabel="Buat Akun"
        />
      </form>
    </Modal>
  );
}

function DeleteAccountModal({ user, busy, onClose, onConfirm }) {
  const [confirmation, setConfirmation] = useState("");

  const expected = "HAPUS";

  return (
    <Modal title="Hapus Akun Permanen" onClose={onClose}>
      <div className="space-y-4">
        <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-red-800">
          <AlertTriangle size={22} className="mt-0.5 shrink-0" />
          <div>
            <p className="font-bold">
              Tindakan ini tidak dapat dibatalkan dengan mudah.
            </p>
            <p className="mt-1 text-sm">
              Akun login {user.pegawai?.nama || user.username} akan dihapus.
              Data pegawai tetap disimpan, tetapi identitas Auth yang dihapus
              tidak otomatis dapat dipulihkan.
            </p>
          </div>
        </div>

        <p className="text-sm text-zinc-600">
          Ketik <strong>HAPUS</strong> untuk mengonfirmasi.
        </p>

        <input
          value={confirmation}
          onChange={(event) => setConfirmation(event.target.value)}
          placeholder="Ketik HAPUS"
          className="w-full rounded-xl border border-zinc-200 px-3 py-3 text-sm outline-none focus:border-red-400"
        />

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="rounded-xl border border-zinc-200 px-4 py-2.5 text-sm font-semibold"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy || confirmation !== expected}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
          >
            {busy ? (
              <RefreshCw size={16} className="animate-spin" />
            ) : (
              <Trash2 size={16} />
            )}
            Hapus Permanen
          </button>
        </div>
      </div>
    </Modal>
  );
}

function Modal({ title, onClose, children }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-zinc-950/50 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <LapisKembali tutup={onClose} />
      <div className="flex max-h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:max-h-[88vh] sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-zinc-100 p-4">
          <h2 className="text-lg font-bold text-zinc-900">{title}</h2>
          <button
            onClick={onClose}
            aria-label="Tutup"
            className="rounded-lg p-2 text-zinc-500 hover:bg-zinc-100"
          >
            <X size={19} />
          </button>
        </div>
        <div className="overflow-y-auto p-4 sm:p-5">{children}</div>
      </div>
    </div>
  );
}

function Field({ label, children }) {
  return (
    <label className="block">
      <span className="mb-2 block text-sm font-semibold text-zinc-700">
        {label}
      </span>
      <div className="[&_input]:w-full [&_input]:rounded-xl [&_input]:border [&_input]:border-zinc-200 [&_input]:px-3 [&_input]:py-3 [&_input]:text-sm [&_input]:outline-none [&_input:focus]:border-teal-600 [&_select]:w-full [&_select]:rounded-xl [&_select]:border [&_select]:border-zinc-200 [&_select]:bg-white [&_select]:px-3 [&_select]:py-3 [&_select]:text-sm">
        {children}
      </div>
    </label>
  );
}

function ModalActions({ saving, onClose, submitLabel = "Simpan Perubahan" }) {
  return (
    <div className="flex flex-col-reverse gap-2 border-t border-zinc-100 pt-4 sm:flex-row sm:justify-end">
      <button
        type="button"
        onClick={onClose}
        disabled={saving}
        className="rounded-xl border border-zinc-200 px-4 py-2.5 text-sm font-semibold"
      >
        Batal
      </button>
      <button
        type="submit"
        disabled={saving}
        className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
      >
        {saving && <RefreshCw size={16} className="animate-spin" />}
        {saving ? "Menyimpan..." : submitLabel}
      </button>
    </div>
  );
}

function MiniInfo({ label, value }) {
  return (
    <div className="min-w-0 rounded-lg bg-zinc-50 p-3">
      <p className="text-xs text-zinc-500">{label}</p>
      <p className="mt-1 break-words text-sm font-semibold text-zinc-800">
        {value || "-"}
      </p>
    </div>
  );
}

function ActionButton({
  children,
  onClick,
  icon,
  danger = false,
  disabled = false,
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold disabled:opacity-50 ${
        danger
          ? "border-red-200 bg-white text-red-700 hover:bg-red-50"
          : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100"
      }`}
    >
      {icon}
      {children}
    </button>
  );
}

function initials(value) {
  return String(value || "P")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase())
    .join("");
}
