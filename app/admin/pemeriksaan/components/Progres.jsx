export default function Progres({ jumlah, total }) {
  const persen = total ? Math.round((jumlah / total) * 100) : 0;
  const lengkap = total > 0 && jumlah >= total;
  return (
    <div className="flex items-center gap-3">
      <div
        role="progressbar"
        aria-label="Kelengkapan dokumen"
        aria-valuenow={jumlah}
        aria-valuemin={0}
        aria-valuemax={total}
        className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-zinc-200"
      >
        <div
          className={`h-full rounded-full transition-[width] duration-300 ${lengkap ? "bg-emerald-600" : "bg-amber-500"}`}
          style={{ width: `${persen}%` }}
        />
      </div>
      <span className={`shrink-0 text-sm font-bold tabular-nums ${lengkap ? "text-emerald-700" : "text-zinc-800"}`}>
        {jumlah}/{total}
      </span>
    </div>
  );
}
