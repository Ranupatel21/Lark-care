import Link from "next/link";
import { ArrowUpRight, ChevronDown } from "lucide-react";
import { brandHasName, categoryHref, type Category, type CategoryBrandGroup } from "@/lib/catalog";

export function CategorySublinks({ category, brands, onNavigate }: { category: Category; brands: CategoryBrandGroup[]; onNavigate?: () => void }) {
  const directSubcategories = category.subcategories.filter(({ name }) =>
    !brands.some(brand => brandHasName(brand, name) || brand.subcategories.some(subcategory => subcategory.name === name)));
  return <ul className={`category-sublinks${brands.length ? " category-brand-links" : ""}`} role="list" aria-label={brands.length ? `${category.name} brands and subcategories` : `${category.name} subcategories`}>
    {brands.map((brand) => <li key={brand.slug}>
      {brand.subcategories.length ? <details className="category-brand">
        <summary>{brand.name}<ChevronDown size={14} aria-hidden="true" /></summary>
        <ul className="category-material-links">
          <li><Link href={categoryHref(category.slug, brand.slug)} prefetch={false} onClick={onNavigate}>All products<ArrowUpRight size={13} aria-hidden="true" /></Link></li>
          {brand.subcategories.map((subcategory) => <li key={subcategory.name}>
            <Link href={categoryHref(category.slug, brand.slug, subcategory.name)} prefetch={false} onClick={onNavigate}>
              <span>{subcategory.name}</span><ArrowUpRight size={13} aria-hidden="true" />
            </Link>
          </li>)}
        </ul>
      </details> : <Link href={categoryHref(category.slug, brand.slug)} prefetch={false} onClick={onNavigate}>
        <span>{brand.name}</span><ArrowUpRight size={13} aria-hidden="true" />
      </Link>}
    </li>)}
    {directSubcategories.map(({ slug, name }) => <li key={slug}>
      <Link href={categoryHref(category.slug, undefined, name)} prefetch={false} onClick={onNavigate}>
        <span>{name}</span><ArrowUpRight size={13} aria-hidden="true" />
      </Link>
    </li>)}
  </ul>;
}
