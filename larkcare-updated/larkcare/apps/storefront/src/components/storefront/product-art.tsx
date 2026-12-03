import { Activity, Bandage, Boxes, FlaskConical, HeartPulse, Package, Scale, ShieldPlus, Stethoscope, TestTubeDiagonal, Wind } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

const categoryIcons: Record<string, LucideIcon> = {
  "medical-accessories-and-equipments": Package,
  "medical-catheter": Stethoscope,
  "medical-safety-cares": ShieldPlus,
  "medical-product": Activity,
  "surgical-suture": Bandage,
  "medical-testing-kit": FlaskConical,
  "rapid-test-kit": TestTubeDiagonal,
  "medical-tape-and-bandage": Bandage,
  "fetal-dopplers": HeartPulse,
  "nebulizer-mask": Wind,
  "weighing-scale": Scale,
  "medical-reagent-kit": FlaskConical,
  "nasal-cannulas": Wind,
  "ortho-products": Activity,
  "other-products": Boxes,
};

export function ProductArt({ name, category, variant = 0, className }: { name: string; category?: string; variant?: number; className?: string }) {
  const Icon = categoryIcons[category ?? ""] ?? Package;
  return <div className={cn("product-art relative flex aspect-[4/3] items-center justify-center overflow-hidden rounded-[1.15rem] bg-gradient-to-br from-[#edf1f5] via-[#f9fafb] to-[#dfe5ec]", className)} role="img" aria-label={`Product image unavailable for ${name}`}>
    <div className="absolute inset-0 opacity-25" style={{ backgroundImage: "radial-gradient(circle at 1px 1px, rgba(23,43,73,.12) 1px, transparent 0)", backgroundSize: "19px 19px" }} />
    <div className="absolute -right-8 -top-8 size-44 rounded-full border border-white/70" />
    <div className="absolute -right-2 -top-2 size-32 rounded-full border border-white/80" />
    <div className="product-illustration relative z-10 flex size-36 items-center justify-center rounded-[2rem] border border-white/80 bg-white/55 shadow-[0_28px_55px_-35px_rgba(24,53,62,.35)] backdrop-blur-sm">
      <div className="absolute inset-3 rounded-[1.55rem] border border-white/75" />
      <Icon size={58} strokeWidth={1.05} className="text-[#354b68]" />
    </div>
    <span className="absolute bottom-3 left-3 rounded-full border border-white/80 bg-white/75 px-2.5 py-1 text-[9px] font-semibold uppercase tracking-[.15em] text-[#455060] backdrop-blur">Image unavailable</span>
    {category && <span className="absolute bottom-3 right-3 max-w-[48%] truncate text-[9px] font-medium uppercase tracking-[.12em] text-[#4e5866]/75">{category}</span>}
    <span className="sr-only">Image variant {variant + 1}</span>
  </div>;
}
