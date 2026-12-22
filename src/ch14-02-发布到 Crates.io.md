## 将 crate 发布到 Crates.io

我们曾经在项目中使用 [crates.io](https://crates.io/)<!-- ignore --> 上的包作为依赖，不过你也可以通过发布自己的包来向别人分享代码。[crates.io](https://crates.io/)<!-- ignore --> 上的 crate 注册表分发你包的源代码，所以它主要托管的是开源代码。

Rust 和 Cargo 有一些功能，能让别人更容易找到并使用你发布的包。接下来我们会介绍其中一些功能，然后说明如何发布一个包。

### 编写有用的文档注释

准确的包文档有助于其他用户知道如何以及何时使用它们，所以花些时间编写文档是值得的。第 3 章中我们讨论了如何使用两个斜杠 `//` 来注释 Rust 代码。Rust 还有一种专门用于文档的注释，叫做**文档注释**（*documentation comment*），它会生成 HTML 文档。这些 HTML 展示的是公有 API 项的文档注释内容，面向的是想知道如何**使用**你的 crate 的程序员，而不是你的 crate 是如何**实现**的。

文档注释使用三个斜杠 `///` 而不是两个，并且支持用 Markdown 标记来格式化文本。文档注释就放在它所记录的项的前面。示例 14-1 展示了 `my_crate` 这个 crate 中 `add_one` 函数的文档注释。

<span class="filename">文件名: src/lib.rs</span>

```rust,ignore
/// Adds one to the number given.
///
/// # Examples
///
/// ```
/// let arg = 5;
/// let answer = my_crate::add_one(arg);
///
/// assert_eq!(6, answer);
/// ```
pub fn add_one(x: i32) -> i32 {
    x + 1
}
```

<span class="caption">示例 14-1：一个函数的文档注释</span>

这里，我们描述了 `add_one` 函数做什么，接着用 `Examples` 标题开启一节，然后提供了演示如何使用 `add_one` 函数的代码。运行 `cargo doc` 就可以根据这段文档注释生成 HTML 文档。这个命令会运行 Rust 附带的 `rustdoc` 工具，并把生成的 HTML 文档放到 *target/doc* 目录下。

为了方便，运行 `cargo doc --open` 会为当前 crate 的文档（以及它所有依赖的文档）构建 HTML，并在浏览器中打开结果。导航到 `add_one` 函数，你会看到文档注释里的文本是如何渲染的，如图 14-1 所示。

<img alt="`my_crate` 的 `add_one` 函数所渲染的 HTML 文档" src="img/trpl14-01.png" class="center" />

<span class="caption">图 14-1：`add_one` 函数的 HTML 文档</span>

#### 常用的小节

我们在示例 14-1 中使用了 `# Examples` 这个 Markdown 标题，在 HTML 中创建了一个标题为“Examples”的小节。下面是一些 crate 作者常在文档中使用的其他小节：

- **Panics**：记录了正在写文档的这个函数可能 panic 的情形。不想让程序 panic 的调用者，应该确保自己不会在这些情形下调用这个函数。
- **Errors**：如果函数返回 `Result`，描述可能发生的错误类型，以及什么条件会导致返回这些错误，对调用者会很有帮助，这样他们就能写出针对不同错误做不同处理的代码。
- **Safety**：如果调用这个函数是 `unsafe` 的（我们会在第 20 章讨论不安全性），就应该有一节解释这个函数为什么是不安全的，并说明函数要求调用者遵守的不变条件（invariants）。

大部分文档注释不需要所有这些小节，不过这是一份不错的清单，能提醒你留意用户会想知道你代码的哪些方面。

#### 文档注释作为测试

在文档注释中加入示例代码块，可以帮助演示如何使用你的库，还有一个额外的好处：运行 `cargo test` 时，文档中的代码示例也会被当作测试来运行！没有什么比带示例的文档更好的了。但最糟糕的莫过于示例不能工作，因为自从写完文档之后代码已经改了。如果用示例 14-1 中 `add_one` 函数的文档运行 `cargo test`，我们会在测试结果中看到类似这样的一节：

```text
   Doc-tests my_crate

running 1 test
test src/lib.rs - add_one (line 5) ... ok

test result: ok. 1 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.27s
```

现在，如果我们修改函数或者示例，让示例中的 `assert_eq!` 触发 panic，再运行一次 `cargo test`，就会看到文档测试发现示例和代码已经不同步了！

<!-- 旧标题，不要移除，否则链接可能失效 -->

<a id="commenting-contained-items"></a>

#### 包含项的注释

`//!` 这种风格的文档注释，为**包含**这条注释的项添加文档，而不是为注释**之后**的项添加文档。我们通常在 crate 根文件（按惯例是 *src/lib.rs*）中，或者在模块内部使用这种文档注释，用来为整个 crate 或整个模块提供文档。

例如，要为包含 `add_one` 函数的 `my_crate` crate 添加一段描述其用途的文档，我们把以 `//!` 开头的文档注释加到 *src/lib.rs* 文件的开头，如示例 14-2 所示。

<span class="filename">文件名: src/lib.rs</span>

```rust,ignore
//! # My Crate
//!
//! `my_crate` is a collection of utilities to make performing certain
//! calculations more convenient.

/// Adds one to the number given.
// --snip--
///
/// # Examples
///
/// ```
/// let arg = 5;
/// let answer = my_crate::add_one(arg);
///
/// assert_eq!(6, answer);
/// ```
pub fn add_one(x: i32) -> i32 {
    x + 1
}
```

<span class="caption">示例 14-2：`my_crate` crate 整体的文档</span>

注意，最后一行以 `//!` 开头的内容之后没有任何代码。因为我们是以 `//!` 而不是 `///` 开头写注释的，所以我们记录的是包含这条注释的项，而不是注释后面的项。在这里，那个项就是 *src/lib.rs* 文件，也就是 crate 根。这些注释描述的是整个 crate。

运行 `cargo doc --open` 时，这些注释会显示在 `my_crate` 文档的首页，位于 crate 中公有项列表的上方，如图 14-2 所示。

项内部的文档注释特别适合用来描述 crate 和模块。用它们解释这个容器整体的用途，能帮助用户理解 crate 的组织结构。

<img alt="带有整个 crate 注释的已渲染 HTML 文档" src="img/trpl14-02.png" class="center" />

<span class="caption">图 14-2：`my_crate` 渲染后的文档，其中包含描述整个 crate 的注释</span>

<!-- 旧标题，不要移除，否则链接可能失效 -->

<a id="exporting-a-convenient-public-api-with-pub-use"></a>

### 使用 `pub use` 导出合适的公有 API

发布 crate 时，公有 API 的结构是一个主要需要考虑的问题。使用你 crate 的人没有你这么熟悉它的结构，如果你的 crate 模块层级庞大，他们可能很难找到想用的部分。

第 7 章中我们介绍过如何用 `pub` 关键字让项变为公有，以及如何用 `use` 关键字把项引入作用域。不过，你在开发 crate 时觉得合理的结构，对用户来说未必方便。你可能想把结构体组织成很多层级的嵌套，可是想使用你定义在层级深处的某个类型的人，可能很难发现这个类型的存在。他们还可能会烦：得输入 `use my_crate::some_module::another_module::UsefulType;`，而不是 `use my_crate::UsefulType;`。

好消息是，如果这个结构**不**方便别人从另一个库中使用，你并不需要重新安排内部的代码组织：你可以用 `pub use` 重导出一些项，让公有结构与私有结构不同。**重导出**（*re-exporting*）会把位于某个位置的公有项变成位于另一个位置的公有项，就好像它本来就定义在那个位置一样。

例如，假设我们做了一个名为 `art` 的库，用来给艺术概念建模。这个库里面有两个模块：`kinds` 模块包含 `PrimaryColor` 和 `SecondaryColor` 两个枚举，`utils` 模块包含一个名为 `mix` 的函数，如示例 14-3 所示。

<span class="filename">文件名: src/lib.rs</span>

```rust,noplayground,test_harness
//! # Art
//!
//! A library for modeling artistic concepts.

pub mod kinds {
    /// The primary colors according to the RYB color model.
    pub enum PrimaryColor {
        Red,
        Yellow,
        Blue,
    }

    /// The secondary colors according to the RYB color model.
    pub enum SecondaryColor {
        Orange,
        Green,
        Purple,
    }
}

pub mod utils {
    use crate::kinds::*;

    /// Combines two primary colors in equal amounts to create
    /// a secondary color.
    pub fn mix(c1: PrimaryColor, c2: PrimaryColor) -> SecondaryColor {
        // --snip--
        unimplemented!();
    }
}
```

<span class="caption">示例 14-3：一个 `art` 库，它的项分别组织在 `kinds` 和 `utils` 模块里</span>

图 14-3 展示了这个 crate 用 `cargo doc` 生成的文档首页会是什么样子。

<img alt="`art` crate 的已渲染文档，其中列出了 `kinds` 和 `utils` 模块" src="img/trpl14-03.png" class="center" />

<span class="caption">图 14-3：`art` 的文档首页，其中列出了 `kinds` 和 `utils` 模块</span>

注意，`PrimaryColor` 和 `SecondaryColor` 这两个类型并没有列在首页上，`mix` 函数也没有。我们得点击 `kinds` 和 `utils` 才能看到它们。

另一个依赖这个库的 crate，需要用 `use` 语句把 `art` 中的项引入作用域，而且要指明当前定义的模块结构。示例 14-4 展示了一个使用 `art` crate 中的 `PrimaryColor` 和 `mix` 项的 crate。

<span class="filename">文件名: src/main.rs</span>

```rust,ignore
use art::kinds::PrimaryColor;
use art::utils::mix;

fn main() {
    let red = PrimaryColor::Red;
    let yellow = PrimaryColor::Yellow;
    mix(red, yellow);
}
```

<span class="caption">示例 14-4：一个通过导出内部结构来使用 `art` crate 中各项的 crate</span>

示例 14-4 中这段使用 `art` crate 的代码的作者，得自己弄清楚 `PrimaryColor` 在 `kinds` 模块里，`mix` 在 `utils` 模块里。对正在开发 `art` crate 的人来说，它的模块结构比对这个 crate 的使用者更有意义。对想了解如何使用 `art` crate 的人而言，内部结构并不包含任何有用的信息，反而会造成困惑：使用者得自己搞清楚该去哪里找，还必须在 `use` 语句里写明模块名。

为了把内部组织从公有 API 中去掉，我们可以修改示例 14-3 中 `art` crate 的代码，加上 `pub use` 语句，在顶层重导出这些项，如示例 14-5 所示。

<span class="filename">文件名: src/lib.rs</span>

```rust,ignore
//! # Art
//!
//! A library for modeling artistic concepts.

pub use self::kinds::PrimaryColor;
pub use self::kinds::SecondaryColor;
pub use self::utils::mix;

pub mod kinds {
    // --snip--
    /// The primary colors according to the RYB color model.
    pub enum PrimaryColor {
        Red,
        Yellow,
        Blue,
    }

    /// The secondary colors according to the RYB color model.
    pub enum SecondaryColor {
        Orange,
        Green,
        Purple,
    }
}

pub mod utils {
    // --snip--
    use crate::kinds::*;

    /// Combines two primary colors in equal amounts to create
    /// a secondary color.
    pub fn mix(c1: PrimaryColor, c2: PrimaryColor) -> SecondaryColor {
        SecondaryColor::Orange
    }
}
```

<span class="caption">示例 14-5：添加 `pub use` 语句来重导出项</span>

现在 `cargo doc` 为这个 crate 生成的 API 文档会在首页列出重导出的项并给出链接，如图 14-4 所示，`PrimaryColor` 和 `SecondaryColor` 类型以及 `mix` 函数都更容易找到了。

<img alt="`art` crate 的已渲染文档，首页上列出了重导出的项" src="img/trpl14-04.png" class="center" />

<span class="caption">图 14-4：`art` 的文档首页，其中列出了重导出的项</span>

`art` crate 的用户仍然可以查看并使用示例 14-3 中的内部结构，就像示例 14-4 演示的那样；也可以使用示例 14-5 中更方便的结构，如示例 14-6 所示。

<span class="filename">文件名: src/main.rs</span>

```rust,ignore
use art::PrimaryColor;
use art::mix;

fn main() {
    // --snip--
    let red = PrimaryColor::Red;
    let yellow = PrimaryColor::Yellow;
    mix(red, yellow);
}
```

<span class="caption">示例 14-6：一个使用 `art` crate 中重导出项的程序</span>

在有很多嵌套模块的情况下，用 `pub use` 把类型重导出到顶层，会大大改善使用这个 crate 的人的体验。`pub use` 的另一个常见用法，是把某个依赖在当前 crate 中的定义重导出，让那个 crate 的定义成为你 crate 公有 API 的一部分。

创建一个好用的公有 API 结构，与其说是科学，不如说是艺术，你可以反复调整，找出最适合用户的 API。选用 `pub use` 让你在内部如何组织 crate 这件事上有了灵活性，并把内部结构与呈现给用户的内容解耦。不妨看看你安装过的 crate 的代码，瞧瞧它们的内部结构和公有 API 是不是不一样。

### 设置 Crates.io 账号

在发布任何 crate 之前，你需要在 [crates.io](https://crates.io/)<!-- ignore --> 上创建一个账号，并获取一个 API token。为此，访问 [crates.io](https://crates.io/)<!-- ignore --> 的首页，用 GitHub 账号登录。（目前 GitHub 账号是必须的，不过这个网站将来可能会支持其他创建账号的方式。）登录之后，访问 [https://crates.io/me/](https://crates.io/me/)<!-- ignore --> 上的账号设置页面，获取你的 API key。然后运行 `cargo login` 命令，在提示时粘贴你的 API key，像这样：

```console
$ cargo login
abcdefghijklmnopqrstuvwxyz012345
```

这个命令会告诉 Cargo 你的 API token，并把它保存在本地的 *~/.cargo/credentials.toml* 文件中。注意，这个 token 是保密的：不要把它分享给任何人。如果你因为什么原因把它分享给了别人，应该立即在 [crates.io](https://crates.io/)<!-- ignore --> 上撤销它，并生成一个新的 token。

### 为新 crate 添加元数据

假设你有一个想发布的 crate。发布之前，你需要在 crate 的 *Cargo.toml* 文件的 `[package]` 部分添加一些元数据（metadata）。

你的 crate 需要一个独一无二的名字。在本地开发时，你想把 crate 叫什么都可以。不过 [crates.io](https://crates.io/)<!-- ignore --> 上的 crate 名是先到先得的。一旦某个名字被占用了，其他人就不能再用这个名字发布 crate。在尝试发布 crate 之前，先搜一下你想用的名字。如果这个名字已经被用了，你就得另找一个名字，并修改 *Cargo.toml* 文件中 `[package]` 下的 `name` 字段，用新名字来发布，像这样：

<span class="filename">文件名: Cargo.toml</span>

```toml
[package]
name = "guessing_game"
```

即使你选了一个独一无二的名字，这时运行 `cargo publish` 发布 crate，也会先得到一个警告，然后是一个错误：

```console
$ cargo publish
    Updating crates.io index
warning: manifest has no description, license, license-file, documentation, homepage or repository.
See https://doc.rust-lang.org/cargo/reference/manifest.html#package-metadata for more info.
--snip--
error: failed to publish to registry at https://crates.io

Caused by:
  the remote server responded with an error (status 400 Bad Request): missing or empty metadata fields: description, license. Please see https://doc.rust-lang.org/cargo/reference/manifest.html for more information on configuring these fields
```

之所以会报错，是因为你缺少了一些关键信息：描述和 license 是必须的，这样别人才能知道你的 crate 是做什么的，以及在什么条款下可以使用它。在 *Cargo.toml* 中加上一两句话的描述，因为它会和你的 crate 一起出现在搜索结果里。对于 `license` 字段，你需要给出一个 **license 标识符值**（*license identifier value*）。[Linux 基金会的软件包数据交换（SPDX）][spdx] 列出了这个字段可以使用的标识符。比如，要声明你的 crate 采用 MIT License，就加上 `MIT` 标识符：

<span class="filename">文件名: Cargo.toml</span>

```toml
[package]
name = "guessing_game"
license = "MIT"
```

如果你想使用的 license 不在 SPDX 列表里，就需要把该 license 的文本放在一个文件里，把这个文件包含进项目，然后用 `license-file` 指定这个文件名，而不是使用 `license` 键。

你的项目适合用哪种 license，这方面的建议超出了本书的范围。Rust 社区里很多人给自己的项目用的 license 和 Rust 本身一样，采用的是 `MIT OR Apache-2.0` 双许可。这种做法也说明，你可以用 `OR` 分隔多个 license 标识符，为你的项目指定多个 license。

有了独一无二的名字、版本号、描述和 license，一个准备好发布的项目，它的 *Cargo.toml* 文件大概长这样：

<span class="filename">文件名: Cargo.toml</span>

```toml
[package]
name = "guessing_game"
version = "0.1.0"
edition = "2024"
description = "A fun game where you guess what number the computer has chosen."
license = "MIT OR Apache-2.0"

[dependencies]
```

[Cargo 的文档](https://doc.rust-lang.org/cargo/) 还介绍了其他可以指定的元数据，能确保其他人更容易发现并使用你的 crate。

### 发布到 Crates.io

现在你已经创建了账号，保存了 API token，为 crate 选好了名字，也指定了必需的元数据，可以发布了！发布一个 crate 会把某个特定版本上传到 [crates.io](https://crates.io/)<!-- ignore --> 供别人使用。

要小心，因为发布是**永久的**（*permanent*）。版本永远不能被覆盖，代码也不能被删除，除非在特定情况下。Crates.io 的一个主要目标是充当代码的永久档案，好让所有依赖 [crates.io](https://crates.io/)<!-- ignore --> 上的 crate 的项目都能继续构建。允许删除版本会让这个目标无法实现。不过，你可以发布的 crate 版本数量没有限制。

再次运行 `cargo publish` 命令。这次应该会成功了：

```console
$ cargo publish
    Updating crates.io index
   Packaging guessing_game v0.1.0 (file:///projects/guessing_game)
    Packaged 6 files, 1.2KiB (895.0B compressed)
   Verifying guessing_game v0.1.0 (file:///projects/guessing_game)
   Compiling guessing_game v0.1.0
(file:///projects/guessing_game/target/package/guessing_game-0.1.0)
    Finished `dev` profile [unoptimized + debuginfo] target(s) in 0.19s
   Uploading guessing_game v0.1.0 (file:///projects/guessing_game)
    Uploaded guessing_game v0.1.0 to registry `crates-io`
note: waiting for `guessing_game v0.1.0` to be available at registry
`crates-io`.
You may press ctrl-c to skip waiting; the crate should be available shortly.
   Published guessing_game v0.1.0 at registry `crates-io`
```

恭喜！你现在已经和 Rust 社区分享了代码，任何人都可以轻松地把你的 crate 添加为他们项目的依赖。

### 发布现有 crate 的新版本

当你修改了 crate 并准备好发布新版本时，修改 *Cargo.toml* 文件中指定的 `version` 值，然后重新发布。根据你做的是哪类修改，用 [语义化版本规则][semver] 来决定下一个合适的版本号。接着运行 `cargo publish` 上传新版本。

<!-- 旧标题，不要移除，否则链接可能失效 -->

<a id="removing-versions-from-cratesio-with-cargo-yank"></a>
<a id="deprecating-versions-from-cratesio-with-cargo-yank"></a>

### 从 Crates.io 撤回版本

虽然你不能删除 crate 以前的版本，但可以阻止将来的项目把它们作为新依赖加进来。当某个 crate 版本因为这样或那样的原因坏掉时，这很有用。碰到这种情况，Cargo 支持撤回（yank）某个 crate 版本。

**撤回**（*yanking*）某个版本会阻止新项目依赖那个版本，同时允许所有已经在依赖它的项目继续工作。从本质上说，撤回意味着带 *Cargo.lock* 的项目都不会坏掉，而之后新生成的 *Cargo.lock* 文件不会使用被撤回的版本。

要撤回 crate 的某个版本，就在你之前发布该 crate 的目录中运行 `cargo yank`，并指定想撤回的版本。例如，我们发布了一个名为 `guessing_game` 的 crate，版本是 1.0.1，想把它撤回，就在 `guessing_game` 的项目目录中运行下面的命令：

```console
$ cargo yank --vers 1.0.1
    Updating crates.io index
        Yank guessing_game@1.0.1
```

在命令中加上 `--undo`，也可以撤销撤回，让项目重新可以依赖某个版本：

```console
$ cargo yank --vers 1.0.1 --undo
    Updating crates.io index
      Unyank guessing_game@1.0.1
```

撤回**并不会**删除任何代码。举例来说，它没法删除不小心上传的机密信息。如果发生这种情况，你必须立即重置那些机密信息。

[spdx]: https://spdx.org/licenses/
[semver]: https://semver.org/
