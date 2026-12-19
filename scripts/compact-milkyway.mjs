// node scripts/compact-milkyway.mjs /path/to/milkyway_2020_4k.exr
// Offline data preparation only. See docs/DATA.md for provenance and axes.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const input = process.argv[2];
if (
  createHash("sha256").update(readFileSync(input)).digest("hex") !==
  "2eb802d6e68d170b410f766c7fec07f7518619f6b6708fdc81e9302d93e74fdb"
)
  throw Error("Unexpected Milky Way map. Check the source before updating.");

// Compress linear radiance to preserve dark lanes and the bright core in
// the same 8-bit texture. No foreground stars are added.
execFileSync("ffmpeg", [
  "-v",
  "error",
  "-i",
  input,
  "-vf",
  "format=gray16le,lut=y='maxval*log(1+40*val/maxval)/log(41)',scale=2560:1280:flags=area,format=yuvj420p",
  "-frames:v",
  "1",
  "-q:v",
  "6",
  "-y",
  fileURLToPath(new URL("../src/data/milkyway.jpg", import.meta.url)),
]);
