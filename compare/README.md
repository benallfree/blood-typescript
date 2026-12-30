# Comparison with esbuild

These programs compare this package with esbuild 0.28.2: whether the output is the same, and how much time and memory each needs. The results here are from 2026-12-28.

## Output

`compare.mjs` runs both over the same files with format `.Module`. It then minifies both results with esbuild, so that spaces and names don't count.

| Files | Differ |
|---|---|
| 10,779 `.ts`, `.mts` and `.cts` files from the repositories on one Mac, with their `node_modules` | 226 |
| 334 `.tsx` files from those repositories | 0 |
| 76 small JSX cases in `jsx/` | 0 |

This is why the 226 differ. Except for the decorators, which this package refused at the time, both results do the same:

| Files | Cause |
|---|---|
| 70 | Decorators. esbuild refuses 54 of these files too, with other messages |
| 110 | `module.exports` or `export =` in a file without exports: esbuild wraps the file in a function, this package declares `module` and `exports` at the top |
| 28 | `export var x: T` in a namespace leaves the expression `N.x;`, which only reads it |
| 7 | An enum's constant stays `E.A` where its value is longer than that, to keep the columns, or keeps the expression it was written with |
| 9 | Other names for the same thing: esbuild renames an import that is exported again, or uses a namespace's inner name for it |
| 2 | A file with imports that sets `module.exports`: esbuild sets it on a variable that nothing else sees, this package makes it the default export |

The output for `.CommonJS` can't be compared this way, because the code around the file differs. Node 24 can parse it for all 10,683 files that aren't refused. For `.Module` it can parse all but one, which has `import … assert`.

To repeat it from the top folder of the repository, with the paths of the files in `compare/list.txt`, one per line:

```bash
(cd compare && npm install && ./build.sh)
```

```bash
node compare/compare.mjs compare/list.txt --show 10
```

## Speed and memory

Measured on an M1 Max while other programs kept it busy (load average 41 on 10 cores). esbuild was called as a Go library, so passing data between processes doesn't count. The chart of time shows the fastest runs, because the busy machine affects those least. In the median run, this package is 1.5 to 10.5 times as fast as esbuild.

Time in milliseconds. The median is the middle one of five rounds with 60 runs each, on one thread. The fastest is the shortest run of all, and for esbuild also of rounds with all cores and with Go's garbage collector off.

| File | Lines | Median | esbuild | Fastest | esbuild |
|---|---|---|---|---|---|
| zod `core/schemas.ts` | 4,317 | 1.0 | 4.8 | 0.95 | 2.67 |
| onnxruntime-web `ort-generated.ts`, namespaces and enums | 3,866 | 0.82 | 6.1 | 0.77 | 3.41 |
| hls.js `base-stream-controller.ts` | 1,817 | 0.41 | 3.2 | 0.39 | 1.58 |
| ajv `codegen/index.ts` | 852 | 0.20 | 2.1 | 0.19 | 0.98 |
| `@cloudflare/workers-types`, only types | 6,631 | 1.3 | 1.9 | 1.27 | 1.37 |
| `Shrinking.tsx`, both steps | 1,342 | 0.61 | 3.0 | 0.58 | 1.56 |
| `Titlebar/index.tsx`, both steps | 187 | 0.08 | 0.45 | 0.07 | 0.29 |

Peak memory of the process in MB, as macOS counts it (`peak memory footprint`), the middle one of five runs. esbuild uses one thread.

| File | File only read | esbuild | Turned once | esbuild | 60 times | esbuild |
|---|---|---|---|---|---|---|
| zod `core/schemas.ts` | 1.3 | 4.3 | 2.5 | 8.1 | 3.7 | 12.5 |
| onnxruntime-web `ort-generated.ts` | 1.3 | 4.3 | 2.5 | 9.9 | 3.6 | 16.1 |
| hls.js `base-stream-controller.ts` | 1.2 | 4.1 | 2.0 | 6.9 | 2.8 | 12.6 |
| ajv `codegen/index.ts` | 1.2 | 4.0 | 1.6 | 6.6 | 1.9 | 12.1 |
| `@cloudflare/workers-types` | 1.4 | 4.5 | 2.9 | 6.5 | 4.8 | 10.4 |
| `Shrinking.tsx` | 1.2 | 4.1 | 2.0 | 6.9 | 2.8 | 10.5 |
| `Titlebar/index.tsx` | 1.2 | 4.0 | 1.4 | 5.7 | 1.4 | 10.8 |

To repeat it on macOS, with Go installed and after `compare/build.sh`:

```bash
(cd compare/esbuild-speed && go build -o ../build/esbuild-speed .)
```

```bash
node compare/bench.mjs compare/list.txt
```

The second command writes `results.csv` and draws the charts from it.
