#!/bin/bash
# usage: shot.sh name "query"
S="C:/Users/김진호/AppData/Local/Temp/claude/509de25a1354e886/cc540f47-bc0f-46a8-92ef-8666172c86a7/scratchpad"
"/c/Program Files/Google/Chrome/Application/chrome.exe" --headless=new --user-data-dir="$S/prof" --no-first-run --enable-unsafe-swiftshader --use-angle=swiftshader --window-size=1300,820 --virtual-time-budget=9000 --screenshot="$S/$1.png" "http://localhost:5173/?$2" 2>&1 | grep -iE "error|written" | head -5
