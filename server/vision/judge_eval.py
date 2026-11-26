#!/usr/bin/env python3
# Kiểm định "giám khảo" ô nhiễm (Qwen3-VL qua llama.cpp) + đo ảnh nhanh (CLIPSeg, tách rác, điểm CLIP) trên ảnh có nhãn mức 0–4.
# Ghi tệp cases (đầu vào của test l13: tests/fixtures/judge_cases.json) – kết quả cuối do src/lens.js lensSpotResult tính.
#   python3 judge_eval.py nhãn.json ra.json
#     nhãn.json: [{"id": "u1", "path": "ảnh.jpg", "truth": 4, "src": "nguồn / giấy phép"}, …]
#   Cần: dịch vụ VLM (VLM_URL, mặc định http://127.0.0.1:8791), torch + transformers (CLIPSeg tải sẵn trong HF_HOME), mô hình tách rác trong repo.
# Mục tiêu (docs/ONG_KINH.md "Mức ô nhiễm nhìn thấy"): ảnh nặng (nhãn ≥ 3) KHÔNG BAO GIỜ bị báo ≤ 1; ảnh sạch (nhãn 0) không bị báo ≥ 2; lệch ≤ 1 mức.
import json, os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import service as S
from PIL import Image

def main():
    lab = json.load(open(sys.argv[1])); out = sys.argv[2]
    S.load_clipseg(); S.load_trash()
    cases = []
    for it in lab:
        im = Image.open(it['path']).convert('RGB'); im.thumbnail((1024, 1024))
        t = time.time(); sp = S.real_spot(im, [], fast=True); t1 = time.time() - t
        t = time.time(); jd = S.real_judge(im); t2 = time.time() - t
        raw = {k: sp.get(k) for k in ('waterRgb', 'reflect', 'waterFrac', 'trashPct', 'trashBoxes', 'polClip')}
        raw['captionWater'] = None; raw['judge'] = jd
        cases.append({'id': it['id'], 'truth': it['truth'], 'src': it.get('src', ''), 'raw': raw, 'ms': {'spot': round(t1 * 1000), 'judge': round(t2 * 1000)}})
        print('%-14s nhãn %d · AI mức %s · %s · %s · rác %s%% · CLIP %s · %.1f s + %.1f s · %s' % (it['id'], it['truth'], jd.get('level'), jd.get('color'),
              ','.join(jd.get('signs') or []), sp.get('trashPct'), sp.get('polClip'), t1, t2, (jd.get('note') or '')[:90]), flush=True)
    json.dump({'made': time.strftime('%Y-%m-%d'), 'model': os.environ.get('VLM_NAME', 'Qwen3-VL-4B-Instruct Q4_K_M (llama.cpp)'), 'cases': cases},
              open(out, 'w'), ensure_ascii=False, indent=1)

if __name__ == '__main__': main()
