#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""逐条编译并运行 reference/std-index.json 的 example（rustc --edition 2024）。

用法（在项目根目录）：
    python -X utf8 tools/compile_std_examples.py [--jobs 4]

临时 .rs / .exe 放在项目目录下的临时文件夹，结束后删除。
"""
import argparse
import io
import json
import os
import shutil
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
INDEX = os.path.join(ROOT, 'reference', 'std-index.json')


def check_one(args):
    idx, eid, code, work = args
    rs = os.path.join(work, 'ex_%03d.rs' % idx)
    exe = os.path.join(work, 'ex_%03d.exe' % idx)
    with io.open(rs, 'w', encoding='utf-8', newline='\n') as f:
        f.write(code)
    try:
        p = subprocess.run(['rustc', '--edition', '2024', rs, '-o', exe],
                           stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                           universal_newlines=True, encoding='utf-8', errors='replace',
                           timeout=60)
        if p.returncode != 0:
            return (eid, 'compile', p.stdout[-1500:])
        p = subprocess.run([exe], stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                           universal_newlines=True, encoding='utf-8', errors='replace',
                           timeout=20, cwd=work)
        if p.returncode != 0:
            return (eid, 'run', p.stdout[-1500:])
        return (eid, 'ok', '')
    except subprocess.TimeoutExpired:
        return (eid, 'timeout', '')
    except Exception as exc:
        return (eid, 'error', str(exc))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--jobs', type=int, default=4)
    args = ap.parse_args()
    with io.open(INDEX, encoding='utf-8') as f:
        data = json.load(f)
    entries = data['entries']
    work = tempfile.mkdtemp(prefix='_tmp_std_examples_', dir=ROOT)
    failures = []
    try:
        tasks = [(i, e['id'], e['example'], work) for i, e in enumerate(entries)]
        with ThreadPoolExecutor(max_workers=max(1, args.jobs)) as pool:
            for eid, status, out in pool.map(check_one, tasks):
                if status != 'ok':
                    failures.append((eid, status, out))
                    print('[FAIL] %s (%s)' % (eid, status))
                    print(out)
    finally:
        shutil.rmtree(work, ignore_errors=True)
    print('示例编译运行：%d 条，通过 %d，失败 %d' % (len(entries), len(entries) - len(failures), len(failures)))
    return 1 if failures else 0


if __name__ == '__main__':
    sys.exit(main())
