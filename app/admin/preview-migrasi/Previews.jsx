"use client";

import { useEffect, useRef, useState } from "react";
import { COVER_COLS, COVER_ROWS, bastFields, coverRows, ddmmyyyy, jabatanSingkat } from "./migrasiDocs";

/* Kertas dengan dua mode: "pas" (mengecil mengikuti lebar layar) dan "asli" (ukuran sebenarnya, bisa digeser). */
export function Kertas({ width, height, mode, children }) {
  const wrap = useRef(null);
  const [lebar, setLebar] = useState(width);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(([e]) => setLebar(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const skala = mode === "asli" ? 1 : Math.min(1, lebar / width);
  return (
    <div ref={wrap} className={`w-full ${mode === "asli" ? "overflow-auto" : "overflow-hidden"}`}>
      <div style={{ width: width * skala, height: height * skala }} className="mx-auto">
        <div
          style={{ width, height, transform: `scale(${skala})`, transformOrigin: "top left" }}
          className="bg-white text-black shadow-md ring-1 ring-zinc-200"
        >
          {children}
        </div>
      </div>
    </div>
  );
}

const A4_L = { w: 1123, h: 794 };
const A4_P = { w: 794, h: 1123 };

/* ---------------- Cover ---------------- */

function Sel({ g, c1, r1, c2 = c1, r2 = r1, border = true, children, className = "", style = {} }) {
  return (
    <div
      className={`absolute flex items-center overflow-hidden leading-tight ${className}`}
      style={{
        left: g.colX[c1],
        top: g.rowY[r1],
        width: g.colX[c2 + 1] - g.colX[c1],
        height: g.rowY[r2 + 1] - g.rowY[r1],
        border: border ? "0.75px solid #000" : "none",
        fontSize: g.fs(12),
        padding: "0 4px",
        fontFamily: "Arial, Helvetica, sans-serif",
        ...style,
      }}
    >
      {children}
    </div>
  );
}


export function CoverPreview({ model, item, mode }) {
  const pad = 38;
  const totalChar = COVER_COLS.reduce((a, b) => a + b, 0);
  const k = (A4_L.w - 2 * pad) / (totalChar * 5.25); // px per poin
  const colX = [0];
  COVER_COLS.forEach((w) => colX.push(colX[colX.length - 1] + w * 5.25 * k));
  const rowY = {};
  let y = 0;
  for (let r = 3; r <= 28; r += 1) {
    rowY[r] = y;
    y += COVER_ROWS[r] * k;
  }
  rowY[29] = y;
  const fs = (pt) => pt * k * 1.333;

  const g = { colX, rowY, fs };

  return (
    <Kertas width={A4_L.w} height={A4_L.h} mode={mode}>
      <div className="relative" style={{ margin: pad, height: rowY[29] }}>
        <Sel g={g} c1={0} r1={3} border={false} className="justify-between font-bold">
          <span>Cabang</span>
          <span>:</span>
        </Sel>
        <Sel g={g} c1={1} r1={3} border={false} className="justify-center font-bold" style={{ fontFamily: "Times New Roman, serif", fontSize: fs(14) }}>
          {model.unitLabel}
        </Sel>
        <Sel g={g} c1={0} r1={4} border={false} className="font-bold">Nama Debitur :</Sel>
        <Sel g={g} c1={1} r1={4} className="font-bold" style={{ fontFamily: "Times New Roman, serif", borderWidth: 2 }}>{item.nama}</Sel>
        <Sel g={g} c1={3} r1={4} className="font-bold" style={{ fontFamily: "Times New Roman, serif", borderWidth: 2 }}>{item.rekening || "-"}</Sel>
        <Sel g={g} c1={0} r1={5} border={false} className="font-bold">Nomor Folder</Sel>

        <Sel g={g} c1={0} r1={7} r2={8} className="justify-center font-bold">No</Sel>
        <Sel g={g} c1={1} r1={7} c2={4} className="justify-center font-bold">Dokumen</Sel>
        <Sel g={g} c1={5} r1={7} r2={8} className="justify-center text-center font-bold">Asli = A Copy = C Salinan = S</Sel>
        <Sel g={g} c1={6} r1={7} c2={8} r2={8} className="justify-center text-center font-bold">Status (Ada/dipinjam)</Sel>
        <Sel g={g} c1={9} r1={7} c2={10} className="justify-center font-bold">Paraf</Sel>
        <Sel g={g} c1={11} r1={7} r2={8} className="justify-center font-bold">Paraf RCO</Sel>
        <Sel g={g} c1={1} r1={8} className="justify-center font-bold">Jenis</Sel>
        <Sel g={g} c1={2} r1={8} c2={3} className="justify-center font-bold">Nomor atau Atas Nama</Sel>
        <Sel g={g} c1={4} r1={8} className="justify-center font-bold">Tanggal</Sel>
        <Sel g={g} c1={9} r1={8} className="justify-center font-bold">MKA</Sel>
        <Sel g={g} c1={10} r1={8} className="justify-center font-bold" style={{ fontSize: fs(10) }}>MMM/KCM</Sel>

        {coverRows(item).map(([jenis, nomor, tgl], i) => {
          const r = 9 + i;
          const tengah = i >= 7;
          return (
            <div key={r}>
              <Sel g={g} c1={0} r1={r} className="justify-center font-bold">{i + 1}</Sel>
              <Sel g={g} c1={1} r1={r} style={{ fontSize: fs(11) }}>{jenis}</Sel>
              <Sel g={g} c1={2} r1={r} c2={3} className={tengah ? "justify-center" : "font-bold"} style={{ fontSize: fs(11) }}>{nomor}</Sel>
              <Sel g={g} c1={4} r1={r} className="justify-center">{tgl}</Sel>
              <Sel g={g} c1={5} r1={r} className="justify-center">{i < 9 ? "A" : ""}</Sel>
              <Sel g={g} c1={6} r1={r} c2={8} className="justify-center">{i < 9 ? "ADA" : ""}</Sel>
              <Sel g={g} c1={9} r1={r} />
              <Sel g={g} c1={10} r1={r} />
              <Sel g={g} c1={11} r1={r} />
            </div>
          );
        })}

        <Sel g={g} c1={0} r1={19} c2={3} className="font-bold">{model.pihak1.jabatan}</Sel>
        <Sel g={g} c1={4} r1={19} c2={11} className="font-bold">Tanggal Pengambilan I : (diisi pada saat peminjaman/pelunasan)</Sel>
        <Sel g={g} c1={0} r1={20} c2={2} r2={27} />
        <Sel g={g} c1={3} r1={20} r2={27} />
        <Sel g={g} c1={4} r1={20} c2={7} r2={27} />
        <Sel g={g} c1={8} r1={20} c2={11} r2={27} />
        {[[0, 2], [4, 7]].map(([a, b]) => (
          <div key={`b${a}`}>
            <Sel g={g} c1={a} r1={20} c2={b} border={false} className="items-start justify-center">Bisnis Unit Pengelola Nasabah</Sel>
            <Sel g={g} c1={a} r1={21} c2={b} border={false} className="items-start justify-center">{model.unitLabel}</Sel>
          </div>
        ))}
        {[[3, 3], [8, 11]].map(([a, b]) => (
          <div key={`c${a}`}>
            <Sel g={g} c1={a} r1={20} c2={b} border={false} className="items-start justify-center">Credit Operation Floor</Sel>
            <Sel g={g} c1={a} r1={21} c2={b} border={false} className="items-start justify-center">Community Muara Bungo</Sel>
          </div>
        ))}
        <Sel g={g} c1={0} r1={25} c2={2} border={false} className="items-start justify-center font-bold underline">{model.pihak1.nama}</Sel>
        <Sel g={g} c1={0} r1={26} c2={2} border={false} className="items-start justify-center font-bold">{model.pihak1.jabatan}</Sel>
        <Sel g={g} c1={3} r1={25} border={false} className="items-start justify-center font-bold underline">{model.co.nama}</Sel>
        <Sel g={g} c1={3} r1={26} border={false} className="items-start justify-center font-bold">{model.co.jabatan}</Sel>
        <Sel g={g} c1={4} r1={25} c2={7} border={false} className="items-start justify-center font-bold underline">{model.pihak1.nama}</Sel>
        <Sel g={g} c1={4} r1={26} c2={7} border={false} className="items-start justify-center">{model.pihak1.jabatan}</Sel>
      </div>
    </Kertas>
  );
}

/* ---------------- Lampiran BAST ---------------- */

export function LampiranPreview({ model, mode }) {
  const font = { fontFamily: "Calibri, Carlito, Arial, sans-serif" };
  const th = "border border-black bg-zinc-300 px-1 py-0.5 text-center font-bold";
  const td = "border border-black px-1 py-0.5 align-middle";
  const baris = model.items.length;
  const tinggi = Math.max(A4_P.h, 260 + baris * 34);
  return (
    <Kertas width={A4_P.w} height={tinggi} mode={mode}>
      <div style={{ padding: "48px 40px", ...font }} className="text-[11px]">
        <p className="mb-4 inline-block border-b border-black pb-0.5 pr-24 text-[13px] font-bold" style={{ fontFamily: "Arial Narrow, Arial, sans-serif" }}>
          Lampiran BAST Dokumen Kredit No. {model.nomor.lampiran}
        </p>
        <table className="w-full border-collapse">
          <colgroup>
            <col style={{ width: "4%" }} />
            <col style={{ width: "17%" }} />
            <col style={{ width: "13%" }} />
            <col style={{ width: "30%" }} />
            <col style={{ width: "22%" }} />
            <col style={{ width: "7%" }} />
            <col style={{ width: "7%" }} />
          </colgroup>
          <thead>
            <tr>
              <th rowSpan={2} className={th}>NO</th>
              <th rowSpan={2} className={th}>NAMA DEBITUR</th>
              <th rowSpan={2} className={th}>NO. REKENING</th>
              <th colSpan={2} className={th}>AGUNAN</th>
              <th rowSpan={2} className={th}>BACKLOG</th>
              <th rowSpan={2} className={th}>CURRENT</th>
            </tr>
            <tr>
              <th className={th}>UTAMA</th>
              <th className={th}>PENGIKATAN</th>
            </tr>
          </thead>
          <tbody>
            {model.items.map((it) => (
              <tr key={it.id}>
                <td className={`${td} text-center`}>{it.no}</td>
                <td className={td}>{it.nama}</td>
                <td className={td}>{it.rekening}</td>
                <td className={td}>{it.agunanLampiran}</td>
                <td className={td}>{it.pengikatan}</td>
                <td className={td} />
                <td className={`${td} text-center`}>1</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-6 grid grid-cols-[17%_17%_1fr] gap-0 pl-[4%] text-[12px]">
          <div>
            <p>Yang Menyerahkan</p>
            <p className="mt-1">Pihak I</p>
            <p className="mt-10 font-bold underline">{model.pihak1.nama}</p>
            <p className="mt-1">{model.pihak1.jabatan}</p>
          </div>
          <div />
          <div className="pl-[13%]">
            <p>Yang Menerima</p>
            <p className="mt-1">Pihak II</p>
            <p className="mt-10 font-bold underline">{model.pihak2.nama}</p>
            <p className="mt-3">{jabatanSingkat(model.pihak2.jabatan)}</p>
          </div>
        </div>
      </div>
    </Kertas>
  );
}

/* ---------------- BAST Word ---------------- */

export function BastPreview({ model, mode }) {
  const f = bastFields(model);
  const style = { fontFamily: "Arial, Helvetica, sans-serif", fontSize: 16, lineHeight: 1.35 };
  return (
    <Kertas width={A4_P.w} height={A4_P.h} mode={mode}>
      <div style={{ padding: "96px 96px 72px 112px", ...style }} className="text-justify">
        <div className="text-center font-bold">
          <p>Berita Acara Serah Terima</p>
          <p>Dokumen Kredit</p>
          <p>
            {f.NOMOR_PREFIX}
            {f.NOMOR}
            {f.TAHUN_SUFFIX}
          </p>
        </div>
        <p className="mt-10">
          Pada hari ini {f.HARI_TANGGAL} bertempat di <b>PT Bank Mandiri (Persero) Tbk., Branch KCM Kuamang Kuning</b> Jl.
          Batang Hari RT. 006 RW. 002 Desa Purwasari Kec. Pelepat Ilir Kab. Bungo Prop. Jambi, kami masing – masing yang
          bertanda tangan dibawah ini :
        </p>
        <table className="ml-14 mt-5">
          <tbody>
            <tr><td className="w-28 align-top">Nama</td><td>: {f.P1_NAMA}</td></tr>
            <tr><td className="align-top">NIP</td><td>: {f.P1_NIP}</td></tr>
            <tr><td className="align-top">Jabatan</td><td>: {f.P1_JABATAN}</td></tr>
          </tbody>
        </table>
        <p className="mt-5">Bertindak dalam Jabatannya tersebut selanjutnya disebut yang menyerahkan atau PIHAK I</p>
        <table className="ml-14 mt-5">
          <tbody>
            <tr><td className="w-28 align-top">Nama</td><td>: {f.P2_NAMA}</td></tr>
            <tr><td className="align-top">Jabatan</td><td>: {f.P2_JABATAN}</td></tr>
          </tbody>
        </table>
        <p className="mt-5">Bertindak dalam jabatannya tersebut selanjutnya disebut yang menerima atau PIHAK II</p>
        <p className="mt-5">
          Dengan ini menyatakan bahwa <b>PIHAK PERTAMA</b> menyerahkan kepada <b>PIHAK KEDUA</b> sebagaimana{" "}
          <b>PIHAK KEDUA</b> menerima dari <b>PIHAK PERTAMA</b> dokumen kredit milik {f.JUMLAH} <b>DEBITUR</b> dengan
          rincian sebagaimana terlampir:
        </p>
        <p className="mt-5">
          Serah Terima dokumen – dokumen (sesuai daftar terlampir) tersebut dilaksanakan dalam rangka pengadministrasian dan
          penyimpanan dokumen.
        </p>
        <p className="mt-5">
          Dengan penyerahan dokumen tersebut diatas, maka sejak tanggal hari ini segala tanggung jawab dari dokumen tersebut
          diatas beralih kepada <b>PIHAK KEDUA</b>.
        </p>
      </div>
    </Kertas>
  );
}

export { ddmmyyyy };
