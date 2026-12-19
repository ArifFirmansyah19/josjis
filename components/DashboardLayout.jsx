"use client";

import { useState } from "react";
import Sidebar from "./Sidebar";
import Topbar from "./Topbar";
import { useUnit } from "./UnitContext";
import { PencatatHalaman } from "@/lib/kembali";

export default function DashboardLayout({ children }) {
  const { siap } = useUnit();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div className="app-ui flex min-h-screen w-full bg-[#f7f7f5] text-zinc-900">
      <PencatatHalaman />

      {/* Sidebar */}
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      {/* Konten utama */}
      <div className="flex min-h-screen min-w-0 flex-1 flex-col overflow-x-clip">
        <Topbar onMenuClick={() => setSidebarOpen(true)} />

        {/* menunggu unit aktif diketahui, supaya data JKK 1 tidak ikut dimuat di JKK 2 */}
        <main className="min-w-0 flex-1 p-3 sm:p-6 lg:p-8">{siap ? children : null}</main>
      </div>
    </div>
  );
}
