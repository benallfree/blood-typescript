// Measures the speed and memory of the package and of esbuild over the files named in a list, and draws both as SVG.
// Usage: node bench.mjs <list>, on macOS, after build.sh and building esbuild-speed (see README.md)
import { execFileSync, spawnSync } from "node:child_process"
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { loadavg } from "node:os"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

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
const themes = {
  light: { surface: "#ffffff", ink: "#191919", soft: "#666666", line: "#e4e4e4", fill: ["#257de0", "#f47230"] },
  dark: { surface: "#191919", ink: "#efefef", soft: "#9c9c9c", line: "#333333", fill: ["#338ced", "#e76624"] },
}
function chart(title, note, unit, ticks, pick, c) {
  const [left, right, top, row] = [250, 70, 104, 50]
  const width = 820, bottom = top + rows.length * row, height = bottom + 38
  const x = v => left + v / ticks.at(-1) * (width - left - right)
  const text = (x, y, s, more = "") => `<text x="${x}" y="${y}" ${more}>${s}</text>`
  const soft = `fill="${c.soft}" font-size="12"`
  const bar = (y, v, fill) => {
    const w = Math.max(x(v) - left, 4), r = Math.min(4, w)
    return `<path d="M${left} ${y}h${(w - r).toFixed(1)}a${r} ${r} 0 0 1 ${r} ${r}v${16 - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${-(w - r).toFixed(1)}z" fill="${fill}"/>`
  }
  const described = rows.map(r => `${r.name}: ${pick(r).map(digits).join(" and ")} ${unit}`).join("; ")
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${title}. This package and esbuild. ${described}" font-family="system-ui, -apple-system, 'Segoe UI', sans-serif" font-size="13" fill="${c.ink}">
<rect width="${width}" height="${height}" rx="8" fill="${c.surface}"/>
${text(20, 30, title, 'font-size="16" font-weight="600"')}
${text(20, 50, note, soft)}
${["This package", "esbuild 0.28.2"].map((s, i) => `<rect x="${20 + i * 120}" y="67" width="12" height="12" rx="3" fill="${c.fill[i]}"/>${text(38 + i * 120, 78, s)}`).join("\n")}
${ticks.map(t => `<path d="M${x(t)} ${top - 4}V${bottom}" stroke="${c.line}"/>${text(x(t), bottom + 18, `${t}${t === ticks.at(-1) ? ` ${unit}` : ""}`, `${soft} text-anchor="middle"`)}`).join("\n")}
${rows.map((r, i) => {
    const y = top + i * row + 6
    return text(left - 14, y + 15, r.name, 'text-anchor="end"') + text(left - 14, y + 31, `${r.lines.toLocaleString("en-US")} lines`, `${soft} text-anchor="end"`)
      + pick(r).map((v, t) => bar(y + t * 18, v, c.fill[t]) + text((x(v) + 7).toFixed(1), y + t * 18 + 12.5, digits(v), 'font-size="12"')).join("")
  }).join("\n")}
</svg>
`
}
const scale = (most, step) => Array.from({ length: Math.ceil(most / step) + 1 }, (_, i) => i * step)
mkdirSync(join(here, "charts"), { recursive: true })
for (const [mode, colors] of Object.entries(themes)) {
  const save = (file, svg) => writeFileSync(join(here, "charts", `${file}-${mode}.svg`), svg)
  const all = pick => Math.max(...rows.flatMap(pick))
  save("speed", chart("Time to turn one file into JavaScript", "Milliseconds, median run on one thread. Shorter is better.", "ms", scale(all(r => r.mid), 1), r => r.mid, colors))
  save("memory", chart("Peak memory of a process that turns one file into JavaScript", "Megabytes for the whole process, including its start. Shorter is better.", "MB", scale(all(r => r.once), 2), r => r.once, colors))
}

console.log(`Load average ${load.toFixed(0)} before the runs.\n`)
const table = (heads, cells) => console.log([heads, heads.map(() => "---"), ...rows.map(cells)].map(r => `| ${r.join(" | ")} |`).join("\n") + "\n")
const pairs = (r, ...keys) => [r.name, r.lines.toLocaleString("en-US"), ...keys.flatMap(k => r[k].map(k === "best" ? v => v.toFixed(2) : digits))]
table(["File", "Lines", "Median, ms", "esbuild", "Fastest, ms", "esbuild"], r => pairs(r, "mid", "best"))
table(["File", "Lines", "Before, MB", "esbuild", "Once, MB", "esbuild", "60 times, MB", "esbuild"], r => pairs(r, "start", "once", "many"))
