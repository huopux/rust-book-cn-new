## 附录 C：可派生的 trait

在本书的各个部分中，我们讨论过可以应用于结构体或枚举定义的 `derive` 属性。`derive` 属性会为用 `derive` 语法标注的类型生成代码，为该类型实现一个 trait，并采用这个 trait 自带的默认实现。

在本附录中，我们提供一份参考，列出标准库中所有可以与 `derive` 一起使用的 trait。每一节都会介绍：

- 派生该 trait 会启用哪些运算符和方法
- `derive` 提供的 trait 实现会做什么
- 实现了该 trait 对类型意味着什么
- 允许或不允许实现该 trait 的条件
- 需要该 trait 的操作示例

如果你希望得到不同于 `derive` 属性所提供的行为，请查阅每个 trait 的[标准库文档](../std/index.html)<!-- ignore -->，了解如何手动实现它们。

这里列出的 trait，是标准库中定义的、能用 `derive` 在你的类型上实现的全部 trait。标准库中定义的其他 trait 没有合理的默认行为，所以需要你自己以适合你要完成的目标的方式去实现它们。

无法派生的 trait 的一个例子是 `Display`，它负责为最终用户处理格式化。你应当始终考虑以合适的方式向最终用户展示一个类型。最终用户应该能看到类型的哪些部分？哪些部分对他们来说是相关的？什么样的数据格式对他们最有用？Rust 编译器没有这种判断力，所以无法替你提供合适的默认行为。

本附录给出的可派生 trait 列表并不全面：库可以为自己的 trait 实现 `derive`，所以能用 `derive` 的 trait 列表实际上没有边界。实现 `derive` 会用到过程宏，这在第 20 章的[“自定义 `derive` 宏”][custom-derive-macros]<!-- ignore -->一节中有介绍。

### 用于开发者输出的 `Debug`

`Debug` trait 用于在格式化字符串中启用调试格式，你可以在 `{}` 占位符里加上 `:?` 来使用它。

`Debug` trait 允许你以调试为目的打印某个类型的实例，这样你和其他使用该类型的程序员都能在程序执行的某个时刻查看这个实例。

例如，使用 `assert_eq!` 宏时就需要 `Debug` trait。如果相等性断言失败，这个宏会把作为参数传入的实例值打印出来，让程序员看到这两个实例为什么互不相等。

### 用于相等比较的 `PartialEq` 和 `Eq`

`PartialEq` trait 让你可以比较某个类型的实例是否相等，并启用 `==` 和 `!=` 运算符。

派生 `PartialEq` 会实现 `eq` 方法。在结构体上派生 `PartialEq` 时，只有*所有*字段都相等，两个实例才相等；只要有*任何*字段不相等，两个实例就不相等。在枚举上派生时，每个变体都等于它自身，而不等于其他变体。

例如，使用 `assert_eq!` 宏时需要 `PartialEq` trait，因为这个宏需要能够比较某个类型的两个实例是否相等。

`Eq` trait 没有任何方法。它的作用是表明：对于被标注类型的每一个值，该值都等于自身。`Eq` trait 只能应用于同时实现了 `PartialEq` 的类型，不过并非所有实现了 `PartialEq` 的类型都能实现 `Eq`。浮点数类型就是一个例子：浮点数的实现规定，两个非数（`NaN`，not-a-number）值互不相等。

需要 `Eq` 的一个例子是 `HashMap<K, V>` 中的键，因为 `HashMap<K, V>` 需要分辨两个键是不是同一个。

### 用于顺序比较的 `PartialOrd` 和 `Ord`

`PartialOrd` trait 让你可以为了排序而比较某个类型的实例。实现了 `PartialOrd` 的类型可以使用 `<`、`>`、`<=` 和 `>=` 运算符。你只能把 `PartialOrd` trait 应用于同时实现了 `PartialEq` 的类型。

派生 `PartialOrd` 会实现 `partial_cmp` 方法，它返回一个 `Option<Ordering>`，当给出的值无法排出顺序时返回 `None`。即使某个类型的大多数值都可以比较，也可能有值排不出顺序，浮点值 `NaN` 就是一个例子。用任意浮点数与浮点值 `NaN` 调用 `partial_cmp`，都会返回 `None`。

在结构体上派生时，`PartialOrd` 按照字段在结构体定义中出现的顺序逐个比较字段值，从而比较两个实例。在枚举上派生时，在枚举定义中声明得较早的变体会被认为小于排在后面的变体。

例如，`rand` crate 中用于在范围表达式所指定的区间内生成随机值的 `gen_range` 方法就需要 `PartialOrd` trait。

`Ord` trait 让你能够确知：对于被标明类型的任意两个值，都存在一个有效的顺序。`Ord` trait 实现了 `cmp` 方法，它返回 `Ordering` 而不是 `Option<Ordering>`，因为有效的顺序总是存在的。你只能把 `Ord` trait 应用于同时实现了 `PartialOrd` 和 `Eq` 的类型（而 `Eq` 又要求 `PartialEq`）。在结构体和枚举上派生时，`cmp` 的行为与 `PartialOrd` 所派生的 `partial_cmp` 实现相同。

需要 `Ord` 的一个例子是把值存入 `BTreeSet<T>`，这种数据结构会根据值的排序顺序来存储数据。

### 用于复制值的 `Clone` 和 `Copy`

`Clone` trait 让你可以显式地创建一个值的深拷贝（deep copy），复制过程可能涉及运行任意代码和复制堆上的数据。关于 `Clone` 的更多信息，参见第 4 章的[“变量与数据交互：Clone”][variables-and-data-interacting-with-clone]<!-- ignore -->一节。

派生 `Clone` 会实现 `clone` 方法；当它为整个类型实现时，会对类型的各个部分分别调用 `clone`。这意味着，要派生 `Clone`，类型中的所有字段或值也必须实现 `Clone`。

需要 `Clone` 的一个例子是在切片上调用 `to_vec` 方法。切片并不拥有它所包含的类型实例，但 `to_vec` 返回的 vector 需要拥有这些实例，因此 `to_vec` 会对每个元素调用 `clone`。所以，切片中存储的类型必须实现 `Clone`。

`Copy` trait 让你只通过复制存储在栈上的位来复制一个值，不需要运行任意代码。关于 `Copy` 的更多信息，参见第 4 章的[“只在栈上的数据：Copy”][stack-only-data-copy]<!-- ignore -->一节。

`Copy` trait 没有定义任何方法，以此防止程序员重载这些方法，违背“不会运行任意代码”这一假设。这样一来，所有程序员都可以放心地假定复制一个值会非常快。

你可以为任何各部分都实现了 `Copy` 的类型派生 `Copy`。实现了 `Copy` 的类型也必须实现 `Clone`，因为实现了 `Copy` 的类型有一个简单的 `Clone` 实现，它与 `Copy` 完成的是同一件事。

很少需要用到 `Copy` trait；实现了 `Copy` 的类型可以利用一些优化，这意味着你不必调用 `clone`，代码也因此更简洁。

用 `Copy` 能做到的任何事情，用 `Clone` 也都能做到，只是代码可能更慢，或者不得不在某些地方使用 `clone`。

### 用于把值映射到固定大小值的 `Hash`

`Hash` trait 让你可以取一个任意大小类型的实例，并用哈希函数把这个实例映射成一个固定大小的值。派生 `Hash` 会实现 `hash` 方法。`hash` 方法的派生实现会合并对类型各个部分调用 `hash` 的结果，这意味着所有字段或值也必须实现 `Hash`，才能派生 `Hash`。

需要 `Hash` 的一个例子是把键存入 `HashMap<K, V>` 以高效地存储数据。

### 用于默认值的 `Default`

`Default` trait 让你可以为一个类型创建默认值。派生 `Default` 会实现 `default` 函数。`default` 函数的派生实现会对类型的各个部分调用 `default` 函数，这意味着类型中的所有字段或值也必须实现 `Default`，才能派生 `Default`。

`Default::default` 函数通常与结构体更新语法配合使用，第 5 章的[“使用结构体更新语法从其他实例创建实例”][creating-instances-from-other-instances-with-struct-update-syntax]<!-- ignore -->一节讨论过这种语法。你可以自定义结构体的少数几个字段，然后通过 `..Default::default()` 为其余字段设置并使用默认值。

例如，当你在 `Option<T>` 实例上使用 `unwrap_or_default` 方法时，就需要 `Default` trait。如果 `Option<T>` 是 `None`，`unwrap_or_default` 方法会返回 `Option<T>` 中存储的 `T` 类型的 `Default::default` 结果。

[creating-instances-from-other-instances-with-struct-update-syntax]: ch05-01-defining-structs.html#creating-instances-from-other-instances-with-struct-update-syntax
[stack-only-data-copy]: ch04-01-what-is-ownership.html#stack-only-data-copy
[variables-and-data-interacting-with-clone]: ch04-01-what-is-ownership.html#variables-and-data-interacting-with-clone
[custom-derive-macros]: ch20-05-macros.html#custom-derive-macros
