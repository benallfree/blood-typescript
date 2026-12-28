#!/bin/sh
# Builds compare/build/runner from the sources of this checkout.
set -eu
cd "$(dirname "$0")"
mkdir -p build/src
cp runner/package.blood runner/main.blood ../typescript.blood ../jsx.blood build/src/
cd build/src
timeout 110 "${BLOOD:-$HOME/.blood/bin/blood}" build --release compare.main -o ../runner
