#!/usr/bin/env node
/**
 * Pack or clean the Python `engine/` module bundle inside `packages/cli/engine/`
 * for standalone npm publishing of `packages/cli`.
 *
 * Usage:
 *   node scripts/pack-engine.mjs pack
 *   node scripts/pack-engine.mjs clean
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CLI_ROOT = path.resolve(__dirname, "..");
const SOURCE_ENGINE_DIR = path.resolve(CLI_ROOT, "../../engine");
const DEST_ENGINE_DIR = path.join(CLI_ROOT, "engine");

function pack() {
  if (!fs.existsSync(SOURCE_ENGINE_DIR)) {
    throw new Error(`Source engine directory not found: ${SOURCE_ENGINE_DIR}`);
  }

  fs.rmSync(DEST_ENGINE_DIR, { recursive: true, force: true });
  fs.mkdirSync(DEST_ENGINE_DIR, { recursive: true });

  const entries = fs
    .readdirSync(SOURCE_ENGINE_DIR, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".py"))
    .map((entry) => entry.name)
    .sort();

  if (entries.length === 0 || !entries.includes("runner.py")) {
    throw new Error(`Expected Python engine modules (including runner.py) in ${SOURCE_ENGINE_DIR}`);
  }

  for (const filename of entries) {
    fs.copyFileSync(path.join(SOURCE_ENGINE_DIR, filename), path.join(DEST_ENGINE_DIR, filename));
  }

  process.stdout.write(`Packed ${entries.length} Python engine modules into ${DEST_ENGINE_DIR}\n`);
}

function clean() {
  fs.rmSync(DEST_ENGINE_DIR, { recursive: true, force: true });
  process.stdout.write(`Cleaned ${DEST_ENGINE_DIR}\n`);
}

const command = process.argv[2];

try {
  if (command === "pack") {
    pack();
  } else if (command === "clean") {
    clean();
  } else {
    process.stderr.write("Usage: node scripts/pack-engine.mjs <pack|clean>\n");
    process.exit(1);
  }
} catch (err) {
  process.stderr.write(`pack-engine error: ${err instanceof Error ? err.message : String(err)}\n`);
  process.exit(1);
}
