"use client";

import { useState } from "react";
import Sidebar from "./Sidebar";
import Topbar from "./Topbar";
import { useUnit } from "./UnitContext";
import { PencatatHalaman } from "@/lib/kembali";
import NavBawah from "./NavBawah";
import DetakAktif from "./DetakAktif";
import ModeOffline from "./offline/ModeOffline";
import { pasangOffline } from "@/lib/offline/fetch";

export default function DashboardLayout({ children, peran = "ADMIN" }) {
  const { siap } = useUnit();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Mode offline Admin: dipasang sebelum halaman mulai mengambil data
  if (peran === "ADMIN" && typeof window !== "undefined") pasangOffline();

  return (
    <div className="app-ui ada-nav-bawah flex min-h-screen w-full bg-[#eef3f0] text-zinc-900">
      <PencatatHalaman />
      <DetakAktif />
      {peran === "ADMIN" ? <ModeOffline /> : null}

      {/* Sidebar */}
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      {/* Konten utama */}
      <div className="flex min-h-screen min-w-0 flex-1 flex-col overflow-x-clip">
        <Topbar onMenuClick={() => setSidebarOpen(true)} />

        {/* menunggu unit aktif diketahui, supaya data JKK 1 tidak ikut dimuat di JKK 2 */}
        <main className="isi-halaman mx-auto w-full min-w-0 max-w-[1500px] flex-1 p-3 sm:p-6 lg:p-8">{siap ? children : null}</main>
      </div>

      {/* navigasi bawah gaya aplikasi di HP dan tablet */}
      <NavBawah peran={peran} onMenu={() => setSidebarOpen(true)} menuTerbuka={sidebarOpen} />
    </div>
  );
}
