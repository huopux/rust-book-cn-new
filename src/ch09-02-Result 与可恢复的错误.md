## `Result` 与可恢复的错误

大部分错误并没有严重到需要程序完全停止执行。有时，一个函数会因为一个容易理解并做出反应的原因失败。例如，如果因为打开一个并不存在的文件而失败，此时我们可能想要创建这个文件，而不是终止进程。

回忆一下第 2 章 [“使用 `Result` 类型来处理潜在的错误”][handle_failure]<!-- ignore --> 部分中的那个 `Result` 枚举，它定义有如下两个成员，`Ok` 和 `Err`：

[handle_failure]: ch02-00-guessing-game-tutorial.html#使用-result-类型来处理潜在的错误

```rust
#![allow(unused)]
fn main() {
enum Result<T, E> {
    Ok(T),
    Err(E),
}
}
```

`T` 和 `E` 是泛型类型参数；第 10 章会详细介绍泛型。现在你需要知道的就是 `T` 代表成功时返回的 `Ok` 成员中的数据的类型，而 `E` 代表失败时返回的 `Err` 成员中的错误的类型。因为 `Result` 有这些泛型类型参数，我们可以将 `Result` 类型和标准库中为其定义的函数用于很多不同的场景，这些情况中需要返回的成功值和失败值可能会各不相同。

让我们调用一个返回 `Result` 的函数，因为它可能会失败：如示例 9-3 所示打开一个文件：

<span class="filename">文件名: src/main.rs</span>

```rust
use std::fs::File;

fn main() {
    let greeting_file_result = File::open("hello.txt");
}
```

<span class="caption">示例 9-3：打开文件</span>

`File::open` 的返回值类型是 `Result<T, E>`。泛型参数 `T` 被 `File::open` 的实现填充为成功值的类型 `std::fs::File`，也就是一个文件句柄。错误值中使用的 `E` 的类型是 `std::io::Error`。这个返回值类型说明 `File::open` 调用可能会成功并返回一个可以进行读写的文件句柄。这个函数也可能会失败：例如，文件可能并不存在，或者可能没有访问文件的权限。`File::open` 需要一个方式告诉我们是成功还是失败，并同时提供给我们文件句柄或错误信息。而这些信息正是 `Result` 枚举可以提供的。

当 `File::open` 成功的情况下，变量 `greeting_file_result` 的值将会是一个包含文件句柄的 `Ok` 实例。在失败的情况下，`greeting_file_result` 的值会是一个包含更多关于出现了何种错误信息的 `Err` 实例。

我们需要在示例 9-3 的代码中增加根据 `File::open` 返回值进行不同处理的逻辑。示例 9-4 展示了一个使用基本工具（第 6 章学习过的 `match` 表达式）处理 `Result` 的方法：

<span class="filename">文件名: src/main.rs</span>

```rust,should_panic
use std::fs::File;

fn main() {
    let greeting_file_result = File::open("hello.txt");

    let greeting_file = match greeting_file_result {
        Ok(file) => file,
        Err(error) => panic!("Problem opening the file: {error:?}"),
    };
}
```

<span class="caption">示例 9-4：使用 `match` 表达式处理可能会返回的 `Result` 成员</span>

注意与 `Option` 枚举一样，`Result` 枚举和其成员也被导入到了 prelude 中，所以就不需要在 `match` 分支中的 `Ok` 和 `Err` 之前指定 `Result::`。

这里我们告诉 Rust 当结果是 `Ok` 时，返回 `Ok` 成员中的 `file` 值，然后将这个文件句柄赋值给变量 `greeting_file`。`match` 之后，我们可以利用这个文件句柄来进行读写。

`match` 的另一个分支处理从 `File::open` 得到 `Err` 值的情况。在这种情况下，我们选择调用 `panic!` 宏。如果当前目录没有一个叫做 *hello.txt* 的文件，当运行这段代码时会看到如下来自 `panic!` 宏的输出：

```console
$ cargo run
   Compiling error-handling v0.1.0 (file:///projects/error-handling)
    Finished `dev` profile [unoptimized + debuginfo] target(s) in 0.73s
     Running `target/debug/error-handling`

thread 'main' (6018048) panicked at src/main.rs:8:23:
Problem opening the file: Os { code: 2, kind: NotFound, message: "No such file or directory" }
note: run with `RUST_BACKTRACE=1` environment variable to display a backtrace
```

一如既往，此输出准确地告诉了我们到底出了什么错。

### 匹配不同的错误

示例 9-4 中的代码不管 `File::open` 是因为什么原因失败都会 `panic!`。我们真正希望的是对不同的错误原因采取不同的行为：如果 `File::open `因为文件不存在而失败，我们希望创建这个文件并返回新文件的句柄。如果 `File::open` 因为任何其他原因失败，例如没有打开文件的权限，我们仍然希望像示例 9-4 那样 `panic!`。为此，我们增加一个内层 `match` 表达式，如示例 9-5 所示：

<span class="filename">文件名: src/main.rs</span>

```rust,ignore
use std::fs::File;
use std::io::ErrorKind;

fn main() {
    let greeting_file_result = File::open("hello.txt");

    let greeting_file = match greeting_file_result {
        Ok(file) => file,
        Err(error) => match error.kind() {
            ErrorKind::NotFound => match File::create("hello.txt") {
                Ok(fc) => fc,
                Err(e) => panic!("Problem creating the file: {e:?}"),
            },
            _ => {
                panic!("Problem opening the file: {error:?}");
            }
        },
    };
}
```

<span class="caption">示例 9-5：使用不同的方式处理不同类型的错误</span>

`File::open` 返回的 `Err` 成员中的值类型 `io::Error`，它是一个标准库中提供的结构体。这个结构体有一个返回 `io::ErrorKind` 值的 `kind` 方法可供调用。`io::ErrorKind` 是一个标准库提供的枚举，它的成员对应 `io` 操作可能导致的不同错误类型。我们感兴趣的成员是 `ErrorKind::NotFound`，它代表尝试打开的文件并不存在。所以，我们匹配 `greeting_file_result`，不过对于 `error.kind()` 还有一个内层 `match`。

我们希望在内层 `match` 中检查的条件是 `error.kind()` 的返回值是否为 `ErrorKind`的 `NotFound` 成员。如果是，则尝试通过 `File::create` 创建文件。然而因为 `File::create` 也可能会失败，还需要增加一个内层 `match` 语句。当文件不能被打开，会打印出一个不同的错误信息。外层 `match` 的最后一个分支保持不变，这样对任何除了文件不存在的错误会使程序 panic。

> #### 使用 `match` 处理 `Result<T, E>` 的替代方案
>
> 这里有好多 `match`！`match` 表达式非常有用，但也是非常基础的构造。第 13 章会介绍闭包（closure），`Result<T, E>` 上定义的许多方法都会用到闭包。在你的代码中处理 `Result<T, E>` 值时，这些方法可能比使用 `match` 更简洁。
>
> 例如，这里是另一种编写与示例 9-5 相同逻辑的方式，这次使用闭包和 `unwrap_or_else` 方法：
>
> <!-- CAN'T EXTRACT SEE https://github.com/rust-lang/mdBook/issues/1127 -->
>
> ```rust,ignore
> use std::fs::File;
> use std::io::ErrorKind;
> 
> fn main() {
>     let greeting_file = File::open("hello.txt").unwrap_or_else(|error| {
>         if error.kind() == ErrorKind::NotFound {
>             File::create("hello.txt").unwrap_or_else(|error| {
>                 panic!("Problem creating the file: {error:?}");
>             })
>         } else {
>             panic!("Problem opening the file: {error:?}");
>         }
>     });
> }
> ```
>
> 虽然这段代码有着如示例 9-5 一样的行为，但并没有包含任何 `match` 表达式且更容易阅读。在阅读完第 13 章后再回到这个例子，并查看标准库文档中 `unwrap_or_else` 方法都做了什么操作。在处理错误时，还有很多这类方法可以消除大量嵌套的 `match` 表达式。

<!-- Old headings. Do not remove or links may break. -->

<a id="shortcuts-for-panic-on-error-unwrap-and-expect"></a>

#### 出错时 panic 的简写

`match` 能够胜任它的工作，不过它可能有点冗长并且不总能很好地表明其意图。`Result<T, E>` 类型定义了很多辅助方法来处理各种更具体的任务。`unwrap` 方法就是一个简写方法，其实现就类似于我们在示例 9-4 中编写的 `match` 表达式。如果 `Result` 值是 `Ok` 成员，`unwrap` 会返回 `Ok` 中的值。如果 `Result` 是 `Err` 成员，`unwrap` 会为我们调用 `panic!` 宏。这里是一个实践 `unwrap` 的例子：

<span class="filename">文件名: src/main.rs</span>

```rust,should_panic
use std::fs::File;

fn main() {
    let greeting_file = File::open("hello.txt").unwrap();
}
```

如果调用这段代码时不存在 *hello.txt* 文件，我们将会看到一个 `unwrap` 调用 `panic!` 时提供的错误信息：

<!-- manual-regeneration
cd listings/ch09-error-handling/no-listing-04-unwrap
cargo run
copy and paste relevant text
-->

```text
thread 'main' panicked at src/main.rs:4:49:
called `Result::unwrap()` on an `Err` value: Os { code: 2, kind: NotFound, message: "No such file or directory" }
```

还有另一个类似于 `unwrap` 的方法它还允许我们选择 `panic!` 的错误信息：`expect`。使用 `expect` 而不是 `unwrap` 并提供一个好的错误信息可以表明你的意图并更易于追踪 panic 的根源。`expect` 的语法看起来像这样：

<span class="filename">文件名: src/main.rs</span>

```rust,should_panic
use std::fs::File;

fn main() {
    let greeting_file = File::open("hello.txt")
        .expect("hello.txt should be included in this project");
}
```

`expect` 与 `unwrap` 的使用方式一样：返回文件句柄或调用 `panic!` 宏。`expect` 在调用 `panic!` 时使用的错误信息将是我们传递给 `expect` 的参数，而不像 `unwrap` 那样使用默认的 `panic!` 信息。它看起来像这样：

<!-- manual-regeneration
cd listings/ch09-error-handling/no-listing-05-expect
cargo run
copy and paste relevant text
-->

```text
thread 'main' panicked at src/main.rs:5:10:
hello.txt should be included in this project: Os { code: 2, kind: NotFound, message: "No such file or directory" }
```

在生产级别的代码中，大多数 Rustacean 会选择 `expect` 而不是 `unwrap`，并给出更多上下文说明为什么这个操作被期望总是成功。这样，一旦你的假设被证明是错的，你就有更多信息可用于调试。

### 传播错误

当编写一个需要先调用一些可能会失败的操作的函数时，除了在这个函数中处理错误外，还可以选择让调用者知道这个错误并决定该如何处理。这被称为 **传播**（*propagating*）错误，这样能更好地控制代码调用，因为比起你代码所拥有的上下文，调用者可能拥有更多信息或逻辑来决定应该如何处理错误。

例如，示例 9-6 展示了一个从文件中读取用户名的函数。如果文件不存在或不能读取，这个函数会将这些错误返回给调用它的代码：

<span class="filename">文件名: src/main.rs</span>

```rust
#![allow(unused)]
fn main() {
use std::fs::File;
use std::io::{self, Read};

fn read_username_from_file() -> Result<String, io::Error> {
    let username_file_result = File::open("hello.txt");

    let mut username_file = match username_file_result {
        Ok(file) => file,
        Err(e) => return Err(e),
    };

    let mut username = String::new();

    match username_file.read_to_string(&mut username) {
        Ok(_) => Ok(username),
        Err(e) => Err(e),
    }
}
}
```

<span class="caption">示例 9-6：一个函数使用 `match` 将错误返回给代码调用者</span>

这个函数可以用短得多的方式编写，但我们先手动完成大部分工作以便探索错误处理；最后会展示更短的写法。首先让我们看看函数的返回值：`Result<String, io::Error>`。这意味着函数返回一个 `Result<T, E>` 类型的值，其中泛型参数 `T` 的具体类型是 `String`，而 `E` 的具体类型是 `io::Error`。

如果这个函数没有出任何错误成功返回，函数的调用者会收到一个包含 `String` 的 `Ok` 值 —— 函数从文件中读取到的用户名。如果函数遇到任何错误，函数的调用者会收到一个 `Err` 值，它储存了一个包含更多这个问题相关信息的 `io::Error` 实例。这里选择 `io::Error` 作为函数的返回值是因为它正好是函数体中那两个可能会失败的操作的错误返回值：`File::open` 函数和 `read_to_string` 方法。

函数体以调用 `File::open` 函数开头。接着使用与示例 9-4 中类似的 `match` 处理 `Result` 值。如果 `File::open` 成功，模式变量 `file` 中的文件句柄就成为可变变量 `username_file` 的值，函数继续执行。在 `Err` 的情况下，我们不再调用 `panic!`，而是使用 `return` 关键字从函数中完全提早返回，将 `File::open` 返回的错误值（现在位于模式变量 `e` 中）作为这个函数的错误值传回给调用代码。

所以，如果 `username_file` 中有一个文件句柄，函数接着在变量 `username` 中创建一个新的 `String`，并调用 `username_file` 中文件句柄的 `read_to_string` 方法，将文件的内容读取到 `username` 中。`read_to_string` 方法也返回一个 `Result`，因为它也可能会失败，哪怕 `File::open` 已经成功了。所以我们需要另一个 `match` 来处理这个 `Result`：如果 `read_to_string` 成功了，那么这个函数就成功了，并返回文件中的用户名，它现在位于被封装进 `Ok` 的 `username` 中。如果 `read_to_string` 失败了，则像之前处理 `File::open` 的返回值的 `match` 那样返回错误值。不过并不需要显式地写出 `return`，因为这是函数的最后一个表达式。

调用这个函数的代码最终会得到一个包含用户名的 `Ok` 值，或者一个包含 `io::Error` 的 `Err` 值。我们无从得知调用者会如何处理这些值。例如，如果他们得到了一个 `Err` 值，他们可能会选择 `panic!` 并使程序崩溃、使用一个默认的用户名或者从文件之外的地方寻找用户名。我们没有足够的信息知晓调用者具体会如何尝试，所以将所有的成功或失败信息向上传播，让他们选择合适的处理方法。

这种传播错误的模式在 Rust 是如此的常见，以至于 Rust 提供了 `?` 问号运算符来使其更易于处理。

<!-- Old headings. Do not remove or links may break. -->

<a id="a-shortcut-for-propagating-errors-the--operator"></a>

#### `?` 运算符简写

示例 9-7 展示了一个 `read_username_from_file` 的实现，它实现了与示例 9-6 中的代码相同的功能，不过这个实现使用了 `?` 运算符：

<span class="filename">文件名: src/main.rs</span>

```rust
#![allow(unused)]
fn main() {
use std::fs::File;
use std::io::{self, Read};

fn read_username_from_file() -> Result<String, io::Error> {
    let mut username_file = File::open("hello.txt")?;
    let mut username = String::new();
    username_file.read_to_string(&mut username)?;
    Ok(username)
}
}
```

<span class="caption">示例 9-7：一个使用 `?` 运算符向调用者返回错误的函数</span>

`Result` 值之后的 `?` 被定义为与示例 9-6 中定义的处理 `Result` 值的 `match` 表达式有着完全相同的工作方式。如果 `Result` 的值是 `Ok`，这个表达式将会返回 `Ok` 中的值而程序将继续执行。如果值是 `Err`，`Err` 将作为整个函数的返回值，就好像使用了 `return` 关键字一样，这样错误值就被传播给了调用者。

示例 9-6 中的 `match` 表达式与问号运算符所做的有一点不同：`?` 运算符所使用的错误值被传递给了 `from` 函数，它定义于标准库的 `From` trait 中，其用来将错误从一种类型转换为另一种类型。当 `?` 运算符调用 `from` 函数时，收到的错误类型被转换为由当前函数返回类型所指定的错误类型。这在当函数返回单个错误类型来代表所有可能失败的方式时很有用，即使其可能会因很多种原因失败。

例如，我们可以将示例 9-7 中的 `read_username_from_file` 函数改成返回一个我们自定义的、名为 `OurError` 的错误类型。如果我们还定义了 `impl From<io::Error> for OurError` 来从 `io::Error` 构造 `OurError` 的实例，那么 `read_username_from_file` 函数体中的 `?` 运算符调用就会调用 `from` 并转换错误类型，而无需向函数中添加更多代码。

在示例 9-7 的上下文中，`File::open` 调用结尾的 `?` 将会把 `Ok` 中的值返回给变量 `username_file`。如果出现了错误，`?` 运算符会提早返回整个函数并将一些 `Err` 值传播给调用者。同理也适用于 `read_to_string` 调用结尾的 `?`。

`?` 运算符消除了大量样板代码并使得函数的实现更简单。我们甚至可以在 `?` 之后直接使用链式方法调用来进一步缩短代码，如示例 9-8 所示：

<span class="filename">文件名: src/main.rs</span>

```rust
#![allow(unused)]
fn main() {
use std::fs::File;
use std::io::{self, Read};

fn read_username_from_file() -> Result<String, io::Error> {
    let mut username = String::new();

    File::open("hello.txt")?.read_to_string(&mut username)?;

    Ok(username)
}
}
```

<span class="caption">示例 9-8：问号运算符之后的链式方法调用</span>

在 `username` 中创建新的 `String` 被放到了函数开头；这一部分没有变化。我们对 `File::open("hello.txt")?` 的结果直接链式调用了 `read_to_string`，而不再创建变量 `username_file`。仍然需要 `read_to_string` 调用结尾的 `?`，而且当 `File::open` 和 `read_to_string` 都成功没有失败时返回包含用户名 `username` 的 `Ok` 值。其功能再一次与示例 9-6 和示例 9-7 保持一致，不过这是一个与众不同且更符合工程学（ergonomic）的写法。

示例 9-9 展示了使用 `fs::read_to_string` 使其甚至更短的写法：

<span class="filename">文件名: src/main.rs</span>

```rust
#![allow(unused)]
fn main() {
use std::fs;
use std::io;

fn read_username_from_file() -> Result<String, io::Error> {
    fs::read_to_string("hello.txt")
}
}
```

<span class="caption">示例 9-9：使用 `fs::read_to_string` 而不是先打开再读取文件</span>

将文件读取到一个字符串是相当常见的操作，所以 Rust 提供了名为 `fs::read_to_string` 的函数，它会打开文件、新建一个 `String`、读取文件的内容，并将内容放入 `String`，接着返回它。当然，这样做就没有展示所有这些错误处理的机会了，所以我们最初就选择了艰苦的道路。

<!-- Old headings. Do not remove or links may break. -->

<a id="where-the--operator-can-be-used"></a>

#### `?` 运算符可以用在何处

`?` 运算符只能用在返回类型与 `?` 所作用的值相兼容的函数中。这是因为 `?` 运算符被定义为从函数中提早返回一个值，方式与我们在示例 9-6 中定义的 `match` 表达式相同。在示例 9-6 中，`match` 处理的是一个 `Result` 值，提前返回的分支返回了 `Err(e)` 值。函数的返回类型必须是 `Result` 才能与这个 `return` 相兼容。

在示例 9-10 中，让我们看看如果在 `main` 函数中使用 `?` 运算符，而函数的返回类型与 `?` 所作用的值类型不兼容，会得到什么错误。

<span class="filename">文件名: src/main.rs</span>

```rust,ignore,does_not_compile
use std::fs::File;

fn main() {
    let greeting_file = File::open("hello.txt")?;
}
```

<span class="caption">示例 9-10：尝试在返回 `()` 的 `main` 函数中使用 `?`，这将无法编译。</span>

这段代码打开一个文件，这可能会失败。`?` 运算符跟在 `File::open` 返回的 `Result` 值之后，但这个 `main` 函数的返回类型是 `()`，而不是 `Result`。编译这段代码时，会得到如下错误信息：

```console
$ cargo run
   Compiling error-handling v0.1.0 (file:///projects/error-handling)
error[E0277]: the `?` operator can only be used in a function that returns `Result` or `Option` (or another type that implements `FromResidual`)
 --> src/main.rs:4:48
  |
3 | fn main() {
  | --------- this function should return `Result` or `Option` to accept `?`
4 |     let greeting_file = File::open("hello.txt")?;
  |                                                ^ cannot use the `?` operator in a function that returns `()`
  |
help: consider adding return type
  |
3 ~ fn main() -> Result<(), Box<dyn std::error::Error>> {
4 |     let greeting_file = File::open("hello.txt")?;
5 +     Ok(())
  |

For more information about this error, try `rustc --explain E0277`.
error: could not compile `error-handling` (bin "error-handling") due to 1 previous error
```

这个错误指出，我们只能在返回 `Result`、`Option` 或另一个实现了 `FromResidual` 的类型的函数中使用 `?` 运算符。

要修复这个错误，你有两种选择。一种选择是修改函数的返回类型，使其与你使用 `?` 运算符的值相兼容——只要没有其他限制阻止你这么做。另一种选择是使用 `match` 或 `Result<T, E>` 的某个方法，以合适的方式处理 `Result<T, E>`。

错误信息还提到，`?` 也可以用于 `Option<T>` 值。与在 `Result` 上使用 `?` 一样，你只能在返回 `Option` 的函数中在 `Option` 上使用 `?`。`?` 运算符作用于 `Option<T>` 时的行为与作用于 `Result<T, E>` 时类似：如果值是 `None`，`None` 会在那一点提前从函数返回。如果值是 `Some`，`Some` 中的值就是这个表达式的结果值，函数继续执行。示例 9-11 有一个函数示例，它查找给定文本中第一行的最后一个字符。

```rust
fn last_char_of_first_line(text: &str) -> Option<char> {
    text.lines().next()?.chars().last()
}

fn main() {
    assert_eq!(
        last_char_of_first_line("Hello, world\nHow are you today?"),
        Some('d')
    );

    assert_eq!(last_char_of_first_line(""), None);
    assert_eq!(last_char_of_first_line("\nhi"), None);
}
```

<span class="caption">示例 9-11：在 `Option<T>` 值上使用 `?` 运算符</span>

这个函数返回 `Option<char>`，因为那里可能有字符，但也可能没有。这段代码接收 `text` 字符串 slice 参数并调用其上的 `lines` 方法，它返回一个遍历字符串中各行的迭代器。因为这个函数想要检查第一行，所以它对迭代器调用 `next` 来获取迭代器的第一个值。如果 `text` 是空字符串，这次 `next` 调用会返回 `None`，这种情况下我们使用 `?` 停止执行并从 `last_char_of_first_line` 返回 `None`。如果 `text` 不是空字符串，`next` 会返回一个包含 `text` 中第一行字符串 slice 的 `Some` 值。

`?` 提取出这个字符串 slice，我们可以在该字符串 slice 上调用 `chars` 来获得其字符的迭代器。我们关心的是这一行的最后一个字符，所以调用 `last` 返回迭代器中的最后一项。这是一个 `Option`，因为第一行可能是空字符串；例如，如果 `text` 以空行开头但在其他行有字符，比如 `"\nhi"`。不过，如果第一行有最后一个字符，它会以 `Some` 成员返回。中间的 `?` 运算符给了我们一种简洁表达这个逻辑的方式，让我们能在一行内实现这个函数。如果不能对 `Option` 使用 `?` 运算符，我们就得用更多的方法调用或 `match` 表达式来实现这个逻辑。

注意，你可以在返回 `Result` 的函数中对 `Result` 使用 `?` 运算符，也可以在返回 `Option` 的函数中对 `Option` 使用 `?` 运算符，但不能混用。`?` 运算符不会自动把 `Result` 转换成 `Option`，反之亦然；在这些情况下，你可以使用 `Result` 上的 `ok` 方法或 `Option` 上的 `ok_or` 方法来显式地进行转换。

到目前为止，我们用过的所有 `main` 函数都返回 `()`。`main` 函数是特殊的，因为它是可执行程序的入口点和出口点，而且为了让程序按预期运行，它的返回类型是有限制的。

幸运的是，`main` 也可以返回 `Result<(), E>`。示例 9-12 中的代码来自示例 9-10，但我们把 `main` 的返回类型改成了 `Result<(), Box<dyn Error>>`，并在末尾添加了返回值 `Ok(())`。这段代码现在可以编译了。

<span class="filename">文件名: src/main.rs</span>

```rust,ignore
use std::error::Error;
use std::fs::File;

fn main() -> Result<(), Box<dyn Error>> {
    let greeting_file = File::open("hello.txt")?;

    Ok(())
}
```

<span class="caption">示例 9-12：将 `main` 改为返回 `Result<(), E>` 后，就可以在 `Result` 值上使用 `?` 运算符了。</span>

`Box<dyn Error>` 类型是一个 trait 对象，我们会在第 18 章 [“使用 trait 对象来抽象共享行为”][trait-objects]<!-- ignore --> 中讨论。目前，你可以把 `Box<dyn Error>` 理解为“任何类型的错误”。在错误类型为 `Box<dyn Error>` 的 `main` 函数中，允许在 `Result` 值上使用 `?`，因为它允许任何 `Err` 值提前返回。尽管这个 `main` 函数体只会返回 `std::io::Error` 类型的错误，但通过指定 `Box<dyn Error>`，即使之后向 `main` 函数体添加了返回其他错误的代码，这个签名也会继续正确。

当 `main` 函数返回 `Result<(), E>` 时，如果 `main` 返回 `Ok(())`，可执行程序会以值 `0` 退出；如果 `main` 返回 `Err` 值，则会以非零值退出。用 C 编写的可执行程序在退出时会返回整数：成功退出的程序返回整数 `0`，出错的程序返回 `0` 以外的某个整数。Rust 同样从可执行程序返回整数，以兼容这一约定。

`main` 函数可以返回任何实现了 [`std::process::Termination` trait][termination]<!-- ignore --> 的类型，该 trait 包含一个返回 `ExitCode` 的 `report` 函数。关于如何为自己的类型实现 `Termination` trait 的更多信息，请查阅标准库文档。

现在我们讨论过了调用 `panic!` 或返回 `Result` 的细节，是时候回到他们各自适合哪些场景的话题了。

[trait-objects]: ch18-02-trait-objects.html#using-trait-objects-to-abstract-over-shared-behavior
[termination]: https://rustwiki.org/zh-CN/std/process/trait.Termination.html
