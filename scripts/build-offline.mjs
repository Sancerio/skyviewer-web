import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";

const hash = (bytes) => createHash("sha256").update(bytes).digest("base64");
const files = [
  "index.html",
  "manifest.webmanifest",
  "favicon.svg",
  "icon-192.png",
  "icon-512.png",
  "THIRD_PARTY_NOTICES.txt",
  ...readdirSync("dist/assets")
    .filter((name) => /\.(js|css|jpg|woff2?)$/.test(name))
    .sort()
    .map((name) => "assets/" + name),
];
const entries = files.map((path) => [
  path,
  "sha256-" + hash(readFileSync("dist/" + path)),
]);
const source = readFileSync("scripts/worker.js", "utf8");
const revision = hash(source + JSON.stringify(entries));
writeFileSync(
  "dist/sw.js",
  "const revision = " +
    JSON.stringify(revision) +
    ";\nconst entries = " +
    JSON.stringify(entries) +
    ";\n" +
    source,
);
