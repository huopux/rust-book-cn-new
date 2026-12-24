#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把 reference/std-base.json（第 4 章试做条目）与 reference/std-parts/part-*.json 合并成 std-index.json。

用法（在项目根目录）：
    python -X utf8 tools/merge_std_index.py
"""
import glob
import io
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REF = os.path.join(ROOT, 'reference')


def main():
    base_path = os.path.join(REF, 'std-base.json')
    with io.open(base_path, encoding='utf-8') as f:
        base = json.load(f)
    entries = list(base['entries'])
    seen = {}
    for e in entries:
        seen[e['id']] = 'std-base.json'

    part_paths = sorted(glob.glob(os.path.join(REF, 'std-parts', 'part-*.json')))
    if not part_paths:
        print('没有找到 reference/std-parts/part-*.json', file=sys.stderr)
        return 1

    errors = []
    for path in part_paths:
        name = os.path.basename(path)
        try:
            with io.open(path, encoding='utf-8') as f:
                data = json.load(f)
        except Exception as exc:
            errors.append('%s: 不是合法 JSON（%s）' % (name, exc))
            continue
        if not isinstance(data, list):
            errors.append('%s: 顶层必须是数组' % name)
            continue
        for e in data:
            if not isinstance(e, dict) or not e.get('id'):
                errors.append('%s: 有一条缺少 id' % name)
                continue
            eid = e['id']
            if eid in seen:
                errors.append('%s: id 重复 %s（已在 %s）' % (name, eid, seen[eid]))
                continue
            seen[eid] = name
            entries.append(e)

    if errors:
        for line in errors:
            print(line, file=sys.stderr)
        return 1

    meta = dict(base['meta'])
    meta['title'] = '标准库速查 · 全书版'
    meta['scope'] = '覆盖全书各章常见的 %d 个标准库条目' % len(entries)
    meta['notice'] = ('这是按本书内容整理的速查，不是完整标准库手册；'
                      '每个条目都链回官方文档，官方文档才是最终参考。')

    out = {'meta': meta, 'entries': entries}
    out_path = os.path.join(REF, 'std-index.json')
    with io.open(out_path, 'w', encoding='utf-8', newline='\n') as f:
        json.dump(out, f, ensure_ascii=False, indent=2)
        f.write('\n')
    print('已合并 %d 批，共 %d 条 → %s' % (len(part_paths), len(entries), out_path))
    return 0


if __name__ == '__main__':
    sys.exit(main())
