# 新版《Rust 程序设计语言》中文版（edition 2024）

对照英文新版逐章更新出来的中文本，不是机翻流水线折腾出来的，也不是从头重译——**沿用社区中文版的原译者句子，只把英文新版动过的地方补上、改掉**；英文新增的后半本（第 12–21 章和附录）另按同样口径对照英文翻译。

- 中文底本：`rust-lang-cn/book-cn`（2023 年前后的版本）
- 英文参照：`rust-lang/book` main 分支（前半本 2026-11 抓取，后半本 2026-12 抓取）
- 覆盖范围：书名页、前言、引言、第 1–21 章、附录 A–G
- 规模：111 个 md 文件，约 82.7 万字符、958 个代码块

## 怎么读

**最省事的：双击打开 `html/index.html`**，目录页点进去就能翻。网页版已经有：

- 代码语法高亮（浅色 friendly / 夜间 monokai，右上角按钮切换）
- 每页顶部「← 目录」，底部上一章 / 下一章
- 右上角「查标准库」（或按 `Ctrl+K`）打开可拖动、可缩放的小浮窗，按名字查 179 个常用类型、宏、方法、函数和 trait，给出白话解释、最小例子、书中相关小节和官方文档链接；查的时候正文照常能看、能滚动
- `html/全文合订本.html` 一份到底，Ctrl+F 搜全本
- 站内链接全部走中文文件名，标题带正文锚点，点小标题链接能直接落到对应位置

### 标准库速查（全书版）

点网页右上角的「查标准库」（或按 `Ctrl+K`），会打开一个小浮窗，不锁页面也不铺背景，左边正文照常能看、能点、能滚动。第一次打开默认在右侧，大屏约 500×560、小屏按视口缩小；按住标题栏可以拖动，拖右下角可以改大小，标题栏上的 `−` 能收起面板、`×` 能关闭。位置和大小会记住，换章节也沿用（视口变小会自动夹回屏幕内）；标题栏和右下角都支持方向键调整（按住 Shift 更快）。输入方法名、类型名或 trait 名就能即时筛选，例如 `push_str`、`String`、`Clone`。结果可以按类别（类型、宏、trait、方法等）筛；在章节页还能切到「本章相关」，只看正文提到的条目。每条结果会列出完整名字、白话解释、可直接运行的最小例子、注意点，以及书中讲它的位置和官方文档链接；还能从「相关条目」跳来跳去；函数签名和最小例子各有「复制」按钮。

全书版共 179 条，落在 66 个章节或附录页，分 8 批整理。其中 `Option::expect`、`str::is_empty` 两条是补充条目（本书正文没有直接调用它们，用 `supplement: true` 标出），不硬算章节落点。**这不是完整的标准库手册，也不能代替官方文档**，每条都链回官方文档。

条目数据在 `reference/std-index.json`，由 `reference/std-parts/part-s*.json` 合并而来；改了数据后重新运行 `python build_html.py` 就会一并生成网页用的 `std-index.js`，只想改速查的话跑 `python -X utf8 tools/build_std_lookup.py` 也行（只更新这三个速查文件）。`tools/merge_std_index.py` 合并数据，`tools/validate_std_index.py` 检查字段和本地 rustdoc 路径/锚点，`tools/compile_std_examples.py` 逐条编译运行例子。样式和交互脚本在 `assets/std-lookup.css`、`assets/std-lookup.js`；`preview/` 里有三张自动验证截图（桌面浅色、桌面夜间、手机），展示的是可拖动小浮窗。

也可以拿 Typora 或 VS Code 打开 `src/` 里的 md 看，代码块、图片都能正常显示。

本目录没配 `book.toml` / `SUMMARY.md`，要自己用 mdBook 生成的话得补一份；日常阅读直接用上面生成好的网页版就行。

## 章节号变了

英文新版在原第 17 章前插了一整章 async/await，所以后半本书编号整体后移一位：

| 内容 | 旧中文版 | 新版中文 |
| --- | --- | --- |
| async / await | 无 | 第 17 章 |
| 面向对象编程特性 | 17 | 18 |
| 模式和匹配 | 18 | 19 |
| 高级特性 | 19 | 20 |
| 最后的项目：多线程 Web 服务器 | 20 | 21 |

前 16 章编号不变。书里所有跨章引用已经按新编号改过。

## 目录

`src/` 下按章分文件，文件名用中文，前面的 `ch04-01` 是章节编号，方便排序也方便对英文原版：

- `书名页.md`、`前言.md`、`ch00-00-简介.md`
- `ch01-*` 入门指南（安装、Hello World、Cargo）
- `ch02-*` 编写猜数字游戏
- `ch03-*` 常见编程概念
- `ch04-*` 认识所有权
- `ch05-*` 使用结构体组织相关联的数据
- `ch06-*` 枚举和模式匹配
- `ch07-*` 包、Crate 和模块
- `ch08-*` 常见集合
- `ch09-*` 错误处理
- `ch10-*` 泛型、trait 和生命周期
- `ch11-*` 编写自动化测试
- `ch12-*` 一个 I/O 项目：构建命令行程序
- `ch13-*` 迭代器与闭包
- `ch14-*` 更多关于 Cargo 和 Crates.io 的内容
- `ch15-*` 智能指针
- `ch16-*` 无畏并发
- `ch17-*` 异步编程
- `ch18-*` 面向对象编程特性
- `ch19-*` 模式与匹配
- `ch20-*` 高级特性
- `ch21-*` 最后的项目：构建多线程 Web 服务器
- `appendix-00-附录.md`、`appendix-01-*` 关键字、`appendix-02-*` 运算符与符号、`appendix-03-*` 可派生的 trait、`appendix-04-*` 实用开发工具、`appendix-05-*` 版本、`appendix-06-*` 本书翻译、`appendix-07-*` 夜间版 Rust
- `img/` 书里的插图（26 张）

## 跟旧中文版比，动了什么

1. **代码**：全部对齐英文新版。比如第 2 章 `rand = "0.10.1"` + `rand::rng().random_range(1..=100)`；`println!("{x}")` 全面改用内联捕获；`edition = "2024"`。后半本按英文新版和线上渲染稿重写代码块，与英文线上版逐块对齐，注释译成中文。
2. **编译器输出**：报错信息、`cargo` 输出、panic 格式、backtrace 全部换新版。
3. **正文**：英文新增的小节补译（Modules Cheat Sheet、`let...else`、`?` 用于 `Option`、`Termination`、整章 async/await 等），英文删掉的段落跟着删，改写过的重译；英文新增的后半本整段翻译。
4. **章号**：跨章引用的编号统一后移（见上表）。

## 质检状态（2026-12-24 收尾）

- 逐文件体检 `qa_file.py`：111 篇全部通过，`total issues: 0`
- `qa.py`：合计问题 0 条
- `check_blocks_vs_online.py`：本地代码块与官方英文线上版逐块比对，骨架不一致总数 0
- 网页版：114 个 HTML（111 篇章 + 目录页 + 合订本 + missing 页），798 条站内链接全部有落点，缺失锚点 0、缺页 0、图片缺失 0；每篇源文件标题数与输出标题数一致
- 标准库速查：`tools/validate_std_index.py` 检查 179 条，0 错误 0 提醒；`tools/compile_std_examples.py` 179/179 个例子通过 `rustc --edition 2024` 编译并运行；headless Chrome 自动检查 75 项全部通过，覆盖非模态浮窗（背景可点击、可滚动）、拖动移动、拖拽缩放和最小尺寸夹紧、收起/展开、位置大小刷新/跨页记忆、窗口变小自动夹回、键盘移动/缩放、`Ctrl+K`/`Esc`、搜索/类别筛选/本章相关/相关条目跳转、签名/示例复制（含回退路径）和手机布局，无 console 报错

说明：

- 译文有脚本体检兜底，但没有经过人工逐句审校，难免有措辞别扭或小疏漏。
- `qa_blocks.py` 是前 11 章旧阶段的检查脚本，它的期望值还是旧的英文注释，会报一堆差异，不作为现行标准；现行用 `qa_file.py` + `qa.py` + `check_blocks_vs_online.py`。
- 个别代码注释保留英文（rustc 输出、URL、`// f64` 类型标注、ASCII 示意图等不能翻的内容）。

## 怎么重新生成 / 复检

```powershell
python build_html.py                # 清空并重建 html/
python qa.py                        # 残留英文、围栏配对检查
python check_blocks_vs_online.py    # 与线上英文版逐块比对
python qa_file.py ch01-01-安装.md   # 单篇逐块体检，可一次传多篇或全部
```

依赖：Python + markdown 3.3.7 + pygments 2.2.0。`build_html.py` 会给中文标题生成中文 id（`slugify_unicode`），同时从 `repo-en/src/` 读英文标题，给同一标题挂上对应的英文 id 作别名，所以英文页内锚点链接也能正常跳转。

## 目录里其他东西

- `repo-en/`、`raw-en/`：英文原书仓库与原始抓取稿；`en-src/`、`repo-zh/`、`raw-zh/`、`zh-src/`：早期中英文源稿
- `en-full/`、`online_cache/`：后半本 63 篇的英文线上渲染稿和页面缓存（由 `get_en_full.py` 抓取，`check_en_full.py` 校验）
- `rename_map.json`：111 篇中英文件名映射；`new_map.json`：新 63 篇的映射（已并入前者）
- `reference/std-index.json`：标准库速查全书版 179 条数据；`reference/std-parts/part-s*.json`：8 批子数据；`reference/std-base.json`：最初的 18 条试做数据；`assets/std-lookup.js`、`assets/std-lookup.css`：网页里的可拖动速查浮窗和样式；`preview/`：自动验证截图
- `TRANSLATION_GUIDE.md`：翻译格式约定；`STATUS.md`：收尾快照
- `tools/merge_std_index.py`、`tools/validate_std_index.py`、`tools/compile_std_examples.py`、`tools/build_std_lookup.py`：全书速查的数据合并、字段/文档核对、示例编译运行、网页文件更新
- `get_en_full.py`、`qa_file.py`、`check_en_full.py`：新阶段加的工具；`build_html.py`：网页生成器
- `src_backup_before_blockfix/`、`src_backup_after_blockfix/`：早年前 11 章代码块返工前后的整份副本，要退版本直接覆盖回 `src/` 即可
- 其余 `fetch_books.py`、`expand.py`、`make_diffs.py`、`fix_blocks.py`、`fix_comments.py`、`rename.py`、`diffs/`、`src_backup_*` 等是前 11 章阶段的脚本和历史存档，保留备查
