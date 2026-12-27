#!/bin/sh
# Rebuild liquid-glass-engine.js from the verbatim upstream sources.
# Needs an esbuild binary; pass its path as ESBUILD (default: esbuild on PATH).
set -e
cd "$(dirname "$0")/../.."
ESBUILD="${ESBUILD:-esbuild}"
"$ESBUILD" vendor/liquid-glass/entry.ts \
  --bundle --format=iife --global-name=LiquidGlass --target=es2020 \
  --legal-comments=inline --charset=utf8 \
  --banner:js='/*! liquid-glass-engine.js — verbatim WebGL2 Liquid Glass engine from https://github.com/bilalgursen/liquid-glass (commit 2107a389cc0afecacc98e94c3ebb935123eea4d9), MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen. Source: vendor/liquid-glass/ (unmodified engine.ts + dom-snapshot.ts). */' \
  --outfile=liquid-glass-engine.js
