## 附录 A：关键字

下面的列表包含 Rust 语言当前正在使用或保留给将来使用的关键字。因此，它们不能被用作标识符（除非用作原始标识符，我们会在[“原始标识符”][raw-identifiers]<!-- ignore -->一节中讨论）。*标识符*（identifiers）是函数、变量、参数、结构体字段、模块、crate、常量、宏、静态值、属性、类型、trait 或生命周期的名字。

[raw-identifiers]: #raw-identifiers

### 目前正在使用的关键字

下面列出了目前正在使用的关键字，并说明了它们各自的功能。

- **`as`**：执行基本类型转换，消除某个项所属 trait 的歧义，或者在 `use` 语句中重命名项。
- **`async`**：返回一个 `Future`，而不是阻塞当前线程。
- **`await`**：暂停执行，直到 `Future` 的结果就绪。
- **`break`**：立即退出循环。
- **`const`**：定义常量项或常量裸指针。
- **`continue`**：继续下一次循环迭代。
- **`crate`**：在模块路径中，指代 crate 根。
- **`dyn`**：动态分发到 trait 对象。
- **`else`**：`if` 和 `if let` 控制流结构的后备分支。
- **`enum`**：定义枚举。
- **`extern`**：链接外部函数或变量。
- **`false`**：布尔假字面量。
- **`fn`**：定义函数或函数指针类型。
- **`for`**：遍历迭代器中的项，实现 trait，或者指定更高阶的生命周期。
- **`if`**：根据条件表达式的结果进行分支。
- **`impl`**：实现固有功能或 trait 功能。
- **`in`**：`for` 循环语法的一部分。
- **`let`**：绑定一个变量。
- **`loop`**：无条件循环。
- **`match`**：将值与模式进行匹配。
- **`mod`**：定义模块。
- **`move`**：让闭包获取其所有捕获项的所有权。
- **`mut`**：表示引用、裸指针或模式绑定中的可变性。
- **`pub`**：表示结构体字段、`impl` 块或模块的公有可见性。
- **`ref`**：按引用绑定。
- **`return`**：从函数返回。
- **`Self`**：我们正在定义或实现的类型的类型别名。
- **`self`**：方法的接收者，或当前模块。
- **`static`**：全局变量，或持续整个程序执行期的生命周期。
- **`struct`**：定义结构体。
- **`super`**：当前模块的父模块。
- **`trait`**：定义 trait。
- **`true`**：布尔真字面量。
- **`type`**：定义类型别名或关联类型。
- **`union`**：定义 [union][union]<!-- ignore -->；仅在联合体声明中使用时才是关键字。
- **`unsafe`**：表示不安全的代码、函数、trait 或实现。
- **`use`**：将符号引入作用域。
- **`where`**：表示对类型加以约束的子句。
- **`while`**：根据表达式的结果有条件地循环。

[union]: ../reference/items/unions.html

### 保留给将来使用的关键字

下面这些关键字目前还没有任何功能，但 Rust 将它们保留下来，以备将来使用：

- `abstract`
- `become`
- `box`
- `do`
- `final`
- `gen`
- `macro`
- `override`
- `priv`
- `try`
- `typeof`
- `unsized`
- `virtual`
- `yield`

### 原始标识符

*原始标识符*（raw identifiers）是这样一种语法：它让你能在通常不允许使用关键字的地方使用关键字。使用原始标识符时，只要在关键字前加上 `r#` 前缀即可。

例如，`match` 是一个关键字。如果尝试编译下面这个以 `match` 为名的函数：

<span class="filename">文件名: src/main.rs</span>

```rust,ignore,does_not_compile
fn match(needle: &str, haystack: &str) -> bool {
    haystack.contains(needle)
}
```

就会得到这样的错误：

```text
error: expected identifier, found keyword `match`
 --> src/main.rs:4:4
  |
4 | fn match(needle: &str, haystack: &str) -> bool {
  |    ^^^^^ expected identifier, found keyword
```

这个错误表明你不能把关键字 `match` 用作函数标识符。要把 `match` 用作函数名，就得使用原始标识符语法，像这样：

<span class="filename">文件名: src/main.rs</span>

```rust
fn r#match(needle: &str, haystack: &str) -> bool {
    haystack.contains(needle)
}

fn main() {
    assert!(r#match("foo", "foobar"));
}
```

这段代码可以顺利编译，不会出现任何错误。注意 `r#` 前缀既出现在函数定义处的函数名上，也出现在 `main` 中调用该函数的地方。

原始标识符允许你把任意单词用作标识符，即使它恰好是保留关键字。这让我们在选择标识符名称时有了更多自由，也让我们能够与那些用其他语言编写的程序集成——在那些语言里，这些单词并不是关键字。此外，原始标识符还让你可以使用以不同于你的 crate 所用的 Rust 版本编写的库。比如，`try` 在 2015 edition 中不是关键字，但在 2018、2021 和 2024 edition 中是。如果你依赖的库是用 2015 edition 编写的，并且其中有一个 `try` 函数，那么在更新的 edition 上从你的代码里调用它时，就需要使用原始标识符语法，在这里就是 `r#try`。有关版本的更多信息，请参见[附录 E][appendix-e]<!-- ignore -->。

[appendix-e]: appendix-05-editions.html
