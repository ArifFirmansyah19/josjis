"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Loader2, Pencil, Plus, Trash2, X } from "lucide-react";
import {
  angka,
  applyAuto,
  formatMoneyInput,
  friendlyError,
  fromForm,
  initTouched,
  isLocked,
  isMoneyLike,
  label,
  parseAngka,
  rupiah,
  tanggal,
  titleCase,
  titleCaseLive,
  toForm,
} from "./pkData";
import { LapisKembali } from "@/lib/kembali";

// Huruf besar di awal tiap kata langsung saat mengetik, kursor tetap di tempatnya.
function liveTitle(e, onChange) {
  const el = e.target;
  const raw = el.value;
  const next = titleCaseLive(raw);
  const start = el.selectionStart;
  const end = el.selectionEnd;
  onChange(next);
  if (next !== raw && start !== null && typeof window !== "undefined") {
    window.requestAnimationFrame(() => {
      if (document.activeElement === el) el.setSelectionRange(start, end);
    });
  }
}

/* ============================================================
 * Komponen dasar halaman PK
 * ========================================================== */

/* ---------- toast ---------- */

export function useToast() {
  const [state, setState] = useState(null);
  const timer = useRef(null);

  const show = useCallback((message, type = "success") => {
    window.clearTimeout(timer.current);
    setState({ message, type });
    timer.current = window.setTimeout(() => setState(null), 3800);
  }, []);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const node = state ? (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[200] flex justify-center px-4">
      <div
        role="status"
        className={`pointer-events-auto flex max-w-md items-start gap-2.5 rounded-xl px-4 py-3 text-sm font-medium text-white shadow-lg ${
          state.type === "error" ? "bg-red-700" : "bg-emerald-800"
        }`}
      >
        {state.type === "error" ? (
          <AlertCircle size={18} className="mt-0.5 shrink-0" />
        ) : (
          <CheckCircle2 size={18} className="mt-0.5 shrink-0" />
        )}
        <span className="min-w-0 break-words">{state.message}</span>
        <button
          type="button"
          onClick={() => setState(null)}
          aria-label="Tutup"
          className="-mr-1 ml-1 shrink-0 rounded p-0.5 text-white/80 hover:text-white"
        >
          <X size={15} />
        </button>
      </div>
    </div>
  ) : null;

  return [node, show];
}

/* ---------- kerangka kecil ---------- */

export function Skeleton({ className = "h-10" }) {
  return <div className={`animate-pulse rounded-lg bg-zinc-100 ${className}`} />;
}

export function EmptyState({ title, text, action }) {
  return (
    <div className="rounded-xl border border-dashed border-zinc-300 bg-zinc-50 px-4 py-8 text-center">
      <p className="text-sm font-semibold text-zinc-700">{title}</p>
      {text ? <p className="mx-auto mt-1 max-w-md text-xs leading-5 text-zinc-500">{text}</p> : null}
      {action ? <div className="mt-4 flex justify-center">{action}</div> : null}
    </div>
  );
}

const BADGE_TONE = {
  AKTIF: "bg-blue-50 text-blue-700",
  LUNAS: "bg-emerald-50 text-emerald-700",
  DRAFT: "bg-zinc-100 text-zinc-600",
  BATAL: "bg-red-50 text-red-700",
  LENGKAP: "bg-emerald-50 text-emerald-700",
  LENGKAP_DI_CO: "bg-emerald-50 text-emerald-700",
  SELESAI: "bg-emerald-50 text-emerald-700",
  DIVERIFIKASI: "bg-emerald-50 text-emerald-700",
  ADA: "bg-blue-50 text-blue-700",
  DITOLAK: "bg-red-50 text-red-700",
  EXPIRED: "bg-red-50 text-red-700",
  DALAM_PROSES: "bg-amber-50 text-amber-700",
  PERLU_ORDER: "bg-amber-50 text-amber-700",
  PERLU_MIGRASI: "bg-amber-50 text-amber-700",
  BELUM_LENGKAP: "bg-amber-50 text-amber-700",
};

export function Badge({ value, tone }) {
  if (!value) return null;
  const cls = tone || BADGE_TONE[value] || "bg-zinc-100 text-zinc-600";
  return (
    <span className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-[11px] font-semibold ${cls}`}>
      {label(value)}
    </span>
  );
}

/* ---------- dialog & sheet ---------- */

function useEscape(onClose, enabled = true) {
  useEffect(() => {
    if (!enabled) return undefined;
    const handler = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose, enabled]);
}

function useScrollLock() {
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);
}

export function Dialog({ title, subtitle, onClose, busy, footer, children, width = "sm:max-w-lg" }) {
  useScrollLock();
  useEscape(() => !busy && onClose?.());
  return (
    <div
      className="fixed inset-0 z-[150] flex items-end justify-center bg-zinc-950/50 sm:items-center sm:p-4"
      onMouseDown={() => !busy && onClose?.()}
    >
      <LapisKembali tutup={() => !busy && onClose?.()} />
      <div
        role="dialog"
        aria-modal="true"
        onMouseDown={(e) => e.stopPropagation()}
        style={{ maxHeight: "92dvh" }}
        className={`flex w-full flex-col rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl ${width}`}
      >
        <div className="flex items-start justify-between gap-3 border-b border-zinc-200 px-4 py-3.5 sm:px-5">
          <div className="min-w-0">
            <h3 className="text-base font-bold text-zinc-900">{title}</h3>
            {subtitle ? <p className="mt-0.5 text-xs text-zinc-500">{subtitle}</p> : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label="Tutup"
            className="-mr-1 rounded-lg p-2 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 disabled:opacity-40"
          >
            <X size={18} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5">{children}</div>
        {footer ? (
          <div className="flex flex-col-reverse gap-2 border-t border-zinc-200 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 sm:flex-row sm:justify-end sm:px-5 sm:pb-3">
            {footer}
          </div>
        ) : null}
      </div>
    </div>
  );
}

// "Siti  Aminah " -> "SITI AMINAH"
const rapikanSpasi = (v) => String(v || "").trim().replace(/\s+/g, " ");

/** Hapus PK: nama debitur harus diketik lengkap dengan huruf besar supaya tidak terhapus tanpa sengaja. */
export function HapusPkDialog({ pk, busy, onCancel, onConfirm }) {
  const [ketikan, setKetikan] = useState("");
  const nama = rapikanSpasi(pk.nama_debitur).toUpperCase() || "HAPUS";
  const isi = rapikanSpasi(ketikan);
  const cocok = isi === nama;
  const hurufKecil = !cocok && isi.toUpperCase() === nama;

  return (
    <Dialog
      title="Apakah Anda yakin akan menghapus data ini?"
      onClose={onCancel}
      busy={busy}
      footer={
        <>
          <button type="button" onClick={onCancel} disabled={busy} className={btnGhost}>
            Batal
          </button>
          <button type="submit" form="form-hapus-pk" disabled={busy || !cocok} className={btnDanger}>
            {busy ? "Menghapus..." : "Hapus PK"}
          </button>
        </>
      }
    >
      <form
        id="form-hapus-pk"
        onSubmit={(e) => {
          e.preventDefault();
          if (cocok && !busy) onConfirm();
        }}
      >
        <p className="text-sm leading-6 text-zinc-600">
          PK {pk.nama_debitur}
          {pk.nomor_pk ? ` (${pk.nomor_pk})` : ""} akan dihapus permanen beserta data pinjaman, agunan, pengikatan,
          asuransi, dan dokumennya. Nomor suratnya di register surat keluar juga dilepas.{" "}
          <span className="font-semibold text-red-700">Tindakan ini tidak bisa dibatalkan.</span>
        </p>
        <label htmlFor="hapus-pk-nama" className="mt-4 block text-sm text-zinc-700">
          Untuk konfirmasi, ketik nama debitur lengkap dengan huruf besar:
          <span className="mt-1 block select-none break-words font-bold text-zinc-900">{nama}</span>
        </label>
        <input
          id="hapus-pk-nama"
          type="text"
          value={ketikan}
          onChange={(e) => setKetikan(e.target.value)}
          onPaste={(e) => e.preventDefault()}
          onDrop={(e) => e.preventDefault()}
          disabled={busy}
          autoFocus
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="characters"
          spellCheck={false}
          aria-describedby="hapus-pk-ket"
          className={`${inputCls} mt-2`}
        />
        <p id="hapus-pk-ket" aria-live="polite" className={`mt-1.5 min-h-5 text-xs ${cocok ? "text-emerald-700" : "text-zinc-500"}`}>
          {cocok
            ? "Nama sudah cocok."
            : hurufKecil
              ? "Gunakan huruf besar semua."
              : "Tombol Hapus PK aktif setelah nama cocok."}
        </p>
      </form>
    </Dialog>
  );
}

export function ConfirmDialog({ title, text, confirmLabel = "Hapus", busy, onCancel, onConfirm }) {
  return (
    <Dialog
      title={title}
      onClose={onCancel}
      busy={busy}
      footer={
        <>
          <button type="button" onClick={onCancel} disabled={busy} className={btnGhost}>
            Batal
          </button>
          <button type="button" onClick={onConfirm} disabled={busy} className={btnDanger}>
            {busy ? "Memproses..." : confirmLabel}
          </button>
        </>
      }
    >
      <p className="text-sm leading-6 text-zinc-600">{text}</p>
    </Dialog>
  );
}

/* ---------- gaya tombol ---------- */

export const btnPrimary =
  "inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-emerald-800 px-4 text-sm font-semibold text-white transition hover:bg-emerald-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 disabled:cursor-not-allowed disabled:opacity-60";
export const btnGhost =
  "inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-zinc-300 bg-white px-4 text-sm font-semibold text-zinc-700 transition hover:bg-zinc-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-400 disabled:cursor-not-allowed disabled:opacity-60";
export const btnDanger =
  "inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-red-700 px-4 text-sm font-semibold text-white transition hover:bg-red-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 disabled:cursor-not-allowed disabled:opacity-60";

/* ---------- input satu bidang ---------- */

const inputCls =
  "h-11 w-full rounded-lg border border-zinc-300 bg-white px-3 text-base text-zinc-900 outline-none transition placeholder:text-zinc-400 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100 disabled:bg-zinc-50 sm:h-10 sm:text-sm";

function normalizeOptions(options, current) {
  const list = (options || []).map((o) =>
    typeof o === "string" ? { value: o, label: label(o) } : o,
  );
  if (current && !list.some((o) => String(o.value) === String(current))) {
    list.push({ value: current, label: label(current) });
  }
  return list;
}

const TONES = {
  green: "bg-emerald-600 text-white",
  red: "bg-red-600 text-white",
  neutral: "bg-zinc-800 text-white",
};
const TONES_SOFT = {
  green: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  red: "bg-red-50 text-red-700 ring-red-200",
  neutral: "bg-zinc-100 text-zinc-700 ring-zinc-200",
};

// pilihan dua keadaan, mis. Sudah (hijau) / Belum (merah)
function ToggleInput({ field, id, value, onChange, disabled }) {
  return (
    <div
      id={id}
      role="group"
      aria-label={field.label}
      className="inline-flex h-10 rounded-lg border border-zinc-300 bg-white p-0.5"
    >
      {field.toggle.map((o) => {
        const on = Boolean(value) === o.value;
        return (
          <button
            key={String(o.value)}
            type="button"
            aria-pressed={on}
            disabled={disabled}
            onClick={() => onChange(o.value)}
            className={`rounded-md px-3 text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-600 disabled:cursor-not-allowed ${
              on ? TONES[o.tone || "neutral"] : "text-zinc-500 hover:bg-zinc-50"
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

function ToggleBadge({ field, value }) {
  const o = field.toggle.find((x) => x.value === Boolean(value)) || field.toggle[0];
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${
        TONES_SOFT[o.tone || "neutral"]
      }`}
    >
      {o.label}
    </span>
  );
}

// pilih dari daftar, atau "Lainnya" untuk mengetik sendiri
function ComboInput({ field, id, value, onChange, disabled }) {
  const presets = field.presets || [];
  const text = String(value ?? "");
  const [custom, setCustom] = useState(false);
  const showCustom = custom || (text !== "" && !presets.includes(text));

  useEffect(() => {
    if (presets.includes(text)) setCustom(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  return (
    <div className="space-y-2">
      <select
        id={id}
        value={showCustom ? "__custom" : text}
        disabled={disabled}
        onChange={(e) => {
          if (e.target.value === "__custom") {
            setCustom(true);
            onChange("");
          } else {
            setCustom(false);
            onChange(e.target.value);
          }
        }}
        className={inputCls}
      >
        <option value="">Pilih...</option>
        {presets.map((p) => (
          <option key={p} value={p}>
            {p}
          </option>
        ))}
        <option value="__custom">Lainnya (ketik sendiri)</option>
      </select>
      {showCustom ? (
        <input
          type="text"
          value={text}
          disabled={disabled}
          autoComplete="off"
          placeholder={field.placeholder || "Ketik sendiri"}
          onChange={(e) => (field.title ? liveTitle(e, onChange) : onChange(e.target.value))}
          onBlur={() => field.title && text && onChange(titleCase(text))}
          className={inputCls}
        />
      ) : null}
    </div>
  );
}

export function FieldInput({ field, value, onChange, id, values }) {
  const locked = isLocked(field, values || {});
  const disabled = Boolean(field.disabled) || locked;
  const common = { id, value: value ?? "", disabled };
  const lockedCls = locked ? " !bg-zinc-50 !text-zinc-600" : "";
  const fix = (text) => {
    let t = text;
    if (field.upper) t = t.toUpperCase();
    if (field.noSpace) t = t.replace(/\s+/g, "");
    return t;
  };

  if (field.type === "bool") {
    return (
      <label className="flex h-10 cursor-pointer items-center gap-2.5 text-sm text-zinc-700">
        <input
          id={id}
          type="checkbox"
          checked={Boolean(value)}
          disabled={disabled}
          onChange={(e) => onChange(e.target.checked)}
          className="h-4 w-4 rounded border-zinc-300 text-emerald-700 focus:ring-emerald-600"
        />
        {field.checkLabel || "Ya"}
      </label>
    );
  }
  if (field.type === "boolselect") {
    return (
      <select
        id={id}
        value={String(Boolean(value))}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value === "true")}
        className={inputCls}
      >
        {field.boolOptions.map((o) => (
          <option key={String(o.value)} value={String(o.value)}>
            {o.label}
          </option>
        ))}
      </select>
    );
  }
  if (field.type === "toggle") {
    return <ToggleInput field={field} id={id} value={value} onChange={onChange} disabled={disabled} />;
  }
  if (field.type === "combo") {
    return <ComboInput field={field} id={id} value={value} onChange={onChange} disabled={disabled} />;
  }
  if (field.type === "select") {
    const options = normalizeOptions(field.options, value);
    return (
      <select {...common} onChange={(e) => onChange(e.target.value)} className={inputCls}>
        <option value="">{field.emptyLabel || "Pilih..."}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    );
  }
  if (field.type === "textarea") {
    return (
      <textarea
        {...common}
        rows={3}
        onChange={(e) => onChange(e.target.value)}
        className={`${inputCls} h-auto py-2`}
        placeholder={field.placeholder}
      />
    );
  }
  if (field.type === "date") {
    return <input {...common} type="date" onChange={(e) => onChange(e.target.value)} className={inputCls} />;
  }
  if (field.type === "money") {
    return (
      <div className="relative">
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-zinc-400">Rp</span>
        <input
          {...common}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          placeholder="0"
          onChange={(e) => onChange(formatMoneyInput(e.target.value))}
          className={`${inputCls} pl-9${lockedCls}`}
        />
      </div>
    );
  }
  if (field.type === "grouped") {
    return (
      <div className="relative">
        <input
          {...common}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          placeholder="0"
          onChange={(e) => onChange(formatMoneyInput(e.target.value))}
          className={`${inputCls}${field.unit ? " pr-12" : ""}${lockedCls}`}
        />
        {field.unit ? (
          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-zinc-400">
            {field.unit}
          </span>
        ) : null}
      </div>
    );
  }
  const numeric = field.type === "number";
  return (
    <input
      {...common}
      type="text"
      inputMode={numeric ? "decimal" : field.inputMode}
      autoComplete="off"
      placeholder={field.placeholder}
      onChange={(e) => {
        if (numeric) onChange(e.target.value.replace(/[^0-9.,-]/g, ""));
        else if (field.title && !field.upper && !field.noSpace) liveTitle(e, onChange);
        else onChange(fix(e.target.value));
      }}
      onBlur={() => field.title && value && onChange(titleCase(String(value)))}
      className={`${inputCls}${lockedCls}`}
    />
  );
}

function isRequired(field, values) {
  return typeof field.required === "function" ? Boolean(field.required(values)) : Boolean(field.required);
}

function displayValue(field, raw) {
  if (field.type === "bool") return raw ? "Ya" : "Tidak";
  if (raw === "" || raw === null || raw === undefined) return field.emptyDisplay || "-";
  if (field.type === "boolselect") {
    const o = (field.boolOptions || []).find((x) => x.value === Boolean(raw));
    return o ? o.label : "-";
  }
  if (isMoneyLike(field)) {
    const n = parseAngka(raw, true);
    if (!Number.isFinite(n)) return String(raw);
    return field.type === "money" ? rupiah(n) : `${angka(n)}${field.unit ? ` ${field.unit}` : ""}`;
  }
  if (field.type === "number") return angka(raw);
  if (field.type === "date" && field.dmy) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(raw));
    return m ? `${m[3]}/${m[2]}/${m[1]}` : tanggal(raw);
  }
  if (field.type === "date") return tanggal(raw);
  if (field.type === "select") {
    const opt = (field.options || []).find((o) => String(typeof o === "string" ? o : o.value) === String(raw));
    if (opt && typeof opt !== "string") return opt.label;
    return label(raw);
  }
  return String(raw);
}

/* ---------- bagian formulir (dipakai semua section) ---------- */

/**
 * fields: [{ key, label, type, options, span, required, visible(values), readOnly }]
 *   atau { heading: "Judul" } untuk pemisah.
 * Jenis type: text (default), number, money, date, select, combo, bool, toggle, textarea.
 * Opsi tambahan per kolom:
 *   upper / noSpace   -> huruf besar / tanpa spasi saat mengetik
 *   locked            -> tidak bisa diisi manual, tetap disimpan (boleh berupa fungsi)
 *   auto(values,ctx)  -> nilai default otomatis. Berhenti mengikuti setelah kolom diubah
 *                        pengguna; tombol "Pakai standar" mengembalikannya.
 *   hint(values)      -> catatan kecil di bawah kolom saat mengubah
 *   emptyDisplay      -> teks saat kosong pada tampilan lihat
 * Mode lihat -> klik Ubah -> isi -> Simpan. onSave menerima objek hasil
 * konversi (angka/tanggal/null) dan boleh melempar error.
 */
export function FormSection({
  title,
  subtitle,
  badge,
  fields,
  source,
  canEdit,
  onSave,
  onDelete,
  deleteText,
  startEditing = false,
  onCancelNew,
  toast,
  extra,
  banner,
  ctx,
  onValues,
}) {
  const real = useMemo(() => fields.filter((f) => f.key), [fields]);
  const touchedRef = useRef(null);
  if (touchedRef.current === null) {
    touchedRef.current = startEditing ? initTouched(real, toForm(source, real), ctx) : new Set();
  }
  const [editing, setEditing] = useState(startEditing);
  const [values, setValues] = useState(() => {
    const base = toForm(source, real);
    return startEditing ? applyAuto(real, base, touchedRef.current, ctx) : base;
  });
  const [, bump] = useState(0);
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const uid = useRef(`f${Math.random().toString(36).slice(2, 8)}`);

  // data baru dari server -> segarkan tampilan, kecuali sedang mengetik
  useEffect(() => {
    if (!editing) setValues(toForm(source, real));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source]);

  // data pendukung (mis. nomor surat berikutnya) berubah -> hitung ulang isian otomatis
  useEffect(() => {
    if (editing) setValues((cur) => applyAuto(real, cur, touchedRef.current, ctx));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx]);

  useEffect(() => {
    if (editing) onValues?.(values);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [values, editing]);

  function startEdit() {
    const base = toForm(source, real);
    touchedRef.current = initTouched(real, base, ctx);
    setValues(applyAuto(real, base, touchedRef.current, ctx));
    setEditing(true);
  }

  const set = (key, v) => {
    const f = real.find((x) => x.key === key);
    setValues((cur) => {
      let merged = { ...cur, [key]: v };
      // onChange boleh mengisi kolom lain (mis. pilih pemilik -> nama dan alamat terisi)
      const extra = f?.onChange ? f.onChange(v, merged, ctx) : null;
      if (extra) {
        merged = { ...merged, ...extra };
        Object.keys(extra).forEach((k) => {
          const g = real.find((x) => x.key === k);
          if (g && typeof g.auto === "function" && !isLocked(g, merged)) touchedRef.current.add(k);
        });
      }
      if (f && typeof f.auto === "function" && !isLocked(f, merged)) touchedRef.current.add(key);
      return applyAuto(real, merged, touchedRef.current, ctx);
    });
  };

  function resetAuto(key) {
    touchedRef.current.delete(key);
    setValues((cur) => applyAuto(real, cur, touchedRef.current, ctx));
    bump((n) => n + 1);
  }

  function cancel() {
    if (startEditing && !source?.id && onCancelNew) {
      onCancelNew();
      return;
    }
    setValues(toForm(source, real));
    setEditing(false);
  }

  async function save() {
    const missing = real.find(
      (f) => isRequired(f, values) && (!f.visible || f.visible(values)) && String(values[f.key] ?? "").trim() === "",
    );
    if (missing) {
      toast?.(`${missing.label} wajib diisi.`, "error");
      return;
    }
    setSaving(true);
    try {
      const visibleFields = real.filter((f) => !f.visible || f.visible(values));
      const patch = fromForm(values, visibleFields);
      // bidang yang disembunyikan ikut dikosongkan agar data tidak basi
      real
        .filter((f) => f.visible && !f.visible(values) && !f.readOnly)
        .forEach((f) => {
          patch[f.key] = f.type === "bool" || f.type === "toggle" ? false : null;
        });
      await onSave(patch, values);
      setEditing(false);
    } catch (err) {
      toast?.(friendlyError(err, "Data gagal disimpan."), "error");
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    setDeleting(true);
    try {
      await onDelete();
      setConfirm(false);
    } catch (err) {
      toast?.(friendlyError(err, "Data gagal dihapus."), "error");
      setDeleting(false);
    }
  }

  // isian terkunci yang belum pernah tersimpan ditampilkan sesuai hitungan otomatis
  const shown = useMemo(() => {
    if (editing) return values;
    let next = values;
    for (const f of real) {
      if (typeof f.auto !== "function" || !isLocked(f, next)) continue;
      if (String(next[f.key] ?? "").trim() !== "") continue;
      const v = f.auto(next, ctx);
      if (v === undefined || v === null || v === "") continue;
      if (next === values) next = { ...values };
      next[f.key] = v;
    }
    return next;
  }, [editing, values, real, ctx]);

  return (
    <section className="rounded-xl border border-zinc-200 bg-white">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 px-4 py-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-bold text-zinc-900">{title}</h3>
            {badge}
          </div>
          {subtitle ? <p className="mt-0.5 text-xs text-zinc-500">{subtitle}</p> : null}
        </div>

        {canEdit ? (
          <div className={`items-center gap-2 ${editing ? "hidden sm:flex" : "flex"}`}>
            {editing ? (
              <>
                <button type="button" onClick={cancel} disabled={saving} className={`${btnGhost} !h-9 !px-3`}>
                  Batal
                </button>
                <button type="button" onClick={save} disabled={saving} className={`${btnPrimary} !h-9 !px-3`}>
                  {saving ? <Loader2 size={15} className="animate-spin" /> : null}
                  {saving ? "Menyimpan..." : "Simpan"}
                </button>
              </>
            ) : (
              <>
                {onDelete ? (
                  <button
                    type="button"
                    onClick={() => setConfirm(true)}
                    aria-label={`Hapus ${title}`}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-zinc-200 text-zinc-500 transition hover:border-red-200 sm:h-9 sm:w-9 hover:bg-red-50 hover:text-red-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-red-500"
                  >
                    <Trash2 size={15} />
                  </button>
                ) : null}
                <button type="button" onClick={startEdit} className={`${btnGhost} !h-10 !px-3.5 sm:!h-9 sm:!px-3`}>
                  <Pencil size={14} />
                  Ubah
                </button>
              </>
            )}
          </div>
        ) : null}
      </header>

      {banner ? <div className="px-4 pt-3">{banner}</div> : null}

      <div
        className={`grid px-4 py-4 sm:grid-cols-2 lg:grid-cols-3 ${
          editing ? "grid-cols-1 gap-x-4 gap-y-3" : "grid-cols-2 gap-2 sm:gap-2.5"
        }`}
      >
        {fields.map((f, i) => {
          if (f.visible && !f.visible(shown)) return null;
          if (f.heading) {
            return (
              <h4
                key={`h${i}`}
                className={
                  editing
                    ? "col-span-full mt-1 border-b border-zinc-100 pb-1 text-xs font-bold text-zinc-500 first:mt-0"
                    : "col-span-full mt-3 flex items-center gap-2 text-[13px] font-semibold text-emerald-800 first:mt-0"
                }
              >
                {editing ? null : <span aria-hidden="true" className="h-4 w-1 rounded-full bg-emerald-600" />}
                {typeof f.heading === "function" ? f.heading(shown) : f.heading}
              </h4>
            );
          }
          // mode baca: isian panjang (alamat, catatan) selebar penuh
          const teksBaca = editing ? "" : String(displayValue(f, shown[f.key]) ?? "");
          const panjang = !editing && (f.type === "textarea" || f.span === "full" || f.span === 2 || teksBaca.length > 22);
          const span = f.span === "full" ? "col-span-full" : f.span === 2 ? "sm:col-span-2" : "";
          const spanBaca = panjang ? "col-span-2 sm:col-span-2" : "";
          const tile = "min-w-0 rounded-xl bg-zinc-50 px-3 py-2.5 ring-1 ring-zinc-100";
          if (f.static !== undefined) {
            const text = typeof f.static === "function" ? f.static(shown, ctx) : f.static;
            if (!editing) {
              return (
                <div key={`s${i}`} className={`${tile} ${String(text || "").length > 22 || f.span ? "col-span-2" : ""} ${span}`}>
                  <p className="text-[11px] font-medium leading-4 text-zinc-500">{f.label}</p>
                  <p className={`mt-0.5 break-words text-[14px] font-semibold leading-5 ${text ? "text-zinc-900" : "text-zinc-300"}`}>{text || "—"}</p>
                </div>
              );
            }
            return (
              <div key={`s${i}`} className={span}>
                <p className="mb-1 text-xs font-medium text-zinc-500">{f.label}</p>
                <p className="min-h-[1.5rem] break-words text-sm font-medium text-zinc-900">{text || "-"}</p>
                {f.hint && editing ? <p className="mt-1 text-[11px] leading-4 text-zinc-500">{f.hint(shown, ctx)}</p> : null}
              </div>
            );
          }
          const id = `${uid.current}-${f.key}`;
          const canReset =
            editing && typeof f.auto === "function" && !isLocked(f, shown) && touchedRef.current.has(f.key);
          const canClear = editing && f.clearable && String(shown[f.key] ?? "") !== "";
          const hint = editing && f.hint ? f.hint(shown, ctx) : "";
          if (!editing || f.readOnly) {
            if (!editing) {
              const kosong = teksBaca.trim() === "" || teksBaca.trim() === "-";
              return (
                <div key={f.key} className={`${tile} ${spanBaca} ${span}`}>
                  <p className="text-[11px] font-medium leading-4 text-zinc-500">{f.label}</p>
                  {f.type === "toggle" ? (
                    <div className="mt-1">
                      <ToggleBadge field={f} value={shown[f.key]} />
                    </div>
                  ) : (
                    <p className={`mt-0.5 break-words text-[14px] font-semibold leading-5 ${kosong ? "text-zinc-300" : "text-zinc-900"}`}>
                      {kosong ? "—" : displayValue(f, shown[f.key])}
                    </p>
                  )}
                </div>
              );
            }
          }
          return (
            <div key={f.key} className={span}>
              <label htmlFor={id} className="mb-1 flex flex-wrap items-center text-xs font-medium text-zinc-500">
                <span>
                  {f.label}
                  {editing && isRequired(f, shown) ? <span className="text-red-600"> *</span> : null}
                </span>
                {canReset ? (
                  <button
                    type="button"
                    onClick={() => resetAuto(f.key)}
                    className="ml-2 text-[11px] font-semibold text-emerald-700 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-600"
                  >
                    {f.resetLabel || "Pakai standar"}
                  </button>
                ) : null}
                {canClear ? (
                  <button
                    type="button"
                    onClick={() => set(f.key, "")}
                    className="ml-2 text-[11px] font-semibold text-red-700 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-red-600"
                  >
                    {f.clearLabel || "Reset"}
                  </button>
                ) : null}
              </label>
              {editing && !f.readOnly ? (
                <FieldInput field={f} id={id} value={shown[f.key]} onChange={(v) => set(f.key, v)} values={shown} />
              ) : f.type === "toggle" ? (
                <div className="min-h-[1.5rem]">
                  <ToggleBadge field={f} value={shown[f.key]} />
                </div>
              ) : (
                <p className="min-h-[1.5rem] break-words text-sm font-medium text-zinc-900">
                  {displayValue(f, shown[f.key])}
                </p>
              )}
              {hint ? <p className="mt-1 text-[11px] leading-4 text-zinc-500">{hint}</p> : null}
            </div>
          );
        })}
      </div>

      {extra ? <div className="border-t border-zinc-100 px-4 py-3">{extra}</div> : null}

      {canEdit && editing ? (
        <div className="sticky bottom-0 z-10 flex gap-2 rounded-b-xl border-t border-zinc-200 bg-white/95 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 shadow-[0_-6px_12px_-8px_rgba(0,0,0,0.15)] backdrop-blur sm:hidden">
          <button type="button" onClick={cancel} disabled={saving} className={`${btnGhost} !h-11 flex-1`}>
            Batal
          </button>
          <button type="button" onClick={save} disabled={saving} className={`${btnPrimary} !h-11 flex-[2]`}>
            {saving ? <Loader2 size={16} className="animate-spin" /> : null}
            {saving ? "Menyimpan..." : "Simpan"}
          </button>
        </div>
      ) : null}

      {confirm ? (
        <ConfirmDialog
          title={`Hapus ${title}?`}
          text={deleteText || "Data ini akan dihapus permanen dan tidak bisa dikembalikan."}
          busy={deleting}
          onCancel={() => !deleting && setConfirm(false)}
          onConfirm={remove}
        />
      ) : null}
    </section>
  );
}

export function AddButton({ children, onClick, disabled }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} className={btnGhost}>
      <Plus size={15} />
      {children}
    </button>
  );
}
