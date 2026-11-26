#!/usr/bin/env bash
# Xem nhanh tình trạng các job: lần chạy gần nhất + vài dòng log cuối.   status.sh [job] [số dòng]
BASE=${CONNUOC_HOME:-/opt/connuoc} LOGD=${CONNUOC_LOG:-/var/log/connuoc}
if [ -n "${1:-}" ]; then tail -n "${2:-60}" "$LOGD/$1.log"; exit; fi
printf '%-18s %s\n' JOB 'LẦN CUỐI'
for f in "$BASE"/state/*.last; do [ -e "$f" ] || continue; j=$(basename "$f" .last); printf '%-18s %s%s\n' "$j" "$(cat "$f")" "$(flock -n "$BASE/state/$j.lock" true 2>/dev/null || echo '  (đang chạy)')"; done
echo; echo "Lịch: crontab -l -u connuoc · Log: $LOGD/<job>.log · Chạy tay: sudo -u connuoc $BASE/bin/connuoc-job <job>"
