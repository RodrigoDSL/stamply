import { useId } from "react";

/** Controle deslizante das contas dos sites públicos. */
export function Slider({ label, value, min, max, step = 1, show, onChange }: {
  label: string; value: number; min: number; max: number; step?: number; show: string; onChange: (n: number) => void;
}) {
  const id = useId();
  return (
    <div>
      <div className="flex items-baseline justify-between gap-4">
        <label htmlFor={id} className="text-lg font-semibold">{label}</label>
        <output htmlFor={id} className="shrink-0 font-display text-3xl font-extrabold">{show}</output>
      </div>
      <input id={id} type="range" min={min} max={max} step={step} value={value} aria-valuetext={show}
        onChange={(e) => onChange(Number(e.target.value))} className="mt-2 h-11 w-full cursor-pointer accent-brand-500" />
    </div>
  );
}
