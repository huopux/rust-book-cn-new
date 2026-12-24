#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把 reference/std-index.json 变成网页可直接加载的 html/std-index.js，并复制前端脚本和样式。

只更新速查相关的三个文件，不用重建整本书。

用法（在项目根目录）：
    python -X utf8 tools/build_std_lookup.py
"""
import io
import json
import os
import shutil
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
INDEX = os.path.join(ROOT, 'reference', 'std-index.json')
OUT = os.path.join(ROOT, 'html')
ASSETS = os.path.join(ROOT, 'assets')


def main():
    if not os.path.isdir(OUT):
        print('html/ 目录不存在：%s' % OUT, file=sys.stderr)
        return 1
    with io.open(INDEX, encoding='utf-8') as f:
        data = json.load(f)
    js_path = os.path.join(OUT, 'std-index.js')
    with io.open(js_path, 'w', encoding='utf-8', newline='\n') as f:
        f.write('window.RUST_STD_INDEX = ' + json.dumps(data, ensure_ascii=False) + ';\n')
    for name in ('std-lookup.js', 'std-lookup.css'):
        shutil.copyfile(os.path.join(ASSETS, name), os.path.join(OUT, name))
    print('已更新 %d 条速查：%s（并复制脚本和样式）' % (len(data['entries']), js_path))
    return 0


if __name__ == '__main__':
    sys.exit(main())
