import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { browseEntries, type Category } from "@/lib/catalog";

export function CategorySublinks({ category, onNavigate }: { category: Category; onNavigate?: () => void }) {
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
