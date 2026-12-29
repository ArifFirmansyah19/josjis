"use client";

import { useRef, useState } from "react";
import { AlarmClock, Check, Loader2, Plus, Trash2 } from "lucide-react";
import { usePengingat } from "@/lib/pengingat";
import { konfirmasiHapus } from "@/lib/konfirmasi";

const jam = (iso) =>
  iso ? new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit" }).format(new Date(iso)) : "";
const tanggal = (iso) =>
  new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "short" }).format(new Date(iso));

export default function PengingatPage() {
  const { daftar, memuat, galat, belum, tambah, centang, ubah, hapus } = usePengingat();
  const [teks, setTeks] = useState("");
  const [simpan, setSimpan] = useState(false);
  const inputRef = useRef(null);

  const terbuka = daftar.filter((p) => !p.selesai);
  const selesai = daftar.filter((p) => p.selesai);

  async function kirim(e) {
    e.preventDefault();
    if (!teks.trim() || simpan) return;
    setSimpan(true);
    if (await tambah(teks)) setTeks("");
    setSimpan(false);
    inputRef.current?.focus();
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex items-center gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-red-50 text-red-600">
          <AlarmClock size={20} />
        </span>
        <div className="min-w-0">
          <h1 className="text-lg font-bold tracking-tight text-zinc-900 sm:text-xl">Pengingat</h1>
          <p className="text-sm text-zinc-500">
            {belum ? `${belum} pekerjaan belum selesai` : "Semua pekerjaan sudah selesai"}
          </p>
        </div>
      </div>

      <form onSubmit={kirim} className="flex gap-2 rounded-2xl border border-zinc-200 bg-white p-2">
        <textarea
          ref={inputRef}
          rows={1}
          value={teks}
          onChange={(e) => setTeks(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) kirim(e);
          }}
          placeholder="Tulis pekerjaan yang perlu dikerjakan..."
          aria-label="Pengingat baru"
          maxLength={1000}
          className="min-h-11 flex-1 resize-none rounded-xl px-3 py-2.5 text-base text-zinc-900 outline-none placeholder:text-zinc-400 [field-sizing:content] sm:text-sm"
        />
        <button
          type="submit"
          disabled={!teks.trim() || simpan}
          className="inline-flex h-11 shrink-0 items-center gap-1.5 self-end rounded-xl bg-[#174C40] px-4 text-sm font-semibold text-white hover:bg-[#123d33] disabled:opacity-40"
        >
          {simpan ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />}
          Tambah
        </button>
      </form>

      {galat ? (
        <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">
          Gagal menyimpan: {galat}
        </p>
      ) : null}

      {memuat ? (
        <p className="flex items-center justify-center gap-2 py-10 text-sm text-zinc-500">
          <Loader2 size={16} className="animate-spin" /> Memuat pengingat...
        </p>
      ) : !daftar.length ? (
        <p className="rounded-2xl border border-dashed border-zinc-300 bg-white px-6 py-12 text-center text-sm text-zinc-500">
          Belum ada pengingat. Tulis pekerjaan di atas lalu tekan Tambah.
        </p>
      ) : (
        <>
          {terbuka.length ? (
            <ul className="divide-y divide-zinc-100 overflow-hidden rounded-2xl border border-zinc-200 bg-white">
              {terbuka.map((p) => (
                <Baris key={p.id} p={p} centang={centang} ubah={ubah} hapus={hapus} />
              ))}
            </ul>
          ) : null}

          {selesai.length ? (
            <section>
              <h2 className="mb-1.5 px-1 text-xs font-semibold text-zinc-500">
                Selesai ({selesai.length}) · hilang otomatis pukul 00.00
              </h2>
              <ul className="divide-y divide-zinc-100 overflow-hidden rounded-2xl border border-zinc-200 bg-white/70">
                {selesai.map((p) => (
                  <Baris key={p.id} p={p} centang={centang} ubah={ubah} hapus={hapus} />
                ))}
              </ul>
            </section>
          ) : null}
        </>
      )}
    </div>
  );
}

function Baris({ p, centang, ubah, hapus }) {
  const [edit, setEdit] = useState(false);
  const [isi, setIsi] = useState(p.teks);

  const selesaiEdit = () => {
    setEdit(false);
    const baru = isi.trim();
    if (baru && baru !== p.teks) ubah(p.id, baru);
    else setIsi(p.teks);
  };

  return (
    <li className="flex items-start gap-1 px-2 py-1.5">
      <button
        type="button"
        role="checkbox"
        aria-checked={p.selesai}
        aria-label={p.selesai ? `Batalkan selesai: ${p.teks}` : `Tandai selesai: ${p.teks}`}
        onClick={() => centang(p.id, !p.selesai)}
        className="flex h-11 w-11 shrink-0 items-center justify-center"
      >
        <span
          className={`flex h-6 w-6 items-center justify-center rounded-md border-2 transition ${
            p.selesai ? "border-[#174C40] bg-[#174C40] text-white" : "border-zinc-300 bg-white hover:border-[#174C40]"
          }`}
        >
          {p.selesai ? <Check size={15} strokeWidth={3} /> : null}
        </span>
      </button>

      <div className="min-w-0 flex-1 py-2.5">
        {edit ? (
          <textarea
            autoFocus
            rows={1}
            value={isi}
            onChange={(e) => setIsi(e.target.value)}
            onBlur={selesaiEdit}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                e.currentTarget.blur();
              }
              if (e.key === "Escape") {
                setIsi(p.teks);
                setEdit(false);
              }
            }}
            maxLength={1000}
            aria-label="Ubah pengingat"
            className="w-full resize-none rounded-lg border border-zinc-300 px-2 py-1 text-base text-zinc-900 outline-none focus:border-[#174C40] [field-sizing:content] sm:text-sm"
          />
        ) : (
          <p
            onClick={() => !p.selesai && setEdit(true)}
            title={p.selesai ? undefined : "Ketuk untuk mengubah"}
            className={`whitespace-pre-wrap break-words text-sm leading-6 ${
              p.selesai ? "text-zinc-400 line-through decoration-zinc-400" : "cursor-text text-zinc-900"
            }`}
          >
            {p.teks}
          </p>
        )}
        <p className="mt-0.5 text-[11px] text-zinc-400">
          {p.selesai ? `Selesai ${jam(p.selesai_at)}` : `Dibuat ${tanggal(p.created_at)}, ${jam(p.created_at)}`}
        </p>
      </div>

      <button
        type="button"
        onClick={async () => (await konfirmasiHapus("pengingat ini")) && hapus(p.id)}
        aria-label={`Hapus pengingat: ${p.teks}`}
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-zinc-400 hover:bg-red-50 hover:text-red-600"
      >
        <Trash2 size={16} />
      </button>
    </li>
  );
}
