<!-- 旧标题，不要移除，否则链接可能失效 -->

<a id="digging-into-the-traits-for-async"></a>

## 深入看看 async 相关的 trait

这一章里，我们已经用各种方式用过 `Future`、`Stream` 和 `StreamExt` 这几个 trait 了。不过到目前为止，我们一直没往细节里钻——它们怎么工作、彼此怎么配合。日常写 Rust 的时候，不深究，大部分情况也够用。但有些场合，你得多了解一点这些 trait 的细节，外加 `Pin` 类型和 `Unpin` trait。这一节就挖到够用的深度，正好应付这些场景，真正深的水还是留给别的文档。

<!-- 旧标题，不要移除，否则链接可能失效 -->

<a id="future"></a>

### `Future` trait

先仔细看看 `Future` trait 是怎么工作的。Rust 对它的定义是这样的：

```rust
#![allow(unused)]
fn main() {
use std::pin::Pin;
use std::task::{Context, Poll};

pub trait Future {
    type Output;

    fn poll(self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<Self::Output>;
}
}
```

这个 trait 定义里有一堆没见过的类型，还有些没见过的语法，咱们一块一块拆开看。

首先，`Future` 的关联类型 `Output` 说明这个 future 最终会解析成什么。这跟 `Iterator` trait 的 `Item` 关联类型是一个意思。其次，`Future` 有个 `poll` 方法，它的 `self` 参数是比较特殊的 `Pin` 引用，另外接一个指向 `Context` 类型的可变引用，返回 `Poll<Self::Output>`。`Pin` 和 `Context` 待会儿再说。先看返回值，也就是 `Poll` 类型：

```rust
#![allow(unused)]
fn main() {
pub enum Poll<T> {
    Ready(T),
    Pending,
}
}
```

这个 `Poll` 类型跟 `Option` 有点像。一个变体带值，`Ready(T)`；一个不带，`Pending`。但 `Poll` 的含义跟 `Option` 差得远着呢。`Pending` 变体表示这个 future 还有活没干完，调用方得晚点再来查。`Ready` 变体表示 `Future` 已经干完了，`T` 值可以拿了。

> 注意：直接调 `poll` 的情况很少，但真要调的话得记住，大多数 future 一旦返回过 `Ready`，调用方就不该再 poll 了。很多 future 在变成就绪之后再被 poll 会 panic。能安全重复 poll 的 future 会在自己的文档里明说。这跟 `Iterator::next` 的行为差不多。

你看到用 `await` 的代码，Rust 在底下会把它编译成调用 `poll` 的代码。回头看示例 17-4，我们打印单个 URL 的页面标题，等它解析出来。Rust 会把它编译成差不多（但不完全）这样的东西：

```rust,ignore
match page_title(url).poll() {
    Ready(page_title) => match page_title {
        Some(title) => println!("The title for {url} was {title}"),
        None => println!("{url} had no title"),
    }
    Pending => {
        // 但这里该写什么？
    }
}
```

future 还是 `Pending` 的时候我们该干啥？得有个办法一遍一遍又一遍地试，直到它终于就绪。换句话说，得有个循环：

```rust,ignore
let mut page_title_fut = page_title(url);
loop {
    match page_title_fut.poll() {
        Ready(value) => match page_title {
            Some(title) => println!("The title for {url} was {title}"),
            None => println!("{url} had no title"),
        }
        Pending => {
            // 继续
        }
    }
}
```

可要是 Rust 真编译成那样，每个 `await` 都是阻塞的——那跟我们想要的效果正好相反！所以 Rust 保证这个循环能把控制权交出去，交给某个能暂停这个 future、先去干别的 future、过一会儿再回来查它的东西。我们已经见过，这个东西就是 async 运行时，而调度和协调正是它的主要工作之一。

在[“用消息传递在两个任务之间发送数据”][message-passing]<!-- ignore -->一节里，我们讲过等待 `rx.recv`。`recv` 调用返回一个 future，await 这个 future 就会 poll 它。我们提到过，运行时会把这个 future 挂起，直到它带着 `Some(message)`，或者通道关闭时的 `None` 就绪。现在对 `Future` trait 有了更深的了解，尤其是 `Future::poll`，就能看懂这是怎么回事了。future 返回 `Poll::Pending`，运行时就知道它还没就绪。反过来，`poll` 返回 `Poll::Ready(Some(message))` 或者 `Poll::Ready(None)`，运行时就知道它准备好了，于是推进它。

运行时具体怎么做到这些，超出了本书范围，关键是把 future 的基本机制看明白：运行时 *轮询* 它负责的每一个 future，没就绪的就让它接着睡。

<!-- 旧标题，不要移除，否则链接可能失效 -->

<a id="pinning-and-the-pin-and-unpin-traits"></a>
<a id="the-pin-and-unpin-traits"></a>

### `Pin` 类型和 `Unpin` trait

回到示例 17-13，我们用 `trpl::join!` 宏 await 了三个 future。但更常见的情况是手里有一堆 future，比如装在一个 vector 里，数量要到运行时才知道。把示例 17-13 改成示例 17-23 这样，把三个 future 放进一个 vector，改用 `trpl::join_all` 函数——这段代码现在还编译不过。

<span class="filename">文件名: src/main.rs</span>

```rust,ignore,does_not_compile
extern crate trpl; // mdbook 测试所需

use std::time::Duration;

fn main() {
    trpl::block_on(async {
        let (tx, mut rx) = trpl::channel();

        let tx1 = tx.clone();
        let tx1_fut = async move {
            let vals = vec![
                String::from("hi"),
                String::from("from"),
                String::from("the"),
                String::from("future"),
            ];

            for val in vals {
                tx1.send(val).unwrap();
                trpl::sleep(Duration::from_secs(1)).await;
            }
        };

        let rx_fut = async {
            while let Some(value) = rx.recv().await {
                println!("received '{value}'");
            }
        };

        let tx_fut = async move {
            // --snip--
            let vals = vec![
                String::from("more"),
                String::from("messages"),
                String::from("for"),
                String::from("you"),
            ];

            for val in vals {
                tx.send(val).unwrap();
                trpl::sleep(Duration::from_secs(1)).await;
            }
        };

        let futures: Vec<Box<dyn Future<Output = ()>>> =
            vec![Box::new(tx1_fut), Box::new(rx_fut), Box::new(tx_fut)];

        trpl::join_all(futures).await;
    });
}
```

<span class="caption">示例 17-23：在一个集合里等待 future</span>

我们把每个 future 都塞进 `Box`，把它们变成 *trait 对象*，跟第 12 章“从 `run` 返回错误”一节里的做法一样。（trait 对象第 18 章细讲。）用 trait 对象之后，这些类型产生的匿名 future 就能当成同一个类型来对待，因为它们都实现了 `Future` trait。

这可能会让你意外。毕竟这些 async 块谁也不返回值，每个都产生 `Future<Output = ()>`。但记住 `Future` 是个 trait，编译器会给每个 async 块生成一个独一无二的 enum，哪怕它们的输出类型一模一样。就像你不能把两个手写的不同 struct 塞进同一个 `Vec`，编译器生成的 enum 也不能混着放。

然后我们把这堆 future 传给 `trpl::join_all` 函数，再 await 结果。但它编译不过，错误信息里相关的那部分是这样：

```text
error[E0277]: `dyn Future<Output = ()>` cannot be unpinned
  --> src/main.rs:48:33
   |
48 |         trpl::join_all(futures).await;
   |                                 ^^^^^ the trait `Unpin` is not implemented for `dyn Future<Output = ()>`
   |
   = note: consider using the `pin!` macro
           consider using `Box::pin` if you need to access the pinned value outside of the current scope
   = note: required for `Box<dyn Future<Output = ()>>` to implement `Future`
note: required by a bound in `futures_util::future::join_all::JoinAll`
  --> file:///home/.cargo/registry/src/index.crates.io-1949cf8c6b5b557f/futures-util-0.3.30/src/future/join_all.rs:29:8
   |
27 | pub struct JoinAll<F>
   |            ------- required by a bound in this struct
28 | where
29 |     F: Future,
   |        ^^^^^^ required by this bound in `JoinAll`
```

错误信息里的 note 告诉我们，应该用 `pin!` 宏把这些值 *pin* 住，也就是放进 `Pin` 类型，由它保证这些值不会在内存里被移动。错误信息说必须 pin，是因为 `dyn Future<Output = ()>` 需要实现 `Unpin` trait，而它目前没有。

`trpl::join_all` 函数返回一个叫 `JoinAll` 的 struct。这个 struct 对类型 `F` 泛型，`F` 被约束为必须实现 `Future` trait。直接用 `await` 等待一个 future 会隐式地把它 pin 住。这就是为什么我们不是每次 await 都得写 `pin!`。

但这里我们不是直接 await 一个 future。我们是通过把一堆 future 传给 `join_all` 函数，构造出一个新的 future，也就是 JoinAll。`join_all` 的签名要求集合里元素的类型全都实现 `Future` trait，而 `Box<T>` 只有当它包着的 `T` 是实现 `Unpin` 的 future 时，才实现 `Future`。

要消化的东西有点多！想真正搞懂，得再往 `Future` trait 内部挖一挖，特别是跟 pinning 有关的部分。再看一眼 `Future` trait 的定义：

```rust
#![allow(unused)]
fn main() {
use std::pin::Pin;
use std::task::{Context, Poll};

pub trait Future {
    type Output;

    // 必需的方法
    fn poll(self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<Self::Output>;
}
}
```

`cx` 参数和它的 `Context` 类型，是运行时既能保持懒惰、又能知道什么时候该查某个 future 的关键。具体怎么做的，还是超出本章范围，一般也只有自己写 `Future` 实现时才需要考虑。我们转而关注 `self` 的类型，因为这是我们第一次见到 `self` 带类型标注的方法。`self` 的类型标注跟其他函数参数的类型标注作用一样，但有两个关键区别：

- 它告诉 Rust，要调用这个方法，`self` 必须是什么类型。
- 它不能是随便什么类型。它被限制在：实现这个方法的那个类型、指向该类型的引用或智能指针，或者包着该类型引用的 `Pin`。

这种语法在第 18 章还会见到。现在只要知道：想 poll 一个 future，看它是 `Pending` 还是 `Ready(Output)`，我们就需要一个用 `Pin` 包起来的、指向该类型的可变引用。

`Pin` 是给指针类类型用的包装，比如 `&`、`&mut`、`Box`、`Rc`。（严格说，`Pin` 对实现了 `Deref` 或 `DerefMut` 的类型都能用，但效果上就等于只跟引用和智能指针打交道。）`Pin` 本身不是指针，也没有自己的行为——不像 `Rc` 和 `Arc` 那样带引用计数；它纯粹是给编译器用的工具，用来对指针的用法施加约束。

回想一下 `await` 是用调用 `poll` 实现的，这就能解释我们前面看到的错误信息了。不过那条报错讲的是 `Unpin`，不是 `Pin`。那 `Pin` 和 `Unpin` 到底是什么关系，为什么 `Future` 调 `poll` 时 `self` 非得是 `Pin` 类型？

还记得本章前面说过，future 里一连串的 await 点会被编译成状态机，编译器会保证这个状态机遵守 Rust 关于安全的所有常规规则，包括借用和所有权。为了做到这点，Rust 会看一个 await 点到下一个 await 点（或者 async 块结尾）之间需要哪些数据，然后在编译出的状态机里建一个对应的变体。每个变体都能拿到它那段源码要用的数据——要么取得数据的所有权，要么拿到可变或不可变引用。

到这儿都挺好：如果我们把某个 async 块里的所有权或引用搞错了，借用检查器会告诉我们。但当我们想移动这个块对应的 future 时——比如把它放进 `Vec` 传给 `join_all`——事情就麻烦了。

移动一个 future，不管是把它推进某个数据结构好让 `join_all` 当迭代器用，还是从函数里把它返回，实际上移动的都是 Rust 替我们生成的那个状态机。而跟 Rust 里大多数类型不同，async 块生成的 future，在某些变体的字段里可能会出现指向自身的引用，就像图 17-4 这个简化示意画的那样。

<figure>

<img alt="一个单列三行的表格，表示 future fut1：前两行的数据值是 0 和 1，第三行有一个箭头指回第二行，表示 future 内部的引用。" src="img/trpl17-04.svg" class="center" />

<figcaption>图 17-4：一种自引用的数据类型</figcaption>

</figure>

不过默认情况下，任何带自引用的对象移动起来都不安全，因为引用永远指向它所引用东西的实际内存地址（见图 17-5）。你要是把数据结构本身挪走了，那些内部引用还指着老地方。可那块内存现在废了。一方面，你改数据结构的时候，那个值不会跟着更新；另一方面——更要命的是——计算机现在可以随便拿这块内存去干别的！你后面读到的可能就是完全不相干的数据。

<figure>

<img alt="两个表格，描绘了 future fut1 和 fut2，各有一列三行，表示把 future 从 fut1 移动到 fut2 后的结果。第一个 fut1 变灰，每个索引处都是问号，表示未知的内存。第二个 fut2 的第一行和第二行是 0 和 1，第三行有一个箭头指回 fut1 的第二行，表示一个指向 future 移动前旧址的指针。" src="img/trpl17-05.svg" class="center" />

<figcaption>图 17-5：移动自引用数据类型导致的不安全结果</figcaption>

</figure>

理论上，Rust 编译器可以在对象每次被移动时更新所有指向它的引用，但那会带来很大的性能开销，尤其是需要更新的是一整张引用网的时候。反过来，如果能让这个数据结构 *不在内存里移动*，那就一个引用都不用更新。这正好是 Rust 借用检查器的职责：在安全代码里，只要某个条目还有活跃引用，它就不让你移动。

`Pin` 在此基础上给了我们需要的那个保证。当我们把一个指向某值的指针包进 `Pin` 来 *pin* 住这个值，它就不能再移动了。所以 `Pin<Box<SomeType>>` 实际上 pin 住的是 `SomeType` 值，*不是* `Box` 指针。图 17-6 画的就是这个过程。

<figure>

<img alt="并排的三个方框。第一个标为“Pin”，第二个为“b1”，第三个为“pinned”。“pinned”里有一张标为“fut”的单列表格，表示一个 future，每个格子对应数据结构的一部分。第一格的值是“0”，第二格伸出一个箭头指向第四个也是最后一个格子，其值为“1”，第三格是虚线和省略号，表示数据结构可能还有其他部分。整张“fut”表格表示一个自引用的 future。一个箭头从“Pin”方框出发，穿过“b1”方框，终止于“pinned”方框内的“fut”表格。" src="img/trpl17-06.svg" class="center" />

<figcaption>图 17-6：pin 住一个指向自引用 future 类型的 `Box`</figcaption>

</figure>

其实 `Box` 指针本身还是可以自由移动的。记住：我们关心的是最终被引用的那份数据老老实实待在原地。指针动了，*但它指向的数据* 没动，像图 17-7 那样，就没问题。（顺手留个练习：翻翻这些类型的文档，还有 `std::pin` 模块，想想用 `Pin` 包 `Box` 该怎么做到这一点。）关键是自引用的那个类型本身不能动，因为它还 pin 着呢。

<figure>

<img alt="四个方框大致排成三列，与上一幅图相同，只是第二列有变化。现在第二列有两个方框，标为“b1”和“b2”，“b1”变灰，来自“Pin”的箭头改从“b2”穿过而不是“b1”，表示指针已从“b1”移到“b2”，但“pinned”中的数据没有移动。" src="img/trpl17-07.svg" class="center" />

<figcaption>图 17-7：移动指向自引用 future 类型的 `Box`</figcaption>

</figure>

不过大多数类型随便移动都没问题，哪怕它们正好在 `Pin` 指针后面。只有条目带内部引用的时候才需要考虑 pinning。数字、布尔值这种基本类型是安全的，因为它们显然没有内部引用。Rust 里你平常打交道的多数类型也没有。比如 `Vec`，你想怎么挪就怎么挪。按前面说的，如果你手里是 `Pin<Vec<String>>`，那什么都得通过 `Pin` 提供的安全但受限的 API 来做，哪怕 `Vec<String>` 在没有别的引用时移动一直是安全的。我们需要一个办法告诉编译器：这种情况移动没问题——`Unpin` 就是干这个的。

`Unpin` 是个标记 trait（marker trait），跟第 16 章见过的 `Send` 和 `Sync` 类似，本身不提供任何功能。标记 trait 存在的唯一目的，就是告诉编译器：在特定场景下，可以放心使用实现了它的类型。`Unpin` 告诉编译器，某个类型 *不需要* 保证它的值能不能安全移动。

跟 `Send` 和 `Sync` 一样，只要编译器能证明安全，它就会自动给所有类型实现 `Unpin`。特殊情况和 `Send`、`Sync` 也类似，就是某个类型 *没有* 实现 `Unpin`。写法是 <code>impl !Unpin for <em>SomeType</em></code>，这里的 <code><em>SomeType</em></code> 是那个 *确实* 需要这些保证的类型名——只要指向它的指针被放进 `Pin`，它就得保证安全。

换句话说，`Pin` 和 `Unpin` 的关系有两点要记住。第一，`Unpin` 是“正常”情况，`!Unpin` 才是特例。第二，一个类型实现的是 `Unpin` 还是 `!Unpin`，*只有* 在你用指向它的 pinned 指针（比如 <code>Pin<&mut <em>SomeType</em>></code>）时才要紧。

举个具体的例子，想想 `String`：它有一个长度，还有组成它的那些 Unicode 字符。我们可以把 `String` 包进 `Pin`，如图 17-8。不过 `String` 会自动实现 `Unpin`，Rust 里大多数类型也是。

<figure>

<img alt="左边一个标为“Pin”的方框，有箭头指向右边一个标为“String”的方框。“String”方框里有数据 5usize，表示字符串长度，还有字母“h”“e”“l”“l”“o”，表示这个 String 实例中存储的字符串“hello”的字符。一个虚线矩形围住“String”方框及其标签，但不包括“Pin”方框。" src="img/trpl17-08.svg" class="center" />

<figcaption>图 17-8：pin 住一个 `String`；虚线表示这个 `String` 实现了 `Unpin` trait，因此并没有被 pin 住</figcaption>

</figure>

结果就是，我们可以做一些在 `String` 实现 `!Unpin` 时非法的事，比如在内存中同一个位置把一个字符串换成另一个，如图 17-9。这并不违反 `Pin` 的约定，因为 `String` 没有会让移动变得不安全的内部引用。这正是它实现 `Unpin` 而不是 `!Unpin` 的原因。

<figure>

<img alt="与上一例相同的“hello”字符串数据，现在标为“s1”并变灰。上一例中的“Pin”方框现在指向另一个 String 实例，它标为“s2”，有效，长度为 7usize，包含字符串“goodbye”的字符。s2 也被虚线矩形围住，因为它同样实现了 Unpin trait。" src="img/trpl17-09.svg" class="center" />

<figcaption>图 17-9：在内存中用另一个完全不同的 `String` 替换原来的 `String`</figcaption>

</figure>

现在我们有足够的了解，能看懂示例 17-23 里那个 `join_all` 调用报的错了。我们本来想把 async 块产生的 future 放进 `Vec<Box<dyn Future<Output = ()>>>`，但前面说过，这些 future 可能有内部引用，所以不会自动实现 `Unpin`。pin 住之后，就能把得到的 `Pin` 类型放进 `Vec`，心里有底：future 底下的数据 *不会* 被移动。示例 17-24 展示了怎么修这段代码——在定义三个 future 的地方分别调用 `pin!` 宏，再调整 trait 对象类型。

```rust
extern crate trpl; // mdbook 测试所需

use std::pin::{Pin, pin};

// --snip--

use std::time::Duration;

fn main() {
    trpl::block_on(async {
        let (tx, mut rx) = trpl::channel();

        let tx1 = tx.clone();
        let tx1_fut = pin!(async move {
            // --snip--
            let vals = vec![
                String::from("hi"),
                String::from("from"),
                String::from("the"),
                String::from("future"),
            ];

            for val in vals {
                tx1.send(val).unwrap();
                trpl::sleep(Duration::from_secs(1)).await;
            }
        });

        let rx_fut = pin!(async {
            // --snip--
            while let Some(value) = rx.recv().await {
                println!("received '{value}'");
            }
        });

        let tx_fut = pin!(async move {
            // --snip--
            let vals = vec![
                String::from("more"),
                String::from("messages"),
                String::from("for"),
                String::from("you"),
            ];

            for val in vals {
                tx.send(val).unwrap();
                trpl::sleep(Duration::from_secs(1)).await;
            }
        });

        let futures: Vec<Pin<&mut dyn Future<Output = ()>>> =
            vec![tx1_fut, rx_fut, tx_fut];

        trpl::join_all(futures).await;
    });
}
```

<span class="caption">示例 17-24：pin 住 future，好把它们移进 vector</span>

这个例子现在能编译也能跑了，我们还可以在运行时往 vector 里加 future 或者删 future，然后把它们全 join 起来。

`Pin` 和 `Unpin` 主要对写底层库的人重要，或者你自己在写运行时的时候重要，日常写 Rust 代码反而用得少。不过以后在错误信息里再看到这俩，你就大概知道该怎么改代码了！

> 注意：`Pin` 和 `Unpin` 这套组合，让 Rust 能安全实现一整类复杂类型——这类类型因为自引用，本来很难搞。现在需要 `Pin` 的类型最常出现在 async Rust 里，偶尔在别的场景也能碰到。
>
> `Pin` 和 `Unpin` 具体怎么工作、必须遵守哪些规则，`std::pin` 的 API 文档里讲得很细，想深入了解，那是个好起点。
>
> 想更细地了解底层是怎么回事，看 [_Asynchronous Programming in Rust_][async-book] 的第 [2][under-the-hood]<!-- ignore --> 章和第 [4][pinning]<!-- ignore --> 章。

### `Stream` trait

对 `Future`、`Pin`、`Unpin` 这几个 trait 有了更深的把握，接下来看 `Stream` trait。本章前面你学过，流（stream）类似于异步迭代器。不过跟 `Iterator` 和 `Future` 不一样，写这本书的时候 `Stream` 在标准库里还没有定义，但 `futures` crate 里有一个非常通用的定义，整个生态都在用。

先回顾一下 `Iterator` 和 `Future` 的定义，再看看 `Stream` trait 可能怎么把两者揉在一起。`Iterator` 给的是序列的概念：它的 `next` 方法提供 `Option<Self::Item>`。`Future` 给的是随时间就绪的概念：它的 `poll` 方法提供 `Poll<Self::Output>`。要表示“一串随时间陆续就绪的条目”，我们就定义一个把这两者合起来的 `Stream` trait：

```rust
#![allow(unused)]
fn main() {
use std::pin::Pin;
use std::task::{Context, Poll};

trait Stream {
    type Item;

    fn poll_next(
        self: Pin<&mut Self>,
        cx: &mut Context<'_>
    ) -> Poll<Option<Self::Item>>;
}
}
```

`Stream` trait 定义了一个关联类型 `Item`，表示流产生的条目类型。这跟 `Iterator` 类似，条目可能是零个到很多个；跟 `Future` 不同，后者永远只有一个 `Output`，哪怕它是单元类型 `()`。

`Stream` 还定义了取这些条目的方法。我们叫它 `poll_next`，一来表明它跟 `Future::poll` 一样是轮询，二来表明它跟 `Iterator::next` 一样按顺序产出条目。返回类型把 `Poll` 和 `Option` 合在一起。外层是 `Poll`，因为得像 future 那样检查是否就绪；内层是 `Option`，因为得像迭代器那样表示还有没有下一条。

跟这个定义非常接近的东西，很可能最终会进 Rust 标准库。在那之前，它已经是大多数运行时的工具箱的一部分，所以你可以放心用，我们接下来讲的东西一般也都适用！

不过本章[“流：按顺序排列的 future”][streams]<!-- ignore -->一节里的例子，我们既没用 `poll_next`，也没直接用 `Stream`，而是用了 `next` 和 `StreamExt`。当然，我们 *也* 可以手写自己的 `Stream` 状态机，直接对着 `poll_next` API 干活，就像我们 *也* 可以直接用 `poll` 方法操作 future 一样。但 `await` 好用太多了，`StreamExt` trait 提供 `next` 方法，就是为了让我们能这么写：

```rust
#![allow(unused)]
fn main() {
use std::pin::Pin;
use std::task::{Context, Poll};

trait Stream {
    type Item;
    fn poll_next(
        self: Pin<&mut Self>,
        cx: &mut Context<'_>,
    ) -> Poll<Option<Self::Item>>;
}

trait StreamExt: Stream {
    async fn next(&mut self) -> Option<Self::Item>
    where
        Self: Unpin;

    // 其他方法……
}
}
```

> 注意：我们本章前面实际用的定义跟这个略有不同，因为它要兼容还不支持在 trait 里用 async 函数的 Rust 版本。所以它长这样：
>
> ```rust,ignore
> fn next(&mut self) -> Next<'_, Self> where Self: Unpin;
> ```
>
> `Next` 这个类型是个实现了 `Future` 的 `struct`，有了它，我们就能用 `Next<'_, Self>` 给指向 `self` 的引用命名生命周期，这样 `await` 才能跟这个方法一起用。

`StreamExt` trait 也是所有好用的流方法的大本营。任何实现了 `Stream` 的类型都会自动实现 `StreamExt`，但这两个 trait 是分开定义的，这样社区可以在便利 API 上折腾迭代，而不影响基础 trait。

在 `trpl` crate 用的这版 `StreamExt` 里，trait 不只定义了 `next` 方法，还提供了 `next` 的默认实现，里面正确处理了调用 `Stream::poll_next` 的细节。也就是说，哪怕你要自己写一个流式数据类型，也 *只* 需要实现 `Stream`，之后任何用你这个类型的人都能直接用 `StreamExt` 和它的方法。

这些 trait 的底层细节就讲到这儿。收个尾，我们来看看 future（包括流）、任务和线程是怎么拼在一起的！

[message-passing]: ch17-02-concurrency-with-async.md#sending-data-between-two-tasks-using-message-passing
[ch-18]: ch18-00-oop.html
[async-book]: https://rust-lang.github.io/async-book/
[under-the-hood]: https://rust-lang.github.io/async-book/02_execution/01_chapter.html
[pinning]: https://rust-lang.github.io/async-book/04_pinning/01_chapter.html
[first-async]: ch17-01-futures-and-syntax.html#our-first-async-program
[any-number-futures]: ch17-03-more-futures.html#working-with-any-number-of-futures
[streams]: ch17-04-streams.html
