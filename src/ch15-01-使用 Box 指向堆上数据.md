## 使用 `Box<T>` 指向堆上的数据

最简单直接的智能指针是 box，它的类型写作 `Box<T>`。*Box* 让你把数据存放在堆上而不是栈上。留在栈上的是指向堆数据的指针。栈和堆的区别可以回顾一下第 4 章。

除了把数据存在堆上而不是栈上之外，box 没有性能开销。不过它也没有很多额外的能力。你会在下面这些情况中最常使用它：

- 当你有一个在编译时无法知道大小的类型，而你想在要求确切大小的上下文中使用该类型的值
- 当你有大量数据，想转移所有权，同时又要确保转移时数据不会被拷贝
- 当你想拥有一个值，只关心它是实现了某个特定 trait 的类型，而不在乎它具体是什么类型

我们会在[“用 Box 启用递归类型”](#enabling-recursive-types-with-boxes)<!-- ignore -->中演示第一种情况。在第二种情况里，转移大量数据的所有权可能会花很长时间，因为数据要在栈上来回拷贝。为了改善这种情况下的性能，我们可以把大量数据装在 box 里存到堆上。这样一来，在栈上来回拷贝的就只有一小份指针数据，而它引用的数据则待在堆上的同一个位置。第三种情况叫作 *trait 对象*，第 18 章的[“使用 trait 对象抽象共享行为”][trait-objects]<!-- ignore -->专门讨论了这个主题。所以你在这里学到的内容，到那一节还会再用上！

<!-- 旧标题，不要移除，否则链接可能失效 -->

<a id="using-boxt-to-store-data-on-the-heap"></a>

### 在堆上储存数据

在讨论 `Box<T>` 的堆存储用例之前，我们先来看看它的语法，以及如何与存放在 `Box<T>` 中的值打交道。

示例 15-1 展示了如何用 box 把一个 `i32` 值存到堆上。

<span class="filename">文件名: src/main.rs</span>

```rust
fn main() {
    let b = Box::new(5);
    println!("b = {b}");
}
```

<span class="caption">示例 15-1：使用 box 在堆上储存一个 `i32` 值</span>

我们定义了变量 `b`，它的值是一个 `Box`，指向分配在堆上的值 `5`。这个程序会打印 `b = 5`；在这个例子里，我们可以像访问栈上的数据那样访问 box 里的数据。就像任何拥有所有权的值一样，当 box 离开作用域时——比如 `b` 在 `main` 末尾离开那样——它就会被释放。释放既发生在 box 本身（存放在栈上），也发生在它指向的数据（存放在堆上）。

把单个值放到堆上没多大用处，所以你不会经常这样单独使用 box。大多数情况下，像单个 `i32` 这样的值放在栈上——也就是它默认存放的位置——更为合适。下面我们来看一种情况：有了 box，我们才能定义那些没它就不允许定义的类型。

### 用 Box 启用递归类型

*递归类型*（recursive type）的值可以把另一个同类型的值作为自己的一部分。递归类型会带来一个问题，因为 Rust 需要在编译时知道一个类型占用多少空间。然而，递归类型值的嵌套理论上可以无限进行下去，所以 Rust 无法知道这个值需要多少空间。由于 box 的大小是已知的，我们可以在递归类型定义中插入一个 box，从而启用递归类型。

作为递归类型的例子，我们来探索一下 cons list。这种数据类型常见于函数式编程语言。我们要定义的 cons list 类型除了递归之外都很直白；因此，这个例子里的概念，在你今后遇到涉及递归类型的更复杂情况时都会派上用场。

<!-- 旧标题，不要移除，否则链接可能失效 -->

<a id="more-information-about-the-cons-list"></a>

#### 理解 cons list

*cons list* 是一种来自 Lisp 编程语言及其方言的数据结构，它由嵌套的序对组成，是 Lisp 版的链表。它的名字来自 Lisp 中的 `cons` 函数（*construct function*，构造函数的缩写），这个函数用两个参数构造一个新的序对。对一个由某个值和另一个序对组成的序对调用 `cons`，就能构造出由递归的序对组成的 cons list。

举个例子，下面是包含列表 `1, 2, 3` 的 cons list 的伪代码表示，每个序对都放在括号里：

```text
(1, (2, (3, Nil)))
```

cons list 中的每一项都包含两个元素：当前项的值和下一项的值。列表的最后一项只包含一个叫作 `Nil` 的值，没有下一项。cons list 是通过递归调用 `cons` 函数产生的。表示递归基准情形（base case）的规范名称是 `Nil`。注意，这和在第 6 章讨论过的 “null” 或 “nil” 概念不是一回事，后者表示一个无效或不存在的值。

cons list 在 Rust 中并不是一种常用的数据结构。在 Rust 里，大多数时候如果你有一列项要存，`Vec<T>` 是更好的选择。其他更复杂的递归数据类型在各种情况下*确实*有用，不过从本章的 cons list 入手，我们可以在不被太多杂事干扰的情况下，探索 box 如何让我们定义递归数据类型。

示例 15-2 包含一个 cons list 的枚举定义。注意这段代码还不能编译，因为 `List` 类型没有一个已知的大小，我们后面会演示这一点。

<span class="filename">文件名: src/main.rs</span>

```rust,ignore,does_not_compile
enum List {
    Cons(i32, List),
    Nil,
}

fn main() {}
```

<span class="caption">示例 15-2：第一次尝试定义一个枚举来表示存放 `i32` 值的 cons list 数据结构</span>

> 注意：出于本示例的目的，我们实现的 cons list 只存放 `i32` 值。我们也可以用第 10 章讨论过的泛型来实现它，定义一个能存放任意类型值的 cons list 类型。

用 `List` 类型来存储列表 `1, 2, 3`，代码会像示例 15-3 这样。

<span class="filename">文件名: src/main.rs</span>

```rust,ignore,does_not_compile
enum List {
    Cons(i32, List),
    Nil,
}

// --snip--

use crate::List::{Cons, Nil};

fn main() {
    let list = Cons(1, Cons(2, Cons(3, Nil)));
}
```

<span class="caption">示例 15-3：使用 `List` 枚举存储列表 `1, 2, 3`</span>

第一个 `Cons` 值持有 `1` 和另一个 `List` 值。这个 `List` 值是另一个 `Cons` 值，持有 `2` 和另一个 `List` 值。这个 `List` 值又是一个 `Cons` 值，持有 `3` 和一个 `List` 值，最后那个 `List` 值是 `Nil`，这个非递归的变体标志着列表的结束。

如果我们尝试编译示例 15-3 的代码，就会得到示例 15-4 所示的错误。

```console
$ cargo run
   Compiling cons-list v0.1.0 (file:///projects/cons-list)
error[E0072]: recursive type `List` has infinite size
 --> src/main.rs:1:1
  |
1 | enum List {
  | ^^^^^^^^^
2 |     Cons(i32, List),
  |               ---- recursive without indirection
  |
help: insert some indirection (e.g., a `Box`, `Rc`, or `&`) to break the cycle
  |
2 |     Cons(i32, Box<List>),
  |               ++++    +

For more information about this error, try `rustc --explain E0072`.
error: could not compile `cons-list` (bin "cons-list") due to 1 previous error
```

<span class="caption">示例 15-4：尝试定义递归枚举时得到的错误</span>

这个错误说明该类型“拥有无限的大小”。原因是我们定义的 `List` 有一个递归的变体：它直接持有另一个自身的值。因此，Rust 无法算出存储一个 `List` 值需要多少空间。我们来逐步分析为什么会得到这个错误。首先，看看 Rust 如何决定存储一个非递归类型的值需要多少空间。

#### 计算非递归类型的大小

回忆一下第 6 章讨论枚举定义时在示例 6-2 中定义的 `Message` 枚举：

```rust
enum Message {
    Quit,
    Move { x: i32, y: i32 },
    Write(String),
    ChangeColor(i32, i32, i32),
}

fn main() {}
```

为了确定给一个 `Message` 值分配多少空间，Rust 会遍历每个变体，看哪个变体需要最多的空间。Rust 发现 `Message::Quit` 不需要任何空间，`Message::Move` 需要足够存放两个 `i32` 值的空间，以此类推。因为同一时间只会用到其中一个变体，所以一个 `Message` 值最多需要的空间，就是存放它最大的那个变体所需的空间。

对比一下，当 Rust 试图确定像示例 15-2 中 `List` 枚举这样的递归类型需要多少空间时，会发生什么。编译器先看 `Cons` 变体，它持有一个 `i32` 类型的值和一个 `List` 类型的值。因此，`Cons` 需要的空间等于一个 `i32` 的大小加上一个 `List` 的大小。为了弄清 `List` 类型需要多少内存，编译器接着检查各个变体，从 `Cons` 变体开始。`Cons` 变体持有一个 `i32` 类型的值和一个 `List` 类型的值，而这个过程会无限继续下去，如图 15-1 所示。

<img alt="An infinite Cons list: a rectangle labeled 'Cons' split into two smaller rectangles. The first smaller rectangle holds the label 'i32', and the second smaller rectangle holds the label 'Cons' and a smaller version of the outer 'Cons' rectangle. The 'Cons' rectangles continue to hold smaller and smaller versions of themselves until the smallest comfortably sized rectangle holds an infinity symbol, indicating that this repetition goes on forever." src="img/trpl15-01.svg" class="center" style="width: 50%;" />

<span class="caption">图 15-1：由无限多个 `Cons` 变体组成的无限 `List`</span>

<!-- 旧标题，不要移除，否则链接可能失效 -->

<a id="using-boxt-to-get-a-recursive-type-with-a-known-size"></a>

#### 让递归类型拥有已知的大小

由于 Rust 无法算出要为递归定义的类型分配多少空间，编译器给出的错误里附带了这条有用的建议：

```text
help: insert some indirection (e.g., a `Box`, `Rc`, or `&`) to break the cycle
  |
2 |     Cons(i32, Box<List>),
  |               ++++    +
```

在这条建议里，*间接*（indirection）的意思是：不要直接存储一个值，而是把数据结构改一改，改存一个指向该值的指针，以此间接地存储它。

因为 `Box<T>` 是一个指针，所以 Rust 总能知道一个 `Box<T>` 需要多少空间：指针的大小不会随着它指向的数据量而变化。这意味着我们可以在 `Cons` 变体里放一个 `Box<T>`，而不是直接放另一个 `List` 值。`Box<T>` 会指向下一个 `List` 值，这个值将存放在堆上，而不是放在 `Cons` 变体内部。从概念上说，我们仍然有一个列表，它由“列表里装着其他列表”构成，但现在的实现更像是把各项并排放置，而不是一项套一项。

我们可以把示例 15-2 中 `List` 枚举的定义和示例 15-3 中 `List` 的用法改成示例 15-5 中的代码，这样就能编译通过。

<span class="filename">文件名: src/main.rs</span>

```rust
enum List {
    Cons(i32, Box<List>),
    Nil,
}

use crate::List::{Cons, Nil};

fn main() {
    let list = Cons(1, Box::new(Cons(2, Box::new(Cons(3, Box::new(Nil))))));
}
```

<span class="caption">示例 15-5：为了拥有已知的大小而使用 `Box<T>` 的 `List` 定义</span>

`Cons` 变体需要一个 `i32` 的大小，再加上存放 box 指针数据的空间。`Nil` 变体不存放任何值，所以它在栈上比 `Cons` 变体占的空间少。现在我们知道，任何 `List` 值都只占一个 `i32` 的大小加上一个 box 指针数据的大小。通过使用 box，我们打破了无限的递归链条，编译器因此能够算出存储一个 `List` 值需要多少空间。图 15-2 展示了 `Cons` 变体现在是什么样子。

<img alt="A rectangle labeled 'Cons' split into two smaller rectangles. The first smaller rectangle holds the label 'i32', and the second smaller rectangle holds the label 'Box' with one inner rectangle that contains the label 'usize', representing the finite size of the box's pointer." src="img/trpl15-02.svg" class="center" />

<span class="caption">图 15-2：`List` 不再是无限大小，因为 `Cons` 持有一个 `Box`</span>

Box 只提供间接存储和堆分配，没有其他特殊能力，不像我们后面会看到的那几种智能指针。它也不会为这些特殊能力付出额外的性能开销，所以在 cons list 这样的话——只需要间接存储的场景里——很有用。第 18 章还会看到 box 的更多用例。

`Box<T>` 类型是一个智能指针，因为它实现了 `Deref` trait，这让 `Box<T>` 值可以像引用一样使用。当 `Box<T>` 值离开作用域时，由于 `Drop` trait 的实现，box 指向的堆数据也会被清理掉。在本章剩余部分要讨论的其他智能指针类型所提供的功能里，这两个 trait 会更加重要。下面来更详细地探索这两个 trait。

[trait-objects]: ch18-02-trait-objects.html#using-trait-objects-to-abstract-over-shared-behavior
