import LaporanAgfKurang from "@/components/agf-kurang/LaporanAgfKurang";

export default function Page() {
  return (
    <main className="px-4 py-5 sm:px-6">
      <LaporanAgfKurang peran="PENGAWAS" />
    </main>
  );
}
