# typescript

Turns TypeScript and JSX into JavaScript, as a package for Blood programs (Blood 0.0.25). It needs no capabilities and has no dependencies. Its tests use the package [quickjs](https://github.com/bloodhq/quickjs), which projects that use this one don't fetch. In a new clone, run `blood pkg fetch` before `blood test`.

It does one part of what [esbuild](https://esbuild.github.io) does. It turns one file at a time into JavaScript, and it doesn't bundle, minify, write source maps or compile for older browsers. [Limits](#limits) lists what is missing within that part.

Every line of the output has the number it had in the source, so errors at run time name the right line without a source map. Code after a removed type stays in its column too, unless something had to be written before it in the line, as for an enum or JSX.

## Install

### Command line

```bash
blood pkg add github:bloodhq/typescript@v0.1.0
```

This adds the package to `package.blood` and records the exact commit in `package.lock`.

### By hand

Add this to `package.blood`:

```blood
deps: [
    Dep {
        name: "typescript"
        source: .Git {
            url: "https://github.com/bloodhq/typescript.git"
            tag: "v0.1.0"
        }
    }
]
```

Then run `blood pkg lock`.

## Use

```blood
let js = typescript.strip("let x: number = 1", "a.ts", .Module)?
```

`strip(src, name, format)` gives the JavaScript for ES2022. `name` is only used in errors. The formats:

- `.Module` keeps `import` and `export`. A file without them that uses `module.exports` gets that as its default export.
- `.Script` keeps them too, but leaves `module.exports` alone.
- `.CommonJS` turns them into `require()` and `exports`, with the `__esModule` rules esbuild uses.

For `.tsx` and `.jsx`, call `typescript.jsx.calls` first and give its result to `strip`:

```blood
let names = typescript.jsx.Names {
    element: "React.createElement"
    fragment: "React.Fragment"
}

let calls = typescript.jsx.calls(src, "a.tsx", names)?
let js = typescript.strip(calls, "a.tsx", .Module)?
```

Each element becomes `element(tag, props, ...children)`. The defaults, with `Names {}`, are `__h` and `__Fragment`. The caller has to provide the functions.

Both fail with `typescript.Bad`: `message` is `<name>:<line>:<column>: <text>` in esbuild's words, and `text`, `line` and `column` hold the parts. Columns count bytes from 1. When `strip` reads the result of `jsx.calls`, its lines are right, but its columns are those of the text that `jsx.calls` wrote.

## Limits

- Decorators are refused: `Decorators are not supported`.
- Types aren't checked.
- Imports that are never used as a value are removed, also from `.jsx` files, as esbuild does for TypeScript.
- `using` stays as it is, and so does the old `import … assert { … }`. The engine has to know them.
- `accessor` works only with a plain name.
- Both steps refuse code nested more than 250 levels deep, with an ordinary error. The worst case needs a stack of 1 MB; 512 KB is too little. Long flat code, such as 100,000 `a +` or `else if`, isn't limited.
- Mistakes that don't stop the parser, such as declaring a name twice, are left to the engine.
- JSX props are written with quoted keys, and the automatic React runtime (`react/jsx-runtime`) isn't there.

### Decorators

Recommendation: don't add them now. 70 of the 10,779 files below have some. 42 of those come with AssemblyScript, which isn't TypeScript, and 21 are xterm's, which need the old `experimentalDecorators`. The other 7 are in 4 projects: dofs, dterm, grpc-js and signal-utils.

If a program needs them, the standard ones (`accessor` and `context` objects) should come first, rewritten as esbuild does it for ES2022: that needs helper functions in the output and a fixed order for class members. `experimentalDecorators` is a separate feature with other rules. Angular, NestJS and TypeORM need it, together with type metadata.

## Compared with esbuild

`compare/` runs the package and esbuild 0.28.2 over the same files and compares the output after esbuild has minified both, so that spaces and names don't count. On 2026-12-28, with format `.Module`:

| Files | Differ |
|---|---|
| 10,779 `.ts`, `.mts` and `.cts` files from the repositories on one Mac, with their `node_modules` | 226 |
| 334 `.tsx` files tracked in those repositories | 0 |
| 76 small JSX cases in `compare/jsx` | 0 |

The BloodBase copy differed in 228 of the first group by the same measure, and in 11 of the last. The session that wrote it had counted 229.

The 226 by cause. The first row is the limit above. In the others the program does the same:

| Files | Cause |
|---|---|
| 70 | Decorators. esbuild refuses 54 of these files too, with other messages |
| 110 | `module.exports` or `export =` in a file without exports: esbuild wraps the file in a function, this package declares `module` and `exports` at the top |
| 28 | `export var x: T` in a namespace leaves the expression `N.x;`, which only reads it |
| 7 | An enum's constant stays `E.A` where its value is longer than that, to keep the columns, or keeps the expression it was written with |
| 9 | Other names for the same thing: esbuild renames an import that is exported again, or uses a namespace's inner name for it |
| 2 | A file with imports that sets `module.exports`: esbuild sets it on a variable that nothing else sees, this package makes it the default export |

Text can't be compared this way for `.CommonJS`, where the wrappers differ. There Node 24 parses the output of all 10,683 files that aren't refused. For `.Module` it parses all but one, which has `import … assert`. The tests run 65 small programs in QuickJS and compare what they log and export with what esbuild's output gave in Node.

To repeat it, with `list.txt` holding one path per line:

```bash
cd compare && npm install && ./build.sh
```

```bash
node compare.mjs list.txt --show 10
```

## Speed and memory

These charts measure one thing: turning a single TypeScript or TSX file into JavaScript. esbuild does much more than that. It also bundles, minifies, writes source maps, handles CSS and compiles for older browsers, and the charts say nothing about any of it. This package has none of those features.

Even in this one task, esbuild does more work. It builds a syntax tree and prints the whole file again from it, while this package copies the source and changes parts of it. esbuild can also work on several files at once, which isn't measured here.

On seven files, this package is 1.1 to 5.2 times as fast as esbuild and uses 0.24 to 0.45 times as much memory. The charts call it "blood", and "2x better" in them means that esbuild takes twice the time or memory.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="compare/charts/time-dark.svg">
  <img src="compare/charts/time-light.svg" alt="Time to turn one file into JavaScript. In proportion, the largest difference is ajv index.ts, 0.19 ms with blood and 0.98 ms with esbuild. The smallest is @cloudflare/workers-types, 1.27 ms and 1.37 ms.">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="compare/charts/memory-dark.svg">
  <img src="compare/charts/memory-light.svg" alt="Peak memory to turn one file into JavaScript. In proportion, the largest difference is ajv index.ts, 1.6 MB with blood and 6.6 MB with esbuild. The smallest is @cloudflare/workers-types, 2.9 MB and 6.5 MB.">
</picture>

Measured on 2026-12-28 on an M1 Max against esbuild 0.28.2, which was called as a Go library so that passing data between processes doesn't count. Other programs kept the machine busy (load average 41 on 10 cores).

The time chart shows the fastest run of each program, because the busy machine affects that least. In the median run, this package is 1.5 to 10.5 times as fast.

The memory is the peak of a small program that reads one file and turns it into JavaScript once. Before it starts on the file, that program takes 1.2 to 1.4 MB with this package and 4.0 to 4.5 MB with esbuild, most of which is Go's runtime.

<details>
<summary>All numbers</summary>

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

</details>

To repeat it on macOS, with Go installed and after `./build.sh`. The second command writes [`compare/results.csv`](compare/results.csv) and draws the charts from it:

```bash
cd compare/esbuild-speed && go build -o ../build/esbuild-speed .
```

```bash
node compare/bench.mjs list.txt
```

## Source

The code comes from BloodBase, the Blood port of PocketOne: branch `bloodbase`, commit `a1a4dc8`, files `src/typescript.blood`, `src/jsx.blood` and `src/typescript_tests.blood`. Changed since then:

- `Bad` has `text`, `line` and `column`, and both steps fail with the same type.
- `jsx.calls` takes the names to call.
- JSX: all 253 named characters instead of 27, elements after `if (…)`, `for (…)` and `while (…)`, types on components (`<List<string> />`), `<const T,>(…) =>`, spaces inside tags, and an error for a stray `>` or `}` in text.
- JSX: deep nesting is an error. Before, it overflowed the stack and ended the program.
- CommonJS: a module that declares its own `module`, `exports` or `require` gets another name for it. Before, the output of 9 files didn't parse.

## License

[MIT](LICENSE). [NOTICE](NOTICE) has the license of esbuild, whose error messages and list of named characters are used here.
