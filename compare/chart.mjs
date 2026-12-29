// Draws the README's bar charts from results.csv: time and peak memory for each file, with this package ("blood") and with esbuild.
// Usage: node chart.mjs. bench.mjs calls it after it has written results.csv.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const here = dirname(fileURLToPath(import.meta.url))
const themes = {
  light: { bg: "#ffffff", ink: "#1f2328", muted: "#59636e", line: "#d8dee4", bars: ["#257de0", "#8c959f"] },
  dark: { bg: "#0d1117", ink: "#f0f6fc", muted: "#9198a1", line: "#30363d", bars: ["#3987e5", "#7d8590"] },
}
const names = ["blood", "esbuild"]
const [width, left, right, top, bar, gap, row] = [760, 250, 690, 84, 14, 2, 46]

// How the first value compares with the second, where less is better.
const compared = (own, other) => own <= other ? `${(other / own).toFixed(1)}x better` : `${(own / other).toFixed(1)}x worse`

// `rows` hold a file and its two values. The bars start at zero and the scale is linear.
function chart(name, title, unit, digits, rows, ticks) {
  const x = v => left + (right - left) * v / Math.max(ticks.at(-1), ...rows.flatMap(r => r.values))
  const bottom = top + row * rows.length
  for (const [mode, c] of Object.entries(themes)) {
    const key = names.map((label, i) =>
      `<rect x="${12 + 80 * i}" y="38" width="12" height="12" rx="2" fill="${c.bars[i]}"/><text x="${30 + 80 * i}" y="48.5" fill="${c.muted}">${label}</text>`)
    const grid = ticks.map(t =>
      `<path d="M${x(t).toFixed(1)} ${top}V${bottom}" stroke="${t ? c.line : c.muted}"/><text x="${x(t).toFixed(1)}" y="${top - 9}" text-anchor="middle" font-size="12" fill="${c.muted}">${t} ${unit}</text>`)
    const bars = rows.flatMap((r, n) => {
      const first = top + row * n + (row - 2 * bar - gap) / 2
      return [
        `<text x="${left - 12}" y="${top + row * (n + 0.5) + 4.5}" text-anchor="end" fill="${c.ink}">${r.file}</text>`,
        ...r.values.map((v, i) => {
          const y = first + i * (bar + gap), w = x(v) - left, round = Math.min(3, w)
          return `<path d="M${left} ${y}h${(w - round).toFixed(1)}a${round} ${round} 0 0 1 ${round} ${round}v${bar - 2 * round}a${round} ${round} 0 0 1 -${round} ${round}H${left}z" fill="${c.bars[i]}"/><text x="${(x(v) + 7).toFixed(1)}" y="${y + 11.5}" font-size="12" fill="${c.ink}" stroke="${c.bg}" stroke-width="4" paint-order="stroke">${v.toFixed(digits)}${i ? "" : ` (${compared(...r.values)})`}</text>`
        }),
      ]
    })
    mkdirSync(join(here, "charts"), { recursive: true })
    writeFileSync(join(here, "charts", `${name}-${mode}.svg`), [
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${bottom + 12}" width="${width}" height="${bottom + 12}" role="img" aria-label="${title}" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif" font-size="13">`,
      `<rect width="${width}" height="${bottom + 12}" fill="${c.bg}"/>`,
      `<text x="12" y="24" font-size="15" font-weight="600" fill="${c.ink}">${title}</text>`,
      ...key, ...grid, ...bars,
      "</svg>\n",
    ].join("\n"))
  }
}

// Round numbers from zero up to the largest value or just below it.
function scale(max) {
  const step = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100].find(s => max / s <= 6) ?? max
  return Array.from({ length: Math.floor(max / step) + 1 }, (_, i) => Number((i * step).toFixed(1)))
}

export function draw() {
  const [head, ...lines] = readFileSync(join(here, "results.csv"), "utf8").trim().split("\n").map(l => l.split(","))
  const rows = lines.map(l => Object.fromEntries(l.map((v, i) => [head[i], i ? Number(v) : v])))
    .sort((a, b) => b.esbuild_fastest_ms - a.esbuild_fastest_ms)
  const pick = column => rows.map(r => ({ file: r.file, values: [r[column], r[`esbuild_${column}`]] }))
  const top = column => scale(Math.max(...pick(column).flatMap(r => r.values)))
  chart("time", "Time to turn one file into JavaScript, in milliseconds (less is better)", "ms", 2, pick("fastest_ms"), top("fastest_ms"))
  chart("memory", "Peak memory to turn one file into JavaScript, in MB (less is better)", "MB", 1, pick("once_mb"), top("once_mb"))
}

if (process.argv[1] === fileURLToPath(import.meta.url)) draw()
