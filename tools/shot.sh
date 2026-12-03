#!/bin/bash
# usage: shot.sh name "query" [WxH]
S="$(cd "$(dirname "$0")" && pwd -W 2>/dev/null || pwd)"
timeout 50 "/c/Program Files/Google/Chrome/Application/chrome.exe" --headless=new --user-data-dir="$S/prof-$1" --no-first-run --enable-unsafe-swiftshader --use-angle=swiftshader --window-size=${3:-1300,820} --virtual-time-budget=9000 --screenshot="$S/$1.png" "http://localhost:5173/?$2" 2>&1 | grep -iE "error|written" | head -5
