#!/bin/bash
# Mở app iOS native Con Nước bằng Xcode (chạy trên Mac).
#   ./open-xcode.sh  – sinh ConNuoc.xcodeproj từ project.yml rồi mở Xcode
# Chạy lại script sau mỗi lần pull code mới (có tệp Swift mới thì project phải sinh lại).
set -e
cd "$(dirname "$0")"
if ! command -v xcodegen >/dev/null; then
  if command -v brew >/dev/null; then echo "Cài XcodeGen…"; brew install xcodegen
  else echo "Cần XcodeGen: cài Homebrew (https://brew.sh) rồi chạy: brew install xcodegen"; exit 1; fi
fi
[ -s ConNuoc/Resources/engine.js ] || { echo "Thiếu ConNuoc/Resources/engine.js – chạy: cd ../src && python3 build.py"; exit 1; }
xcodegen generate
open ConNuoc.xcodeproj
echo "Đã mở Xcode. Chọn iPhone (máy thật hoặc máy ảo) ở thanh trên cùng rồi bấm ▶ (⌘R)."
