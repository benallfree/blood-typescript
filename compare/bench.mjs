// Measures the speed and memory of the package and of esbuild over the files named in a list, writes results.csv and draws the charts.
// Usage: node bench.mjs <list>, on macOS, after build.sh and building esbuild-speed (see README.md)
import { execFileSync, spawnSync } from "node:child_process"
import { readFileSync, writeFileSync } from "node:fs"
import { loadavg } from "node:os"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { draw } from "./chart.mjs"

const here = dirname(fileURLToPath(import.meta.url))
const tools = ["runner", "esbuild-speed"].map(x => join(here, "build", x))
const list = process.argv[2]
const files = readFileSync(list, "utf8").split("\n").filter(Boolean)
const middle = xs => xs.toSorted((a, b) => a - b)[xs.length >> 1]
const env = more => ({ ...process.env, GOMAXPROCS: "1", ...more })

// Each round is 60 runs of every file, the two programs in turn.
const times = (tool, environment) => execFileSync(tool, ["speed", list], { env: environment, encoding: "utf8" })
  .trim().split("\n").map(line => {
    const [, best, mid, lines, state] = line.match(/^(\d+) us at best, (\d+) us in the middle, (\d+) lines, \d+ bytes, (\w+):/)
    if (state !== "ok") throw new Error(line)
    return { best: best / 1000, mid: mid / 1000, lines: lines - 1 }
  })
const load = loadavg()[0]
const rounds = [0, 1, 2, 3, 4].map(() => tools.map(tool => times(tool, env())))
// esbuild's fastest run may use all cores, and may leave out garbage collection.
const { GOMAXPROCS, ...cores } = process.env
const free = [cores, { ...cores, GOGC: "off" }, env({ GOGC: "off" })].flatMap(e => [0, 1].map(() => times(tools[1], e)))

const peak = (tool, path, count) => middle([0, 1, 2, 3, 4].map(() => {
  const { stderr } = spawnSync("/usr/bin/time", ["-l", tool, "times", path, String(count)], { env: env(), encoding: "utf8" })
  return stderr.match(/(\d+)\s+peak memory footprint/)[1] / 1e6
}))

const name = path => {
  const parts = path.split("/")
  const at = parts.lastIndexOf("node_modules")
  if (at < 0) return parts.at(-1) === "index.tsx" ? parts.slice(-2).join("/") : parts.at(-1)
  return parts[at + 1].startsWith("@") ? parts.slice(at + 1, at + 3).join("/") : `${parts[at + 1]} ${parts.at(-1)}`
}
const rows = files.map((path, i) => ({
  name: name(path),
  lines: rounds[0][0][i].lines,
  mid: [0, 1].map(t => middle(rounds.map(r => r[t][i].mid))),
  best: [0, 1].map(t => Math.min(...rounds.map(r => r[t][i].best), ...(t ? free.map(f => f[i].best) : []))),
  start: tools.map(t => peak(t, path, 0)),
  once: tools.map(t => peak(t, path, 1)),
  many: tools.map(t => peak(t, path, 60)),
}))

const digits = x => x < 1 ? x.toFixed(2) : x.toFixed(1)
const columns = { median_ms: "mid", fastest_ms: "best", start_mb: "start", once_mb: "once", many_mb: "many" }
writeFileSync(join(here, "results.csv"), [
  ["file", "lines", ...Object.keys(columns).flatMap(k => [k, `esbuild_${k}`])],
  ...rows.map(r => [r.name, r.lines, ...Object.values(columns).flatMap(k => r[k].map(k === "best" ? v => v.toFixed(2) : digits))]),
].map(r => r.join(",") + "\n").join(""))
draw()

console.log(`Load average ${load.toFixed(0)} before the runs.\n`)
const table = (heads, cells) => console.log([heads, heads.map(() => "---"), ...rows.map(cells)].map(r => `| ${r.join(" | ")} |`).join("\n") + "\n")
const pairs = (r, ...keys) => [r.name, r.lines.toLocaleString("en-US"), ...keys.flatMap(k => r[k].map(k === "best" ? v => v.toFixed(2) : digits))]
table(["File", "Lines", "Median, ms", "esbuild", "Fastest, ms", "esbuild"], r => pairs(r, "mid", "best"))
table(["File", "Lines", "Before, MB", "esbuild", "Once, MB", "esbuild", "60 times, MB", "esbuild"], r => pairs(r, "start", "once", "many"))
