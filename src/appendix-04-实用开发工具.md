## 附录 D：实用开发工具

在本附录中，我们会介绍 Rust 项目提供的一些实用开发工具。我们会聊到自动格式化、快速应用警告修复的方法、一个 linter，以及与 IDE 集成。

### 使用 `rustfmt` 自动格式化

`rustfmt` 工具会按照社区代码风格重新格式化你的代码。很多协作项目都用 `rustfmt` 来避免在“写 Rust 时该用哪种风格”上争论不休：大家都用这个工具来格式化代码。

Rust 的安装默认就包含 `rustfmt`，所以你的系统里应该已经有 `rustfmt` 和 `cargo-fmt` 这两个程序了。这两个命令的关系类似于 `rustc` 和 `cargo`：`rustfmt` 提供更细粒度的控制，而 `cargo-fmt` 了解使用 Cargo 的项目的约定。要格式化任何 Cargo 项目，输入以下命令：

```console
$ cargo fmt
```

运行这条命令会重新格式化当前 crate 中的所有 Rust 代码。它应当只会改变代码风格，而不会改变代码的语义。关于 `rustfmt` 的更多信息，参见[它的文档][rustfmt]。

### 用 `rustfix` 修复代码

`rustfix` 工具随 Rust 安装一起提供，它可以自动修复那些有明确修正方式、且修正结果很可能正是你所期望的编译器警告。你以前多半见过编译器警告。例如，看下面这段代码：

<span class="filename">文件名: src/main.rs</span>

```rust
fn main() {
    let mut x = 42;
    println!("{x}");
}
```

这里，我们把变量 `x` 定义为可变的，但实际上从未修改过它。Rust 会就此警告我们：

```console
$ cargo build
   Compiling myprogram v0.1.0 (file:///projects/myprogram)
warning: variable does not need to be mutable
 --> src/main.rs:2:9
  |
2 |     let mut x = 0;
  |         ----^
  |         |
  |         help: remove this `mut`
  |
  = note: `#[warn(unused_mut)]` on by default
```

警告建议我们去掉 `mut` 关键字。我们可以运行 `cargo fix` 命令，借助 `rustfix` 工具自动采用这条建议：

```console
$ cargo fix
    Checking myprogram v0.1.0 (file:///projects/myprogram)
      Fixing src/main.rs (1 fix)
    Finished dev [unoptimized + debuginfo] target(s) in 0.59s
```

再次查看 *src/main.rs* 时，会看到 `cargo fix` 已经改好了代码：

<span class="filename">文件名: src/main.rs</span>

```rust
fn main() {
    let x = 42;
    println!("{x}");
}
```

现在变量 `x` 是不可变的了，警告也不再出现。

你也可以用 `cargo fix` 命令在不同 Rust 版本之间迁移代码。版本会在[附录 E][editions]<!-- ignore -->中介绍。

### 用 Clippy 获得更多 lint

Clippy 是一组 lint 的集合，用来分析你的代码，帮你发现常见错误并改进 Rust 代码。标准的 Rust 安装中包含 Clippy。

要在任何 Cargo 项目上运行 Clippy 的 lint，输入以下命令：

```console
$ cargo clippy
```

例如，假设你写了一个使用数学常数（比如 pi）近似值的程序，像下面这样：

<span class="filename">文件名: src/main.rs</span>

```rust
fn main() {
    let x = 3.1415;
    let r = 8.0;
    println!("the area of the circle is {}", x * r * r);
}
```

在这个项目上运行 `cargo clippy`，会得到下面这个错误：

```text
error: approximate value of `f{32, 64}::consts::PI` found
 --> src/main.rs:2:13
  |
2 |     let x = 3.1415;
  |             ^^^^^^
  |
  = note: `#[deny(clippy::approx_constant)]` on by default
  = help: consider using the constant directly
  = help: for further information visit https://rust-lang.github.io/rust-clippy/master/index.html#approx_constant
```

这个错误告诉你，Rust 已经定义了一个更精确的 `PI` 常量，如果你改用这个常量，程序会更准确。接下来你便会把代码改成使用 `PI` 常量。

下面的代码不会让 Clippy 报出任何错误或警告：

<span class="filename">文件名: src/main.rs</span>

```rust
fn main() {
    let x = std::f64::consts::PI;
    let r = 8.0;
    println!("the area of the circle is {}", x * r * r);
}
```

关于 Clippy 的更多信息，参见[它的文档][clippy]。

### 使用 `rust-analyzer` 进行 IDE 集成

为了帮助实现 IDE 集成，Rust 社区推荐使用 [`rust-analyzer`][rust-analyzer]<!-- ignore -->。这个工具是一组以编译器为中心的实用工具，它们使用 [Language Server Protocol][lsp]<!-- ignore -->（语言服务器协议）——这是一种让 IDE 和编程语言相互通信的规范。不同的客户端都可以使用 `rust-analyzer`，比如 [Visual Studio Code 的 Rust Analyzer 插件][vscode]。

请访问 `rust-analyzer` 项目的[主页][rust-analyzer]<!-- ignore -->查看安装说明，然后在你所用的 IDE 中安装对语言服务器的支持。这样你的 IDE 就会获得自动补全、跳转到定义和行内错误提示等功能。

[rustfmt]: https://github.com/rust-lang/rustfmt
[editions]: appendix-05-editions.md
[clippy]: https://github.com/rust-lang/rust-clippy
[rust-analyzer]: https://rust-analyzer.github.io
[lsp]: http://langserver.org/
[vscode]: https://marketplace.visualstudio.com/items?itemName=rust-lang.rust-analyzer
