/* Logo JOSJIS (huruf JS), sama dengan ikon aplikasi di HP */
export default function LogoJosjis({ className = "h-10 w-10", rounded = "rounded-xl" }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/icons/logo-js.png"
      alt="JOSJIS"
      width={256}
      height={256}
      className={`${className} ${rounded} shrink-0 bg-white object-contain shadow-sm ring-1 ring-black/5`}
    />
  );
}
