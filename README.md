# typescript

Turns TypeScript and JSX into JavaScript, as a package for Blood programs (Blood 0.0.25). It needs no capabilities and has no dependencies. Its tests use the QuickJS package, which projects that use this one don't fetch. That package isn't published yet, and `package.blood` names it by a local path, so the tests don't run in a fresh clone.

Every line of the output has the number it had in the source, so errors at run time name the right line without a source map. Code after a removed type stays in its column too, unless something had to be written before it in the line, as for an enum or JSX.

## Use

```blood
deps: [
    Dep {
        name: "typescript"
        source: .Git {
            url: "https://github.com/benallfree/blood-typescript.git"
            rev: "COMMIT"
        }
        caps: []
    }
]
```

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

## Speed

Measured on 2026-12-28 on an M1 Max against esbuild 0.28.2, called as a Go library so that starting a process and passing data don't count. Both turn text in memory into text in memory, 60 times per file. Other programs kept the machine busy (load average about 23 on 10 cores).

"Middle" is the median run on one thread, from the middle one of three rounds. "Fastest" is the shortest run of all, and for esbuild also of rounds with all cores and with Go's garbage collector off. Times are in milliseconds.

| File | Lines | Middle | esbuild, middle | Fastest | esbuild, fastest |
|---|---|---|---|---|---|
| zod `core/schemas.ts` | 4,317 | 1.0 | 5.0 | 0.95 | 2.9 |
| onnxruntime `ort-generated.ts`, namespaces and enums | 3,866 | 0.81 | 6.4 | 0.77 | 3.7 |
| hls.js `base-stream-controller.ts` | 1,817 | 0.42 | 3.2 | 0.39 | 1.7 |
| ajv `codegen/index.ts` | 852 | 0.21 | 2.3 | 0.19 | 1.0 |
| `@cloudflare/workers-types`, only types | 6,631 | 1.4 | 2.1 | 1.28 | 1.37 |
| `Shrinking.tsx`, both steps | 1,342 | 0.62 | 3.1 | 0.58 | 1.6 |
| `Titlebar/index.tsx`, both steps | 187 | 0.08 | 0.43 | 0.07 | 0.28 |

esbuild does more work: it builds a syntax tree and prints the whole file again from it, while this package copies the source and changes parts of it. esbuild can also work on several files at once, which this doesn't measure.

To repeat it, with Go installed and after `./build.sh`:

```bash
cd compare/esbuild-speed && go build -o ../build/esbuild-speed .
```

```bash
compare/build/runner speed list.txt
```

```bash
GOMAXPROCS=1 compare/build/esbuild-speed list.txt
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
