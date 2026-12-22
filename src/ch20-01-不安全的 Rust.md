## 不安全 Rust

到目前为止，我们讨论过的所有代码，其 Rust 的内存安全保证都是在编译时强制执行的。然而，Rust 内部还隐藏着第二种语言，它不会强制执行这些内存安全保证：这被称为*不安全 Rust*（unsafe Rust）。它的工作方式和常规 Rust 一样，但赋予了我们额外的超能力。

不安全 Rust 之所以存在，是因为静态分析本质上是保守的。当编译器试图确定代码是否遵守这些保证时，它宁可拒绝一些有效的程序，也不愿接受一些无效的程序。尽管代码*可能*没问题，但如果 Rust 编译器没有足够的信息来确认，它就会拒绝这段代码。在这种情况下，你可以用不安全代码告诉编译器：“相信我，我知道自己在做什么。”但请注意，使用不安全 Rust 要自担风险：如果不安全代码使用不当，可能会因内存不安全而出现问题，例如解引用空指针。

Rust 有另一副不安全面孔的另一个原因是，底层的计算机硬件本身就是不安全的。如果 Rust 不允许你进行不安全操作，有些任务就无法完成。Rust 需要允许你进行底层系统编程，比如直接与操作系统交互，甚至编写自己的操作系统。从事底层系统编程是这门语言的目标之一。下面让我们来看看不安全 Rust 能做什么，以及怎么做。

<!-- 旧标题，不要移除，否则链接可能失效 -->

<a id="unsafe-superpowers"></a>

### 施展不安全的超能力

要切换到不安全 Rust，可以使用 `unsafe` 关键字，然后开启一个存放不安全代码的新代码块。有五类操作可以在不安全 Rust 中执行，而在安全 Rust 中不行，我们称之为*不安全的超能力*（unsafe superpowers）。这些超能力包括：

1. 解引用裸指针。
2. 调用不安全的函数或方法。
3. 访问或修改可变静态变量。
4. 实现不安全的 trait。
5. 访问 `union` 的字段。

有一点很重要，`unsafe` 并不会关闭借用检查器，也不会禁用 Rust 的任何其他安全检查：如果你在不安全代码中使用了引用，它仍然会被检查。`unsafe` 关键字只是让你能够使用这五项不受编译器内存安全检查的功能。在不安全块内部，你仍然能获得一定程度的安全保障。

另外，`unsafe` 并不意味着块里的代码一定是危险的，或者必然会有内存安全问题：它的意图是让你作为程序员，确保 `unsafe` 块中的代码以有效的方式访问内存。

人是会犯错的，错误总会出现，但通过要求这五类不安全操作必须位于标记为 `unsafe` 的块中，你就能知道，任何与内存安全相关的错误一定出在某个 `unsafe` 块里。让 `unsafe` 块尽可能小；日后排查内存 bug 时，你会感谢自己的。

为了尽可能隔离不安全代码，最好把这类代码封装在一个安全的抽象里，并提供安全的 API，我们会在本章后面考察不安全函数和方法时讨论这一点。标准库的一部分就是建立在经过审查的不安全代码之上的安全抽象。把不安全代码包装进安全抽象，可以防止对 `unsafe` 的使用泄露到你或你的用户想要使用由 `unsafe` 代码实现的功能的各个地方，因为使用这个安全抽象是安全的。

下面我们依次来看这五种不安全的超能力，同时也会看一些为不安全代码提供安全接口的抽象。

### 解引用裸指针

在第 4 章的[“悬垂引用”][dangling-references]<!-- ignore -->一节中，我们提到编译器会确保引用总是有效的。不安全 Rust 有两个类似于引用的新类型，叫作*裸指针*（raw pointer）。与引用一样，裸指针可以是不可变的，也可以是可变的，分别写作 `*const T` 和 `*mut T`。这里的星号不是解引用运算符，而是类型名称的一部分。在裸指针的语境中，*不可变*意味着指针在被解引用之后，不能直接对它所指的内容赋值。

裸指针与引用和智能指针不同，它们：

- 允许忽略借用规则，可以同时拥有指向同一位置的不可变指针和可变指针，或者多个可变指针
- 不保证指向有效的内存
- 允许为 null
- 不实现任何自动清理功能

通过放弃 Rust 对这些保证的强制执行，你可以舍弃有保证的安全性，换取更高的性能，或者与 Rust 的保证不适用的其他语言或硬件对接的能力。

示例 20-1 展示了如何创建一个不可变裸指针和一个可变裸指针。

```rust
fn main() {
    let mut num = 5;

    let r1 = &raw const num;
    let r2 = &raw mut num;
}
```

<span class="caption">示例 20-1：使用裸借用运算符创建裸指针</span>

注意这段代码里没有 `unsafe` 关键字。我们可以在安全代码中创建裸指针；只是不能在不安全块之外解引用裸指针，你稍后就会看到这一点。

我们使用裸借用运算符创建了裸指针：`&raw const num` 创建一个 `*const i32` 类型的不可变裸指针，`&raw mut num` 创建一个 `*mut i32` 类型的可变裸指针。因为它们是从局部变量直接创建的，所以我们知道这些特定的裸指针是有效的，但不能对任意一个裸指针都作这样的假设。

为了说明这一点，接下来我们不用裸借用运算符，而是用 `as` 关键字强制转换一个值，来创建一个无法确定其有效性的裸指针。示例 20-2 展示了如何创建一个指向内存中任意地址的裸指针。尝试使用任意内存是未定义行为：那个地址可能有数据，也可能没有；编译器可能会优化掉这次内存访问，或者程序可能会以段错误（segmentation fault）终止。通常没有理由写这样的代码，尤其是在可以用裸借用运算符代替的情况下，但这样写是可行的。

```rust
fn main() {
    let address = 0x012345usize;
    let r = address as *const i32;
}
```

<span class="caption">示例 20-2：创建指向任意内存地址的裸指针</span>

回顾一下，我们可以在安全代码中创建裸指针，但不能解引用裸指针并读取它指向的数据。在示例 20-3 中，我们对一个裸指针使用解引用运算符 `*`，这需要放在 `unsafe` 块中。

```rust
fn main() {
    let mut num = 5;

    let r1 = &raw const num;
    let r2 = &raw mut num;

    unsafe {
        println!("r1 is: {}", *r1);
        println!("r2 is: {}", *r2);
    }
}
```

<span class="caption">示例 20-3：在 `unsafe` 块中解引用裸指针</span>

创建指针本身并无害处；只有当我们试图访问它指向的值时，才可能碰上无效的值。

还要注意，在示例 20-1 和 20-3 中，我们创建的 `*const i32` 和 `*mut i32` 裸指针都指向 `num` 所在的同一个内存位置。如果我们改为尝试创建 `num` 的不可变引用和可变引用，代码就无法编译，因为 Rust 的所有权规则不允许在存在任何不可变引用的同时拥有可变引用。而用裸指针，我们可以创建指向同一位置的不可变指针和可变指针，并通过可变指针修改数据，这有可能造成数据竞争。要多加小心！

既然有这么多危险，为什么还要用裸指针呢？一个主要用途是与 C 代码交互，你会在下一节看到。另一个用途是构建借用检查器无法理解的安全抽象。我们先介绍不安全的函数，然后看一个使用不安全代码的安全抽象的例子。

### 调用不安全的函数或方法

第二类可以在不安全块中执行的操作是调用不安全的函数。不安全函数和方法看起来与常规函数和方法完全一样，只是在定义的其余部分之前多了一个 `unsafe`。这里的 `unsafe` 关键字表示，这个函数有一些在调用时必须满足的要求，因为 Rust 无法保证我们已经满足了这些要求。通过在 `unsafe` 块中调用不安全函数，我们是在声明：我们已经读过这个函数的文档，并且对履行函数的契约负责。

下面是一个名为 `dangerous` 的不安全函数，它的函数体什么也不做：

```rust
fn main() {
    unsafe fn dangerous() {}

    unsafe {
        dangerous();
    }
}
```

我们必须在单独的 `unsafe` 块中调用 `dangerous` 函数。如果试图不使用 `unsafe` 块调用 `dangerous`，就会得到一个错误：

```console
$ cargo run
   Compiling unsafe-example v0.1.0 (file:///projects/unsafe-example)
error[E0133]: call to unsafe function `dangerous` is unsafe and requires unsafe block
 --> src/main.rs:4:5
  |
4 |     dangerous();
  |     ^^^^^^^^^^^ call to unsafe function
  |
  = note: consult the function's documentation for information on how to avoid undefined behavior

For more information about this error, try `rustc --explain E0133`.
error: could not compile `unsafe-example` (bin "unsafe-example") due to 1 previous error
```

使用 `unsafe` 块，我们是在向 Rust 断言：我们已经读过函数的文档，理解如何正确使用它，并已确认满足函数的契约。

要在 `unsafe` 函数的函数体中执行不安全操作，你仍然需要使用 `unsafe` 块，就像在常规函数中一样；如果忘了加，编译器会警告你。这有助于我们把 `unsafe` 块保持得尽可能小，因为整个函数体可能并不都需要不安全操作。

#### 为不安全代码创建安全抽象

仅仅因为函数包含不安全代码，并不意味着需要把整个函数标记为不安全。事实上，用安全函数把不安全代码包装起来是一种常见的抽象。举个例子，我们来研究标准库中的 `split_at_mut` 函数，它需要用到一些不安全代码。我们会探讨如何实现它。这个安全方法定义在可变 slice 上：它接收一个 slice，并在作为参数给定的索引处将其拆分成两个。示例 20-4 展示了如何使用 `split_at_mut`。

```rust
fn main() {
    let mut v = vec![1, 2, 3, 4, 5, 6];

    let r = &mut v[..];

    let (a, b) = r.split_at_mut(3);

    assert_eq!(a, &mut [1, 2, 3]);
    assert_eq!(b, &mut [4, 5, 6]);
}
```

<span class="caption">示例 20-4：使用安全的 `split_at_mut` 函数</span>

我们无法只使用安全 Rust 实现这个函数。一种尝试可能像示例 20-5 那样，无法编译。为简单起见，我们把 `split_at_mut` 实现为函数而不是方法，并且只针对 `i32` 值的 slice，而不是泛型类型 `T`。

```rust,ignore,does_not_compile
fn split_at_mut(values: &mut [i32], mid: usize) -> (&mut [i32], &mut [i32]) {
    let len = values.len();

    assert!(mid <= len);

    (&mut values[..mid], &mut values[mid..])
}

fn main() {
    let mut vector = vec![1, 2, 3, 4, 5, 6];
    let (left, right) = split_at_mut(&mut vector, 3);
}
```

<span class="caption">示例 20-5：尝试只用安全 Rust 实现 `split_at_mut`</span>

这个函数首先获取 slice 的总长度。然后，它通过检查索引是否小于或等于长度，来断言作为参数传入的索引位于 slice 范围内。这个断言意味着，如果我们传入一个大于长度的索引来切分 slice，函数会在尝试使用该索引之前 panic。

然后，我们在一个元组中返回两个可变 slice：一个从原 slice 的开头到 `mid` 索引，另一个从 `mid` 到 slice 的结尾。

尝试编译示例 20-5 中的代码时，我们会得到错误：

```console
$ cargo run
   Compiling unsafe-example v0.1.0 (file:///projects/unsafe-example)
error[E0499]: cannot borrow `*values` as mutable more than once at a time
 --> src/main.rs:6:31
  |
1 | fn split_at_mut(values: &mut [i32], mid: usize) -> (&mut [i32], &mut [i32]) {
  |                         - let's call the lifetime of this reference `'1`
...
6 |     (&mut values[..mid], &mut values[mid..])
  |     --------------------------^^^^^^--------
  |     |     |                   |
  |     |     |                   second mutable borrow occurs here
  |     |     first mutable borrow occurs here
  |     returning this value requires that `*values` is borrowed for `'1`
  |
  = help: use `.split_at_mut(position)` to obtain two mutable non-overlapping sub-slices

For more information about this error, try `rustc --explain E0499`.
error: could not compile `unsafe-example` (bin "unsafe-example") due to 1 previous error
```

Rust 的借用检查器无法理解我们正在借用同一个 slice 的不同部分；它只知道我们正在从同一个 slice 借用两次。借用 slice 的不同部分本质上是可以的，因为两个 slice 并不重叠，但 Rust 还不够聪明，意识不到这一点。当我们知道代码没问题而 Rust 不知道时，就该动用不安全代码了。

示例 20-6 展示了如何使用 `unsafe` 块、裸指针以及一些对不安全函数的调用，让 `split_at_mut` 的实现正常工作。

```rust
use std::slice;

fn split_at_mut(values: &mut [i32], mid: usize) -> (&mut [i32], &mut [i32]) {
    let len = values.len();
    let ptr = values.as_mut_ptr();

    assert!(mid <= len);

    unsafe {
        (
            slice::from_raw_parts_mut(ptr, mid),
            slice::from_raw_parts_mut(ptr.add(mid), len - mid),
        )
    }
}

fn main() {
    let mut vector = vec![1, 2, 3, 4, 5, 6];
    let (left, right) = split_at_mut(&mut vector, 3);
}
```

<span class="caption">示例 20-6：在 `split_at_mut` 函数的实现中使用不安全代码</span>

回顾第 4 章的[“切片类型”][the-slice-type]<!-- ignore -->一节，slice 是指向某些数据的指针以及该 slice 的长度。我们使用 `len` 方法获取 slice 的长度，使用 `as_mut_ptr` 方法访问 slice 的裸指针。在这个例子中，因为我们有一个指向 `i32` 值的可变 slice，`as_mut_ptr` 返回一个 `*mut i32` 类型的裸指针，我们把它存在变量 `ptr` 中。

我们保留了 `mid` 索引在 slice 范围内的断言。然后来到不安全代码部分：`slice::from_raw_parts_mut` 函数接收一个裸指针和一个长度，并创建一个 slice。我们用这个函数创建一个从 `ptr` 开始、长度为 `mid` 个项的 slice。接着，我们在 `ptr` 上以 `mid` 为参数调用 `add` 方法，得到一个从 `mid` 开始的裸指针，并用该指针和 `mid` 之后剩余的项数作为长度创建一个 slice。

`slice::from_raw_parts_mut` 函数是不安全的，因为它接收一个裸指针，并且必须信任这个指针是有效的。裸指针上的 `add` 方法也是不安全的，因为它必须信任偏移后的位置也是一个有效的指针。因此，我们必须在调用 `slice::from_raw_parts_mut` 和 `add` 的外面加上 `unsafe` 块才能调用它们。通过观察代码，再加上 `mid` 必须小于或等于 `len` 的断言，我们可以判断 `unsafe` 块中使用的所有裸指针都是指向 slice 内数据的有效指针。这是对 `unsafe` 的一种可接受且恰当的用法。

注意，我们不需要把得到的 `split_at_mut` 函数标记为 `unsafe`，并且可以从安全 Rust 中调用它。我们为不安全代码创建了安全抽象：这个函数的实现以安全的方式使用了 `unsafe` 代码，因为它只根据函数能够访问的数据创建有效的指针。

相比之下，示例 20-7 中对 `slice::from_raw_parts_mut` 的使用，在 slice 被使用时很可能会崩溃。这段代码取一个任意内存位置，并创建一个长度为 10,000 个项的 slice。

```rust
fn main() {
    use std::slice;

    let address = 0x01234usize;
    let r = address as *mut i32;

    let values: &[i32] = unsafe { slice::from_raw_parts_mut(r, 10000) };
}
```

<span class="caption">示例 20-7：从任意内存位置创建 slice</span>

我们并不拥有这个任意地址上的内存，也无法保证这段代码创建的 slice 包含有效的 `i32` 值。把 `values` 当作有效 slice 来使用会导致未定义行为。

#### 使用 `extern` 函数调用外部代码

有时你的 Rust 代码可能需要与用其他语言编写的代码交互。为此，Rust 提供了 `extern` 关键字，便于创建和使用*外部函数接口*（Foreign Function Interface，FFI）。FFI 是一种让编程语言定义函数，并让另一种（外部的）编程语言调用这些函数的方式。

示例 20-8 演示了如何与 C 标准库中的 `abs` 函数集成。在 `extern` 块中声明的函数，从 Rust 代码中调用时通常是不安全的，因此 `extern` 块也必须标记为 `unsafe`。原因在于其他语言不会强制执行 Rust 的规则和保证，而 Rust 也无法检查它们，所以确保安全的责任就落在了程序员身上。

<span class="filename">文件名: src/main.rs</span>

```rust
unsafe extern "C" {
    fn abs(input: i32) -> i32;
}

fn main() {
    unsafe {
        println!("Absolute value of -3 according to C: {}", abs(-3));
    }
}
```

<span class="caption">示例 20-8：声明并调用另一个语言中定义的 `extern` 函数</span>

在 `unsafe extern "C"` 块中，我们列出想要调用的、来自其他语言的外部函数的名称和签名。`"C"` 部分定义了外部函数使用哪种*应用二进制接口*（application binary interface，ABI）：ABI 定义了如何在汇编层面调用该函数。`"C"` ABI 最常见，遵循 C 编程语言的 ABI。关于 Rust 支持的所有 ABI 的信息，可以在 [Rust 参考手册][ABI] 中查阅。

在 `unsafe extern` 块中声明的每一项都隐式地是不安全的。不过，有些 FFI 函数*确实*可以安全调用。例如，C 标准库中的 `abs` 函数没有任何内存安全方面的顾虑，而且我们知道它可以接受任何 `i32` 来调用。在这种情况下，我们可以用 `safe` 关键字来声明这个特定的函数可以安全调用，即使它位于 `unsafe extern` 块中。完成这一改动后，调用它就不再需要 `unsafe` 块了，如示例 20-9 所示。

<span class="filename">文件名: src/main.rs</span>

```rust
unsafe extern "C" {
    safe fn abs(input: i32) -> i32;
}

fn main() {
    println!("Absolute value of -3 according to C: {}", abs(-3));
}
```

<span class="caption">示例 20-9：在 `unsafe extern` 块中把函数显式标记为 `safe`，并安全地调用它</span>

把函数标记为 `safe` 并不会让它本身变得安全！这就好比你向 Rust 许下的一个承诺，即它是安全的。确保这个承诺得到履行仍然是你的责任！

#### 从其他语言调用 Rust 函数

我们也可以用 `extern` 创建一个接口，允许其他语言调用 Rust 函数。我们不需要创建一个完整的 `extern` 块，而是在相关函数的 `fn` 关键字之前加上 `extern` 关键字并指定要使用的 ABI。我们还需要加上 `#[unsafe(no_mangle)]` 标注，告诉 Rust 编译器不要对这个函数的名称进行名称修饰（name mangling）。*名称修饰*是指编译器把为函数起的名字改成一个不同的名字，新名字包含更多供编译过程其他部分使用的信息，但可读性更差。每种编程语言的编译器对名称的修饰方式都略有不同，因此要让其他语言能够按名称调用 Rust 函数，必须禁用 Rust 编译器的名称修饰。这是不安全的，因为禁用内建的名称修饰后，不同库之间可能出现名称冲突，所以确保所选名称在不修饰的情况下导出是安全的，是我们自己的责任。

下面的例子中，`call_from_c` 函数在编译为共享库并从 C 代码链接后，就可以从 C 代码中访问：

```rust
#[unsafe(no_mangle)]
pub extern "C" fn call_from_c() {
    println!("Just called a Rust function from C!");
}
```

这种 `extern` 用法只需要在属性中使用 `unsafe`，而不需要在 `extern` 块上使用。

### 访问或修改可变静态变量

到目前为止，本书还没有讨论过全局变量。Rust 确实支持全局变量，但它们与 Rust 的所有权规则放在一起可能会出问题。如果两个线程同时访问同一个可变全局变量，就可能造成数据竞争。

在 Rust 中，全局变量称为*静态*（static）变量。示例 20-10 展示了一个以字符串 slice 为值的静态变量的声明和使用示例。

<span class="filename">文件名: src/main.rs</span>

```rust
static HELLO_WORLD: &str = "Hello, world!";

fn main() {
    println!("value is: {HELLO_WORLD}");
}
```

<span class="caption">示例 20-10：定义并使用不可变静态变量</span>

静态变量类似于常量，我们在第 3 章的[“声明常量”][constants]<!-- ignore -->一节中讨论过。按照惯例，静态变量的名称采用 `SCREAMING_SNAKE_CASE`。静态变量只能存储具有 `'static` 生命周期的引用，这意味着 Rust 编译器能够推断出该生命周期，我们不需要显式标注。访问不可变静态变量是安全的。

常量与不可变静态变量之间一个微妙的区别是，静态变量中的值在内存中有固定的地址。使用该值总是会访问同一份数据。而常量则允许在每次使用时复制它们的数据。另一个区别是静态变量可以是可变的。访问和修改可变静态变量是*不安全*的。示例 20-11 展示了如何声明、访问和修改名为 `COUNTER` 的可变静态变量。

<span class="filename">文件名: src/main.rs</span>

```rust
static mut COUNTER: u32 = 0;

/// SAFETY: Calling this from more than a single thread at a time is undefined
/// behavior, so you *must* guarantee you only call it from a single thread at
/// a time.
unsafe fn add_to_count(inc: u32) {
    unsafe {
        COUNTER += inc;
    }
}

fn main() {
    unsafe {
        // 安全性：在 `main` 中，这里只会从单个线程调用。
        add_to_count(3);
        println!("COUNTER: {}", *(&raw const COUNTER));
    }
}
```

<span class="caption">示例 20-11：读取或写入可变静态变量是不安全的。</span>

与常规变量一样，我们使用 `mut` 关键字来指定可变性。任何读取或写入 `COUNTER` 的代码都必须位于 `unsafe` 块中。示例 20-11 中的代码可以编译，并如我们预期的那样打印 `COUNTER: 3`，因为它是单线程的。如果有多个线程访问 `COUNTER`，很可能会导致数据竞争，因此这是未定义行为。所以，我们需要把整个函数标记为 `unsafe`，并把安全上的限制写进文档，让任何调用这个函数的人都知道哪些做法安全、哪些不安全。

每当我们编写不安全函数时，习惯上会写一条以 `SAFETY` 开头的注释，说明调用者需要做什么才能安全地调用该函数。同样，每当我们执行不安全操作时，习惯上也会写一条以 `SAFETY` 开头的注释，解释安全规则是如何得到遵守的。

另外，编译器会通过一个 lint 默认拒绝任何创建可变静态变量引用的尝试。你必须显式地加上 `#[allow(static_mut_refs)]` 标注来关闭该 lint 的保护，或者通过用裸借用运算符创建的裸指针来访问可变静态变量。这也包括引用被隐式创建的情况，比如本代码清单中的 `println!` 就用到了这种引用。要求静态可变变量的引用必须通过裸指针创建，有助于让使用它们时的安全要求更加明确。

对于可以全局访问的可变数据，很难确保不会出现数据竞争，这就是 Rust 认为可变静态变量不安全的原因。在可能的情况下，最好使用第 16 章讨论过的并发技术和线程安全的智能指针，让编译器检查不同线程对数据的访问是否安全。

### 实现不安全的 trait

我们可以使用 `unsafe` 来实现不安全的 trait。当一个 trait 至少有一个方法带有编译器无法验证的不变式（invariant）时，这个 trait 就是不安全的。我们在 `trait` 之前加上 `unsafe` 关键字来声明这个 trait 是不安全的，并且把该 trait 的实现也标记为 `unsafe`，如示例 20-12 所示。

```rust
unsafe trait Foo {
    // 方法写在这里
}

unsafe impl Foo for i32 {
    // 方法的实现写在这里
}

fn main() {}
```

<span class="caption">示例 20-12：定义并实现不安全的 trait</span>

通过 `unsafe impl`，我们承诺会维护编译器无法验证的不变式。

举个例子，回忆一下第 16 章的[“使用 `Send` 和 `Sync` trait 的可扩展并发”][send-and-sync]<!-- ignore -->一节：如果我们的类型完全由实现了 `Send` 和 `Sync` 的其他类型组成，编译器会自动实现这些 trait。如果我们实现了一个包含未实现 `Send` 或 `Sync` 的类型的类型（例如裸指针），并且想把它标记为 `Send` 或 `Sync`，就必须使用 `unsafe`。Rust 无法验证我们的类型是否满足可以安全地跨线程发送或被多个线程访问的保证；因此，我们需要手动进行检查，并用 `unsafe` 表明这一点。

### 访问联合体的字段

最后一种只能在不安全 Rust 中执行的操作是访问联合体的字段。*联合体*（union）类似于 `struct`，但在一个特定实例中一次只能使用一个声明的字段。联合体主要用于与 C 代码中的联合体交互。访问联合体字段是不安全的，因为 Rust 无法保证当前存储在联合体实例中的数据是什么类型。你可以在 [Rust 参考手册][unions] 中了解更多关于联合体的内容。

### 使用 Miri 检查不安全代码

编写不安全代码时，你可能想检查自己写的东西是否真的安全、正确。最好的办法之一就是使用 Miri，它是官方提供的用于检测未定义行为的 Rust 工具。借用检查器是一个在编译时工作的*静态*工具，而 Miri 则是一个在运行时工作的*动态*工具。它通过运行你的程序或其测试套件来检查代码，并在你违反它所理解的 Rust 工作规则时进行检测。

使用 Miri 需要 Rust 的 nightly 版本（我们会在[附录 G：Rust 是如何构建的，以及“Nightly Rust”][nightly]<!-- ignore -->中详细讨论）。输入 `rustup +nightly component add miri` 可以同时安装 nightly 版本的 Rust 和 Miri 工具。这不会改变项目使用的 Rust 版本，只是把这个工具添加到系统中，让你在想用的时候使用。你可以在项目上输入 `cargo +nightly miri run` 或 `cargo +nightly miri test` 来运行 Miri。

为了看看它有多大帮助，不妨考虑一下对示例 20-7 运行 Miri 会发生什么。

```console
$ cargo +nightly miri run
   Compiling unsafe-example v0.1.0 (file:///projects/unsafe-example)
    Finished `dev` profile [unoptimized + debuginfo] target(s) in 0.17s
     Running `file:///home/.rustup/toolchains/nightly/bin/cargo-miri runner target/miri/debug/unsafe-example`
warning: integer-to-pointer cast
 --> src/main.rs:5:13
  |
5 |     let r = address as *mut i32;
  |             ^^^^^^^^^^^^^^^^^^^ integer-to-pointer cast
  |
  = help: this program is using integer-to-pointer casts or (equivalently) `ptr::with_exposed_provenance`, which means that Miri might miss pointer bugs in this program
  = help: see https://doc.rust-lang.org/nightly/std/ptr/fn.with_exposed_provenance.html for more details on that operation
  = help: to ensure that Miri does not miss bugs in your program, use Strict Provenance APIs (https://doc.rust-lang.org/nightly/std/ptr/index.html#strict-provenance, https://crates.io/crates/sptr) instead
  = help: you can then set `MIRIFLAGS=-Zmiri-strict-provenance` to ensure you are not relying on `with_exposed_provenance` semantics
  = help: alternatively, `MIRIFLAGS=-Zmiri-permissive-provenance` disables this warning

error: Undefined Behavior: constructing invalid value of type &mut [i32]: encountered a dangling reference (0x1234[noalloc] has no provenance)
 --> src/main.rs:7:35
  |
7 |     let values: &[i32] = unsafe { slice::from_raw_parts_mut(r, 10000) };
  |                                   ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^ Undefined Behavior occurred here
  |
  = help: this indicates a bug in the program: it performed an invalid operation, and caused Undefined Behavior
  = help: see https://doc.rust-lang.org/nightly/reference/behavior-considered-undefined.html for further information

note: some details are omitted, run with `MIRIFLAGS=-Zmiri-backtrace=full` for a verbose backtrace

error: aborting due to 1 previous error; 1 warning emitted
```

Miri 正确地警告我们，我们正在把一个整数转换为指针，这可能会出问题；但 Miri 无法确定问题是否真的存在，因为它不知道这个指针是从哪里来的。接着，Miri 在示例 20-7 存在未定义行为的地方返回了一个错误，因为这里有一个悬垂指针。多亏了 Miri，我们现在知道存在未定义行为的风险，可以思考如何让代码变安全。在某些情况下，Miri 甚至能给出修复错误的建议。

Miri 并不会捕获你编写不安全代码时可能犯的所有错误。Miri 是一个动态分析工具，因此它只能发现实际运行到的代码的问题。这意味着你需要把它和良好的测试技术结合起来使用，以提高你对所写不安全代码的信心。Miri 也无法涵盖代码可能不健全（unsound）的所有情形。

换句话说：如果 Miri *确实*发现了问题，你就知道有 bug；但 Miri *没有*发现 bug，并不意味着没有问题。不过它能发现的东西已经很多了。试着用它运行一下本章中其他不安全代码的例子，看看它会说什么！

你可以在 [Miri 的 GitHub 仓库][miri] 中了解更多关于 Miri 的信息。

<!-- 旧标题，不要移除，否则链接可能失效 -->

<a id="when-to-use-unsafe-code"></a>

### 正确使用不安全代码

使用 `unsafe` 来运用刚才讨论的这五种超能力之一，并没有错，甚至不会受到非议；但要让 `unsafe` 代码正确运行更棘手，因为编译器无法帮助维护内存安全。当你有理由使用 `unsafe` 代码时，尽管用；显式的 `unsafe` 标注能在问题发生时更容易追踪其来源。每当编写不安全代码时，你都可以借助 Miri 来更有把握地确认代码遵守了 Rust 的规则。

要更深入地了解如何有效地使用不安全 Rust，请阅读 Rust 官方的不安全 Rust 指南 [The Rustonomicon][nomicon]。

[dangling-references]: ch04-02-references-and-borrowing.html#dangling-references
[ABI]: ../reference/items/external-blocks.html#abi
[constants]: ch03-01-variables-and-mutability.html#declaring-constants
[send-and-sync]: ch16-04-extensible-concurrency-sync-and-send.html
[the-slice-type]: ch04-03-slices.html#the-slice-type
[unions]: ../reference/items/unions.html
[miri]: https://github.com/rust-lang/miri
[editions]: appendix-05-editions.html
[nightly]: appendix-07-nightly-rust.html
[nomicon]: https://doc.rust-lang.org/nomicon/
