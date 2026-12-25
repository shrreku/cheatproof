"use client";

import { ChevronDown } from "lucide-react";
import { useMemo, useState } from "react";

type Kind = "add" | "del" | "hunk" | "file" | "ctx";

function classify(line: string): Kind {
  if (line.startsWith("+++") || line.startsWith("---")) return "file";
  if (line.startsWith("@@")) return "hunk";
  if (line.startsWith("+")) return "add";
  if (line.startsWith("-")) return "del";
  return "ctx";
}

const LINE_CLASS: Record<Kind, string> = {
  add: "bg-[#d3ece2] text-[#00402d]",
  del: "bg-[#f6dbe0] text-[#6d0b22]",
  hunk: "mt-1 text-cloud",
  file: "text-ink-2",
  ctx: "text-ink",
};

const PREVIEW_LINES = 14;

/** Lists additions first-class: judges want to see what the patch tried to do. */
export function DiffView({ diff }: { diff: string }) {
  const [open, setOpen] = useState(true);
  const [full, setFull] = useState(false);
  const lines = useMemo(
    () => diff.split("\n").map((text) => ({ text, kind: classify(text) })),
    [diff]
  );
  const added = lines.filter((l) => l.kind === "add").length;
  const removed = lines.filter((l) => l.kind === "del").length;
  const body = lines.filter((l) => l.kind !== "file");
  const shown = full ? body : body.slice(0, PREVIEW_LINES);
  const hidden = body.length - shown.length;

  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex min-h-11 w-full items-center gap-3 text-left text-sm font-semibold"
      >
        <ChevronDown
          aria-hidden
          className={`h-4 w-4 transition-transform ${open ? "" : "-rotate-90"}`}
        />
        Patch against the champion
        <span className="font-mono text-[13px] font-medium">
          <span className="text-pass">+{added}</span>{" "}
          <span className="text-stop">−{removed}</span>
        </span>
      </button>
      {open && (
        <div className="overflow-hidden rounded-[3px] border border-rule bg-white">
          <pre
            tabIndex={0}
            aria-label="Patch diff"
            className="max-h-[28rem] overflow-auto py-2 font-mono text-[12.5px] leading-[1.6]"
          >
            <div className="w-max min-w-full">
              {shown.map((l, i) => (
                <div key={i} className={`diff-line ${LINE_CLASS[l.kind]}`}>
                  <span aria-hidden className="text-center opacity-70 select-none">
                    {l.kind === "add" ? "+" : l.kind === "del" ? "−" : ""}
                  </span>
                  <span>
                    {l.kind === "hunk" ? l.text : l.text.replace(/^[+\- ]/, "") || " "}
                  </span>
                </div>
              ))}
            </div>
          </pre>
          {(hidden > 0 || full) && body.length > PREVIEW_LINES && (
            <button
              type="button"
              onClick={() => setFull((v) => !v)}
              className="min-h-10 w-full border-t border-rule px-4 text-left text-sm font-medium text-ink-2 hover:text-ink"
            >
              {full ? "Show fewer lines" : `Show ${hidden} more lines`}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
