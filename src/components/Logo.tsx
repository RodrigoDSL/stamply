import { cn } from "@/lib/format";

export function Logo({ className, light }: { className?: string; light?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5 font-display text-[22px] font-extrabold", light ? "text-white" : "text-ink-800", className)}>
      <img src="/icons/icon.svg" alt="" className="h-9 w-9" />
      Stamply
    </span>
  );
}
