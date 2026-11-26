#!/bin/bash
# Mở app iOS "Hồ Sơ Con Nước" bằng Xcode (chạy trên Mac).
#   ./open-xcode.sh  – sinh HoSo.xcodeproj từ project.yml rồi mở Xcode
# Chạy lại sau mỗi lần pull code mới (có tệp Swift mới thì project phải sinh lại).
set -e
cd "$(dirname "$0")"
if ! command -v xcodegen >/dev/null; then
  if command -v brew >/dev/null; then echo "Cài XcodeGen…"; brew install xcodegen
  else echo "Cần XcodeGen: cài Homebrew (https://brew.sh) rồi chạy: brew install xcodegen"; exit 1; fi
fi
xcodegen generate
open HoSo.xcodeproj
echo "Đã mở Xcode. Chọn đội ký (Signing & Capabilities → Team), chọn iPhone ở thanh trên cùng rồi bấm ▶ (⌘R)."
