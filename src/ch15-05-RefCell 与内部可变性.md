## `RefCell<T>` 和内部可变性模式

**内部可变性**（*Interior mutability*）是 Rust 中的一个设计模式，它允许你即使在有不可变引用时也可以改变数据；通常，借用规则不允许这样做。为了改变数据，这种模式会在数据结构内部使用 `unsafe` 代码，绕过 Rust 管理可变性和借用的常规规则。不安全代码向编译器表明，我们正在手动检查规则，而不是依靠编译器替我们检查；第 20 章会更深入地讨论不安全代码。

只有当我们可以确保代码在运行时遵守借用规则时，才能使用采用内部可变性模式的类型，即使编译器无法保证这一点。所涉及的 `unsafe` 代码随后会被包装在一个安全的 API 中，而外层类型仍然是不可变的。

让我们通过遵循内部可变性模式的 `RefCell<T>` 类型来探索这个概念。

<!-- 旧标题，不要移除，否则链接可能失效 -->

<a id="enforcing-borrowing-rules-at-runtime-with-refcellt"></a>

### 在运行时检查借用规则

与 `Rc<T>` 不同，`RefCell<T>` 类型表示对其所持有数据的单一所有权。那么，是什么让 `RefCell<T>` 与 `Box<T>` 这样的类型不同呢？回忆一下你在第 4 章学到的借用规则：

- 在任意给定时刻，你只能拥有**要么**一个可变引用，**要么**任意数量的不可变引用（但不能两者都有）。
- 引用必须始终有效。

对于引用和 `Box<T>`，借用规则的不变量在编译时强制执行。对于 `RefCell<T>`，这些不变量则在**运行时**强制执行。对于引用，如果违反这些规则，你会得到一个编译错误。对于 `RefCell<T>`，如果违反这些规则，程序会 panic 并退出。

在编译时检查借用规则的优势在于，错误会在开发过程的更早阶段被捕获，并且由于所有分析都在事前完成，不会对运行时性能产生影响。出于这些原因，在大多数情况下，编译时检查借用规则是最佳选择，这也是 Rust 默认采用这种方式的原因。

相反，在运行时检查借用规则的优势在于，某些内存安全的场景得以被允许，而这些场景在编译时检查中会被禁止。静态分析，比如 Rust 编译器所做的分析，天然是保守的。代码的某些属性无法通过分析代码来发现：最著名的例子就是停机问题（Halting Problem），它超出了本书的范畴，不过是个值得研究的有趣话题。

由于有些分析是不可能做到的，如果 Rust 编译器无法确定代码符合所有权规则，它就可能拒绝一个正确的程序；从这个意义上说，它是保守的。如果 Rust 接受了一个不正确的程序，用户就无法信任 Rust 做出的保证。然而，如果 Rust 拒绝了一个正确的程序，虽然会给程序员带来不便，但不会发生灾难性的事情。当你确信自己的代码遵守借用规则，但编译器无法理解并保证这一点时，`RefCell<T>` 类型就派上用场了。

与 `Rc<T>` 类似，`RefCell<T>` 只适用于单线程场景，如果你尝试在多线程上下文中使用它，会得到编译时错误。第 16 章我们会讨论如何在多线程程序中获得 `RefCell<T>` 的功能。

下面回顾一下选择 `Box<T>`、`Rc<T>` 或 `RefCell<T>` 的理由：

- `Rc<T>` 允许同一份数据有多个所有者；`Box<T>` 和 `RefCell<T>` 则只有一个所有者。
- `Box<T>` 允许在编译时检查的不可变借用或可变借用；`Rc<T>` 只允许在编译时检查的不可变借用；`RefCell<T>` 允许在运行时检查的不可变借用或可变借用。
- 因为 `RefCell<T>` 允许在运行时检查的可变借用，所以即使 `RefCell<T>` 本身是不可变的，你也可以修改它内部的值。

在不可变值内部修改值，这就是内部可变性模式。让我们来看一个内部可变性派上用场的场景，并探究它是如何实现的。

<!-- 旧标题，不要移除，否则链接可能失效 -->

<a id="interior-mutability-a-mutable-borrow-to-an-immutable-value"></a>

### 使用内部可变性

借用规则的一个推论是：当你有一个不可变值时，就不能可变地借用它。例如，下面的代码无法编译：

```rust,ignore,does_not_compile
fn main() {
    let x = 5;
    let y = &mut x;
}
```

如果你尝试编译这段代码，会得到如下错误：

```console
$ cargo run
   Compiling borrowing v0.1.0 (file:///projects/borrowing)
error[E0596]: cannot borrow `x` as mutable, as it is not declared as mutable
 --> src/main.rs:3:13
  |
3 |     let y = &mut x;
  |             ^^^^^^ cannot borrow as mutable
  |
help: consider changing this to be mutable
  |
2 |     let mut x = 5;
  |         +++

For more information about this error, try `rustc --explain E0596`.
error: could not compile `borrowing` (bin "borrowing") due to 1 previous error
```

不过，有些情况下，一个值在自己的方法内部修改自身、而在其他代码看来仍然不可变，会很有用。值的方法之外的代码无法修改这个值。使用 `RefCell<T>` 是获得内部可变性的一种方式，但 `RefCell<T>` 并没有完全绕开借用规则：编译器中的借用检查器允许这种内部可变性，借用规则改为在运行时检查。如果你违反了规则，会得到 `panic!` 而不是编译错误。

让我们通过一个实际例子来了解如何使用 `RefCell<T>` 修改一个不可变值，并看看为什么这样做很有用。

<!-- 旧标题，不要移除，否则链接可能失效 -->

<a id="a-use-case-for-interior-mutability-mock-objects"></a>

#### 用 mock 对象做测试

有时在测试期间，程序员会用一种类型代替另一种类型，以观察特定的行为并断言它是否被正确实现。这个占位类型被称为**测试替身**（*test double*）。可以把它想象成电影拍摄中的特技替身（stunt double）：由一个人代替演员完成某个特别棘手的镜头。测试替身在我们运行测试时代替其他类型。**mock 对象**（*Mock objects*）是一种特殊的测试替身，它们会记录测试期间发生了什么，以便你可以断言正确的操作确实发生了。

Rust 中的对象与其他语言中的对象含义并不完全相同，Rust 也不像某些其他语言那样在标准库中内置了 mock 对象功能。不过，你完全可以创建一个结构体，让它起到 mock 对象的作用。

下面是我们将要测试的场景：我们要创建一个库，它记录一个值与最大值的接近程度，并根据当前值距离最大值有多近来发送消息。例如，这个库可以用来跟踪用户被允许发起的 API 调用次数的配额。

我们的库只提供追踪一个值距离最大值有多近、以及在什么时候应该发送什么消息的功能。使用我们这个库的应用程序需要提供发送消息的机制：应用程序可以直接把消息显示给用户、发送电子邮件、发送短信，或者做点别的。库不需要知道这些细节，它只需要某个实现了我们将要提供的 trait 的东西，这个 trait 叫做 `Messenger`。示例 15-20 展示了这个库的代码。

<span class="filename">文件名: src/lib.rs</span>

```rust,noplayground
pub trait Messenger {
    fn send(&self, msg: &str);
}

pub struct LimitTracker<'a, T: Messenger> {
    messenger: &'a T,
    value: usize,
    max: usize,
}

impl<'a, T> LimitTracker<'a, T>
where
    T: Messenger,
{
    pub fn new(messenger: &'a T, max: usize) -> LimitTracker<'a, T> {
        LimitTracker {
            messenger,
            value: 0,
            max,
        }
    }

    pub fn set_value(&mut self, value: usize) {
        self.value = value;

        let percentage_of_max = self.value as f64 / self.max as f64;

        if percentage_of_max >= 1.0 {
            self.messenger.send("Error: You are over your quota!");
        } else if percentage_of_max >= 0.9 {
            self.messenger
                .send("Urgent warning: You've used up over 90% of your quota!");
        } else if percentage_of_max >= 0.75 {
            self.messenger
                .send("Warning: You've used up over 75% of your quota!");
        }
    }
}
```

<span class="caption">示例 15-20：一个库，用于追踪某个值距离最大值的差距，并在该值达到特定水平时发出警告</span>

这段代码中重要的一点是，`Messenger` trait 有一个名为 `send` 的方法，它接受 `self` 的不可变引用和消息文本。这个 trait 就是我们的 mock 对象需要实现的接口，这样 mock 才能像真实对象一样被使用。另一个重要之处在于，我们想测试 `LimitTracker` 的 `set_value` 方法的行为。我们可以改变传给 `value` 参数的值，但 `set_value` 不返回任何东西供我们断言。我们希望能够这样断言：如果用一个实现了 `Messenger` trait 的东西和某个 `max` 值创建 `LimitTracker`，那么当我们传入不同的 `value` 数值时，messenger 会被告知发送相应的消息。

我们需要一个 mock 对象：调用 `send` 时它不发送电子邮件或短信，而是只记录它被告知要发送的消息。我们可以创建一个新的 mock 对象实例，创建一个使用该 mock 对象的 `LimitTracker`，调用 `LimitTracker` 的 `set_value` 方法，然后检查 mock 对象是否记录了我们期望的消息。示例 15-21 展示了一个尝试实现这种 mock 对象的代码，但借用检查器不会允许它通过。

<span class="filename">文件名: src/lib.rs</span>

```rust,ignore,does_not_compile
pub trait Messenger {
    fn send(&self, msg: &str);
}

pub struct LimitTracker<'a, T: Messenger> {
    messenger: &'a T,
    value: usize,
    max: usize,
}

impl<'a, T> LimitTracker<'a, T>
where
    T: Messenger,
{
    pub fn new(messenger: &'a T, max: usize) -> LimitTracker<'a, T> {
        LimitTracker {
            messenger,
            value: 0,
            max,
        }
    }

    pub fn set_value(&mut self, value: usize) {
        self.value = value;

        let percentage_of_max = self.value as f64 / self.max as f64;

        if percentage_of_max >= 1.0 {
            self.messenger.send("Error: You are over your quota!");
        } else if percentage_of_max >= 0.9 {
            self.messenger
                .send("Urgent warning: You've used up over 90% of your quota!");
        } else if percentage_of_max >= 0.75 {
            self.messenger
                .send("Warning: You've used up over 75% of your quota!");
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    struct MockMessenger {
        sent_messages: Vec<String>,
    }

    impl MockMessenger {
        fn new() -> MockMessenger {
            MockMessenger {
                sent_messages: vec![],
            }
        }
    }

    impl Messenger for MockMessenger {
        fn send(&self, message: &str) {
            self.sent_messages.push(String::from(message));
        }
    }

    #[test]
    fn it_sends_an_over_75_percent_warning_message() {
        let mock_messenger = MockMessenger::new();
        let mut limit_tracker = LimitTracker::new(&mock_messenger, 100);

        limit_tracker.set_value(80);

        assert_eq!(mock_messenger.sent_messages.len(), 1);
    }
}
```

<span class="caption">示例 15-21：尝试实现 `MockMessenger`，但借用检查器不允许</span>

这段测试代码定义了一个 `MockMessenger` 结构体，它有一个 `sent_messages` 字段，类型是存放 `String` 值的 `Vec`，用来记录它被告知要发送的消息。我们还定义了一个关联函数 `new`，方便创建消息列表为空的 `MockMessenger` 值。然后我们为 `MockMessenger` 实现 `Messenger` trait，这样就可以把 `MockMessenger` 交给 `LimitTracker`。在 `send` 方法的定义中，我们把作为参数传入的消息存储到 `MockMessenger` 的 `sent_messages` 列表中。

在测试中，我们测试的是当 `LimitTracker` 被告知把 `value` 设置为超过 `max` 值 75% 的数时会发生什么。首先，我们创建一个新的 `MockMessenger`，它的消息列表一开始是空的。然后，我们创建一个新的 `LimitTracker`，把一个指向新 `MockMessenger` 的引用和一个值为 `100` 的 `max` 传给它。我们用 `80` 调用 `LimitTracker` 的 `set_value` 方法，80 超过了 100 的 75%。接着我们断言 `MockMessenger` 记录的消息列表现在应该有一条消息。

然而，这个测试有一个问题，如下所示：

```console
$ cargo test
   Compiling limit-tracker v0.1.0 (file:///projects/limit-tracker)
error[E0596]: cannot borrow `self.sent_messages` as mutable, as it is behind a `&` reference
  --> src/lib.rs:58:13
   |
58 |             self.sent_messages.push(String::from(message));
   |             ^^^^^^^^^^^^^^^^^^ `self` is a `&` reference, so it cannot be borrowed as mutable
   |
help: consider changing this to be a mutable reference in the `impl` method and the `trait` definition
   |
 2 ~     fn send(&mut self, msg: &str);
 3 | }
...
56 |     impl Messenger for MockMessenger {
57 ~         fn send(&mut self, message: &str) {
   |

For more information about this error, try `rustc --explain E0596`.
error: could not compile `limit-tracker` (lib test) due to 1 previous error
```

我们无法修改 `MockMessenger` 来记录消息，因为 `send` 方法接受的是 `self` 的不可变引用。我们也不能按照错误文本的建议，在 `impl` 方法和 trait 定义中都使用 `&mut self`。我们不想仅仅为了测试就修改 `Messenger` trait。相反，我们需要找到一种方法，让测试代码能在现有设计下正常工作。

这正是内部可变性可以帮忙的地方！我们会把 `sent_messages` 存放在一个 `RefCell<T>` 里，这样 `send` 方法就能修改 `sent_messages`，把收到的消息存起来。示例 15-22 展示了具体做法。

<span class="filename">文件名: src/lib.rs</span>

```rust,noplayground
pub trait Messenger {
    fn send(&self, msg: &str);
}

pub struct LimitTracker<'a, T: Messenger> {
    messenger: &'a T,
    value: usize,
    max: usize,
}

impl<'a, T> LimitTracker<'a, T>
where
    T: Messenger,
{
    pub fn new(messenger: &'a T, max: usize) -> LimitTracker<'a, T> {
        LimitTracker {
            messenger,
            value: 0,
            max,
        }
    }

    pub fn set_value(&mut self, value: usize) {
        self.value = value;

        let percentage_of_max = self.value as f64 / self.max as f64;

        if percentage_of_max >= 1.0 {
            self.messenger.send("Error: You are over your quota!");
        } else if percentage_of_max >= 0.9 {
            self.messenger
                .send("Urgent warning: You've used up over 90% of your quota!");
        } else if percentage_of_max >= 0.75 {
            self.messenger
                .send("Warning: You've used up over 75% of your quota!");
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::cell::RefCell;

    struct MockMessenger {
        sent_messages: RefCell<Vec<String>>,
    }

    impl MockMessenger {
        fn new() -> MockMessenger {
            MockMessenger {
                sent_messages: RefCell::new(vec![]),
            }
        }
    }

    impl Messenger for MockMessenger {
        fn send(&self, message: &str) {
            self.sent_messages.borrow_mut().push(String::from(message));
        }
    }

    #[test]
    fn it_sends_an_over_75_percent_warning_message() {
        // --snip--
        let mock_messenger = MockMessenger::new();
        let mut limit_tracker = LimitTracker::new(&mock_messenger, 100);

        limit_tracker.set_value(80);

        assert_eq!(mock_messenger.sent_messages.borrow().len(), 1);
    }
}
```

<span class="caption">示例 15-22：使用 `RefCell<T>` 在外部值被视为不可变的情况下修改内部值</span>

现在 `sent_messages` 字段的类型是 `RefCell<Vec<String>>`，而不是 `Vec<String>`。在 `new` 函数中，我们围绕空 vector 创建一个新的 `RefCell<Vec<String>>` 实例。

在 `send` 方法的实现中，第一个参数仍然是对 `self` 的不可变借用，这与 trait 定义一致。我们对 `self.sent_messages` 中的 `RefCell<Vec<String>>` 调用 `borrow_mut`，以获得 `RefCell<Vec<String>>` 内部值的可变引用，也就是那个 vector。然后，我们可以对这个 vector 的可变引用调用 `push`，记录测试期间发送的消息。

最后要做的修改在断言中：为了查看内部 vector 里有多少个元素，我们对 `RefCell<Vec<String>>` 调用 `borrow`，以获得该 vector 的不可变引用。

既然你已经看到了如何使用 `RefCell<T>`，让我们深入了解一下它是如何工作的！

<!-- 旧标题，不要移除，否则链接可能失效 -->

<a id="keeping-track-of-borrows-at-runtime-with-refcellt"></a>

#### 在运行时记录借用

创建不可变引用和可变引用时，我们分别使用 `&` 和 `&mut` 语法。对于 `RefCell<T>`，我们使用 `borrow` 和 `borrow_mut` 方法，它们是 `RefCell<T>` 所拥有的安全 API 的一部分。`borrow` 方法返回智能指针类型 `Ref<T>`，`borrow_mut` 返回智能指针类型 `RefMut<T>`。这两种类型都实现了 `Deref`，因此我们可以像使用普通引用一样使用它们。

`RefCell<T>` 会记录当前有多少个 `Ref<T>` 和 `RefMut<T>` 智能指针处于活动状态。每次调用 `borrow`，`RefCell<T>` 都会把活动不可变借用的计数加一。当一个 `Ref<T>` 值离开作用域时，不可变借用的计数减一。就像编译期的借用规则一样，`RefCell<T>` 允许我们在任意时刻拥有多个不可变借用或一个可变借用。

如果我们试图违反这些规则，与使用引用时会得到编译错误不同，`RefCell<T>` 的实现会在运行时 panic。示例 15-23 展示了对示例 15-22 中 `send` 实现的修改。我们故意尝试在同一作用域中同时创建两个活动的可变借用，以说明 `RefCell<T>` 会在运行时阻止我们这样做。

<span class="filename">文件名: src/lib.rs</span>

```rust,ignore,panics
pub trait Messenger {
    fn send(&self, msg: &str);
}

pub struct LimitTracker<'a, T: Messenger> {
    messenger: &'a T,
    value: usize,
    max: usize,
}

impl<'a, T> LimitTracker<'a, T>
where
    T: Messenger,
{
    pub fn new(messenger: &'a T, max: usize) -> LimitTracker<'a, T> {
        LimitTracker {
            messenger,
            value: 0,
            max,
        }
    }

    pub fn set_value(&mut self, value: usize) {
        self.value = value;

        let percentage_of_max = self.value as f64 / self.max as f64;

        if percentage_of_max >= 1.0 {
            self.messenger.send("Error: You are over your quota!");
        } else if percentage_of_max >= 0.9 {
            self.messenger
                .send("Urgent warning: You've used up over 90% of your quota!");
        } else if percentage_of_max >= 0.75 {
            self.messenger
                .send("Warning: You've used up over 75% of your quota!");
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::cell::RefCell;

    struct MockMessenger {
        sent_messages: RefCell<Vec<String>>,
    }

    impl MockMessenger {
        fn new() -> MockMessenger {
            MockMessenger {
                sent_messages: RefCell::new(vec![]),
            }
        }
    }

    impl Messenger for MockMessenger {
        fn send(&self, message: &str) {
            let mut one_borrow = self.sent_messages.borrow_mut();
            let mut two_borrow = self.sent_messages.borrow_mut();

            one_borrow.push(String::from(message));
            two_borrow.push(String::from(message));
        }
    }

    #[test]
    fn it_sends_an_over_75_percent_warning_message() {
        let mock_messenger = MockMessenger::new();
        let mut limit_tracker = LimitTracker::new(&mock_messenger, 100);

        limit_tracker.set_value(80);

        assert_eq!(mock_messenger.sent_messages.borrow().len(), 1);
    }
}
```

<span class="caption">示例 15-23：在同一作用域中创建两个可变引用，看看 `RefCell<T>` 会 panic</span>

我们为 `borrow_mut` 返回的 `RefMut<T>` 智能指针创建了变量 `one_borrow`。接着以同样的方式在变量 `two_borrow` 中创建另一个可变借用。这样就在同一个作用域中有了两个可变引用，这是不允许的。当我们运行这个库的测试时，示例 15-23 中的代码可以无错误地编译，但测试会失败：

```console
$ cargo test
   Compiling limit-tracker v0.1.0 (file:///projects/limit-tracker)
    Finished `test` profile [unoptimized + debuginfo] target(s) in 0.91s
     Running unittests src/lib.rs (target/debug/deps/limit_tracker-e599811fa246dbde)

running 1 test
test tests::it_sends_an_over_75_percent_warning_message ... FAILED

failures:

---- tests::it_sends_an_over_75_percent_warning_message stdout ----

thread 'tests::it_sends_an_over_75_percent_warning_message' (6028024) panicked at src/lib.rs:60:53:
RefCell already borrowed
note: run with `RUST_BACKTRACE=1` environment variable to display a backtrace


failures:
    tests::it_sends_an_over_75_percent_warning_message

test result: FAILED. 0 passed; 1 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.00s

error: test failed, to rerun pass `--lib`
```

注意，代码 panic 时给出的消息是 `already borrowed: BorrowMutError`。这就是 `RefCell<T>` 在运行时处理借用规则违规的方式。

像我们这样选择在运行时而不是编译时捕获借用错误，意味着你可能会在开发过程较晚的阶段才发现代码中的错误：甚至可能直到代码部署到生产环境才发现。此外，由于要在运行时而不是编译时追踪借用，代码还会带来一点运行时性能开销。不过，在只允许不可变值的上下文中使用 `RefCell<T>` 时，它能让 mock 对象在记录所见消息的同时修改自身。尽管有这些取舍，你仍然可以使用 `RefCell<T>` 来获得比普通引用更多的功能。

<!-- 旧标题，不要移除，否则链接可能失效 -->

<a id="having-multiple-owners-of-mutable-data-by-combining-rc-t-and-ref-cell-t"></a>
<a id="allowing-multiple-owners-of-mutable-data-with-rct-and-refcellt"></a>

### 让可变数据拥有多个所有者

使用 `RefCell<T>` 的一种常见方式是与 `Rc<T>` 结合。回忆一下，`Rc<T>` 允许同一份数据有多个所有者，但它只提供对该数据的不可变访问。如果你有一个持有 `RefCell<T>` 的 `Rc<T>`，你就能得到一个可以有多个所有者**并且**可以被修改的值！

例如，回忆一下示例 15-18 中的 cons list 例子，我们用 `Rc<T>` 让多个列表共享对另一个列表的所有权。因为 `Rc<T>` 只存放不可变值，所以一旦创建了列表中的值，就无法修改它们。让我们加入 `RefCell<T>`，利用它修改列表中值的能力。示例 15-24 展示了通过在 `Cons` 定义中使用 `RefCell<T>`，我们可以修改所有列表中都存储的那个值。

<span class="filename">文件名: src/main.rs</span>

```rust
#[derive(Debug)]
enum List {
    Cons(Rc<RefCell<i32>>, Rc<List>),
    Nil,
}

use crate::List::{Cons, Nil};
use std::cell::RefCell;
use std::rc::Rc;

fn main() {
    let value = Rc::new(RefCell::new(5));

    let a = Rc::new(Cons(Rc::clone(&value), Rc::new(Nil)));

    let b = Cons(Rc::new(RefCell::new(3)), Rc::clone(&a));
    let c = Cons(Rc::new(RefCell::new(4)), Rc::clone(&a));

    *value.borrow_mut() += 10;

    println!("a after = {a:?}");
    println!("b after = {b:?}");
    println!("c after = {c:?}");
}
```

<span class="caption">示例 15-24：使用 `Rc<RefCell<i32>>` 创建一个可以修改的 `List`</span>

我们创建了一个 `Rc<RefCell<i32>>` 的实例，并将其存储在名为 `value` 的变量中，以便之后直接访问它。然后，我们在 `a` 中创建一个 `List`，其 `Cons` 成员持有 `value`。我们需要克隆 `value`，这样 `a` 和 `value` 都拥有内部那个 `5` 的所有权，而不是把所有权从 `value` 转移给 `a`，或者让 `a` 借用 `value`。

我们把列表 `a` 包裹在 `Rc<T>` 中，这样在创建列表 `b` 和 `c` 时，它们都可以引用 `a`，这与我们在示例 15-18 中所做的一样。

在 `a`、`b`、`c` 中创建好列表之后，我们想给 `value` 中的值加 10。为此我们在 `value` 上调用 `borrow_mut`，它利用了我们第 5 章讨论过的自动解引用特性（[“`->` 运算符到哪去了？”][wheres-the---operator]<!-- ignore -->），把 `Rc<T>` 解引用到内部的 `RefCell<T>` 值。`borrow_mut` 方法返回一个 `RefMut<T>` 智能指针，我们对它使用解引用运算符并修改内部的值。

当我们打印 `a`、`b` 和 `c` 时，可以看到它们都拥有修改后的值 `15`，而不是 `5`：

```console
$ cargo run
   Compiling cons-list v0.1.0 (file:///projects/cons-list)
    Finished `dev` profile [unoptimized + debuginfo] target(s) in 0.63s
     Running `target/debug/cons-list`
a after = Cons(RefCell { value: 15 }, Nil)
b after = Cons(RefCell { value: 3 }, Cons(RefCell { value: 15 }, Nil))
c after = Cons(RefCell { value: 4 }, Cons(RefCell { value: 15 }, Nil))
```

这个技巧相当不错！借助 `RefCell<T>`，我们得到了一个从外部看不可变的 `List` 值，但我们可以使用 `RefCell<T>` 上那些提供内部可变性的方法来在需要时修改数据。借用规则的运行时检查保护我们免受数据竞争的影响，有时为了数据结构拥有这种灵活性，牺牲一点速度是值得的。注意 `RefCell<T>` 对多线程代码不适用！`Mutex<T>` 是 `RefCell<T>` 的线程安全版本，我们将在第 16 章讨论 `Mutex<T>`。

[wheres-the---operator]: ch05-03-method-syntax.html#wheres-the---operator
