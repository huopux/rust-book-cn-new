<!-- 旧标题，不要移除，否则链接可能失效 -->

<a id="treating-smart-pointers-like-regular-references-with-the-deref-trait"></a>
<a id="treating-smart-pointers-like-regular-references-with-deref"></a>

## 把智能指针当作常规引用使用

实现 `Deref` trait 可以让你自定义**解引用运算符**（*dereference operator*）`*` 的行为（注意别把它和乘法运算符或通配符运算符搞混了）。通过实现 `Deref`，让智能指针可以像常规引用一样被对待，你就可以编写处理引用的代码，并把它同样用在智能指针上。

我们先来看看解引用运算符在常规引用上是如何工作的。然后，我们会尝试定义一个行为像 `Box<T>` 的自定义类型，看看为什么解引用运算符在我们新定义的类型上不能像在引用上那样工作。我们会探索实现 `Deref` trait 如何让智能指针以类似引用的方式工作。接着，我们会看看 Rust 的解引用强制转换（deref coercion）功能，以及它如何让我们既能处理引用，也能处理智能指针。

<!-- 旧标题，不要移除，否则链接可能失效 -->

<a id="following-the-pointer-to-the-value-with-the-dereference-operator"></a>
<a id="following-the-pointer-to-the-value"></a>

### 顺着引用找到值

常规引用是一种指针类型，而理解指针的一种方式，是把它看成指向存放在别处的值的箭头。在示例 15-6 中，我们创建了一个指向 `i32` 值的引用，然后用解引用运算符顺着引用找到那个值。

<span class="filename">文件名: src/main.rs</span>

```rust
fn main() {
    let x = 5;
    let y = &x;

    assert_eq!(5, x);
    assert_eq!(5, *y);
}
```

<span class="caption">示例 15-6：使用解引用运算符顺着引用找到 `i32` 值</span>

变量 `x` 持有一个 `i32` 值 `5`。我们把 `y` 设为对 `x` 的引用。可以断言 `x` 等于 `5`。不过，如果想对 `y` 中的值做断言，就必须使用 `*y` 顺着引用找到它指向的值（这就是*解引用*，dereference），这样编译器才能比较实际的值。对 `y` 解引用之后，我们就能访问 `y` 所指向的那个整数值，并拿它和 `5` 比较。

如果改写成 `assert_eq!(5, y);`，会得到这样的编译错误：

```console
$ cargo run
   Compiling deref-example v0.1.0 (file:///projects/deref-example)
error[E0277]: can't compare `{integer}` with `&{integer}`
 --> src/main.rs:6:5
  |
6 |     assert_eq!(5, y);
  |     ^^^^^^^^^^^^^^^^ no implementation for `{integer} == &{integer}`
  |
  = help: the trait `PartialEq<&{integer}>` is not implemented for `{integer}`
  = help: the following other types implement trait `PartialEq<Rhs>`:
            f128
            f16
            f32
            f64
            i128
            i16
            i32
            i64
          and 8 others

For more information about this error, try `rustc --explain E0277`.
error: could not compile `deref-example` (bin "deref-example") due to 1 previous error
```

不能拿数字和数字的引用作比较，因为它们是不同的类型。必须使用解引用运算符，顺着引用找到它指向的值。

### 像引用一样使用 `Box<T>`

我们可以把示例 15-6 的代码改写一下，用 `Box<T>` 代替引用；示例 15-7 中对 `Box<T>` 使用的解引用运算符，和示例 15-6 中对引用使用的解引用运算符效果相同。

<span class="filename">文件名: src/main.rs</span>

```rust
fn main() {
    let x = 5;
    let y = Box::new(x);

    assert_eq!(5, x);
    assert_eq!(5, *y);
}
```

<span class="caption">示例 15-7：对 `Box<i32>` 使用解引用运算符</span>

示例 15-7 和示例 15-6 的主要区别在于，这里我们把 `y` 设为一个 box 实例，它指向 `x` 的一份拷贝，而不是指向 `x` 值的引用。在最后一个断言里，我们可以像 `y` 还是引用时那样，用解引用运算符顺着 box 的指针走。接下来，我们通过定义自己的 box 类型，来探索 `Box<T>` 究竟有什么特别之处，让它能使用解引用运算符。

### 定义自己的智能指针

来构建一个和标准库提供的 `Box<T>` 类似的包装类型，亲身体会一下智能指针类型默认情况下与引用有什么不同。然后，我们再看如何给它加上使用解引用运算符的能力。

> 注意：我们将要构建的 `MyBox<T>` 类型和真正的 `Box<T>` 有一个很大的区别：我们的版本不会把数据存在堆上。这个例子关注的是 `Deref`，所以数据实际存在哪里，不如类指针的行为那么重要。

`Box<T>` 类型说到底被定义为一个只含一个元素的元组结构体，所以示例 15-8 也用同样的方式定义了一个 `MyBox<T>` 类型。我们还会定义一个 `new` 函数，与 `Box<T>` 上定义的 `new` 函数对应。

<span class="filename">文件名: src/main.rs</span>

```rust
struct MyBox<T>(T);

impl<T> MyBox<T> {
    fn new(x: T) -> MyBox<T> {
        MyBox(x)
    }
}

fn main() {}
```

<span class="caption">示例 15-8：定义 `MyBox<T>` 类型</span>

我们定义了一个名为 `MyBox` 的结构体，并声明了一个泛型参数 `T`，因为我们希望这个类型能存放任意类型的值。`MyBox` 是一个元组结构体，里面有一个类型为 `T` 的元素。`MyBox::new` 函数接收一个类型为 `T` 的参数，并返回一个存放传入值的 `MyBox` 实例。

接下来，试着把示例 15-7 中的 `main` 函数加到示例 15-8 里，并改成使用我们定义的 `MyBox<T>` 类型，而不是 `Box<T>`。示例 15-9 的代码无法编译，因为 Rust 不知道该如何解引用 `MyBox`。

<span class="filename">文件名: src/main.rs</span>

```rust,ignore,does_not_compile
struct MyBox<T>(T);

impl<T> MyBox<T> {
    fn new(x: T) -> MyBox<T> {
        MyBox(x)
    }
}

fn main() {
    let x = 5;
    let y = MyBox::new(x);

    assert_eq!(5, x);
    assert_eq!(5, *y);
}
```

<span class="caption">示例 15-9：尝试像使用引用和 `Box<T>` 那样使用 `MyBox<T>`</span>

得到的编译错误如下：

```console
$ cargo run
   Compiling deref-example v0.1.0 (file:///projects/deref-example)
error[E0614]: type `MyBox<{integer}>` cannot be dereferenced
  --> src/main.rs:14:19
   |
14 |     assert_eq!(5, *y);
   |                   ^^ can't be dereferenced

For more information about this error, try `rustc --explain E0614`.
error: could not compile `deref-example` (bin "deref-example") due to 1 previous error
```

我们的 `MyBox<T>` 类型无法解引用，因为我们还没有为它实现这个能力。要启用 `*` 运算符的解引用功能，就需要实现 `Deref` trait。

<!-- 旧标题，不要移除，否则链接可能失效 -->

<a id="treating-a-type-like-a-reference-by-implementing-the-deref-trait"></a>

### 实现 `Deref` trait

如第 10 章的[“为类型实现 trait”][impl-trait]<!-- ignore -->中所讨论的，要实现一个 trait，需要为它的必需方法提供实现。标准库提供的 `Deref` trait 要求我们实现一个名为 `deref` 的方法，该方法借用 `self` 并返回一个指向内部数据的引用。示例 15-10 包含一个要添加到 `MyBox<T>` 定义中的 `Deref` 实现。

<span class="filename">文件名: src/main.rs</span>

```rust
use std::ops::Deref;

impl<T> Deref for MyBox<T> {
    type Target = T;

    fn deref(&self) -> &Self::Target {
        &self.0
    }
}

struct MyBox<T>(T);

impl<T> MyBox<T> {
    fn new(x: T) -> MyBox<T> {
        MyBox(x)
    }
}

fn main() {
    let x = 5;
    let y = MyBox::new(x);

    assert_eq!(5, x);
    assert_eq!(5, *y);
}
```

<span class="caption">示例 15-10：为 `MyBox<T>` 实现 `Deref`</span>

`type Target = T;` 语法为 `Deref` trait 定义了一个供其使用的关联类型。关联类型是一种声明泛型参数的略有不同的方式，不过现在不用为它操心；第 20 章会更详细地介绍它。

我们在 `deref` 的方法体里写上 `&self.0`，这样 `deref` 就返回一个指向我们想通过 `*` 运算符访问的值的引用；回忆一下第 5 章的[“用元组结构体创建不同的类型”][tuple-structs]<!-- ignore -->，`.0` 访问的是元组结构体中的第一个值。示例 15-9 中那个对 `MyBox<T>` 值调用 `*` 的 `main` 函数现在可以编译了，断言也能通过！

没有 `Deref` trait 时，编译器只能解引用 `&` 引用。`deref` 方法让编译器能够接收任何实现了 `Deref` 的类型的值，并调用它的 `deref` 方法，得到一个编译器知道该如何解引用的引用。

当我们在示例 15-9 中写下 `*y` 时，Rust 在背后实际执行的是下面这段代码：

```rust,ignore
*(y.deref())
```

Rust 会把 `*` 运算符替换成先调用 `deref` 方法、再进行一次普通解引用，这样我们就不必去琢磨是否需要调用 `deref` 方法。Rust 的这个特性让我们写出的代码，不管面对的是常规引用还是实现了 `Deref` 的类型，行为都完全一样。

`deref` 方法返回的是值的引用，而 `*(y.deref())` 括号外的普通解引用仍然必不可少，原因和所有权系统有关。如果 `deref` 方法直接返回值而不是值的引用，这个值就会从 `self` 中被移走。无论是这里，还是大多数使用解引用运算符的场合，我们都不希望取得 `MyBox<T>` 内部值的所有权。

注意，每当我们在代码中使用一个 `*`，这个 `*` 运算符都只会被替换成一次对 `deref` 方法的调用，再加一次对 `*` 运算符的调用。因为对 `*` 运算符的这种替换不会无限递归，最终得到的是 `i32` 类型的数据，与示例 15-9 中 `assert_eq!` 里的 `5` 相匹配。

<!-- 旧标题，不要移除，否则链接可能失效 -->

<a id="implicit-deref-coercions-with-functions-and-methods"></a>
<a id="using-deref-coercions-in-functions-and-methods"></a>

### 在函数和方法中使用解引用强制转换

**解引用强制转换**（*deref coercion*）会把一个指向实现了 `Deref` trait 的类型的引用，转换成指向另一种类型的引用。例如，解引用强制转换可以把 `&String` 转换成 `&str`，因为 `String` 实现了 `Deref` trait，其 `deref` 返回 `&str`。解引用强制转换是 Rust 对函数和方法参数做的一种便利处理，它只对实现了 `Deref` trait 的类型生效。当我们把一个指向某个类型值的引用作为参数，传给一个函数或方法，而这个参数的类型与函数或方法定义中的参数类型不匹配时，这种转换就会自动发生。一连串对 `deref` 方法的调用，会把我提供的类型转换成参数需要的类型。

Rust 加入解引用强制转换，是为了让编写函数和方法调用的程序员不必再用 `&` 和 `*` 添加那么多显式的引用和解引用。这个功能也让我们能写出更多既可处理引用、又可处理智能指针的代码。

为了看看解引用强制转换的实际效果，让我们使用示例 15-8 中定义的 `MyBox<T>` 类型，以及示例 15-10 中为它添加的 `Deref` 实现。示例 15-11 展示了一个带字符串 slice 参数的函数定义。

<span class="filename">文件名: src/main.rs</span>

```rust
fn hello(name: &str) {
    println!("Hello, {name}!");
}

fn main() {}
```

<span class="caption">示例 15-11：带 `&str` 类型参数 `name` 的 `hello` 函数</span>

我们可以用字符串 slice 作为参数调用 `hello` 函数，比如 `hello("Rust");`。解引用强制转换让 `hello` 也可以用指向 `MyBox<String>` 类型值的引用来调用，如示例 15-12 所示。

<span class="filename">文件名: src/main.rs</span>

```rust
use std::ops::Deref;

impl<T> Deref for MyBox<T> {
    type Target = T;

    fn deref(&self) -> &T {
        &self.0
    }
}

struct MyBox<T>(T);

impl<T> MyBox<T> {
    fn new(x: T) -> MyBox<T> {
        MyBox(x)
    }
}

fn hello(name: &str) {
    println!("Hello, {name}!");
}

fn main() {
    let m = MyBox::new(String::from("Rust"));
    hello(&m);
}
```

<span class="caption">示例 15-12：用指向 `MyBox<String>` 值的引用调用 `hello`，这能成功是因为解引用强制转换</span>

这里我们用参数 `&m` 调用 `hello`，它是指向 `MyBox<String>` 值的引用。因为我们在示例 15-10 中为 `MyBox<T>` 实现了 `Deref` trait，Rust 可以通过调用 `deref` 把 `&MyBox<String>` 变成 `&String`。标准库为 `String` 提供了一个 `Deref` 实现，它返回字符串 slice，这可以在 `Deref` 的 API 文档中查到。Rust 会再次调用 `deref`，把 `&String` 变成 `&str`，正好符合 `hello` 函数的定义。

如果 Rust 没有实现解引用强制转换，那么为了用 `&MyBox<String>` 类型的值调用 `hello`，我们就得写示例 15-13 中的代码，而不是示例 15-12 的代码。

<span class="filename">文件名: src/main.rs</span>

```rust
use std::ops::Deref;

impl<T> Deref for MyBox<T> {
    type Target = T;

    fn deref(&self) -> &T {
        &self.0
    }
}

struct MyBox<T>(T);

impl<T> MyBox<T> {
    fn new(x: T) -> MyBox<T> {
        MyBox(x)
    }
}

fn hello(name: &str) {
    println!("Hello, {name}!");
}

fn main() {
    let m = MyBox::new(String::from("Rust"));
    hello(&(*m)[..]);
}
```

<span class="caption">示例 15-13：如果 Rust 没有解引用强制转换，我们不得不写的代码</span>

`(*m)` 先把 `MyBox<String>` 解引用成 `String`。然后，`&` 和 `[..]` 取得整个 `String` 对应的字符串 slice，以匹配 `hello` 的签名。没有解引用强制转换，这么多符号混在一起，这段代码会变得更难读、难写、难懂。解引用强制转换让 Rust 替我们自动处理这些转换。

当所涉及的类型定义了 `Deref` trait 时，Rust 会分析这些类型，并按需使用任意多次 `Deref::deref`，直到得到一个与参数类型匹配的引用。需要插入多少次 `Deref::deref` 在编译时就已经确定，所以利用解引用强制转换没有运行时开销！

<!-- 旧标题，不要移除，否则链接可能失效 -->

<a id="how-deref-coercion-interacts-with-mutability"></a>

### 处理可变引用上的解引用强制转换

正如可以用 `Deref` trait 重载不可变引用上的 `*` 运算符，也可以用 `DerefMut` trait 重载可变引用上的 `*` 运算符。

Rust 在发现类型和 trait 实现满足以下三种情况时，会进行解引用强制转换：

1. 当 `T: Deref<Target=U>` 时，从 `&T` 到 `&U`
2. 当 `T: DerefMut<Target=U>` 时，从 `&mut T` 到 `&mut U`
3. 当 `T: Deref<Target=U>` 时，从 `&mut T` 到 `&U`

前两种情况除了第二种涉及可变性之外是一样的。第一种情况是说，如果你有一个 `&T`，并且 `T` 实现了 `Deref`，目标是某个类型 `U`，那么你可以直接得到一个 `&U`。第二种情况是说，同样的解引用强制转换也适用于可变引用。

第三种情况要微妙一些：Rust 也会把可变引用强制转换成不可变引用。但反过来就*不行*：不可变引用永远不会被强制转换成可变引用。根据借用规则，如果你有一个可变引用，这个可变引用必须是该数据的唯一引用（否则程序无法编译）。把一个可变引用转换成不可变引用，绝不会破坏借用规则。而把不可变引用转换成可变引用，就要求原来的不可变引用是该数据唯一的不可变引用，但借用规则并不保证这一点。因此，Rust 不能假定不可变引用可以转换成可变引用。

[impl-trait]: ch10-02-traits.html#implementing-a-trait-on-a-type
[tuple-structs]: ch05-01-defining-structs.html#creating-different-types-with-tuple-structs
