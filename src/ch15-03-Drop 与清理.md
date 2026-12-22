## 使用 `Drop` Trait 运行清理代码

对于智能指针模式来说，第二个重要的 trait 是 `Drop`，它让你可以自定义当一个值即将离开作用域时会发生什么。你可以为任何类型提供 `Drop` trait 的实现，这些代码可以用来释放文件或网络连接之类的资源。

我们在智能指针的背景下介绍 `Drop`，因为 `Drop` trait 的功能几乎总是用在实现智能指针的时候。例如，当一个 `Box<T>` 被丢弃时，它会释放 box 指向的那块堆空间。

在某些语言中，对于某些类型，程序员每次用完这些类型的实例，都必须调用代码来释放内存或资源。例子包括文件句柄、套接字和锁。如果程序员忘了，系统可能会过载并崩溃。在 Rust 中，你可以指定一段代码，让它在值离开作用域时运行，编译器会自动插入这段代码。因此，你不必费心地在程序中到处放置清理代码，去处理某个类型的实例用完之后的事情——你仍然不会泄漏资源！

指定值离开作用域时要运行的代码的方式，是实现 `Drop` trait。`Drop` trait 要求你实现一个名为 `drop` 的方法，它接收 `self` 的可变引用。为了看清 Rust 什么时候调用 `drop`，我们先暂时在 `drop` 里用 `println!` 语句来实现。

示例 15-14 展示了一个 `CustomSmartPointer` 结构体，它唯一的自定义功能就是在实例离开作用域时打印 `Dropping CustomSmartPointer!`，用来展示 Rust 何时运行 `drop` 方法。

<span class="filename">文件名: src/main.rs</span>

```rust
struct CustomSmartPointer {
    data: String,
}

impl Drop for CustomSmartPointer {
    fn drop(&mut self) {
        println!("Dropping CustomSmartPointer with data `{}`!", self.data);
    }
}

fn main() {
    let c = CustomSmartPointer {
        data: String::from("my stuff"),
    };
    let d = CustomSmartPointer {
        data: String::from("other stuff"),
    };
    println!("CustomSmartPointers created");
}
```

<span class="caption">示例 15-14：实现了 `Drop` trait 的 `CustomSmartPointer` 结构体，我们会在其中放置清理代码</span>

`Drop` trait 包含在 prelude 中，所以不需要把它引入作用域。我们在 `CustomSmartPointer` 上实现了 `Drop` trait，并为 `drop` 方法提供了调用 `println!` 的实现。`drop` 方法体就是放置逻辑的地方：当你的类型实例离开作用域时，你希望运行的任何逻辑都可以放在这里。这里我们打印一些文本，来直观地展示 Rust 何时调用 `drop`。

在 `main` 中，我们创建了两个 `CustomSmartPointer` 实例，然后打印 `CustomSmartPointers created`。在 `main` 的末尾，我们的 `CustomSmartPointer` 实例会离开作用域，Rust 会调用我们放在 `drop` 方法里的代码，打印出最后的消息。注意，我们不需要显式调用 `drop` 方法。

运行这个程序，我们会看到如下输出：

```console
$ cargo run
   Compiling drop-example v0.1.0 (file:///projects/drop-example)
    Finished `dev` profile [unoptimized + debuginfo] target(s) in 0.60s
     Running `target/debug/drop-example`
CustomSmartPointers created
Dropping CustomSmartPointer with data `other stuff`!
Dropping CustomSmartPointer with data `my stuff`!
```

当实例离开作用域时，Rust 自动为我们调用了 `drop`，执行我们指定的代码。变量按照创建顺序的相反顺序被丢弃，所以先丢弃 `d`，再丢弃 `c`。这个例子的目的是给你一个直观的指南，看看 `drop` 方法如何工作；通常你会指定类型需要运行的清理代码，而不是打印一条消息。

<!-- 旧标题，不要移除，否则链接可能失效 -->

<a id="dropping-a-value-early-with-std-mem-drop"></a>

遗憾的是，要禁用自动的 `drop` 功能并不那么简单。通常也没必要禁用 `drop`；`Drop` trait 的意义就在于它会自动处理。不过，偶尔你可能会想提前清理某个值。一个例子是使用管理锁的智能指针：你可能想强制调用释放锁的 `drop` 方法，好让同一作用域中的其他代码能够获取锁。Rust 不允许你手动调用 `Drop` trait 的 `drop` 方法；如果想让一个值在其作用域结束之前被丢弃，你得调用标准库提供的 `std::mem::drop` 函数。

尝试通过修改示例 15-14 中的 `main` 函数来手动调用 `Drop` trait 的 `drop` 方法，是不会成功的，如示例 15-15 所示。

<span class="filename">文件名: src/main.rs</span>

```rust,ignore,does_not_compile
struct CustomSmartPointer {
    data: String,
}

impl Drop for CustomSmartPointer {
    fn drop(&mut self) {
        println!("Dropping CustomSmartPointer with data `{}`!", self.data);
    }
}

fn main() {
    let c = CustomSmartPointer {
        data: String::from("some data"),
    };
    println!("CustomSmartPointer created");
    c.drop();
    println!("CustomSmartPointer dropped before the end of main");
}
```

<span class="caption">示例 15-15：尝试手动调用 `Drop` trait 的 `drop` 方法以提前清理</span>

尝试编译这段代码，会得到这样的错误：

```console
$ cargo run
   Compiling drop-example v0.1.0 (file:///projects/drop-example)
error[E0040]: explicit use of destructor method
  --> src/main.rs:16:7
   |
16 |     c.drop();
   |       ^^^^ explicit destructor calls not allowed
   |
help: consider using `drop` function
   |
16 -     c.drop();
16 +     drop(c);
   |

For more information about this error, try `rustc --explain E0040`.
error: could not compile `drop-example` (bin "drop-example") due to 1 previous error
```

这条错误信息说，我们不允许显式调用 `drop`。错误信息里用了*析构函数*（destructor）这个词，这是对清理实例的函数的一般性编程称呼。*析构函数*类似于*构造函数*（constructor），后者负责创建实例。Rust 中的 `drop` 函数是一种特定的析构函数。

Rust 不让我们显式调用 `drop`，因为 Rust 在 `main` 末尾仍然会自动对该值调用 `drop`。这会导致双重释放错误，因为 Rust 会试图清理同一个值两次。

我们既无法禁止 Rust 在值离开作用域时自动插入 `drop`，也不能显式调用 `drop` 方法。所以，如果需要强制提前清理某个值，就要使用 `std::mem::drop` 函数。

`std::mem::drop` 函数不同于 `Drop` trait 中的 `drop` 方法。我们通过把想要强制丢弃的值作为参数传给它来调用它。这个函数在 prelude 中，所以我们可以修改示例 15-15 中的 `main` 来调用 `drop` 函数，如示例 15-16 所示。

<span class="filename">文件名: src/main.rs</span>

```rust
struct CustomSmartPointer {
    data: String,
}

impl Drop for CustomSmartPointer {
    fn drop(&mut self) {
        println!("Dropping CustomSmartPointer with data `{}`!", self.data);
    }
}

fn main() {
    let c = CustomSmartPointer {
        data: String::from("some data"),
    };
    println!("CustomSmartPointer created");
    drop(c);
    println!("CustomSmartPointer dropped before the end of main");
}
```

<span class="caption">示例 15-16：调用 `std::mem::drop`，在值离开作用域之前显式丢弃它</span>

运行这段代码会打印出如下内容：

```console
$ cargo run
   Compiling drop-example v0.1.0 (file:///projects/drop-example)
    Finished `dev` profile [unoptimized + debuginfo] target(s) in 0.73s
     Running `target/debug/drop-example`
CustomSmartPointer created
Dropping CustomSmartPointer with data `some data`!
CustomSmartPointer dropped before the end of main
```

文本 ``Dropping CustomSmartPointer with data `some data`!`` 被打印在 `CustomSmartPointer created` 和 `CustomSmartPointer dropped before the end of main` 两段文本之间，这说明 `drop` 方法的代码在那时被调用，从而丢弃了 `c`。

你可以用很多种方式利用 `Drop` trait 实现中的代码，让清理变得方便又安全：比如，你可以用它来创建自己的内存分配器！有了 `Drop` trait 和 Rust 的所有权系统，你不必记着去清理，因为 Rust 会自动完成。

你也不必担心不小心清理掉仍在使用中的值而引发问题：确保引用始终有效的所有权系统，同样也保证了 `drop` 只在值不再被使用时被调用一次。

现在我们已经考察了 `Box<T>` 以及智能指针的一些特点，接下来看看标准库中定义的其他几种智能指针。
