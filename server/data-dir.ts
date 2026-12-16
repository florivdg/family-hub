import { mkdirSync } from "node:fs";
import { join } from "node:path";
export function dataDir(local: boolean) {
  const dir = join(
    Bun.env.KINLY_DATA_DIR || ".kinly",
    local ? "local" : "family",
  );
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  return dir;
}
