// Compares the package with esbuild: node compare.mjs <list> [--format esm|cjs] [--out differences.json] [--show n]
// `list` is a text file with one path per line. Both outputs go through esbuild again, minified, so that only what the
// code does counts; what the package writes in other places than esbuild (class members) is put in one order first.
import * as esbuild from "esbuild"
import { execFile } from "node:child_process"
import { readFile, writeFile, mkdtemp } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { promisify } from "node:util"

const args = process.argv.slice(2)
const option = (name, or) => { const i = args.indexOf(name); return i < 0 ? or : args.splice(i, 2)[1] }
const format = option("--format", "esm"), out = option("--out", ""), show = +option("--show", 0)
const paths = (await readFile(args[0], "utf8")).split("\n").filter(Boolean)
const runner = fileURLToPath(new URL("build/runner", import.meta.url))
const folder = await mkdtemp(join(tmpdir(), "compare-"))
const run = promisify(execFile)

const place = e => `a.ts:${e.location?.line}:${(e.location?.column ?? 0) + 1}: ${e.text}`
const transform = async (code, options) => {
  try { return { code: (await esbuild.transform(code, { sourcefile: "a.ts", target: "es2022", logLevel: "silent", ...options })).code } }
  catch (e) { return { error: e.errors?.length ? place(e.errors[0]) : String(e) } }
}
const theirs = (src, path) => transform(src, { format, tsconfigRaw: "{}", ...(path.endsWith("x") ? { loader: "tsx", jsx: "transform", jsxFactory: "__h", jsxFragment: "__Fragment" } : { loader: "ts" }) })

let time = 0
async function ours(batch, id) {
  const list = join(folder, `${id}.txt`)
  await writeFile(list, batch.join("\n"))
  let bytes
  try { bytes = (await run(runner, [format, list], { encoding: "buffer", maxBuffer: 1 << 30 })).stdout } catch (e) {
    if (batch.length === 1) return [{ error: `crash: ${String(e.stderr).slice(-300)}` }]
    const half = batch.length >> 1
    return [...await ours(batch.slice(0, half), id + "a"), ...await ours(batch.slice(half), id + "b")]
  }
  const all = []
  for (let at = 0; at < bytes.length;) {
    const end = bytes.indexOf(10, at), [word, us, size] = bytes.toString("latin1", at, end).split(" ")
    const text = bytes.toString("utf8", end + 1, end + 1 + +size)
    time += +us
    all.push(word === "ok" ? { code: text } : { error: text })
    at = end + 1 + +size
  }
  return all
}

// Class members in one order: the constructor first. Works on code as esbuild prints it.
function ordered(code) {
  const L = code.replaceAll("/* @__PURE__ */ ", "").split("\n").filter(l => !/^\s*(\/\/|\/\*|\*)/.test(l) && l.trim() !== ";")
  const opens = /\bclass\b.*\{$/, lines = []
  const body = i => {
    const indent = L[i].length - L[i].trimStart().length, close = " ".repeat(indent) + "}", inner = " ".repeat(indent + 2)
    const members = []
    let one = [], k = i + 1
    while (k < L.length && !L[k].startsWith(close)) {
      if (opens.test(L[k])) { const [sub, next] = body(k); one.push(...sub); k = next } else one.push(L[k++])
      const last = one.at(-1)
      if (last.startsWith(inner) && last[indent + 2] !== " " && (last.endsWith(";") || (last.trim()[0] === "}" && !last.endsWith("{")))) { members.push(one); one = [] }
    }
    members.push(one)
    const first = members.filter(m => m[0]?.startsWith(inner + "constructor("))
    return [[L[i], ...first.flat(), ...members.filter(m => !first.includes(m)).flat(), ...(k < L.length ? [L[k]] : [])], k + 1]
  }
  for (let i = 0; i < L.length;) if (opens.test(L[i])) { const [sub, next] = body(i); lines.push(...sub); i = next } else lines.push(L[i++])
  return lines.join("\n")
}

async function one(path, src, b) {
  const a = await theirs(src, path)
  if ("error" in a || "error" in b) return a.error === b.error ? null : { path, kind: "error", esbuild: a.error ?? "accepts it", package: b.error ?? "accepts it" }
  if (src.split("\n").length > b.code.split("\n").length) return { path, kind: "lines" }
  const pretty = await Promise.all([a, b].map(x => transform(x.code, { loader: "js", format: "esm" })))
  if (pretty[1].error) return { path, kind: "unreadable", package: pretty[1].error }
  const [p, q] = pretty.map(x => ordered(x.code ?? ""))
  if (p === q) return null
  // Quotes around keys go first: esbuild picks short names by how often letters occur.
  const same = async (x, y) => {
    const [c, d] = await Promise.all([x, y].map(async z => {
      const plain = await transform(z, { loader: "js", format: "esm", minifySyntax: true, minifyWhitespace: true })
      return transform(plain.code ?? "", { loader: "js", format: "esm", minify: true })
    }))
    return !c.error && c.code === d.code
  }
  if (await same(p, q)) return null
  // Known differences that change nothing for the program, see README.md.
  let cause = "other"
  const reads = /^\s*[\w$]+(\.[\w$]+)?(, [\w$]+\.[\w$]+)*;$/
  if (p.includes("__commonJS") && !q.includes("__commonJS")) cause = "module.exports in a module"
  else if (await same(...[p, q].map(x => x.split("\n").filter(l => !reads.test(l)).join("\n")))) cause = "a read left where a type was"
  return { path, kind: cause, esbuild: p, package: q }
}

const differences = [], begun = Date.now()
const SIZE = 150
for (let i = 0; i < paths.length; i += SIZE) {
  const batch = paths.slice(i, i + SIZE)
  const [sources, made] = await Promise.all([Promise.all(batch.map(p => readFile(p, "utf8"))), ours(batch, i)])
  differences.push(...(await Promise.all(batch.map((p, k) => one(p, sources[k], made[k])))).filter(Boolean))
  if (i % (SIZE * 10) === 0) console.error(`${i + batch.length} of ${paths.length}, ${differences.length} differ, ${((Date.now() - begun) / 1000).toFixed(0)} s`)
}
const kinds = {}
for (const d of differences) {
  const kind = d.kind === "error" ? `esbuild: ${d.esbuild.replace(/^a\.ts:\d+:\d+: /, "")} | package: ${d.package.replace(/^a\.ts:\d+:\d+: /, "")}` : d.kind
  kinds[kind] = (kinds[kind] ?? 0) + 1
}
console.log(`${paths.length} files, ${differences.length} differ`, kinds, `package time ${(time / 1000).toFixed(0)} ms`)
for (const d of differences.slice(0, show)) console.log(d.path, d.kind, !["error", "unreadable"].includes(d.kind) ? "" : `\n  esbuild: ${d.esbuild}\n  package: ${d.package}`)
if (out) await writeFile(out, JSON.stringify(differences, null, 1))
esbuild.stop()
