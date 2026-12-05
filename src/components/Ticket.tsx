import type { ReactNode } from "react";
import { cn } from "@/lib/format";

/**
 * Tíquete digital: cantos recortados nas laterais na altura `notchAt`
 * e linha tracejada separando o cabeçalho do corpo.
 */
export function TicketCard({
  header,
  children,
  className,
  headerClassName,
  tone = "white",
  notchAt = 88
}: {
  header: ReactNode;
  children?: ReactNode;
  className?: string;
  headerClassName?: string;
  tone?: "white" | "brand" | "ink";
  notchAt?: number;
}) {
  const bg = tone === "brand" ? "bg-brand-500 text-white" : tone === "ink" ? "bg-ink-800 text-white" : "bg-white";
  const dash = tone === "white" ? "border-ink-100" : "border-white/25";
  return (
    <div className="ticket-wrap">
      <div className={cn("ticket overflow-hidden", bg, className)} style={{ ["--notch-y" as string]: `${notchAt}px` }}>
        <div className={cn("flex items-center px-5", headerClassName)} style={{ minHeight: notchAt }}>
          {header}
        </div>
        {children !== undefined && (
          <>
            <div className={cn("mx-5 border-t-2 border-dashed", dash)} />
            <div className="p-5">{children}</div>
          </>
        )}
      </div>
    </div>
  );
}
