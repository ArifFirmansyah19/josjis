import { UserRound } from "lucide-react";

/** Foto akun, atau ikon orang bila belum ada foto. */
export default function FotoAkun({ src, className = "h-9 w-9", ikon = "h-4 w-4" }) {
  return (
    <span className={`flex shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[#174C40] text-white ${className}`}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" className="h-full w-full object-cover" />
      ) : (
        <UserRound className={ikon} />
      )}
    </span>
  );
}
