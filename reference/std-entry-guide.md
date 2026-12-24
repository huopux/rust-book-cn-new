# 标准库速查条目数据规范

这份速查服务于《Rust 程序设计语言》中文版读者：收录**本书出现（读到或写到）的常见标准库 API**，不是完整标准库手册。条目按 `reference/std-parts/part-*.json` 分批撰写，最后合并进 `reference/std-index.json`，由现有前端 `assets/std-lookup.js` 展示。

## 文件格式

每个批次写成一个 JSON 数组文件（UTF-8，无 BOM）：

```json
[
  { "id": "...", "name": "...", ... }
]
```

不要写 `meta`、不要写 Markdown 代码围栏。只写你负责的条目，不要动 `reference/std-index.json`、`src/`、`build_html.py` 或其他批次文件。

## 每条目的字段

```json
{
  "id": "string-len",
  "name": "len",
  "fullName": "String::len",
  "kind": "固有方法",
  "group": "方法与函数",
  "owner": "String",
  "signature": "pub fn len(&self) -> usize",
  "summary": "返回 String 的字节长度，不是字符数。",
  "example": "fn main() {\n    let s = String::from(\"你好\");\n    assert_eq!(s.len(), 6);\n}",
  "note": "UTF-8 中一个汉字通常占 3 个字节。想知道字符个数可用 s.chars().count()。",
  "keywords": ["长度", "字节数", "UTF-8", "len"],
  "docs": "https://doc.rust-lang.org/std/string/struct.String.html#method.len",
  "usedIn": [
    {"label": "8.2 使用字符串存储 UTF-8 编码的文本", "href": "ch08-02-使用字符串存储 UTF-8 编码的文本.html"}
  ],
  "related": ["string", "str", "slice-len"]
}
```

字段说明：

- `id`：全小写 kebab-case，必须使用任务清单里给定的 id。
- `name`：短名称（如 `len`、`String`、`println!`）。
- `fullName`：带类型的完整写法（如 `String::len`、`std::fs::read_to_string`、`Iterator::collect`、`println!`）。类型条目的 `fullName` 用文档里的名字（可带 `std::` 路径）。
- `kind`：`类型` / `trait` / `宏` / `固有方法` / `trait 方法` / `关联函数` / `函数` / `常量` / `类型别名` 之一。
- `group`：只允许 `类型` / `trait` / `宏` / `方法与函数` 四个值。
- `owner`：所属类型/trait/模块（如 `String`、`Iterator`、`std::fs`、`std::io::Stdin`）。
- `signature`：尽量与本地稳定版文档一致；可删去泛型默认参数里过于细碎的约束，但参数、返回类型、`self` 形式、`unsafe` 不能写错。宏可以用用法形式如 `println!(格式字符串, 参数...)`，说明它不是普通函数。
- `summary`：1–3 句写给零基础读者的话，说清它做什么、什么时候用。不要只抄英文文档。
- `example`：完整、可独立编译和运行的 Rust 程序（一般带 `fn main()`）。只用标准库，不依赖 `trpl`、`rand`、当前目录文件、网络或环境变量。涉及文件/端口时自己创建临时文件或绑定 `127.0.0.1:0` 并清理。不要用无限循环；不要故意 panic（`panic!`/`todo!`/`unimplemented!` 可放在 `std::panic::catch_unwind` 里验证）。程序应该以断言验证行为。
- `note`：给初学者的注意点、易混点或与本章的关系；至少一句，别空着。
- `keywords`：4–10 个能帮助搜索的中文/英文词，包含 API 名和别名。
- `docs`：官方稳定版文档链接（见下）。**必须能打开到对应项/锚点**。
- `usedIn`：书中真正出现该 API 的章节，1–6 个最相关的即可。`href` 用已生成的 HTML 文件名（如 `ch08-02-使用字符串存储 UTF-8 编码的文本.html`）；`label` 必须用 `_tmp_chapter_map.json` 里对应值（以 `.md` 文件名去掉 `.md` 为键）。可只写文件名，最后我会统一转换。**不要编造章节。**
- `related`：2–5 个相关条目 id（可以用任务清单里任意合法 id；如果相关条目还没建好也没关系，但必须拼写正确）。

## 验证要求

1. 用 `rustc --edition 2024` 编译并运行每个 `example`。工作目录不要依赖工程文件；用临时目录放 `.rs` 文件，验证完删掉。允许 `println!` 输出，但退出码必须是 0。
2. 每个 `docs` 链接检查本地文档是否存在（本地根目录：`C:\Users\xdq\.rustup\toolchains\stable-x86_64-pc-windows-msvc\share\doc\rust\html\`；URL 的 `.../std/` 对应当地 `std/`）。锚点要存在（本地 HTML 的 `id="..."`；URL 里的 `%3C` 等要解码比对）。`Entry` 这类多级模块路径也照此检查。
3. `signature` 对照本地 HTML 的声明；不要凭记忆瞎写。简化可以，但语义和类型不能错。
4. 文件用 Python `json.load(io.open(path, encoding='utf-8'))` 验证能解析、id 唯一、字段齐全，再用 `validate` 脚本交给我。

## 文案风格

- 简体中文，口语但准确；术语第一次出现时顺手解释。
- 每段尽量短；不要写“首先其次”。不要把“unsafe”说成“不安全就是不好”；说清为什么需要。
- 不把 `unwrap` 推广成“错误处理惯例”：提醒它会 panic。
- `usedIn` 以正文和代码实际出现为准；用扫描结果 (`_tmp_scan_out/`) 或直接搜 `src/` 确认。

本地文档根目录（下称 LOCAL_DOC）：
`C:\Users\xdq\.rustup\toolchains\stable-x86_64-pc-windows-msvc\share\doc\rust\html\`

文档 URL 前缀：`https://doc.rust-lang.org/std/`

常见路径示例：

- `String`：`std/string/struct.String.html`；`String::from`：末尾 `#impl-From%3C%26str%3E-for-String`
- `str` 类型与 `str` 的方法：`std/primitive.str.html`、`std/primitive.str.html#method.chars`
- `[T]` / 切片类型与切片的方法：`std/primitive.slice.html`、`std/primitive.slice.html#method.iter`、`#method.sort_by_key`
- `Vec`：`std/vec/struct.Vec.html`、`#method.push`；`HashMap`：`std/collections/struct.HashMap.html`；`Entry`：`std/collections/hash_map/enum.Entry.html#method.or_insert`
- `Option`：`std/option/enum.Option.html#method.unwrap`；`Result`：`std/result/enum.Result.html#method.unwrap`
- `Iterator`：`std/iter/trait.Iterator.html#tymethod.next`、`#method.map`、`#method.collect`；`IntoIterator`：`std/iter/trait.IntoIterator.html`
- `Read`/`Write` methods：`std/io/trait.Read.html#method.read_to_string`、`std/io/trait.Write.html#method.write_all`
- 宏：`std/macro.println.html`、`std/macro.assert_eq.html`、`std/macro.vec.html`
