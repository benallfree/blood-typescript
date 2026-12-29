// Draws the README's charts from results.csv: speed and peak memory for each file, compared with esbuild.
// Usage: node chart.mjs. bench.mjs calls it after it has written results.csv.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const here = dirname(fileURLToPath(import.meta.url))
const themes = {
  light: { bg: "#ffffff", ink: "#1f2328", muted: "#59636e", line: "#d8dee4", better: "#00a888", worse: "#ee6c2b" },
  dark: { bg: "#0d1117", ink: "#f0f6fc", muted: "#9198a1", line: "#30363d", better: "#00b894", worse: "#f47230" },
}
const [width, left, right, top, row] = [760, 260, 690, 84, 28]

// `points` hold a file, its ratio to esbuild, whether that is better, and a tooltip. The scale is logarithmic.
function chart(name, title, keys, points, ticks) {
  const ratios = [1, ...points.map(p => p.ratio), ...ticks]
  const [low, high] = [Math.min(...ratios) * 0.93, Math.max(...ratios) * 1.07]
  const x = v => (left + (right - left) * Math.log(v / low) / Math.log(high / low)).toFixed(1)
  const height = top + row * points.length + 12
  for (const [mode, c] of Object.entries(themes)) {
    let at = 12
    const key = keys.map(([color, label]) => {
      const mark = color === "line"
        ? `<path d="M${at + 5} 37v14" stroke="${c.muted}" stroke-width="2" stroke-dasharray="4 3"/>`
        : `<circle cx="${at + 6}" cy="44" r="5.5" fill="${c[color]}"/>`
      const text = `<text x="${at + 17}" y="48.5" fill="${c.muted}">${label}</text>`
      at += 37 + 7 * label.length
      return mark + text
    })
    const rows = points.map((p, i) => {
      const y = top + row * i, mid = y + row / 2, color = c[p.better ? "better" : "worse"]
      return `<g><title>${p.tip}</title><path d="M12 ${y}H${width - 12}" stroke="${c.line}"/>
<text x="12" y="${mid + 4.5}" font-weight="600" fill="${c.ink}">${p.file}</text>
<path d="M${x(1)} ${mid}H${x(p.ratio)}" stroke="${color}" stroke-width="3" stroke-opacity="0.4"/>
<circle cx="${x(p.ratio)}" cy="${mid}" r="7" fill="${color}"/>
<text x="${width - 12}" y="${mid + 4.5}" text-anchor="end" fill="${c.muted}">${p.ratio.toFixed(p.ratio < 1 ? 2 : 1)}x</text></g>`
    })
    mkdirSync(join(here, "charts"), { recursive: true })
    writeFileSync(join(here, "charts", `${name}-${mode}.svg`), [
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${title}" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif" font-size="13">`,
      `<rect width="${width}" height="${height}" fill="${c.bg}"/>`,
      `<text x="12" y="24" font-size="15" font-weight="600" fill="${c.ink}">${title}</text>`,
      ...key,
      ...ticks.map(t => `<text x="${x(t)}" y="${top - 9}" text-anchor="middle" font-size="12" fill="${c.muted}">${t}x</text>`),
      ...rows,
      `<path d="M${x(1)} ${top}V${height - 12}" stroke="${c.muted}" stroke-width="2" stroke-dasharray="5 4"/>`,
      "</svg>\n",
    ].join("\n"))
  }
}

export function draw() {
  const [head, ...lines] = readFileSync(join(here, "results.csv"), "utf8").trim().split("\n").map(l => l.split(","))
  const rows = lines.map(l => Object.fromEntries(l.map((v, i) => [head[i], i ? Number(v) : v])))
  const speed = rows.map(r => {
    const ratio = r.esbuild_fastest_ms / r.fastest_ms
    return { file: r.file, ratio, better: ratio > 1, tip: `${r.file}: this package ${r.fastest_ms} ms, esbuild ${r.esbuild_fastest_ms} ms, the fastest run of each` }
  }).sort((a, b) => b.ratio - a.ratio)
  const memory = rows.map(r => {
    const ratio = r.once_mb / r.esbuild_once_mb
    return { file: r.file, ratio, better: ratio < 1, tip: `${r.file}: this package ${r.once_mb} MB, esbuild ${r.esbuild_once_mb} MB` }
  }).sort((a, b) => a.ratio - b.ratio)
  chart("speed", "Speed of turning one file into JavaScript, compared with esbuild (more is better)",
    [["better", "Faster than esbuild"], ["worse", "Slower than esbuild"], ["line", "The speed of esbuild"]], speed, [1, 2, 3, 5])
  chart("memory", "Peak memory for turning one file into JavaScript, compared with esbuild (less is better)",
    [["better", "Less than esbuild"], ["worse", "More than esbuild"], ["line", "The memory of esbuild"]], memory, [0.25, 0.5, 1])
}

if (process.argv[1] === fileURLToPath(import.meta.url)) draw()
