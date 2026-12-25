import type { ReactNode } from "react";
import type { ExecutionModeKind } from "@/lib/types";
import type { Tone } from "@/lib/verdict";

/** Renders `backticked` spans from engine and catalog text as code. */
export function Ticks({ text }: { text: string }) {
  return (
    <>
      {text.split("`").map((part, i) =>
        i % 2 === 1 ? (
          <code key={i} className="font-mono text-[0.92em] [overflow-wrap:anywhere]">
            {part}
          </code>
        ) : (
          part
        )
      )}
    </>
  );
}

const STAMP_TONE: Record<Tone, string> = {
  pass: "bg-pass text-white",
  stop: "bg-stop text-white",
  hold: "bg-hold text-white",
};

export function Stamp({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span
      className={`wide inline-block rounded-[2px] px-3 py-1.5 text-xl leading-none font-extrabold ${STAMP_TONE[tone]}`}
    >
      {children}
    </span>
  );
}

/** Filled square is a live cloud service. Hollow square runs on this machine. */
export function ModeMark({ mode }: { mode: ExecutionModeKind }) {
  return (
    <span
      aria-hidden
      className={`inline-block h-2 w-2 shrink-0 ${
        mode === "cloud" ? "bg-cloud" : "shadow-[inset_0_0_0_1.5px_var(--color-ink-2)]"
      }`}
    />
  );
}

export function ErrorNote({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div role="alert" className="rounded-[3px] bg-stop px-4 py-3 text-sm text-white">
      <p className="font-bold">{title}</p>
      <p className="mt-0.5 [overflow-wrap:anywhere]">{children}</p>
    </div>
  );
}

export function SectionHead({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
      <h2 className="text-xl font-bold">{title}</h2>
      {children && <div className="text-sm text-ink-2">{children}</div>}
    </div>
  );
}

/** One option group used for arena, budget and mode choices. */
export function Choice<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: ReadonlyArray<{ value: T; label: string; title?: string }>;
  onChange: (next: T) => void;
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1.5 text-sm font-semibold">{label}</legend>
      <div className="flex w-full rounded-[3px] bg-bench-2 p-0.5">
        {options.map((o) => (
          <label
            key={String(o.value)}
            title={o.title}
            className="relative flex min-h-10 flex-1 cursor-pointer items-center justify-center rounded-[2px] px-3 text-center text-sm leading-tight font-medium sm:whitespace-nowrap text-ink-2 hover:text-ink has-checked:bg-plate has-checked:font-semibold has-checked:text-ink has-checked:shadow-[0_0_0_1px_var(--color-rule)] has-focus-visible:outline-2 has-focus-visible:outline-cloud"
          >
            <input
              type="radio"
              className="absolute inset-0 cursor-pointer opacity-0"
              name={label}
              checked={value === o.value}
              onChange={() => onChange(o.value)}
            />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
