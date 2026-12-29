"use client";

import { Landmark, MapPin, Plus, Trash2, Users, Wand2 } from "lucide-react";
import {
  HUBUNGAN_PIHAK,
  JENIS_AGUNAN,
  PERAN_AGUNAN,
  PERINGKAT_HT,
  SUMBER,
  alamatEfektif,
  angkaRibuan,
  bisaHt,
  emptyAgunan,
  emptyAlamat,
  isBpkb,
  kapitalLive,
  normAlamat,
  teksAgunan,
  teksAlamat,
  uraiTeksAgunan,
} from "./rincian";
import { konfirmasiHapus } from "@/lib/konfirmasi";

const INPUT =
  "w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm text-slate-800 outline-none focus:border-slate-400 focus:ring-2 focus:ring-slate-100";
const LABEL = "mb-1.5 block text-xs font-semibold text-slate-600";

function Isian({ label, value, onChange, placeholder = "", type = "text", kapital = false, className = "", inputMode }) {
  return (
    <label className={`block min-w-0 ${className}`}>
      <span className={LABEL}>{label}</span>
      <input
        type={type}
        inputMode={inputMode}
        className={INPUT}
        value={value ?? ""}
        placeholder={placeholder}
        onChange={(e) => onChange(kapital ? kapitalLive(e.target.value) : e.target.value)}
      />
    </label>
  );
}

function Pilihan({ label, value, onChange, children, className = "" }) {
  return (
    <label className={`block min-w-0 ${className}`}>
      <span className={LABEL}>{label}</span>
      <select className={INPUT} value={value ?? ""} onChange={(e) => onChange(e.target.value)}>
        {children}
      </select>
    </label>
  );
}

function Judul({ icon: Icon, children, aksi }) {
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
      <h3 className="flex items-center gap-2 text-sm font-bold text-slate-800">
        <Icon size={16} className="text-slate-500" />
        {children}
      </h3>
      {aksi}
    </div>
  );
}

/** Isian alamat lengkap, atau pilihan "sama dengan ..." */
function AlamatEditor({ value, onChange, opsiSumber = [], efektif }) {
  const a = normAlamat(value);
  const set = (k, v) => onChange({ ...a, [k]: v });
  const ikut = Boolean(a.sumber);
  return (
    <div className="space-y-3">
      {opsiSumber.length > 0 && (
        <Pilihan label="Alamat" value={a.sumber} onChange={(v) => set("sumber", v)}>
          <option value="">Isi alamat sendiri</option>
          {opsiSumber.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </Pilihan>
      )}
      {ikut ? (
        <p className="rounded-xl bg-slate-50 px-3 py-2.5 text-xs leading-relaxed text-slate-600">
          {teksAlamat(efektif) || "Alamat sumber belum diisi."}
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-6">
          <Isian
            className="col-span-2 sm:col-span-4"
            label="Jalan (tanpa kata Jalan)"
            value={a.jalan}
            onChange={(v) => set("jalan", v)}
            placeholder="Contoh: Danau Embat"
            kapital
          />
          <Isian label="RT" inputMode="numeric" value={a.rt} onChange={(v) => set("rt", v.replace(/\D/g, "").slice(0, 3))} placeholder="001" />
          <Isian label="RW" inputMode="numeric" value={a.rw} onChange={(v) => set("rw", v.replace(/\D/g, "").slice(0, 3))} placeholder="002" />
          <Isian className="col-span-2" label="Desa / Kelurahan" value={a.desa} onChange={(v) => set("desa", v)} kapital />
          <Isian className="col-span-2" label="Kecamatan" value={a.kecamatan} onChange={(v) => set("kecamatan", v)} kapital />
          <Isian className="col-span-2" label="Kabupaten" value={a.kabupaten} onChange={(v) => set("kabupaten", v)} kapital />
        </div>
      )}
    </div>
  );
}

function sumberDariForm(form) {
  return {
    debitur: normAlamat(form.alamat_debitur),
    pasangan: normAlamat(form.alamat_pasangan, SUMBER.DEBITUR),
    pihak: (form.pihak_lain || []).map((p) => normAlamat(p.alamat)),
  };
}

export function AlamatDebitur({ form, change }) {
  return (
    <section>
      <Judul icon={MapPin}>Alamat Debitur</Judul>
      <div className="rounded-2xl border border-slate-200 p-3 sm:p-4">
        <AlamatEditor value={form.alamat_debitur} onChange={(v) => change("alamat_debitur", { ...v, sumber: "" })} />
      </div>
    </section>
  );
}

export function AlamatPasangan({ form, change }) {
  const sumberData = sumberDariForm(form);
  const adaPasangan = String(form.nama_pasangan || "").trim();
  const adaPihak1 = String(form.pihak_lain?.[0]?.nama || "").trim();
  if (!adaPasangan) return <p className="text-xs text-slate-400">Isi Nama Pasangan untuk mengisi alamat pasangan.</p>;
  return (
    <div className="rounded-2xl border border-slate-200 p-3 sm:p-4">
      <p className="mb-3 text-xs font-bold uppercase tracking-wide text-slate-500">Alamat pasangan · {adaPasangan}</p>
      <AlamatEditor
        value={sumberData.pasangan}
        onChange={(v) => change("alamat_pasangan", v)}
        opsiSumber={[
          [SUMBER.DEBITUR, "Sama dengan alamat debitur"],
          ...(adaPihak1 ? [[SUMBER.PIHAK1, `Sama dengan pihak lain 1 (${adaPihak1})`]] : []),
        ]}
        efektif={alamatEfektif("PASANGAN", 0, sumberData)}
      />
    </div>
  );
}

export function AlamatDebiturPasangan({ form, change }) {
  return (
    <>
      <AlamatDebitur form={form} change={change} />
      <AlamatPasangan form={form} change={change} />
    </>
  );
}

export function PihakLainEditor({ form, change }) {
  const list = form.pihak_lain || [];
  const sumberData = {
    debitur: normAlamat(form.alamat_debitur),
    pasangan: normAlamat(form.alamat_pasangan, SUMBER.DEBITUR),
    pihak: list.map((p) => normAlamat(p.alamat)),
  };
  const adaPasangan = String(form.nama_pasangan || "").trim();
  const ubah = (i, patch) => change("pihak_lain", list.map((p, j) => (j === i ? { ...p, ...patch } : p)));
  const tambahPihak = () =>
    change("pihak_lain", [...list, { nama: "", nik: "", hubungan: "", alamat: emptyAlamat(SUMBER.DEBITUR) }]);
  return (
    <section>
      <Judul icon={Users}>Pihak Lain Terkait</Judul>
      {list.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-200 px-3 py-4 text-center text-xs text-slate-400">
          Belum ada pihak lain (misal pemilik agunan, ayah/ibu debitur).
        </p>
      ) : (
        <div className="space-y-3">
          {list.map((p, i) => (
            <div key={i} className="rounded-2xl border border-slate-200 p-3 sm:p-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Pihak lain {i + 1}</p>
                <button
                  type="button"
                  onClick={async (klik) => { if (!(await konfirmasiHapus("pihak lain ini"))) return; (() => change("pihak_lain", list.filter((_, j) => j !== i)))(klik); }}
                  aria-label={`Hapus pihak lain ${i + 1}`}
                  className="flex h-10 w-10 items-center justify-center rounded-xl text-red-500 hover:bg-red-50"
                >
                  <Trash2 size={16} />
                </button>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Isian label="Nama *" value={p.nama} onChange={(v) => ubah(i, { nama: v })} kapital />
                <Isian label="NIK" inputMode="numeric" value={p.nik} onChange={(v) => ubah(i, { nik: v.replace(/\D/g, "").slice(0, 16) })} />
                <label className="block min-w-0 sm:col-span-2">
                  <span className={LABEL}>Hubungan dengan debitur</span>
                  <input
                    className={INPUT}
                    list="hubungan-pihak-lain"
                    value={p.hubungan || ""}
                    placeholder="Contoh: Ayah Debitur"
                    onChange={(e) => ubah(i, { hubungan: kapitalLive(e.target.value) })}
                  />
                </label>
                <div className="sm:col-span-2">
                  <AlamatEditor
                    value={normAlamat(p.alamat)}
                    onChange={(v) => ubah(i, { alamat: v })}
                    opsiSumber={[
                      [SUMBER.DEBITUR, "Sama dengan alamat debitur"],
                      ...(adaPasangan ? [[SUMBER.PASANGAN, `Sama dengan alamat pasangan (${adaPasangan})`]] : []),
                      ...(i > 0 && list[0]?.nama ? [[SUMBER.PIHAK1, `Sama dengan pihak lain 1 (${list[0].nama})`]] : []),
                    ]}
                    efektif={alamatEfektif("PIHAK", i, sumberData)}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
      {/* tombol di bawah data terakhir, tidak perlu menggulir ke atas */}
      <button
        type="button"
        onClick={tambahPihak}
        className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-300 px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
      >
        <Plus size={15} /> {list.length ? "Tambah Pihak Lain" : "Tambah Pihak"}
      </button>
      <datalist id="hubungan-pihak-lain">
        {HUBUNGAN_PIHAK.map((h) => (
          <option key={h} value={h} />
        ))}
      </datalist>
    </section>
  );
}

export function AgunanEditor({ form, change }) {
  const list = form.agunan_rinci || [];
  const ubah = (i, patch) => change("agunan_rinci", list.map((a, j) => (j === i ? { ...a, ...patch } : a)));
  const tambah = (peran) => change("agunan_rinci", [...list, emptyAgunan(peran)]);
  const bisaUrai =
    list.length === 0 && (String(form.jaminan_utama || "").trim() || String(form.moral_obligasi || "").trim());
  function urai() {
    const hasil = [
      ...uraiTeksAgunan(form.jaminan_utama, "UTAMA"),
      ...uraiTeksAgunan(form.moral_obligasi, "MORAL"),
    ];
    change("agunan_rinci", hasil.length ? hasil : [emptyAgunan("UTAMA")]);
  }
  const tombol =
    "inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50";
  return (
    <section>
      <Judul icon={Landmark}>Rincian Agunan</Judul>
      {list.length === 0 && (
        <p className="mb-3 rounded-xl border border-dashed border-slate-200 px-3 py-4 text-center text-xs text-slate-400">
          Belum ada rincian. Tambahkan agunan utama atau moral obligasi.
        </p>
      )}
      <div className="space-y-3">
        {list.map((raw, i) => {
          const a = { ...emptyAgunan(), ...raw };
          const bpkb = isBpkb(a);
          return (
            <div
              key={i}
              className={`rounded-2xl border p-3 sm:p-4 ${a.peran === "MORAL" ? "border-violet-200 bg-violet-50/40" : "border-emerald-200 bg-emerald-50/40"}`}
            >
              <div className="mb-3 flex items-center gap-2">
                <select
                  aria-label={`Peran agunan ${i + 1}`}
                  className="min-h-10 rounded-xl border border-slate-200 bg-white px-2 text-xs font-bold text-slate-700"
                  value={a.peran}
                  onChange={(e) => ubah(i, { peran: e.target.value })}
                >
                  {PERAN_AGUNAN.map((p) => (
                    <option key={p.value} value={p.value}>
                      {p.label}
                    </option>
                  ))}
                </select>
                <span className="min-w-0 flex-1 truncate text-xs text-slate-500">{teksAgunan(a)}</span>
                <button
                  type="button"
                  onClick={async (klik) => { if (!(await konfirmasiHapus("rincian agunan ini"))) return; (() => change("agunan_rinci", list.filter((_, j) => j !== i)))(klik); }}
                  aria-label={`Hapus agunan ${i + 1}`}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-red-500 hover:bg-red-50"
                >
                  <Trash2 size={16} />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Pilihan label="Jenis agunan" value={a.jenis} onChange={(v) => ubah(i, { jenis: v })}>
                  {JENIS_AGUNAN.map((j) => (
                    <option key={j.value} value={j.value}>
                      {j.label}
                    </option>
                  ))}
                </Pilihan>
                <Isian
                  label={bpkb ? "Nomor BPKB" : "Nomor sertifikat"}
                  value={a.nomor}
                  onChange={(v) => ubah(i, { nomor: v })}
                  placeholder={a.jenis === "SHM NIB" ? "06.03.000003829.0" : "Contoh: 534"}
                />
                <Isian
                  className="col-span-2"
                  label="Atas nama"
                  value={a.atas_nama}
                  onChange={(v) => ubah(i, { atas_nama: kapitalLive(v) })}
                  placeholder="Sesuai yang tertulis di dokumen"
                />
                <Isian
                  label={bpkb ? "Tanggal BPKB" : "Tanggal pembukuan"}
                  type="date"
                  value={a.tanggal_pembukuan}
                  onChange={(v) => ubah(i, { tanggal_pembukuan: v })}
                />
                {!bpkb && (
                  <>
                    <Isian
                      label="Luas (M2)"
                      inputMode="numeric"
                      value={angkaRibuan(a.luas)}
                      onChange={(v) => ubah(i, { luas: v.replace(/[^\d,]/g, "") })}
                      placeholder="Contoh: 20.000"
                    />
                    <Isian className="col-span-2" label="Desa sertifikat" value={a.desa} onChange={(v) => ubah(i, { desa: v })} kapital />
                    <Isian className="col-span-2" label="Kecamatan" value={a.kecamatan} onChange={(v) => ubah(i, { kecamatan: v })} kapital />
                    <Isian className="col-span-2" label="Kabupaten" value={a.kabupaten} onChange={(v) => ubah(i, { kabupaten: v })} kapital />
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={() => tambah("UTAMA")} className={tombol}>
          <Plus size={14} /> Agunan Utama
        </button>
        <button type="button" onClick={() => tambah("MORAL")} className={tombol}>
          <Plus size={14} /> Moral Obligasi
        </button>
        {bisaUrai && (
          <button type="button" onClick={urai} className={`${tombol} border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100`}>
            <Wand2 size={14} /> Ambil dari teks jaminan
          </button>
        )}
      </div>
    </section>
  );
}

export function HakTanggunganEditor({ form, change }) {
  const list = form.agunan_rinci || [];
  const ubah = (i, patch) => change("agunan_rinci", list.map((a, j) => (j === i ? { ...a, ...patch } : a)));
  const calon = list.map((a, i) => [i, { ...emptyAgunan(), ...a }]).filter(([, a]) => bisaHt(a));
  return (
    <section>
      <Judul icon={Landmark}>Hak Tanggungan (HT)</Judul>
      <div className="grid grid-cols-2 gap-2">
        {[
          [false, "Tidak ada HT"],
          [true, "Ada HT"],
        ].map(([v, l]) => (
          <button
            key={l}
            type="button"
            onClick={() => {
              change("ada_ht", v);
              // agunan utama otomatis dicentang saat pertama kali memilih "Ada HT"
              if (v && !list.some((a) => a.ht))
                change(
                  "agunan_rinci",
                  list.map((a) => (a.peran !== "MORAL" && bisaHt(a) ? { ...a, ht: true, peringkat: a.peringkat || "I" } : a)),
                );
            }}
            aria-pressed={Boolean(form.ada_ht) === v}
            className={`min-h-11 rounded-xl border px-3 text-sm font-semibold ${
              Boolean(form.ada_ht) === v
                ? "border-slate-900 bg-slate-900 text-white"
                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            {l}
          </button>
        ))}
      </div>
      {form.ada_ht && (
        <div className="mt-3 space-y-3">
          {calon.length === 0 ? (
            <p className="rounded-xl bg-amber-50 px-3 py-3 text-xs text-amber-900">
              Isi rincian agunan (SHM / SHM NIB) dulu, lalu pilih yang masuk HT.
            </p>
          ) : (
            <>
              <p className="text-xs text-slate-500">Centang agunan yang masuk HT. Biasanya agunan utama, moral juga bisa.</p>
              {calon.map(([i, a]) => (
                <div key={i} className={`rounded-2xl border p-3 ${a.ht ? "border-slate-300 bg-white" : "border-slate-200 bg-slate-50"}`}>
                  <label className="flex min-h-10 cursor-pointer items-center gap-3">
                    <input
                      type="checkbox"
                      className="h-5 w-5 accent-slate-900"
                      checked={Boolean(a.ht)}
                      onChange={(e) => ubah(i, { ht: e.target.checked, peringkat: a.peringkat || "I" })}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-slate-800">{teksAgunan(a)}</span>
                      <span className="text-xs text-slate-500">{a.peran === "MORAL" ? "Moral obligasi" : "Agunan utama"}</span>
                    </span>
                  </label>
                  {a.ht && (
                    <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <Pilihan label="Peringkat HT" value={a.peringkat || "I"} onChange={(v) => ubah(i, { peringkat: v })}>
                        {PERINGKAT_HT.map((p) => (
                          <option key={p} value={p}>
                            Peringkat {p}
                          </option>
                        ))}
                      </Pilihan>
                      <Isian label="Nomor HT" value={a.nomor_ht} onChange={(v) => ubah(i, { nomor_ht: v })} placeholder="00755/2026" />
                      <Isian label="Tanggal APHT" type="date" value={a.tanggal_apht} onChange={(v) => ubah(i, { tanggal_apht: v })} />
                      <Isian label="Provinsi" value={a.provinsi} onChange={(v) => ubah(i, { provinsi: v })} placeholder="Jambi" kapital />
                    </div>
                  )}
                </div>
              ))}
            </>
          )}
        </div>
      )}
    </section>
  );
}
