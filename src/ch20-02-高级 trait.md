## 高级 trait

我们在第 10 章的[“trait：定义共享的行为”][traits]<!-- ignore -->一节中第一次接触了 trait，但当时没有讨论更高级的细节。现在你对 Rust 有了更多了解，我们可以深入一些底层的细节了。

<!-- 旧标题，不要移除，否则链接可能失效 -->

<a id="specifying-placeholder-types-in-trait-definitions-with-associated-types"></a>
<a id="associated-types"></a>

### 定义带有关联类型的 trait

*关联类型*（associated types）把一个类型占位符和 trait 联系起来，这样 trait 的方法定义就可以在签名中使用这些占位符类型。trait 的实现者会针对特定的实现指定用来代替占位符的具体类型。这样一来，我们就可以定义使用某些类型的 trait，而不必在 trait 被实现之前确切知道这些类型是什么。

本章前面介绍的大部分高级特性都说成是很少需要用到。关联类型则介于中间：它们比本书其余部分讲解的特性用得少，但比本章讨论的许多其他特性更常用。

关于带有关联类型的 trait 的一个例子是标准库提供的 `Iterator` trait。这个关联类型的名字是 `Item`，代表实现了 `Iterator` trait 的类型所遍历的值的类型。`Iterator` trait 的定义如示例 20-13 所示。

```rust,noplayground
pub trait Iterator {
    type Item;

    fn next(&mut self) -> Option<Self::Item>;
}
```

<span class="caption">示例 20-13：带有关联类型 `Item` 的 `Iterator` trait 的定义</span>

`Item` 是一个占位类型，从 `next` 方法的定义可以看出，它会返回 `Option<Self::Item>` 类型的值。`Iterator` trait 的实现者会为 `Item` 指定具体的类型，`next` 方法则返回一个包含该具体类型值的 `Option`。

关联类型看起来可能和泛型类似，因为泛型也允许我们定义一个函数而不指定它能处理哪些类型。为了弄清这两个概念的区别，我们来看一个为名为 `Counter` 的类型实现 `Iterator` trait 的例子，其中 `Item` 类型被指定为 `u32`：

<span class="filename">文件名: src/lib.rs</span>

```rust,ignore
struct Counter {
    count: u32,
}

impl Counter {
    fn new() -> Counter {
        Counter { count: 0 }
    }
}

impl Iterator for Counter {
    type Item = u32;

    fn next(&mut self) -> Option<Self::Item> {
        // --snip--
        if self.count < 5 {
            self.count += 1;
            Some(self.count)
        } else {
            None
        }
    }
}
```

这种语法看上去和泛型差不多。那么，为什么不直接用泛型来定义 `Iterator` trait，就像示例 20-14 那样呢？

```rust,noplayground
pub trait Iterator<T> {
    fn next(&mut self) -> Option<T>;
}
```

<span class="caption">示例 20-14：使用泛型的 `Iterator` trait 的假想定义</span>

区别在于，像示例 20-14 那样使用泛型时，我们必须在每个实现中标注类型；因为我们也可以为 `Counter` 实现 `Iterator<String>` 或其他任何类型，所以 `Counter` 可以有多个 `Iterator` 的实现。换句话说，当 trait 有泛型参数时，同一个类型可以多次实现它，每次改变泛型参数的具体类型。当我们对 `Counter` 使用 `next` 方法时，就必须提供类型标注来表明想使用哪个 `Iterator` 实现。

使用关联类型时则不需要标注类型，因为不能对同一个类型多次实现一个 trait。在示例 20-13 使用关联类型的定义中，我们只能选择一次 `Item` 的类型，因为 `impl Iterator for Counter` 只能有一个。我们不必在每次对 `Counter` 调用 `next` 时都指明我们要的是 `u32` 值的迭代器。

关联类型还成为 trait 契约的一部分：trait 的实现者必须提供一个类型来充当关联类型的占位符。关联类型的名字通常会描述这个类型将被如何使用，在 API 文档中为关联类型写文档也是个好习惯。

<!-- 旧标题，不要移除，否则链接可能失效 -->

<a id="default-generic-type-parameters-and-operator-overloading"></a>

### 使用默认泛型参数与运算符重载

使用泛型类型参数时，我们可以为泛型类型指定一个默认的具体类型。如果默认类型适用，trait 的实现者就不必再指定具体类型了。声明泛型类型时可以用 `<PlaceholderType=ConcreteType>` 语法指定默认类型。

这种技巧很有用的一个场景是*运算符重载*（operator overloading），也就是在特定情况下自定义运算符（比如 `+`）的行为。

Rust 不允许创建自己的运算符或重载任意运算符。但你可以通过为与运算符关联的 trait 提供实现，来重载 `std::ops` 中列出的运算及其对应的 trait。例如，在示例 20-15 中，我们重载 `+` 运算符来把两个 `Point` 实例相加。为此，我们为 `Point` 结构体实现了 `Add` trait。

<span class="filename">文件名: src/main.rs</span>

```rust
use std::ops::Add;

#[derive(Debug, Copy, Clone, PartialEq)]
struct Point {
    x: i32,
    y: i32,
}

impl Add for Point {
    type Output = Point;

    fn add(self, other: Point) -> Point {
        Point {
            x: self.x + other.x,
            y: self.y + other.y,
        }
    }
}

fn main() {
    assert_eq!(
        Point { x: 1, y: 0 } + Point { x: 2, y: 3 },
        Point { x: 3, y: 3 }
    );
}
```

<span class="caption">示例 20-15：为 `Point` 实例实现 `Add` trait 以重载 `+` 运算符</span>

`add` 方法把两个 `Point` 实例的 `x` 值相加、把两个 `Point` 实例的 `y` 值相加，创建一个新的 `Point`。`Add` trait 有一个名为 `Output` 的关联类型，决定了 `add` 方法返回的类型。

这段代码中的默认泛型类型位于 `Add` trait 中。它的定义如下：

```rust
#![allow(unused)]
fn main() {
trait Add<Rhs=Self> {
    type Output;

    fn add(self, rhs: Rhs) -> Self::Output;
}
}
```

这段代码总体上应该不陌生：一个带有一个方法和一个关联类型的 trait。新的部分是 `Rhs=Self`：这种语法叫作*默认类型参数*（default type parameters）。泛型类型参数 `Rhs`（“right-hand side”的缩写，即右侧）定义了 `add` 方法中 `rhs` 参数的类型。如果在实现 `Add` trait 时不为 `Rhs` 指定具体类型，`Rhs` 的类型就会默认为 `Self`，也就是我们正在为其实现 `Add` 的类型。

当我们为 `Point` 实现 `Add` 时，用的是 `Rhs` 的默认值，因为我们想把两个 `Point` 实例相加。下面来看一个实现 `Add` trait 时自定义 `Rhs` 类型、而不使用默认值的例子。

我们有两个结构体 `Millimeters` 和 `Meters`，分别保存以不同单位表示的数值。像这样用一个结构体把已有类型薄薄地包一层，叫作*newtype 模式*（newtype pattern），我们会在[“用 newtype 模式实现外部 trait”][newtype]<!-- ignore -->一节中更详细地介绍它。我们想把毫米值和米值相加，并让 `Add` 的实现正确完成换算。可以为 `Millimeters` 实现 `Add`，并把 `Meters` 作为 `Rhs`，如示例 20-16 所示。

<span class="filename">文件名: src/lib.rs</span>

```rust,noplayground
use std::ops::Add;

struct Millimeters(u32);
struct Meters(u32);

impl Add<Meters> for Millimeters {
    type Output = Millimeters;

    fn add(self, other: Meters) -> Millimeters {
        Millimeters(self.0 + (other.0 * 1000))
    }
}
```

<span class="caption">示例 20-16：在 `Millimeters` 上实现 `Add`，以便将 `Millimeters` 与 `Meters` 相加</span>

为了把 `Millimeters` 和 `Meters` 相加，我们指定 `impl Add<Meters>` 来设置 `Rhs` 类型参数的值，而不是使用默认的 `Self`。

默认类型参数主要有两种用法：

1. 扩展类型而不破坏现有代码
2. 允许在大多数用户不需要的特定情况下进行定制

标准库的 `Add` trait 就是第二种用途的例子：通常你会把两个相同的类型相加，但 `Add` trait 提供了超出这一范围的定制能力。在 `Add` trait 的定义中使用默认类型参数，意味着大多数时候你不必指定那个额外的参数。换句话说，省去了一点实现上的样板代码，让这个 trait 更容易使用。

第一种用途与第二种类似，只是方向相反：如果你想为一个已有的 trait 添加类型参数，可以给它一个默认值，这样就能扩展 trait 的功能而不破坏现有的实现代码。

<!-- 旧标题，不要移除，否则链接可能失效 -->

<a id="fully-qualified-syntax-for-disambiguation-calling-methods-with-the-same-name"></a>
<a id="disambiguating-between-methods-with-the-same-name"></a>

### 区分同名方法

Rust 中没有任何东西阻止一个 trait 拥有与另一个 trait 的方法同名的方法，也不会阻止你在同一个类型上实现这两个 trait。同样可以在类型上直接实现一个与 trait 方法同名的方法。

调用同名方法时，你需要告诉 Rust 你想用哪一个。考虑示例 20-17 中的代码：我们定义了两个 trait `Pilot` 和 `Wizard`，它们都有一个名为 `fly` 的方法。然后我们在类型 `Human` 上实现这两个 trait，而 `Human` 本身已经直接实现了一个名为 `fly` 的方法。每个 `fly` 方法做的事都不一样。

<span class="filename">文件名: src/main.rs</span>

```rust
trait Pilot {
    fn fly(&self);
}

trait Wizard {
    fn fly(&self);
}

struct Human;

impl Pilot for Human {
    fn fly(&self) {
        println!("This is your captain speaking.");
    }
}

impl Wizard for Human {
    fn fly(&self) {
        println!("Up!");
    }
}

impl Human {
    fn fly(&self) {
        println!("*waving arms furiously*");
    }
}

fn main() {}
```

<span class="caption">示例 20-17：定义两个带 `fly` 方法的 trait 并在 `Human` 类型上实现它们，同时在 `Human` 上直接实现一个 `fly` 方法</span>

当我们在 `Human` 实例上调用 `fly` 时，编译器默认调用直接实现在类型上的方法，如示例 20-18 所示。

<span class="filename">文件名: src/main.rs</span>

```rust
trait Pilot {
    fn fly(&self);
}

trait Wizard {
    fn fly(&self);
}

struct Human;

impl Pilot for Human {
    fn fly(&self) {
        println!("This is your captain speaking.");
    }
}

impl Wizard for Human {
    fn fly(&self) {
        println!("Up!");
    }
}

impl Human {
    fn fly(&self) {
        println!("*waving arms furiously*");
    }
}

fn main() {
    let person = Human;
    person.fly();
}
```

<span class="caption">示例 20-18：在 `Human` 实例上调用 `fly`</span>

运行这段代码会打印 `*waving arms furiously*`，说明 Rust 调用的是直接实现在 `Human` 上的 `fly` 方法。

如果想调用 `Pilot` trait 或 `Wizard` trait 中的 `fly` 方法，就需要更明确的语法来指明我们要的是哪个 `fly` 方法。示例 20-19 演示了这种语法。

<span class="filename">文件名: src/main.rs</span>

```rust
trait Pilot {
    fn fly(&self);
}

trait Wizard {
    fn fly(&self);
}

struct Human;

impl Pilot for Human {
    fn fly(&self) {
        println!("This is your captain speaking.");
    }
}

impl Wizard for Human {
    fn fly(&self) {
        println!("Up!");
    }
}

impl Human {
    fn fly(&self) {
        println!("*waving arms furiously*");
    }
}

fn main() {
    let person = Human;
    Pilot::fly(&person);
    Wizard::fly(&person);
    person.fly();
}
```

<span class="caption">示例 20-19：指定要调用哪个 trait 的 `fly` 方法</span>

在方法名前指定 trait 名称，可以让 Rust 清楚我们想调用的是 `fly` 的哪个实现。也可以写成 `Human::fly(&person)`，它等价于示例 20-19 中使用的 `person.fly()`，但如果不需要区分，这样写会稍微长一点。

运行这段代码会打印：

```console
$ cargo run
   Compiling traits-example v0.1.0 (file:///projects/traits-example)
    Finished `dev` profile [unoptimized + debuginfo] target(s) in 0.46s
     Running `target/debug/traits-example`
This is your captain speaking.
Up!
*waving arms furiously*
```

因为 `fly` 方法接收一个 `self` 参数，如果有两个*类型*都实现了同一个 trait，Rust 可以根据 `self` 的类型判断该使用哪个 trait 实现。

然而，不是方法的关联函数没有 `self` 参数。当有多个类型或 trait 定义了同名的非方法函数时，除非使用完全限定语法，否则 Rust 并不总能知道你指的是哪个类型。例如在示例 20-20 中，我们为一个动物收容所创建一个 trait，它想把所有小狗都命名为 Spot。我们定义了一个 `Animal` trait，其中有一个关联的非方法函数 `baby_name`。结构体 `Dog` 实现了 `Animal` trait，同时我们也直接在 `Dog` 上提供了一个关联的非方法函数 `baby_name`。

<span class="filename">文件名: src/main.rs</span>

```rust
trait Animal {
    fn baby_name() -> String;
}

struct Dog;

impl Dog {
    fn baby_name() -> String {
        String::from("Spot")
    }
}

impl Animal for Dog {
    fn baby_name() -> String {
        String::from("puppy")
    }
}

fn main() {
    println!("A baby dog is called a {}", Dog::baby_name());
}
```

<span class="caption">示例 20-20：一个带有关联函数的 trait，以及一个带有同名关联函数、同时实现了该 trait 的类型</span>

给所有小狗命名为 Spot 的代码，实现在定义于 `Dog` 上的 `baby_name` 关联函数中。`Dog` 类型还实现了 `Animal` trait，它描述了所有动物共有的特征。小狗叫作 puppy，这一点体现在 `Dog` 实现 `Animal` trait 时与 `Animal` 关联的 `baby_name` 函数中。

在 `main` 中，我们调用 `Dog::baby_name` 函数，它直接调用了定义在 `Dog` 上的关联函数。这段代码会打印：

```console
$ cargo run
   Compiling traits-example v0.1.0 (file:///projects/traits-example)
    Finished `dev` profile [unoptimized + debuginfo] target(s) in 0.54s
     Running `target/debug/traits-example`
A baby dog is called a Spot
```

这个输出不是我们想要的。我们想调用的是 `Dog` 上 `Animal` trait 实现中的 `baby_name` 函数，好让代码打印 `A baby dog is called a puppy`。示例 20-19 中指定 trait 名称的办法在这里不起作用；如果把 `main` 改成示例 20-21 的代码，就会得到编译错误。

<span class="filename">文件名: src/main.rs</span>

```rust,ignore,does_not_compile
trait Animal {
    fn baby_name() -> String;
}

struct Dog;

impl Dog {
    fn baby_name() -> String {
        String::from("Spot")
    }
}

impl Animal for Dog {
    fn baby_name() -> String {
        String::from("puppy")
    }
}

fn main() {
    println!("A baby dog is called a {}", Animal::baby_name());
}
```

<span class="caption">示例 20-21：尝试调用 `Animal` trait 中的 `baby_name` 函数，但 Rust 不知道要用哪个实现</span>

因为 `Animal::baby_name` 没有 `self` 参数，并且可能还有其他类型实现了 `Animal` trait，Rust 无法判断我们想要的是哪个 `Animal::baby_name` 实现。我们会得到这个编译错误：

```console
$ cargo run
   Compiling traits-example v0.1.0 (file:///projects/traits-example)
error[E0790]: cannot call associated function on trait without specifying the corresponding `impl` type
  --> src/main.rs:20:43
   |
 2 |     fn baby_name() -> String;
   |     ------------------------- `Animal::baby_name` defined here
...
20 |     println!("A baby dog is called a {}", Animal::baby_name());
   |                                           ^^^^^^^^^^^^^^^^^^^ cannot call associated function of trait
   |
help: use the fully-qualified path to the only available implementation
   |
20 |     println!("A baby dog is called a {}", <Dog as Animal>::baby_name());
   |                                           +++++++       +

For more information about this error, try `rustc --explain E0790`.
error: could not compile `traits-example` (bin "traits-example") due to 1 previous error
```

为了消除歧义，告诉 Rust 我们要用 `Animal` 针对 `Dog` 的实现，而不是 `Animal` 针对其他某个类型的实现，就需要使用完全限定语法。示例 20-22 演示了如何使用完全限定语法。

<span class="filename">文件名: src/main.rs</span>

```rust
trait Animal {
    fn baby_name() -> String;
}

struct Dog;

impl Dog {
    fn baby_name() -> String {
        String::from("Spot")
    }
}

impl Animal for Dog {
    fn baby_name() -> String {
        String::from("puppy")
    }
}

fn main() {
    println!("A baby dog is called a {}", <Dog as Animal>::baby_name());
}
```

<span class="caption">示例 20-22：使用完全限定语法指定要调用 `Dog` 上 `Animal` trait 实现中的 `baby_name` 函数</span>

我们在尖括号内为 Rust 提供了一个类型标注，表示想调用 `Dog` 上 `Animal` trait 实现中的 `baby_name` 方法，即在此次函数调用中把 `Dog` 类型当作 `Animal` 来对待。现在这段代码会打印出我们想要的结果：

```console
$ cargo run
   Compiling traits-example v0.1.0 (file:///projects/traits-example)
    Finished `dev` profile [unoptimized + debuginfo] target(s) in 0.48s
     Running `target/debug/traits-example`
A baby dog is called a puppy
```

一般而言，完全限定语法的形式如下：

```rust,ignore
<Type as Trait>::function(receiver_if_method, next_arg, ...);
```

对于不是方法的关联函数，这里不会有 `receiver`：只有其他参数的列表。你可以在任何调用函数或方法的地方使用完全限定语法。不过，凡是 Rust 能从程序中其他信息推断出来的部分，都可以省略。只有当存在多个同名实现、需要帮助 Rust 辨认你想调用哪个实现时，才需要用到这种更冗长的语法。

<!-- 旧标题，不要移除，否则链接可能失效 -->

<a id="using-supertraits-to-require-one-traits-functionality-within-another-trait"></a>

### 使用 supertrait

有时你可能会写一个依赖另一个 trait 的 trait 定义：要让某个类型实现第一个 trait，你希望要求它同时实现第二个 trait。这样做是为了让你的 trait 定义能够利用第二个 trait 的关联项。你的 trait 定义所依赖的那个 trait，称为你的 trait 的*超（父）trait*（supertrait）。

例如，假设我们想创建一个 `OutlinePrint` trait，它有一个 `outline_print` 方法，能把传入的值用星号框起来打印。也就是说，给定一个实现了标准库 `Display` trait、输出为 `(x, y)` 的 `Point` 结构体，当我们在 `x` 为 `1`、`y` 为 `3` 的 `Point` 实例上调用 `outline_print` 时，它应该打印出：

```text
**********
*        *
* (1, 3) *
*        *
**********
```

在 `outline_print` 方法的实现中，我们想使用 `Display` trait 的功能。因此，我们需要指明 `OutlinePrint` trait 只适用于同时实现了 `Display`、能提供 `OutlinePrint` 所需功能的类型。我们可以在 trait 定义中指定 `OutlinePrint: Display` 来做到这一点。这种技巧类似于给 trait 添加 trait bound。示例 20-23 展示了 `OutlinePrint` trait 的一个实现。

<span class="filename">文件名: src/main.rs</span>

```rust
use std::fmt;

trait OutlinePrint: fmt::Display {
    fn outline_print(&self) {
        let output = self.to_string();
        let len = output.len();
        println!("{}", "*".repeat(len + 4));
        println!("*{}*", " ".repeat(len + 2));
        println!("* {output} *");
        println!("*{}*", " ".repeat(len + 2));
        println!("{}", "*".repeat(len + 4));
    }
}

fn main() {}
```

<span class="caption">示例 20-23：实现要求 `Display` 功能的 `OutlinePrint` trait</span>

因为我们已经指定 `OutlinePrint` 要求 `Display` trait，所以可以使用 `to_string` 函数，它会被自动实现给任何实现了 `Display` 的类型。如果没有在 trait 名称后加上冒号并指定 `Display` trait，就尝试使用 `to_string`，我们会得到一个错误，说在当前作用域中没有为 `&Self` 类型找到名为 `to_string` 的方法。

来看看如果尝试为一个没有实现 `Display` 的类型实现 `OutlinePrint`，比如 `Point` 结构体，会发生什么：

<span class="filename">文件名: src/main.rs</span>

```rust,ignore,does_not_compile
use std::fmt;

trait OutlinePrint: fmt::Display {
    fn outline_print(&self) {
        let output = self.to_string();
        let len = output.len();
        println!("{}", "*".repeat(len + 4));
        println!("*{}*", " ".repeat(len + 2));
        println!("* {output} *");
        println!("*{}*", " ".repeat(len + 2));
        println!("{}", "*".repeat(len + 4));
    }
}

struct Point {
    x: i32,
    y: i32,
}

impl OutlinePrint for Point {}

fn main() {
    let p = Point { x: 1, y: 3 };
    p.outline_print();
}
```

我们会得到一个错误，说需要实现 `Display`，但它尚未实现：

```console
$ cargo run
   Compiling traits-example v0.1.0 (file:///projects/traits-example)
error[E0277]: `Point` doesn't implement `std::fmt::Display`
  --> src/main.rs:20:23
   |
20 | impl OutlinePrint for Point {}
   |                       ^^^^^ unsatisfied trait bound
   |
help: the trait `std::fmt::Display` is not implemented for `Point`
  --> src/main.rs:15:1
   |
15 | struct Point {
   | ^^^^^^^^^^^^
note: required by a bound in `OutlinePrint`
  --> src/main.rs:3:21
   |
 3 | trait OutlinePrint: fmt::Display {
   |                     ^^^^^^^^^^^^ required by this bound in `OutlinePrint`

error[E0277]: `Point` doesn't implement `std::fmt::Display`
  --> src/main.rs:24:7
   |
24 |     p.outline_print();
   |       ^^^^^^^^^^^^^ unsatisfied trait bound
   |
help: the trait `std::fmt::Display` is not implemented for `Point`
  --> src/main.rs:15:1
   |
15 | struct Point {
   | ^^^^^^^^^^^^
note: required by a bound in `OutlinePrint::outline_print`
  --> src/main.rs:3:21
   |
 3 | trait OutlinePrint: fmt::Display {
   |                     ^^^^^^^^^^^^ required by this bound in `OutlinePrint::outline_print`
 4 |     fn outline_print(&self) {
   |        ------------- required by a bound in this associated function

For more information about this error, try `rustc --explain E0277`.
error: could not compile `traits-example` (bin "traits-example") due to 2 previous errors
```

为了解决这个问题，我们在 `Point` 上实现 `Display`，满足 `OutlinePrint` 要求的约束，就像这样：

<span class="filename">文件名: src/main.rs</span>

```rust
trait OutlinePrint: fmt::Display {
    fn outline_print(&self) {
        let output = self.to_string();
        let len = output.len();
        println!("{}", "*".repeat(len + 4));
        println!("*{}*", " ".repeat(len + 2));
        println!("* {output} *");
        println!("*{}*", " ".repeat(len + 2));
        println!("{}", "*".repeat(len + 4));
    }
}

struct Point {
    x: i32,
    y: i32,
}

impl OutlinePrint for Point {}

use std::fmt;

impl fmt::Display for Point {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        write!(f, "({}, {})", self.x, self.y)
    }
}

fn main() {
    let p = Point { x: 1, y: 3 };
    p.outline_print();
}
```

这样，在 `Point` 上实现 `OutlinePrint` trait 就能成功编译，我们也可以在 `Point` 实例上调用 `outline_print`，把它显示在星号组成的框里。

<!-- 旧标题，不要移除，否则链接可能失效 -->

<a id="using-the-newtype-pattern-to-implement-external-traits-on-external-types"></a>
<a id="using-the-newtype-pattern-to-implement-external-traits"></a>

### 用 newtype 模式实现外部 trait

在第 10 章的[“为类型实现 trait”][implementing-a-trait-on-a-type]<!-- ignore -->一节中，我们提到过孤儿规则（orphan rule）：只有当 trait 或类型（或者两者）对当前 crate 是本地的时候，才允许在类型上实现 trait。使用 newtype 模式可以绕过这一限制，具体做法是在一个元组结构体中创建新类型。（我们在第 5 章的[“使用元组结构体创建不同的类型”][tuple-structs]<!-- ignore -->一节中介绍过元组结构体。）这个元组结构体只有一个字段，是对我们想要为其实现 trait 的那个类型的一层薄包装。这样，包装类型对当前 crate 来说就是本地的，我们就可以在这个包装上实现 trait。*Newtype* 一词源自 Haskell 编程语言。使用这种模式没有运行时性能损失，包装类型在编译时就会被消除。

举个例子，假设我们想在 `Vec<T>` 上实现 `Display`，但孤儿规则不允许我们直接这样做，因为 `Display` trait 和 `Vec<T>` 类型都定义在我们 crate 之外。我们可以创建一个保存 `Vec<T>` 实例的 `Wrapper` 结构体，然后在 `Wrapper` 上实现 `Display` 并使用其中的 `Vec<T>` 值，如示例 20-24 所示。

<span class="filename">文件名: src/main.rs</span>

```rust
use std::fmt;

struct Wrapper(Vec<String>);

impl fmt::Display for Wrapper {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        write!(f, "[{}]", self.0.join(", "))
    }
}

fn main() {
    let w = Wrapper(vec![String::from("hello"), String::from("world")]);
    println!("w = {w}");
}
```

<span class="caption">示例 20-24：创建一个包装 `Vec<String>` 的 `Wrapper` 类型以实现 `Display`</span>

`Display` 的实现使用 `self.0` 来访问内部的 `Vec<T>`，因为 `Wrapper` 是元组结构体，而 `Vec<T>` 是元组中索引为 0 的项。然后，我们就可以在 `Wrapper` 上使用 `Display` trait 的功能了。

这种技巧的缺点是 `Wrapper` 是一个新类型，因此它没有它所持有的值的方法。我们得把 `Vec<T>` 的所有方法都直接实现在 `Wrapper` 上，让这些方法委托给 `self.0`，这样才能把 `Wrapper` 完全当作 `Vec<T>` 来用。如果希望新类型拥有内部类型的所有方法，可以在 `Wrapper` 上实现 `Deref` trait 来返回内部类型，这是一个解决方案（我们在第 15 章的[“把智能指针当作常规引用使用”][smart-pointer-deref]<!-- ignore -->一节中讨论过 `Deref` trait 的实现）。如果不希望 `Wrapper` 类型拥有内部类型的所有方法——比如为了限制 `Wrapper` 类型的行为——那就只能手动实现我们确实需要的方法。

即使不涉及 trait，newtype 模式也很有用。让我们把目光转向与 Rust 类型系统交互的一些高级方式。

[newtype]: ch20-02-advanced-traits.html#implementing-external-traits-with-the-newtype-pattern
[implementing-a-trait-on-a-type]: ch10-02-traits.html#implementing-a-trait-on-a-type
[traits]: ch10-02-traits.html
[smart-pointer-deref]: ch15-02-deref.html#treating-smart-pointers-like-regular-references
[tuple-structs]: ch05-01-defining-structs.html#creating-different-types-with-tuple-structs
