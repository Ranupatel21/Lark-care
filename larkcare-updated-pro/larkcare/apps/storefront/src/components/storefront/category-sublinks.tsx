import Link from "next/link";
import { ArrowUpRight, ChevronDown } from "lucide-react";
import { browseEntries, categoryHref, type Category } from "@/lib/catalog";

export function CategorySublinks({ category, onNavigate }: { category: Category; onNavigate?: () => void }) {
  if (category.brands?.length) return <ul className="category-sublinks category-brand-links" role="list" aria-label="Suture brands">
    {category.brands.map((brand) => <li key={brand.slug}>
      <details className="category-brand">
        <summary>{brand.name}<ChevronDown size={14} aria-hidden="true" /></summary>
        <ul className="category-material-links">
          <li><Link href={categoryHref(category.slug, brand.slug)} prefetch={false} onClick={onNavigate}>All {brand.name} sutures<ArrowUpRight size={13} aria-hidden="true" /></Link></li>
          {category.subcategories.map((material) => <li key={material.slug}>
            <Link href={categoryHref(category.slug, brand.slug, material.name)} prefetch={false} onClick={onNavigate}>
              <span>{material.name}</span><ArrowUpRight size={13} aria-hidden="true" />
            </Link>
          </li>)}
        </ul>
      </details>
    </li>)}
  </ul>;

  return (
    <ul className="category-sublinks">
      {browseEntries.filter(entry => entry.categorySlug === category.slug).map(entry => (
        <li key={entry.key}>
          <Link href={entry.href} prefetch={false} onClick={onNavigate}>
            <span>{entry.name}</span>
            <ArrowUpRight size={13} aria-hidden="true" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
