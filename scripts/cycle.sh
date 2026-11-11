#!/bin/bash
# Corre todos los cruces del ciclo táctico en paralelo
N=${1:-400}
cd "$(dirname "$0")/.."
for pair in "presion corto" "largo presion" "corto largo" "contra ofensivo" "bandas cerrado" "cerrado centro" "presion normal" "ofensivo normal" "corto normal" "largo normal" "contra normal" "bandas normal" "cerrado normal" "centro normal"; do
  npx tsx scripts/cycle.ts $pair $N &
done
wait
