#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""检查 reference/std-index.json 的结构、交叉引用、章节链接与官方文档链接。

用法（在项目根目录）：
    python -X utf8 tools/validate_std_index.py

只做结构和链接检查；示例代码的编译运行另用 tools/compile_std_examples.py。
"""
import io
import json
import os
import re
import subprocess
import sys
import urllib.parse

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
INDEX = os.path.join(ROOT, 'reference', 'std-index.json')
SRC = os.path.join(ROOT, 'src')

REQUIRED = ['id', 'name', 'fullName', 'kind', 'group', 'owner', 'signature',
            'summary', 'example', 'note', 'keywords', 'docs', 'usedIn', 'related']
KINDS = set(['类型', 'trait', '宏', '固有方法', 'trait 方法', '关联函数', '函数', '常量', '类型别名'])
GROUPS = set(['类型', 'trait', '宏', '方法与函数'])
ID_RE = re.compile(r'^[a-z0-9]+(?:-[a-z0-9]+)*$')
DOC_PREFIX = 'https://doc.rust-lang.org/std/'


def local_doc_root():
    env = os.environ.get('RUSTDOC_HTML_ROOT')
    if env:
        return env
    try:
        out = subprocess.check_output(['rustc', '--print', 'sysroot'],
                                      stderr=subprocess.STDOUT, universal_newlines=True)
        return os.path.join(out.strip(), 'share', 'doc', 'rust', 'html')
    except Exception:
        return None


def main():
    with io.open(INDEX, encoding='utf-8') as f:
        data = json.load(f)
    if not isinstance(data, dict) or not isinstance(data.get('entries'), list):
        print('顶层必须是含 entries 数组的对象', file=sys.stderr)
        return 1
    entries = data['entries']
    errors = []
    warnings = []
    seen = {}
    for i, e in enumerate(entries):
        eid = e.get('id', '<no id>')
        if not isinstance(e, dict):
            errors.append('#%d: 不是对象' % i)
            continue
        if not ID_RE.match(e.get('id', '')):
            errors.append('%s: id 不是 kebab-case' % eid)
        if eid in seen:
            errors.append('id 重复: %s' % eid)
        seen[eid] = e
        for fld in REQUIRED:
            if fld not in e:
                errors.append('%s: 缺字段 %s' % (eid, fld))
        for fld in ('name', 'fullName', 'owner', 'signature', 'summary', 'example',
                    'note', 'docs'):
            if not isinstance(e.get(fld), str) or not e.get(fld, '').strip():
                errors.append('%s: %s 为空' % (eid, fld))
        if e.get('kind') not in KINDS:
            errors.append('%s: kind 不在允许值内: %r' % (eid, e.get('kind')))
        if e.get('group') not in GROUPS:
            errors.append('%s: group 不在允许值内: %r' % (eid, e.get('group')))
        kws = e.get('keywords')
        if not isinstance(kws, list) or not kws:
            errors.append('%s: keywords 为空' % eid)
        else:
            if len(kws) < 4 or len(kws) > 10:
                warnings.append('%s: keywords 数量 %d（规范 4–10）' % (eid, len(kws)))
            if len(set(kws)) != len(kws):
                warnings.append('%s: keywords 有重复' % eid)
        rel = e.get('related')
        if not isinstance(rel, list):
            errors.append('%s: related 不是数组' % eid)
        else:
            if len(rel) < 2 or len(rel) > 5:
                warnings.append('%s: related 数量 %d（规范 2–5）' % (eid, len(rel)))
            if len(set(rel)) != len(rel):
                warnings.append('%s: related 有重复' % eid)
        used = e.get('usedIn')
        if not isinstance(used, list):
            errors.append('%s: usedIn 不是数组' % eid)
        else:
            if not used and not e.get('supplement'):
                errors.append('%s: usedIn 为空（只有 supplement 条目可以空）' % eid)
            if len(used) > 6:
                warnings.append('%s: usedIn 数量 %d（规范 1–6）' % (eid, len(used)))
            seen_used = set()
            for u in used:
                href = (u or {}).get('href', '') if isinstance(u, dict) else ''
                label = (u or {}).get('label', '') if isinstance(u, dict) else ''
                if not href or not label:
                    errors.append('%s: usedIn 项缺 href/label: %r' % (eid, u))
                    continue
                if href in seen_used:
                    errors.append('%s: usedIn 重复章节 %s' % (eid, href))
                seen_used.add(href)
                if not href.endswith('.html'):
                    errors.append('%s: usedIn href 未以 .html 结尾: %s' % (eid, href))
                    continue
                if not os.path.isfile(os.path.join(SRC, href[:-5] + '.md')):
                    errors.append('%s: usedIn 指向不存在的章节: %s' % (eid, href))
        docs = e.get('docs', '')
        if isinstance(docs, str) and not docs.startswith(DOC_PREFIX):
            errors.append('%s: docs 不是官方 std 链接: %s' % (eid, docs))

    for eid, e in seen.items():
        for rid in (e.get('related') or []):
            if rid not in seen:
                errors.append('%s: related 指向不存在的 id: %s' % (eid, rid))
        if eid in (e.get('related') or []):
            errors.append('%s: related 指向自己' % eid)

    # 本地 rustdoc 能找得到时，核对文档路径与锚点。
    doc_root = local_doc_root()
    if doc_root and os.path.isdir(os.path.join(doc_root, 'std')):
        checked = 0
        for eid, e in seen.items():
            docs = e.get('docs', '')
            if not isinstance(docs, str) or not docs.startswith(DOC_PREFIX):
                continue
            rel = docs[len(DOC_PREFIX):]
            raw_path, sep, anchor = rel.partition('#')
            # 路径解码后再在磁盘上找；锚点保留编码形式，因为 rustdoc 的 id 本身就带 %3C 等编码。
            path = urllib.parse.unquote(raw_path)
            local = os.path.join(doc_root, 'std', path.replace('/', os.sep))
            if not os.path.isfile(local):
                errors.append('%s: 本地文档不存在: %s' % (eid, path))
                continue
            checked += 1
            if sep and anchor:
                with io.open(local, encoding='utf-8', errors='replace') as f:
                    html = f.read()
                # rustdoc 的 id 可能是编码形式，也有可能直接是解码后的形式，两种都认。
                decoded = urllib.parse.unquote(anchor)
                esc = anchor.replace('&', '&amp;').replace('"', '&quot;').replace('<', '&lt;').replace('>', '&gt;')
                if (('id="%s"' % anchor) not in html
                        and ('id="%s"' % decoded) not in html
                        and ('id="%s"' % esc) not in html):
                    errors.append('%s: 本地文档没有锚点 #%s（%s）' % (eid, anchor, path))
        print('本地文档核对：%d 条（根目录 %s）' % (checked, doc_root))
    else:
        warnings.append('找不到本地 rustdoc（%s），跳过文档路径/锚点核对' % doc_root)

    print('条目总数：%d；批次数与 id 数见上' % len(entries))
    print('错误：%d 条；提醒：%d 条' % (len(errors), len(warnings)))
    for line in warnings:
        print('  [提醒] ' + line)
    for line in errors:
        print('  [错误] ' + line)
    return 1 if errors else 0


if __name__ == '__main__':
    sys.exit(main())
