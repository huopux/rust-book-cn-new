## 包和 crate

模块系统的第一部分，我们将介绍包和 crate。

*crate* 是 Rust 编译器一次考虑的最小代码量。即使你直接运行 `rustc` 而不是 `cargo`，只传入一个源代码文件（就像我们在第 1 章的 [“Rust 程序基础”][basics]<!-- ignore --> 中那样），编译器也会把这个文件当作一个 crate。crate 可以包含模块，而模块也可以定义在随 crate 一起编译的其他文件中，我们会在后面的小节里看到这一点。

一个 crate 可以是两种形式之一：二进制 crate 或库 crate。*二进制 crate* 是可以编译成可执行文件并运行的程序，比如命令行程序或服务器。每个二进制 crate 都必须有一个名为 `main` 的函数，用来定义可执行文件运行时会发生什么。到目前为止我们创建的所有 crate 都是二进制 crate。

*库 crate* 没有 `main` 函数，也不会编译成可执行文件。相反，它们定义的是打算在多个项目之间共享的功能。例如，我们在[第 2 章][rand]<!-- ignore -->中用过的 `rand` crate 就提供了生成随机数的功能。多数情况下，Rustacean 说“crate”时指的是库 crate，并且把“crate”和编程中通用的“库（library）”概念混用。

*crate root* 是一个源文件，Rust 编译器以它为起始点，并构成你的 crate 的根模块（我们将在[“定义模块来控制作用域与私有性”][modules]<!-- ignore -->一节深入解读）。

*包*（*package*）是提供一系列功能的一个或者多个 crate。一个包会包含有一个 *Cargo.toml* 文件，阐述如何去构建这些 crate。其实 Cargo 本身就是一个包，其中包含着用来构建代码的那个命令行工具的二进制 crate。Cargo 这个包里还有一个二进制 crate 所依赖的库 crate。其他项目可以依赖 Cargo 的库 crate，从而使用和 Cargo 命令行工具相同的逻辑。

包中所包含的内容由几条规则来确立。一个包中至多 **只能** 包含一个库 crate（library crate）；包中可以包含任意多个二进制 crate（binary crate）；包中至少包含一个 crate，无论是库的还是二进制的。

让我们来看看创建包的时候会发生什么。首先，我们输入命令 `cargo new my-project`：

```console
$ cargo new my-project
     Created binary (application) `my-project` package
$ ls my-project
Cargo.toml
src
$ ls my-project/src
main.rs
```

运行 `cargo new my-project` 之后，我们用 `ls` 看看 Cargo 生成了什么。在 *my-project* 目录下有一个 *Cargo.toml* 文件，也就是说我们得到了一个包。还有一个 *src* 目录，里面包含 *main.rs*。用文本编辑器打开 *Cargo.toml*，会注意到里面并没有提到 *src/main.rs*。Cargo 遵循的一个约定：*src/main.rs* 就是一个与包同名的二进制 crate 的 crate 根。同样的，Cargo 知道如果包目录中包含 *src/lib.rs*，则包带有与其同名的库 crate，且 *src/lib.rs* 是 crate 根。crate 根文件将由 Cargo 传递给 `rustc` 来实际构建库或者二进制项目。

在此，我们有了一个只包含 *src/main.rs* 的包，意味着它只含有一个名为 `my-project` 的二进制 crate。如果一个包同时含有 *src/main.rs* 和 *src/lib.rs*，则它有两个 crate：一个库和一个二进制项，且名字都与包相同。通过将文件放在 *src/bin* 目录下，一个包可以拥有多个二进制 crate：每个 *src/bin* 下的文件都会被编译成一个独立的二进制 crate。

[basics]: ch01-02-hello-world.html#rust-program-basics
[modules]: ch07-02-defining-modules-to-control-scope-and-privacy.html
[rand]: ch02-00-guessing-game-tutorial.html#生成一个随机数
