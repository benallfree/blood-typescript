// Runs esbuild's Transform the way `runner` runs the package, with the output kept in memory.
//
//	esbuild-speed speed <list>          times 60 runs of each file named in the list
//	esbuild-speed times <file> <count>  turns one file `count` times, for measuring the memory of the process
//
// With GOMAXPROCS=1 it uses one thread, without it all cores.
package main

import (
	"bytes"
	"fmt"
	"os"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/evanw/esbuild/pkg/api"
)

func read(path string) []byte {
	data, err := os.ReadFile(path)
	if err != nil {
		panic(err)
	}
	return data
}

func turned(src string, path string) api.TransformResult {
	options := api.TransformOptions{
		Loader:      api.LoaderTS,
		Format:      api.FormatESModule,
		Target:      api.ES2022,
		JSXFactory:  "__h",
		JSXFragment: "__Fragment",
		TsconfigRaw: "{}",
	}
	if strings.HasSuffix(path, "x") {
		options.Loader = api.LoaderTSX
	}
	return api.Transform(src, options)
}

func main() {
	if os.Args[1] == "times" {
		src := string(read(os.Args[2]))
		count, err := strconv.Atoi(os.Args[3])
		if err != nil {
			panic(err)
		}
		size := 0
		for range count {
			size += len(turned(src, os.Args[2]).Code)
		}
		fmt.Println(size)
		return
	}
	for _, path := range strings.Fields(string(read(os.Args[2]))) {
		data := read(path)
		src := string(data)
		times := []int64{}
		state := "ok"
		for range 60 {
			from := time.Now()
			made := turned(src, path)
			times = append(times, time.Since(from).Microseconds())
			if len(made.Errors) > 0 {
				state = "refused"
			}
		}
		slices.Sort(times)
		fmt.Printf("%d us at best, %d us in the middle, %d lines, %d bytes, %s: %s\n",
			times[0], times[30], bytes.Count(data, []byte("\n"))+1, len(data), state, path)
	}
}
