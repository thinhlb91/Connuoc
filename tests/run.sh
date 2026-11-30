#!/bin/bash
# Chạy toàn bộ test (engine dùng chung web/iOS + web). Trong môi trường có proxy: Node đi qua HTTPS_PROXY.
cd "$(dirname "$0")"; export NODE_USE_ENV_PROXY=1 NODE_NO_WARNINGS=1; st=0
for t in "${@:-p1 p2 p3 p4 pz web d1 d2 d3 d4 l1 l2 l3 l4 l5 l6 l7 l8 l9 l10 l11 l12 l13 o1 o2 m1 n1 i1 i2 i3 i4 i5 i6 i7 i8 i9 i10 g1 h1 h2 h3 h4 s1 sh1 fe1}"; do for f in $t; do [ -f "$f.test.js" ] || continue; echo "===== $f"; node "$f.test.js" || st=1; done; done
exit $st
