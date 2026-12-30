# typescript

A Blood package that turns TypeScript and TSX into JavaScript, so a Blood program can run TypeScript files in a JavaScript engine such as [quickjs](https://github.com/bloodhq/quickjs).

## Install

The package needs Blood 0.0.25.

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

The arguments are the source, a file name for error messages, and the format of the output:

- `.Module` keeps `import` and `export`. In a file that has neither and uses `module.exports`, that becomes the default export.
- `.Script` keeps them too, but leaves `module.exports` alone.
- `.CommonJS` turns them into `require()` and `exports`, following esbuild's `__esModule` rules.

The output is ES2022. Every line keeps its number, so an error at run time points to the right line of the TypeScript file.

### TSX and JSX

For `.tsx` and `.jsx` files, call `typescript.jsx.calls` first and give its result to `strip`:

```blood
let names = typescript.jsx.Names {
    element: "React.createElement"
    fragment: "React.Fragment"
}

let calls = typescript.jsx.calls(src, "a.tsx", names)?
let js = typescript.strip(calls, "a.tsx", .Module)?
```

Each element becomes `element(tag, props, ...children)`. With `Names {}` the functions are called `__h` and `__Fragment`. Your program has to provide them.

### Errors

Both functions fail with `typescript.Bad`. Its `message` is `<name>:<line>:<column>: <text>`, and `text`, `line` and `column` hold the parts. Columns count bytes from 1. For TSX and JSX, an error from `strip` has the right line, but its column is the one in the result of `jsx.calls`.

## Limits

- Types aren't checked.
- It works on one file at a time. It doesn't bundle, minify, write source maps or compile for older browsers.
- Decorators of classes and their members stay as they are, so the JavaScript engine has to support standard decorators. Decorators of parameters, which only `experimentalDecorators` allows, are refused with an error.
- React's automatic JSX runtime (`react/jsx-runtime`) isn't supported.
- Imports that are never used as a value are removed, also from `.jsx` files.
- `using` and the old `import … assert { … }` stay as they are, so the JavaScript engine has to support them.
- `accessor` without a decorator works only with a plain name. With a decorator it stays as it is.
- Code nested more than 250 levels deep is refused with an error. Code close to that limit needs a stack of 1 MB.
- Some mistakes, such as declaring a name twice, are only found by the JavaScript engine.

## Compared with esbuild

[esbuild](https://esbuild.github.io) does much more than this package. The charts compare only what both do: turning one TypeScript or TSX file into JavaScript. Even there esbuild does more work, because it prints the whole file again from a syntax tree, while this package copies the source and changes parts of it.

The charts call this package "blood". "2x better" means that esbuild takes twice the time or memory.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="compare/charts/time-dark.svg">
  <img src="compare/charts/time-light.svg" alt="Time to turn one file into JavaScript. In proportion, the largest difference is ajv index.ts, 0.19 ms with blood and 0.98 ms with esbuild. The smallest is @cloudflare/workers-types, 1.27 ms and 1.37 ms.">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="compare/charts/memory-dark.svg">
  <img src="compare/charts/memory-light.svg" alt="Peak memory to turn one file into JavaScript. In proportion, the largest difference is ajv index.ts, 1.6 MB with blood and 6.6 MB with esbuild. The smallest is @cloudflare/workers-types, 2.9 MB and 6.5 MB.">
</picture>

The times are the fastest run of each program on an M1 Max. Before either program starts on a file, blood uses about 1.3 MB of memory and esbuild about 4.2 MB.

The output was compared too. For 10,553 of 10,779 TypeScript files, and for all 334 TSX files, it is the same as esbuild's apart from spaces and names. [`compare/`](compare/README.md) explains the differences, and has all the measurements and how to repeat them.

## Tests

```bash
blood pkg fetch
```

```bash
blood test
```

The first command gets quickjs, which the tests use to run the JavaScript.

## License

[MIT](LICENSE). [NOTICE](NOTICE) has the license of esbuild, whose error messages and list of named characters are used here.
