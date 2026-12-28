// Times esbuild's Transform the way `runner speed` times the package: 60 runs of each file named in a list, with the
// output kept in memory. Usage: GOMAXPROCS=1 esbuild-speed <list>, or without GOMAXPROCS for all cores
package main

import (
	"bytes"
	"fmt"
	"os"
	"slices"
	"strings"
	"time"

	"github.com/evanw/esbuild/pkg/api"
)

func main() {
	list, err := os.ReadFile(os.Args[1])
	if err != nil {
		panic(err)
	}
	for _, path := range strings.Fields(string(list)) {
		data, err := os.ReadFile(path)
		if err != nil {
			panic(err)
		}
		src := string(data)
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
		times := []int64{}
		state := "ok"
		for range 60 {
			from := time.Now()
			made := api.Transform(src, options)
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
