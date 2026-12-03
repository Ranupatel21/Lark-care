import Link from "next/link";
export default function NotFound() { return <main className="page-shell nf"><span className="eyebrow">404</span><h1>We couldn’t find that page.</h1><p>The link may be old, or the product may have moved.</p><Link href="/shop" className="button-primary">Browse the catalogue</Link></main>; }
