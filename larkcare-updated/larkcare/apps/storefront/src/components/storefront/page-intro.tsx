import Link from "next/link";

export function PageIntro({ eyebrow, title, italic, description, breadcrumb }: { eyebrow: string; title: string; italic?: string; description?: string; breadcrumb?: string }) {
  return <section className="page-intro"><div className="page-shell"><div className="breadcrumbs"><Link href="/">Home</Link><span>/</span>{breadcrumb && <><Link href="/shop">Shop</Link><span>/</span></>}<span>{breadcrumb ?? title}</span></div><span className="eyebrow">{eyebrow}</span><h1>{title} {italic && <em>{italic}</em>}</h1>{description && <p>{description}</p>}</div><div className="page-intro-line" /></section>;
}
