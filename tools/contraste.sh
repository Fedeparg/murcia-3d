#!/bin/bash
# Todo de una vez: tools/contraste.sh N semilla [x0 y0 x1 y1] -> data/raw/calle/hojas/h1.jpg, h2.jpg... (12 parejas por hoja)
cd "$(dirname "$0")/.."; P=python3; rm -f shots/ct[0-9]*.png; $P tools/contraste.py elige "$@" | tail -n +1; mapfile -t L < <($P tools/contraste.py juego); n=${#L[@]}; t=$(( (n/2+2)/3*2 ))
for i in 0 $t $((2*t)); do [ $i -lt $n ] && timeout 300 node tools/play.mjs "tiempo=despejado&hora=mediodia&radio=350&a=libre&modo=pie" "${L[@]:$i:$t}" 2>&1 | grep -iE "error|fail" | cut -c1-200 & done; wait
for ((a=0,h=1;a<n/2;a+=12,h++)); do $P tools/contraste.py hoja data/raw/calle/hojas/h$h.jpg $a $((a+12)); done
