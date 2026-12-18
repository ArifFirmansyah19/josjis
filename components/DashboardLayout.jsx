"use client";

import { useState } from "react";
import Sidebar from "./Sidebar";
import Topbar from "./Topbar";
import { PencatatHalaman } from "@/lib/kembali";

export default function DashboardLayout({ children }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div className="app-ui flex min-h-screen w-full bg-[#f7f7f5] text-zinc-900">
      <PencatatHalaman />

      {/* Sidebar */}
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      {/* Konten utama */}
      <div className="flex min-h-screen min-w-0 flex-1 flex-col overflow-x-clip">
        <Topbar onMenuClick={() => setSidebarOpen(true)} />

        <main className="min-w-0 flex-1 p-3 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
