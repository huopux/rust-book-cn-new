## Cargo 工作空间

第 12 章中，我们构建了一个同时包含二进制 crate 和库 crate 的包。随着项目不断开发，你可能会发现库 crate 越来越大，想进一步把包拆分成多个库 crate。Cargo 有一个叫做**工作空间**（*workspaces*）的功能，可以帮你管理多个同时开发的相互关联的包。

### 创建工作空间

**工作空间**（*workspace*）是一组共享同一个 *Cargo.lock* 和输出目录的包。让我们用工作空间来创建一个项目——这里会用很简单的代码，好让我们专注于工作空间的结构。组织工作空间的方式有很多种，我们只展示其中一种常见的方式。这个工作空间里有一个二进制 crate 和两个库 crate。二进制 crate 提供主要功能，并且依赖这两个库。一个库提供 `add_one` 函数，另一个库提供 `add_two` 函数。这三个 crate 将是同一个工作空间的成员。我们先为工作空间新建一个目录：

```console
$ mkdir add
$ cd add
```

接下来，在 *add* 目录中创建 *Cargo.toml* 文件，用来配置整个工作空间。这个文件不会有 `[package]` 部分，而是以 `[workspace]` 部分开头，这样我们就能向工作空间添加成员。我们还会把 `resolver` 的值设为 `"3"`，让工作空间使用 Cargo 解析器算法的最新版本：

<span class="filename">文件名: Cargo.toml</span>

```toml
[workspace]
resolver = "3"
```

接着，在 *add* 目录中运行 `cargo new`，创建 `adder` 二进制 crate：

```console
$ cargo new adder
     Created binary (application) `adder` package
      Adding `adder` as member of workspace at `file:///projects/add`
```

在工作空间里运行 `cargo new`，还会自动把新建的包添加到工作空间 *Cargo.toml* 中 `[workspace]` 定义的 `members` 键里，像这样：

```toml
[workspace]
resolver = "3"
members = ["adder"]
```

到这一步，就可以运行 `cargo build` 构建工作空间了。你的 *add* 目录中的文件应该长这样：

```text
├── Cargo.lock
├── Cargo.toml
├── adder
│   ├── Cargo.toml
│   └── src
│       └── main.rs
└── target
```

工作空间在顶层只有一个 *target* 目录，编译产物都放在那里；`adder` 包并没有自己的 *target* 目录。即使我们在 *adder* 目录里运行 `cargo build`，编译产物仍然会放在 *add/target*，而不是 *add/adder/target*。Cargo 之所以在工作空间里这样组织 *target* 目录，是因为工作空间中的 crate 本来就该相互依赖。如果每个 crate 都有各自的 *target* 目录，那么每个 crate 都得把工作空间里的其他 crate 重新编译一遍，才能把产物放进自己的 *target* 目录。共享一个 *target* 目录，crate 之间就能避免不必要的重新编译。

### 在工作空间中创建第二个包

接下来，我们在工作空间中再创建一个成员包，名字叫 `add_one`。生成一个新的库 crate：

```console
$ cargo new add_one --lib
     Created library `add_one` package
      Adding `add_one` as member of workspace at `file:///projects/add`
```

顶层的 *Cargo.toml* 现在会在 `members` 列表里包含 *add_one* 路径了：

<span class="filename">文件名: Cargo.toml</span>

```toml
[workspace]
resolver = "3"
members = ["adder", "add_one"]
```

你的 *add* 目录现在应该有这些目录和文件：

```text
├── Cargo.lock
├── Cargo.toml
├── add_one
│   ├── Cargo.toml
│   └── src
│       └── lib.rs
├── adder
│   ├── Cargo.toml
│   └── src
│       └── main.rs
└── target
```

在 *add_one/src/lib.rs* 文件中，我们来添加一个 `add_one` 函数：

<span class="filename">文件名: add_one/src/lib.rs</span>

```rust,noplayground
pub fn add_one(x: i32) -> i32 {
    x + 1
}
```

现在我们可以让包含二进制 crate 的 `adder` 包，依赖包含库的 `add_one` 包了。首先，需要在 *adder/Cargo.toml* 中为 `add_one` 添加路径依赖。

<span class="filename">文件名: adder/Cargo.toml</span>

```toml
[dependencies]
add_one = { path = "../add_one" }
```

Cargo 并不假定工作空间中的 crate 会相互依赖，所以我们需要明确写出依赖关系。

接下来，在 `adder` crate 中使用 `add_one` 函数（来自 `add_one` crate）。打开 *adder/src/main.rs* 文件，把 `main` 函数改成调用 `add_one` 函数，如示例 14-7 所示。

<span class="filename">文件名: adder/src/main.rs</span>

```rust,ignore
fn main() {
    let num = 10;
    println!("Hello, world! {num} plus one is {}!", add_one::add_one(num));
}
```

<span class="caption">示例 14-7：在 `adder` crate 中使用 `add_one` 库 crate</span>

让我们在顶层的 *add* 目录中运行 `cargo build` 来构建工作空间吧！

```console
$ cargo build
   Compiling add_one v0.1.0 (file:///projects/add/add_one)
   Compiling adder v0.1.0 (file:///projects/add/adder)
    Finished `dev` profile [unoptimized + debuginfo] target(s) in 0.22s
```

要从 *add* 目录运行二进制 crate，我们可以在 `cargo run` 中使用 `-p` 参数并指定包名，说明想运行工作空间中的哪个包：

```console
$ cargo run -p adder
    Finished `dev` profile [unoptimized + debuginfo] target(s) in 0.00s
     Running `target/debug/adder`
Hello, world! 10 plus one is 11!
```

这会运行 *adder/src/main.rs* 中的代码，它依赖 `add_one` crate。

<!-- 旧标题，不要移除，否则链接可能失效 -->

<a id="depending-on-an-external-package-in-a-workspace"></a>

### 依赖外部的包

注意，整个工作空间在顶层只有一个 *Cargo.lock* 文件，而不是每个 crate 目录里各有一个 *Cargo.lock*。这能确保所有 crate 使用的都是同一版本的依赖。如果我们在 *adder/Cargo.toml* 和 *add_one/Cargo.toml* 文件中都加上 `rand` 包，Cargo 会把它们都解析为同一个版本的 `rand`，并记录在唯一的 *Cargo.lock* 中。让工作空间中的所有 crate 使用相同的依赖，意味着这些 crate 之间总是相互兼容的。我们在 *add_one/Cargo.toml* 文件的 `[dependencies]` 部分加上 `rand` crate，这样就能在 `add_one` crate 中使用 `rand` crate 了：

<span class="filename">文件名: add_one/Cargo.toml</span>

```toml
[dependencies]
rand = "0.10.1"
```

现在可以在 *add_one/src/lib.rs* 文件中加上 `use rand;`，然后在 *add* 目录中运行 `cargo build` 构建整个工作空间，这样就会引入并编译 `rand` crate。我们会得到一个警告，因为我们引入作用域的 `rand` 并没有被使用：

```console
$ cargo build
    Updating crates.io index
  Downloaded rand v0.10.1
   --snip--
   Compiling rand v0.10.1
   Compiling add_one v0.1.0 (file:///projects/add/add_one)
warning: unused import: `rand`
 --> add_one/src/lib.rs:1:5
  |
1 | use rand;
  |     ^^^^
  |
  = note: `#[warn(unused_imports)]` (part of `#[warn(unused)]`) on by default

warning: `add_one` (lib) generated 1 warning (run `cargo fix --lib -p add_one` to apply 1 suggestion)
   Compiling adder v0.1.0 (file:///projects/add/adder)
    Finished `dev` profile [unoptimized + debuginfo] target(s) in 0.95s
```

顶层的 *Cargo.lock* 现在包含了 `add_one` 依赖 `rand` 的信息。不过，尽管 `rand` 在工作空间的某处被用到了，除非我们也把 `rand` 加到其他 crate 的 *Cargo.toml* 文件中，否则不能在那些 crate 里使用它。例如，我们在 `adder` 包的 *adder/src/main.rs* 文件中加上 `use rand;`，就会得到一个错误：

```console
$ cargo build
  --snip--
   Compiling adder v0.1.0 (file:///projects/add/adder)
error[E0432]: unresolved import `rand`
 --> adder/src/main.rs:2:5
  |
2 | use rand;
  |     ^^^^ no external crate `rand`
```

要修复这个问题，编辑 `adder` 包的 *Cargo.toml* 文件，指明 `rand` 也是它的依赖。构建 `adder` 包会把 `rand` 加到 *Cargo.lock* 中 `adder` 的依赖列表里，但不会再多下载一份 `rand`。只要各个 crate 指定的 `rand` 版本相互兼容，Cargo 就会确保工作空间中每个包里的每个 crate 使用的是同一个版本的 `rand`，这既节省了空间，也保证了工作空间中的 crate 相互兼容。

如果工作空间中的 crate 指定了同一个依赖的互不兼容的版本，Cargo 会分别为它们解析，但仍然会尽量解析出尽可能少的版本。

### 为工作空间添加测试

再做一个改进：我们在 `add_one` crate 中为 `add_one::add_one` 函数添加一个测试：

<span class="filename">文件名: add_one/src/lib.rs</span>

```rust,noplayground
pub fn add_one(x: i32) -> i32 {
    x + 1
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn it_works() {
        assert_eq!(3, add_one(2));
    }
}
```

现在在顶层的 *add* 目录中运行 `cargo test`。在这样结构的工作空间中运行 `cargo test`，会运行工作空间中所有 crate 的测试：

```console
$ cargo test
   Compiling add_one v0.1.0 (file:///projects/add/add_one)
   Compiling adder v0.1.0 (file:///projects/add/adder)
    Finished `test` profile [unoptimized + debuginfo] target(s) in 0.20s
     Running unittests src/lib.rs (target/debug/deps/add_one-93c49ee75dc46543)

running 1 test
test tests::it_works ... ok

test result: ok. 1 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.00s

     Running unittests src/main.rs (target/debug/deps/adder-3a47283c568d2b6a)

running 0 tests

test result: ok. 0 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.00s

   Doc-tests add_one

running 0 tests

test result: ok. 0 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.00s
```

输出的第一部分显示 `add_one` crate 中的 `it_works` 测试通过了。接下来的部分显示 `adder` crate 中没有找到任何测试，最后一部分显示 `add_one` crate 中没有找到任何文档测试。

我们也可以在顶层目录中使用 `-p` 标志并指定想测试的 crate 名称，只运行工作空间中某个 crate 的测试：

```console
$ cargo test -p add_one
    Finished `test` profile [unoptimized + debuginfo] target(s) in 0.00s
     Running unittests src/lib.rs (target/debug/deps/add_one-93c49ee75dc46543)

running 1 test
test tests::it_works ... ok

test result: ok. 1 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.00s

   Doc-tests add_one

running 0 tests

test result: ok. 0 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.00s
```

这段输出说明 `cargo test` 只运行了 `add_one` crate 的测试，没有运行 `adder` crate 的测试。

如果你把工作空间中的 crate 发布到 [crates.io](https://crates.io/)<!-- ignore -->，工作空间中的每个 crate 都需要单独发布。和 `cargo test` 一样，我们可以在工作空间中使用 `-p` 标志并指定想发布的 crate 名称，来发布某个特定的 crate。

作为额外的练习，用类似添加 `add_one` crate 的方式，往这个工作空间中再加一个 `add_two` crate 吧！

随着项目不断变大，不妨考虑使用工作空间：它让你可以处理更小的、更容易理解的组件，而不是一大坨代码。而且，如果工作空间中的 crate 经常需要同时修改，把它们放在同一个工作空间里能让彼此之间的协调更容易。
