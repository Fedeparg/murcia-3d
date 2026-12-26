#!/bin/bash
# Semáforo: como mucho 3 navegadores a la vez entre todos los que trabajan en el proyecto
mkdir -p /tmp/turno; while :; do for i in 1 2 3; do exec 9>/tmp/turno/$i; if flock -n 9; then "$@"; r=$?; flock -u 9; exit $r; fi; exec 9>&-; done; sleep .5; done
