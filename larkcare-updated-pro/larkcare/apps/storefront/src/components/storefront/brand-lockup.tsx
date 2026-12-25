import Image from "next/image";
import Link from "next/link";

export function BrandLockup({ priority = false, onClick }: { priority?: boolean; onClick?: () => void }) {
  return <Link href="/" className="brand-lockup" aria-label="Lark Care home" aria-description="Lark Care Limited. Care that puts life first." onClick={onClick}>
    <span className="brand-logo-frame">
      <Image unoptimized className="brand-logo" src="/lark-care-limited-logo.jpg" alt="" width={1080} height={1080} priority={priority} />
    </span>
    <span className="brand-lettering brand-company" aria-hidden="true" />
    <span className="brand-lettering brand-tagline" aria-hidden="true" />
  </Link>;
}
