// Tampil seketika saat Admin pindah menu, sementara isi halaman disiapkan.
export default function AdminLoading() {
  return (
    <div role="status" aria-label="Memuat halaman" className="w-full">
      <div className="animate-pulse space-y-4">
        <div className="h-7 w-52 max-w-full rounded-lg bg-zinc-200" />
        <div className="h-4 w-72 max-w-full rounded bg-zinc-200/70" />
        <div className="h-14 rounded-xl bg-white ring-1 ring-zinc-200" />
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-20 rounded-xl bg-white ring-1 ring-zinc-200" />
        ))}
      </div>
      <span className="sr-only">Memuat halaman…</span>
    </div>
  );
}
