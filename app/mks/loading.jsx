// Tampil seketika saat MKS pindah menu, sementara isi halaman disiapkan server.
export default function MksLoading() {
  return (
    <div role="status" aria-label="Memuat halaman" className="mx-auto w-full max-w-5xl px-3 py-5 sm:px-6">
      <div className="animate-pulse space-y-4">
        <div className="h-6 w-48 rounded-lg bg-slate-200" />
        <div className="h-4 w-64 max-w-full rounded bg-slate-200/70" />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-20 rounded-2xl bg-white ring-1 ring-slate-200 last:hidden sm:last:block" />
          ))}
        </div>
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-24 rounded-2xl bg-white ring-1 ring-slate-200" />
        ))}
      </div>
      <span className="sr-only">Memuat halaman…</span>
    </div>
  );
}
