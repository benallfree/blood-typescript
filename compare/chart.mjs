// Draws the README's chart: the time and the peak memory for one file, this package next to esbuild.
// Usage: node chart.mjs <ms> <esbuild ms> <MB> <esbuild MB>. bench.mjs calls it with what it measured.
import { mkdirSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const themes = {
  light: { surface: "#ffffff", ink: "#191919", soft: "#666666", fill: ["#257de0", "#f47230"] },
  dark: { surface: "#191919", ink: "#efefef", soft: "#9c9c9c", fill: ["#338ced", "#e76624"] },
}
const names = ["blood-typescript", "esbuild"]
const [width, height, left, full] = [820, 150, 150, 220]

export function draw(ms, mb) {
  const folder = join(dirname(fileURLToPath(import.meta.url)), "charts")
  mkdirSync(folder, { recursive: true })
  for (const [mode, c] of Object.entries(themes)) {
    const text = (x, y, s, more = "") => `<text x="${x}" y="${y}" ${more}>${s}</text>`
    const panel = (x, title, unit, values) => text(x, 34, title, 'font-size="16" font-weight="600"') + values.map((v, i) => {
      const y = 54 + i * 40, w = v / Math.max(...values) * full
      return (x === left ? text(x - 14, y + 19, names[i], 'text-anchor="end"') : "")
        + `<path d="M${x} ${y}h${(w - 4).toFixed(1)}a4 4 0 0 1 4 4v20a4 4 0 0 1 -4 4h${(4 - w).toFixed(1)}z" fill="${c.fill[i]}"/>`
        + text((x + w + 9).toFixed(1), y + 19, `${v.toFixed(1)} ${unit}`, 'font-weight="600"')
    }).join("\n")
    const label = `Time: ${ms.map((v, i) => `${names[i]} ${v.toFixed(1)} ms`).join(", ")}. Peak memory: ${mb.map((v, i) => `${names[i]} ${v.toFixed(1)} MB`).join(", ")}.`
    writeFileSync(join(folder, `zod-${mode}.svg`), `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${label}" font-family="system-ui, -apple-system, 'Segoe UI', sans-serif" font-size="14" fill="${c.ink}">
<rect width="${width}" height="${height}" rx="8" fill="${c.surface}"/>
${panel(left, "Time", "ms", ms)}
${panel(left + full + 130, "Peak memory", "MB", mb)}
</svg>
`)
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [a, b, c, d] = process.argv.slice(2).map(Number)
  if (![a, b, c, d].every(x => x > 0)) throw new Error("four numbers are needed")
  draw([a, b], [c, d])
}
