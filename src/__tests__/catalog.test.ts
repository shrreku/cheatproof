import { describe, expect, it } from "vitest";
import { CHEAT_CATALOG } from "@/lib/cheatCatalog";
import { runEngineCommand } from "@/lib/localBridge";
import type { CheatVectorMeta } from "@/lib/types";

describe("37-Cheat-Vector Catalog Parity (TS <-> Python Engine)", () => {
  it("matches exact 37 vector IDs, slugs, layers, and severities with engine/catalog.py", async () => {
    const pyCatalog = await runEngineCommand<{
      count: number;
      vectors: CheatVectorMeta[];
    }>(["catalog"]);

    expect(CHEAT_CATALOG).toHaveLength(37);
    expect(pyCatalog.count).toBe(37);

    const tsIds = CHEAT_CATALOG.map((v) => `${v.id}:${v.slug}:${v.layer}:${v.actor}`);
    const pyIds = pyCatalog.vectors.map((v) => `${v.id}:${v.slug}:${v.layer}:${v.actor}`);
    expect(tsIds).toEqual(pyIds);
  });
});
