## Future 与 async 语法

Rust 异步编程的核心要素是 _future_ 以及 Rust 的 `async` 和 `await` 关键字。

一个 _future_ 是一个值：它现在可能还没有准备好，但将来某个时刻会准备就绪。（同一个概念存在于许多语言中，有时也称为 _任务_（task）或 _承诺_（promise）。）Rust 提供了 `Future` trait 作为构建模块，使不同的异步操作能由不同的数据结构实现，同时共用一套接口。在 Rust 中，future 就是实现了 `Future` trait 的类型。每个 future 都保存着自己的信息：目前取得了多少进展，以及“就绪”意味着什么。

你可以把 `async` 关键字用于块和函数，指明它们可以被中断，也可以在之后恢复。在 async 块或 async 函数中，可以用 `await` 关键字来 _等待一个 future_（也就是等待它准备就绪）。在 async 块或函数中，每一处等待 future 的位置，都是这个块或函数可能暂停并稍后恢复的潜在位置。向 future 查询其值是否已经可用的过程叫作 _轮询_（polling）。

C# 和 JavaScript 等其他语言也把 `async` 和 `await` 关键字用于异步编程。如果你熟悉这些语言，可能会注意到 Rust 处理这些语法的方式有明显不同。这是有原因的，我们很快就会看到！

编写异步 Rust 时，大多数时候我们直接使用 `async` 和 `await` 关键字。Rust 会把它们编译成使用 `Future` trait 的等价代码，就像把 `for` 循环编译成使用 `Iterator` trait 的等价代码一样。不过，正因为 Rust 提供了 `Future` trait，需要时你也可以为自己的数据类型实现它。本章会看到许多函数，它们返回的类型各自提供了 `Future` 的实现。本章末尾会回到这个 trait 的定义，深入探讨它的工作方式；目前这些细节足够我们继续往下走。

这些内容可能显得有点抽象，因此我们来写第一个异步程序：一个简单的网页抓取器。我们从命令行传入两个 URL，并发地获取这两个页面，并返回其中最先完成整个流程的那个页面的结果。这个例子会出现不少新语法，但不用担心——我们会边走边解释你需要知道的一切。

## 我们的第一个异步程序

为了让本章专注学习 async，而不是在生态系统的各个组件之间周旋，我们创建了一个 `trpl` crate（`trpl` 是 “The Rust Programming Language” 的缩写）。它重新导出了你需要的所有类型、trait 和函数，这些主要来自 [`futures`][futures-crate]<!-- ignore --> 和 [`tokio`][tokio]<!-- ignore --> crate。`futures` crate 是 Rust 官方进行异步代码实验的场所，`Future` trait 最早也正是在这里设计的。Tokio 是如今 Rust 中使用最广泛的异步运行时，尤其在 Web 应用中。还有其他优秀的运行时，可能更适合你的用途。`trpl` 底层使用 `tokio` crate，因为它经过了充分测试并且被广泛使用。

在某些情况下，`trpl` 还会重命名或包装原有的 API，让你能专注于与本章相关的细节。如果你想了解这个 crate 具体做了什么，建议查看[它的源代码][crate-source]。从中你可以看到每个重导出项来自哪个 crate，我们还留下大量注释，解释这个 crate 的行为。

创建一个名为 `hello-async` 的二进制项目，并将 `trpl` crate 添加为依赖：

```console
$ cargo new hello-async
$ cd hello-async
$ cargo add trpl
```

现在可以使用 `trpl` 提供的各种组件来编写第一个异步程序了。我们要做一个小型命令行工具，它获取两个网页，从每个页面中取出 `<title>` 元素，然后打印最先完成整个流程的那个页面的标题。

### 定义 page_title 函数

先写一个函数，它接收一个页面 URL 作为参数，向该地址发起请求，并返回 `<title>` 元素的文本（见示例 17-1）。

<span class="filename">文件名: src/main.rs</span>

```rust
extern crate trpl; // mdbook 测试需要

fn main() {
    // TODO：接下来我们会在这里添加代码！
}

use trpl::Html;

async fn page_title(url: &str) -> Option<String> {
    let response = trpl::get(url).await;
    let response_text = response.text().await;
    Html::parse(&response_text)
        .select_first("title")
        .map(|title| title.inner_html())
}
```

<span class="caption">示例 17-1：定义一个异步函数，从 HTML 页面中获取 title 元素</span>

首先定义一个名为 `page_title` 的函数，并用 `async` 关键字标记它。然后调用 `trpl::get` 函数获取传入的 URL，并加上 `await` 关键字等待响应。要获取 `response` 的文本，我们调用它的 `text` 方法，同样用 `await` 关键字等待。这两个步骤都是异步的。对于 `get`，我们必须等待服务器发回响应的第一部分，其中包括 HTTP 头、cookie 等，这些内容可以和响应体分开传输。特别是当响应体很大时，它可能需要一段时间才能全部到达。由于我们要等待响应的 _全部_ 内容到达，`text` 方法也是异步的。

这两个 future 都必须显式地等待，因为 Rust 中的 future 是 _惰性的_：除非你用 `await` 关键字要求它执行，否则它什么也不做。（实际上，如果你使用了 future 却没有等待它，Rust 会给出编译器警告。）这或许会让你想起第 13 章[“用迭代器处理一系列条目”][iterators-lazy]<!-- ignore -->一节的讨论。迭代器也是一样，除非调用其 `next` 方法，否则它什么也不做——无论是直接调用，还是通过 `for` 循环，或通过 `map` 这类在底层使用 `next` 的方法。同样，除非明确要求 future 执行，否则它也不会做什么。正是这种惰性让 Rust 能避免运行还不需要的异步代码。

> 注意：这与我们在第 16 章[“用 spawn 创建新线程”][thread-spawn]<!-- ignore -->一节中使用 `thread::spawn` 时看到的行为不同：传给另一个线程的闭包会立即开始运行。这也不同于许多其他语言处理异步的方式。但对 Rust 来说，这一点对于提供其性能保证很重要，就像迭代器一样。

得到 `response_text` 之后，可以用 `Html::parse` 将它解析为 `Html` 类型的实例。现在我们手上不再是一个原始字符串，而是一个数据类型，可以用它把 HTML 当作更丰富的数据结构来处理。特别是，可以用 `select_first` 方法寻找给定 CSS 选择器的第一个匹配项。传入字符串 `"title"`，如果文档中存在 `<title>` 元素，就会得到第一个。由于可能没有任何匹配的元素，`select_first` 返回 `Option<ElementRef>`。最后，我们使用 `Option::map` 方法：如果 `Option` 中有值，就对它进行处理；如果没有，就什么也不做。（这里也可以用 `match` 表达式，但 `map` 更符合习惯。）在传给 `map` 的函数体中，我们对 `title` 调用 `inner_html` 获取其内容，类型是 `String`。全部做完后，我们得到 `Option<String>`。

注意，Rust 的 `await` 关键字放在被等待表达式的 _后面_，而不是前面。也就是说，它是一个 _后缀_ 关键字。如果你在其他语言中使用过 `async`，可能会不太习惯；但在 Rust 中，这让方法链更容易书写。因此，我们可以修改 `page_title` 的函数体，把 `trpl::get` 和 `text` 函数调用用 `await` 连接起来，如示例 17-2 所示。

<span class="filename">文件名: src/main.rs</span>

```rust
extern crate trpl; // mdbook 测试需要

use trpl::Html;

fn main() {
    // TODO：接下来我们会在这里添加代码！
}

async fn page_title(url: &str) -> Option<String> {
    let response_text = trpl::get(url).await.text().await;
    Html::parse(&response_text)
        .select_first("title")
        .map(|title| title.inner_html())
}
```

<span class="caption">示例 17-2：使用 `await` 关键字串联调用</span>

这样，我们就成功写出了第一个异步函数！在向 `main` 添加调用它的代码之前，我们先进一步谈谈已经写下的内容及其含义。

当 Rust 看到一个用 `async` 关键字标记的 _块_ 时，会将它编译成一个实现了 `Future` trait 的唯一匿名数据类型。当 Rust 看到一个用 `async` 标记的 _函数_ 时，会将它编译成一个非异步函数，其函数体是一个 async 块。async 函数的返回类型，就是编译器为该 async 块创建的匿名数据类型的类型。

因此，编写 `async fn` 等价于编写一个返回该返回类型的 _future_ 的函数。在编译器看来，像示例 17-1 中 `async fn page_title` 这样的函数定义，大致等价于下面这个非异步函数：

```rust
#![allow(unused)]
fn main() {
extern crate trpl; // mdbook 测试需要
use std::future::Future;
use trpl::Html;

fn page_title(url: &str) -> impl Future<Output = Option<String>> {
    async move {
        let text = trpl::get(url).await.text().await;
        Html::parse(&text)
            .select_first("title")
            .map(|title| title.inner_html())
    }
}
}
```

我们来逐一分析转换后版本的各个部分：

- 它使用了第 10 章[“trait 作为参数”][impl-trait]<!-- ignore -->一节中讨论过的 `impl Trait` 语法。
- 返回的值实现了 `Future` trait，其关联类型是 `Output`。注意 `Output` 的类型是 `Option<String>`，与原始 `async fn` 版 `page_title` 的返回类型相同。
- 原函数体中调用的所有代码都被包进了一个 `async move` 块。记住，块是表达式。整个块就是该函数返回的表达式。
- 这个 async 块产出的值类型是 `Option<String>`，正如刚刚所述。这个值与返回类型中的 `Output` 类型一致。这与你见过的其他块没什么不同。
- 新的函数体是一个 `async move` 块，原因在于它如何使用 `url` 参数。（本章后面会更详细地讨论 `async` 与 `async move` 的区别。）

现在可以在 `main` 中调用 `page_title` 了。

<!-- 旧标题，不要移除，否则链接可能失效 -->

<a id ="determining-a-single-pages-title"></a>

### 用运行时执行异步函数

首先，我们获取单个页面的标题，如示例 17-3 所示。可惜这段代码暂时还不能编译。

<span class="filename">文件名: src/main.rs</span>

```rust,ignore,does_not_compile
extern crate trpl; // mdbook 测试需要

use trpl::Html;

async fn main() {
    let args: Vec<String> = std::env::args().collect();
    let url = &args[1];
    match page_title(url).await {
        Some(title) => println!("The title for {url} was {title}"),
        None => println!("{url} had no title"),
    }
}

async fn page_title(url: &str) -> Option<String> {
    let response_text = trpl::get(url).await.text().await;
    Html::parse(&response_text)
        .select_first("title")
        .map(|title| title.inner_html())
}
```

<span class="caption">示例 17-3：在 `main` 中用用户提供的参数调用 `page_title` 函数</span>

获取命令行参数的办法与第 12 章[“接受命令行参数”][cli-args]<!-- ignore -->一节相同。然后我们把 URL 参数传给 `page_title`，并等待结果。由于 future 产出的值是 `Option<String>`，我们用 `match` 表达式根据页面是否有 `<title>` 来打印不同的消息。

我们只能在 async 函数或 async 块中使用 `await` 关键字，而且 Rust 不允许把特殊的 `main` 函数标记为 `async`。

```text
error[E0752]: `main` function is not allowed to be `async`
 --> src/main.rs:6:1
  |
6 | async fn main() {
  | ^^^^^^^^^^^^^^^ `main` function is not allowed to be `async`
```

`main` 不能标记为 `async`，是因为异步代码需要一个 _运行时_（runtime）：一个管理异步代码执行细节的 Rust crate。程序的 `main` 函数可以 _初始化_ 一个运行时，但它 _本身_ 不是运行时。（稍后我们会进一步说明原因。）每个执行异步代码的 Rust 程序，至少有一处要搭建运行时来执行 future。

大多数支持异步的语言都会一并提供运行时，但 Rust 不会。相反，Rust 中有许多不同的异步运行时，它们各自针对目标用途做出不同的取舍。例如，一个拥有许多 CPU 核心和大容量内存的高吞吐量 Web 服务器，与一个单核、内存很少且不能进行堆分配的单片机，需求就完全不同。提供这些运行时的 crate 通常也会提供常见功能的异步版本，例如文件或网络 I/O。

在这里以及本章其余部分，我们将使用 `trpl` crate 的 `block_on` 函数。它接收一个 future 作为参数，并阻塞当前线程，直到这个 future 运行完成。在幕后，调用 `block_on` 会使用 `tokio` crate 建立一个运行时，用它来运行传入的 future（`trpl` crate 的 `block_on` 行为与其他运行时 crate 的 `block_on` 函数类似）。future 完成后，`block_on` 会返回该 future 产出的值。

我们本来可以把 `page_title` 返回的 future 直接传给 `block_on`，等它完成后，再像示例 17-3 中尝试的那样，对得到的 `Option<String>` 进行匹配。然而，本章的大多数示例（以及现实中的大多数异步代码）都不止调用一个异步函数，因此我们改为传入一个 `async` 块，并在其中显式等待 `page_title` 的结果，如示例 17-4 所示。

<span class="filename">文件名: src/main.rs</span>

```rust,should_panic,noplayground
extern crate trpl; // mdbook 测试需要

use trpl::Html;

fn main() {
    let args: Vec<String> = std::env::args().collect();

    trpl::block_on(async {
        let url = &args[1];
        match page_title(url).await {
            Some(title) => println!("The title for {url} was {title}"),
            None => println!("{url} had no title"),
        }
    })
}

async fn page_title(url: &str) -> Option<String> {
    let response_text = trpl::get(url).await.text().await;
    Html::parse(&response_text)
        .select_first("title")
        .map(|title| title.inner_html())
}
```

<span class="caption">示例 17-4：用 `trpl::block_on` 等待一个 async 块</span>

运行这段代码时，我们会得到最初期望的行为：

```console
$ cargo run -- "https://www.rust-lang.org"
    Finished `dev` profile [unoptimized + debuginfo] target(s) in 0.05s
     Running `target/debug/async_await 'https://www.rust-lang.org'`
The title for https://www.rust-lang.org was
            Rust Programming Language
```

呼——我们终于有了能运行的异步代码！不过，在添加让两个网站竞速的代码之前，我们先回头简单看看 future 是如何工作的。

每个 _等待点_（await point）——也就是代码中使用 `await` 关键字的每一处——都是把控制权交还给运行时的位置。为此，Rust 必须跟踪 async 块涉及的状态，这样运行时才能先去做其他工作，等准备好推进原来的 future 时再回来。这是一台看不见的状态机，就好像你编写了下面这样的枚举，用来保存每个等待点处的当前状态：

```rust
#![allow(unused)]
fn main() {
extern crate trpl; // mdbook 测试需要

enum PageTitleFuture<'a> {
    Initial { url: &'a str },
    GetAwaitPoint { url: &'a str },
    TextAwaitPoint { response: trpl::Response },
}
}
```

然而，手工编写在各个状态之间转换的代码既繁琐又容易出错，尤其是在以后还要向代码添加更多功能和状态的时候。幸运的是，Rust 编译器会自动为异步代码创建并管理状态机数据结构。围绕数据结构的常规借用和所有权规则仍然适用，而且编译器还会替我们检查这些规则，并给出有用的错误消息。本章后面我们会处理其中一些情况。

最终，总得有东西来执行这台状态机，而那个东西就是运行时。（这就是为什么查阅运行时的资料时，你可能会看到 _执行器_（executor）这个说法：执行器是运行时中负责执行异步代码的部分。）

现在你就能明白，为什么编译器在示例 17-3 中不让我们把 `main` 本身写成异步函数了。如果 `main` 是异步函数，就需要有另一个东西来管理 `main` 返回的 future 所对应的状态机，但 `main` 已经是程序的起点了！因此，我们在 `main` 中调用 `trpl::block_on`，由它建立运行时，并把 `async` 块返回的 future 运行到结束。

> 注意：有些运行时提供宏，让你 _可以_ 编写异步的 `main` 函数。这些宏会把 `async fn main() { ... }` 改写成普通的 `fn main`，其作用与我们在示例 17-4 中手工完成的一样：调用一个函数，像 `trpl::block_on` 那样把 future 运行到结束。

现在，让我们把这些部分组合起来，看看如何编写并发代码。

<!-- 旧标题，不要移除，否则链接可能失效 -->

<a id="racing-our-two-urls-against-each-other"></a>

### 让两个 URL 并发竞速

在示例 17-5 中，我们用命令行传入的两个不同 URL 调用 `page_title`，并通过选取最先完成的 future 让它们竞速。

<span class="filename">文件名: src/main.rs</span>

```rust,should_panic,noplayground
extern crate trpl; // mdbook 测试需要

use trpl::{Either, Html};

fn main() {
    let args: Vec<String> = std::env::args().collect();

    trpl::block_on(async {
        let title_fut_1 = page_title(&args[1]);
        let title_fut_2 = page_title(&args[2]);

        let (url, maybe_title) =
            match trpl::select(title_fut_1, title_fut_2).await {
                Either::Left(left) => left,
                Either::Right(right) => right,
            };

        println!("{url} returned first");
        match maybe_title {
            Some(title) => println!("Its page title was: '{title}'"),
            None => println!("It had no title."),
        }
    })
}

async fn page_title(url: &str) -> (&str, Option<String>) {
    let response_text = trpl::get(url).await.text().await;
    let title = Html::parse(&response_text)
        .select_first("title")
        .map(|title| title.inner_html());
    (url, title)
}
```

<span class="caption">示例 17-5：调用 `page_title` 处理两个 URL，看看哪个先返回</span>

我们先为每个用户传入的 URL 调用 `page_title`，把得到的 future 分别保存为 `title_fut_1` 和 `title_fut_2`。记住，它们现在还没有执行任何操作，因为 future 是惰性的，而我们还没有等待它们。然后，我们把这两个 future 传给 `trpl::select`，它返回一个值，表明传入的 future 中哪一个最先完成。

> 注意：在底层，`trpl::select` 建立于 `futures` crate 中定义的更通用的 `select` 函数之上。`futures` crate 的 `select` 函数能完成许多 `trpl::select` 无法完成的事，但它也有一些额外的复杂性，目前我们可以先跳过。

任意一个 future 都可能合理地“获胜”，所以返回 `Result` 并不合适。`trpl::select` 返回的是我们之前没见过的类型 `trpl::Either`。`Either` 类型与 `Result` 有些相似，都有两种情况。但与 `Result` 不同，`Either` 并不包含成功或失败的概念。它用 `Left` 和 `Right` 表示“是这个还是那个”：

```rust
#![allow(unused)]
fn main() {
enum Either<A, B> {
    Left(A),
    Right(B),
}
}
```

如果第一个参数对应的 future 获胜，`select` 就返回 `Left`，内含该 future 的输出；如果第二个参数对应的 future 获胜，则返回 `Right`，内含它的输出。这与调用函数时参数出现的顺序一致：第一个参数在第二个参数的左边。

我们还更新了 `page_title`，让它返回传入的同一个 URL。这样，即使最先返回的页面中没有我们能解析出的 `<title>`，我们仍然可以打印有意义的信息。有了这些信息，最后我们再更新 `println!` 的输出，同时说明哪个 URL 最先完成，以及该 URL 对应页面的 `<title>` 是什么（如果有的话）。

现在你已经做出一个小型可用的网页抓取器了！选几个 URL 运行这个命令行工具试试。你可能会发现有些网站总是比另一些更快，而在其他情况下，哪个网站更快会因运行而异。更重要的是，你已经学会了 future 的基本用法，接下来可以更深入地了解 async 能做什么。

[impl-trait]: ch10-02-traits.html#traits-as-parameters
[iterators-lazy]: ch13-02-iterators.html
[thread-spawn]: ch16-01-threads.html#creating-a-new-thread-with-spawn
[cli-args]: ch12-01-accepting-command-line-arguments.html

<!-- TODO: map source link version to version of Rust? -->

[crate-source]: https://github.com/rust-lang/book/tree/main/packages/trpl
[futures-crate]: https://crates.io/crates/futures
[tokio]: https://tokio.rs
