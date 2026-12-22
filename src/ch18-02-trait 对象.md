<!-- 旧标题，不要移除，否则链接可能失效 -->

<a id="using-trait-objects-that-allow-for-values-of-different-types"></a>

## 用 trait 对象抽象共享行为

第 8 章提到过，vector 的一个局限是它只能存放同一种类型的元素。示例 8-9 里我们用过一种变通做法：定义一个 `SpreadsheetCell` 枚举，让不同的变体分别存放整数、浮点数和文本。这样，每个单元格可以存放不同类型的数据，同时仍然可以用一个 vector 表示一整行单元格。当我们可互换的元素是一组在编译代码时就已知的固定类型时，这是一个完全可行的方案。

然而，有时候我们希望库的使用者能够在特定情境下扩展可用的类型集合。为了展示如何做到这一点，我们会创建一个图形用户界面（graphical user interface，GUI）工具的例子：它遍历一个列表，对其中每一项调用 `draw` 方法，把它画到屏幕上——这是 GUI 工具中很常见的技术。我们将创建一个名为 `gui` 的库 crate，其中包含一个 GUI 库的结构。这个 crate 可以包含一些供人使用的类型，例如 `Button` 或 `TextField`。此外，`gui` 的使用者会想创建自己的、可以绘制的类型：比如，一位程序员可能添加一个 `Image`，另一位可能添加一个 `SelectBox`。

在编写这个库的时候，我们无法知道、也无法定义其他程序员可能想要创建的所有类型。但我们知道，`gui` 需要记录许多不同类型的值，并且需要对这些类型各异的每个值调用 `draw` 方法。它不需要确切知道调用 `draw` 方法时会发生什么，只需要知道那个值提供了这个方法供我们调用。

在支持继承的语言里，要这样做，可以定义一个名为 `Component` 的类，它带有一个名为 `draw` 的方法。`Button`、`Image` 和 `SelectBox` 等其他类会继承 `Component`，从而继承 `draw` 方法。它们可以各自覆盖 `draw` 方法，定义自己的行为，而框架则可以把所有这些类型都当作 `Component` 的实例，在它们上面调用 `draw`。但 Rust 没有继承，所以我们需要用另一种方式组织 `gui` 库，让使用者能够创建与该库兼容的新类型。

### 为共同行为定义 trait

为了实现我们希望 `gui` 具备的行为，我们定义一个名为 `Draw` 的 trait，其中只有一个名为 `draw` 的方法。接着，我们可以定义一个存放 trait 对象的 vector。_trait 对象_（trait object）同时指向两样东西：一个实现了我们指定 trait 的类型的实例，以及一张用于在运行时查找该类型的 trait 方法的表。创建 trait 对象时，我们先指定某种指针，比如引用或 `Box<T>` 智能指针，然后写 `dyn` 关键字，再指定相关的 trait。（trait 对象为什么必须使用指针，我们会在第 20 章的[“动态大小类型和 `Sized` trait”][dynamically-sized]<!-- ignore -->中讨论。）trait 对象可以用在泛型或具体类型的位置上。凡是我们使用 trait 对象的地方，Rust 的类型系统都会在编译时确保用在该上下文中的任何值实现了 trait 对象的 trait。因此，我们不必在编译时就知道所有可能的类型。

前面提过，在 Rust 里我们避免把结构体和枚举称为“对象”，以便与其他语言中的对象区分开。在结构体或枚举中，结构体字段里的数据和 `impl` 块里的行为是分开的，而在其他语言中，合并成一个概念的数据与行为往往被称为对象。trait 对象与其他语言中的对象不同，因为我们不能给 trait 对象添加数据。trait 对象也不像其他语言中的对象那样用途广泛：它专门的用途是允许在共同行为之上进行抽象。

示例 18-3 展示了如何定义一个名为 `Draw` 的 trait，其中有一个名为 `draw` 的方法。

<span class="filename">文件名: src/lib.rs</span>

```rust
pub trait Draw {
    fn draw(&self);
}
```

<span class="caption">示例 18-3：`Draw` trait 的定义</span>

在第 10 章讨论如何定义 trait 时，这个语法应该已经见过了。接下来是一些新语法：示例 18-4 定义了一个名为 `Screen` 的结构体，它持有名为 `components` 的 vector。这个 vector 的类型是 `Box<dyn Draw>`，也就是一个 trait 对象；它可以代表 `Box` 内任何实现了 `Draw` trait 的类型。

<span class="filename">文件名: src/lib.rs</span>

```rust
pub trait Draw {
    fn draw(&self);
}

pub struct Screen {
    pub components: Vec<Box<dyn Draw>>,
}
```

<span class="caption">示例 18-4：`Screen` 结构体的定义，它的 `components` 字段存放由实现了 `Draw` trait 的 trait 对象组成的 vector</span>

在 `Screen` 结构体上，我们会定义一个名为 `run` 的方法，它对每个 `components` 调用 `draw` 方法，如示例 18-5 所示。

<span class="filename">文件名: src/lib.rs</span>

```rust
pub trait Draw {
    fn draw(&self);
}

pub struct Screen {
    pub components: Vec<Box<dyn Draw>>,
}

impl Screen {
    pub fn run(&self) {
        for component in self.components.iter() {
            component.draw();
        }
    }
}
```

<span class="caption">示例 18-5：`Screen` 上的 `run` 方法，它会对每个 component 调用 `draw` 方法</span>

这种工作方式与定义一个使用泛型类型参数和 trait bound 的结构体不同。泛型类型参数一次只能代入一个具体类型，而 trait 对象允许在运行时由多个具体类型来充当。例如，我们可以像示例 18-6 那样，用泛型和 trait bound 来定义 `Screen` 结构体。

<span class="filename">文件名: src/lib.rs</span>

```rust
pub trait Draw {
    fn draw(&self);
}

pub struct Screen<T: Draw> {
    pub components: Vec<T>,
}

impl<T> Screen<T>
where
    T: Draw,
{
    pub fn run(&self) {
        for component in self.components.iter() {
            component.draw();
        }
    }
}
```

<span class="caption">示例 18-6：使用泛型和 trait bound 的另一种 `Screen` 结构体及其 `run` 方法实现</span>

这会限制我们只能使用这样一个 `Screen` 实例：它的组件列表要么全是 `Button` 类型，要么全是 `TextField` 类型。如果你面对的始终是同质的集合，那么使用泛型和 trait bound 更合适，因为这些定义会在编译时按具体类型进行单态化。

另一方面，用 trait 对象的方法，一个 `Screen` 实例可以持有这样一个 `Vec<T>`：里面既有 `Box<Button>`，也有 `Box<TextField>`。我们来看看它是如何工作的，之后再谈运行时性能方面的影响。

### 实现 trait

现在我们来添加一些实现了 `Draw` trait 的类型。我们将提供 `Button` 类型。再强调一次，真正实现一个 GUI 库超出了本书的范围，所以 `draw` 方法体内不会有任何有用的实现。可以想象一下实现大致是什么样子：一个 `Button` 结构体可能会有 `width`、`height` 和 `label` 字段，如示例 18-7 所示。

<span class="filename">文件名: src/lib.rs</span>

```rust
pub trait Draw {
    fn draw(&self);
}

pub struct Screen {
    pub components: Vec<Box<dyn Draw>>,
}

impl Screen {
    pub fn run(&self) {
        for component in self.components.iter() {
            component.draw();
        }
    }
}

pub struct Button {
    pub width: u32,
    pub height: u32,
    pub label: String,
}

impl Draw for Button {
    fn draw(&self) {
        // 实际绘制按钮的代码
    }
}
```

<span class="caption">示例 18-7：一个实现了 `Draw` trait 的 `Button` 结构体</span>

`Button` 上的 `width`、`height` 和 `label` 字段与其他组件上的字段不同；例如，`TextField` 类型可能有同样这几个字段，外加一个 `placeholder` 字段。我们想在屏幕上绘制的每一种类型都会实现 `Draw` trait，但在 `draw` 方法中使用不同的代码，定义如何绘制该类型，就像这里的 `Button` 一样（如前所述，不包含实际的 GUI 代码）。比如，`Button` 类型可能还有一个额外的 `impl` 块，里面的方法处理用户点击按钮时发生的事情。这类方法不适用于 `TextField` 之类的类型。

如果使用我们库的人决定实现一个 `SelectBox` 结构体，带有 `width`、`height` 和 `options` 字段，那么他也会在 `SelectBox` 类型上实现 `Draw` trait，如示例 18-8 所示。

<span class="filename">文件名: src/main.rs</span>

```rust
use gui::Draw;

struct SelectBox {
    width: u32,
    height: u32,
    options: Vec<String>,
}

impl Draw for SelectBox {
    fn draw(&self) {
        // 实际绘制选择框的代码
    }
}

fn main() {}
```

<span class="caption">示例 18-8：另一个使用 `gui` 的 crate，它在 `SelectBox` 结构体上实现了 `Draw` trait</span>

现在，库的使用者可以编写自己的 `main` 函数来创建一个 `Screen` 实例。他们可以把 `SelectBox` 和 `Button` 各自放进一个 `Box<T>`，使其成为 trait 对象，再添加到 `Screen` 实例中。接着就可以调用 `Screen` 实例上的 `run` 方法，它会依次对每个组件调用 `draw`。示例 18-9 展示了这个实现。

<span class="filename">文件名: src/main.rs</span>

```rust
use gui::Draw;

struct SelectBox {
    width: u32,
    height: u32,
    options: Vec<String>,
}

impl Draw for SelectBox {
    fn draw(&self) {
        // 实际绘制选择框的代码
    }
}

use gui::{Button, Screen};

fn main() {
    let screen = Screen {
        components: vec![
            Box::new(SelectBox {
                width: 75,
                height: 10,
                options: vec![
                    String::from("Yes"),
                    String::from("Maybe"),
                    String::from("No"),
                ],
            }),
            Box::new(Button {
                width: 50,
                height: 10,
                label: String::from("OK"),
            }),
        ],
    };

    screen.run();
}
```

<span class="caption">示例 18-9：使用 trait 对象存放实现了同一 trait 的不同类型的值</span>

我们编写这个库的时候，并不知道有人可能会添加 `SelectBox` 类型，但 `Screen` 的实现依然能够操作并绘制这个新类型，因为 `SelectBox` 实现了 `Draw` trait，也就是说它实现了 `draw` 方法。

这种只关心值会响应哪些消息、而不关心值的具体类型的思想，类似于动态类型语言中的 _鸭子类型_（duck typing）概念：如果它走起来像鸭子，叫起来也像鸭子，那它一定是只鸭子！在示例 18-5 中 `Screen` 对 `run` 的实现里，`run` 不需要知道每个组件的具体类型。它不检查某个组件是 `Button` 还是 `SelectBox` 的实例，只是在组件上调用 `draw` 方法。通过把 `Box<dyn Draw>` 指定为 `components` vector 中值的类型，我们定义的 `Screen` 所需要的就是能够在其上调用 `draw` 方法的值。

用 trait 对象和 Rust 的类型系统写出类似鸭子类型的代码，好处在于：我们永远不必在运行时检查某个值是否实现了某个方法，也不必担心值没有实现某个方法却被我们调用而导致错误。如果这些值没有实现 trait 对象所需的 trait，Rust 根本不会编译我们的代码。

例如，示例 18-10 展示了如果试图用一个 `String` 作为组件来创建 `Screen` 会发生什么。

<span class="filename">文件名: src/main.rs</span>

```rust
use gui::Screen;

fn main() {
    let screen = Screen {
        components: vec![Box::new(String::from("Hi"))],
    };

    screen.run();
}
```

<span class="caption">示例 18-10：尝试使用没有实现 trait 对象的 trait 的类型</span>

我们会得到这个错误，因为 `String` 没有实现 `Draw` trait：

```console
$ cargo run
   Compiling gui v0.1.0 (file:///projects/gui)
error[E0277]: the trait bound `String: Draw` is not satisfied
  --> src/main.rs:5:26
   |
 5 |         components: vec![Box::new(String::from("Hi"))],
   |                          ^^^^^^^^^^^^^^^^^^^^^^^^^^^^ the trait `Draw` is not implemented for `String`
   |
help: the trait `Draw` is implemented for `Button`
  --> src/lib.rs:23:1
   |
23 | impl Draw for Button {
   | ^^^^^^^^^^^^^^^^^^^^
   = note: required for the cast from `Box<String>` to `Box<dyn Draw>`

For more information about this error, try `rustc --explain E0277`.
error: could not compile `gui` (bin "gui") due to 1 previous error
```

这个错误告诉我们：要么我们传给 `Screen` 的东西不是原本想传的，应该换一个类型；要么我们应该为 `String` 实现 `Draw`，这样 `Screen` 就能在它上面调用 `draw` 了。

<!-- 旧标题，不要移除，否则链接可能失效 -->

<a id="trait-objects-perform-dynamic-dispatch"></a>

### 执行动态分发

回想一下，我们在第 10 章[“泛型代码的性能”][performance-of-code-using-generics]<!-- ignore -->中讨论过编译器对泛型进行的单态化过程：编译器会为每一个用来替代泛型类型参数的具体类型，生成函数和方法的非泛型实现。单态化生成的代码进行的是 _静态分发_（static dispatch），也就是编译器在编译时就知道你调用的是哪个方法。与此相对的是 _动态分发_（dynamic dispatch），即编译器在编译时无法确定你调用的是哪个方法。在动态分发的情况下，编译器生成的代码会在运行时确定该调用哪个方法。

使用 trait 对象时，Rust 必须采用动态分发。编译器并不知道可能配合使用 trait 对象的代码会用到哪些类型，因此也就不知道应该调用实现在哪个类型上的哪个方法。相反，Rust 会在运行时利用 trait 对象内部的指针来获知该调用哪个方法。这种查找会带来运行时开销，静态分发则没有。动态分发还阻止编译器把方法的代码内联，进而使一些优化无法进行；此外，Rust 对于哪里可用、哪里不可用动态分发作了一些规定，叫作 _dyn 兼容性_（dyn compatibility）。这些规则超出了本书讨论的范围，不过你可以在[参考手册][dyn-compatibility]<!-- ignore -->中读到更多。话说回来，我们在示例 18-5 中写的代码、以及示例 18-9 中所能支持的代码，确实获得了额外的灵活性，所以这是一个需要权衡的取舍。

[performance-of-code-using-generics]: ch10-01-syntax.html#performance-of-code-using-generics
[dynamically-sized]: ch20-03-advanced-types.html#dynamically-sized-types-and-the-sized-trait
[dyn-compatibility]: https://doc.rust-lang.org/reference/items/traits.html#dyn-compatibility
