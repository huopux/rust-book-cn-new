<!-- 旧标题，不要移除，否则链接可能失效 -->

<a id="concurrency-with-async"></a>

## 用 async 处理并发

本节中，我们将把 async 用于第 16 章用线程解决过的一些相同并发难题。由于在那里已经讨论过许多核心思想，本节将重点说明线程与 future 之间的区别。

在许多情况下，用 async 处理并发的 API 与使用线程的 API 非常相似。在其他情况下，它们则大不相同。即使线程与 async 的 API 在 _表面上_ 相似，它们的行为也常常不同——而且性能特征几乎总是不同。

<!-- 旧标题，不要移除，否则链接可能失效 -->

<a id="counting"></a>

### 用 `spawn_task` 创建新任务

我们在第 16 章 [“用 `spawn` 创建新线程”][thread-spawn]<!-- ignore --> 一节中处理的第一个操作，是在两个独立线程上计数。现在我们用 async 再做一遍。`trpl` crate 提供了 `spawn_task` 函数，它与 `thread::spawn` API 非常相似；还提供了 `sleep` 函数，它是 `thread::sleep` API 的异步版本。可以像示例 17-6 那样把二者结合起来，实现计数示例。

<span class="filename">文件名: src/main.rs</span>

```rust
extern crate trpl; // mdbook 测试需要

use std::time::Duration;

fn main() {
    trpl::block_on(async {
        trpl::spawn_task(async {
            for i in 1..10 {
                println!("hi number {i} from the first task!");
                trpl::sleep(Duration::from_millis(500)).await;
            }
        });

        for i in 1..5 {
            println!("hi number {i} from the second task!");
            trpl::sleep(Duration::from_millis(500)).await;
        }
    });
}
```

<span class="caption">示例 17-6：创建一个新任务，让它打印一些内容，同时主任务打印另一些内容</span>

作为起点，我们用 `trpl::block_on` 设置 `main` 函数，让顶层函数可以是异步的。

> 注意：从本章的这一处开始，每个示例都会在 `main` 中包含这段完全相同的 `trpl::block_on` 包装代码，因此我们通常会像省略 `main` 一样省略这段代码。记得把它写进你的代码里！

然后在这个块中写两个循环，每个循环都包含一个 `trpl::sleep` 调用，在发送下一条消息前等待半秒（500 毫秒）。我们把一个循环放在 `trpl::spawn_task` 的函数体中，把另一个放在顶层的 `for` 循环中。`sleep` 调用之后也加上了 `await`。

这段代码的行为与基于线程的实现类似——包括这一点：你在自己的终端中运行代码时，消息出现的顺序可能不同：

```text
hi number 1 from the second task!
hi number 1 from the first task!
hi number 2 from the first task!
hi number 2 from the second task!
hi number 3 from the first task!
hi number 3 from the second task!
hi number 4 from the first task!
hi number 4 from the second task!
hi number 5 from the first task!
```

这个版本在 `main` async 块中的 `for` 循环一结束时就停止了，因为由 `spawn_task` 派生的任务会在 `main` 函数结束时被关闭。如果你希望它一直运行到任务完成，就需要使用 join handle 等待第一个任务结束。使用线程时，我们调用 `join` 方法来“阻塞”，直到线程运行完毕。在示例 17-7 中，我们可以用 `await` 做同样的事，因为任务句柄本身就是一个 future。它的 `Output` 类型是 `Result`，所以等待之后还要对它调用 unwrap。

<span class="filename">文件名: src/main.rs</span>

```rust
extern crate trpl; // mdbook 测试需要

use std::time::Duration;

fn main() {
    trpl::block_on(async {
        let handle = trpl::spawn_task(async {
            for i in 1..10 {
                println!("hi number {i} from the first task!");
                trpl::sleep(Duration::from_millis(500)).await;
            }
        });

        for i in 1..5 {
            println!("hi number {i} from the second task!");
            trpl::sleep(Duration::from_millis(500)).await;
        }

        handle.await.unwrap();
    });
}
```

<span class="caption">示例 17-7：在 join handle 上使用 `await`，让任务运行到完成</span>

这个更新后的版本会运行到 _两个_ 循环都结束：

```text
hi number 1 from the second task!
hi number 1 from the first task!
hi number 2 from the first task!
hi number 2 from the second task!
hi number 3 from the first task!
hi number 3 from the second task!
hi number 4 from the first task!
hi number 4 from the second task!
hi number 5 from the first task!
hi number 6 from the first task!
hi number 7 from the first task!
hi number 8 from the first task!
hi number 9 from the first task!
```

到目前为止，async 与线程似乎给了我们类似的结果，只是语法不同：使用 `await`，而不是在 join handle 上调用 `join`，并且等待 `sleep` 调用。

更大的区别在于，我们不需要为此再派生一个操作系统线程。事实上，这里甚至不需要派生任务。由于 async 块会编译成匿名 future，我们可以把每个循环放进一个 async 块，再让运行时用 `trpl::join` 函数把二者都运行到完成。

在第 16 章 [“等待所有线程结束”][join-handles]<!-- ignore --> 一节中，我们展示了如何对调用 `std::thread::spawn` 返回的 `JoinHandle` 类型使用 `join` 方法。`trpl::join` 函数与之类似，只不过操作对象是 future。给它两个 future，它会生成一个新的 future；当传入的两个 future _都_ 完成时，这个新 future 的输出是一个元组，包含它们各自的输出。因此，在示例 17-8 中，我们用 `trpl::join` 等待 `fut1` 和 `fut2` 都完成。我们等待的 _不是_ `fut1` 和 `fut2`，而是 `trpl::join` 生成的新 future。我们忽略它的输出，因为它只是一个包含两个单元值的元组。

<span class="filename">文件名: src/main.rs</span>

```rust
extern crate trpl; // mdbook 测试需要

use std::time::Duration;

fn main() {
    trpl::block_on(async {
        let fut1 = async {
            for i in 1..10 {
                println!("hi number {i} from the first task!");
                trpl::sleep(Duration::from_millis(500)).await;
            }
        };

        let fut2 = async {
            for i in 1..5 {
                println!("hi number {i} from the second task!");
                trpl::sleep(Duration::from_millis(500)).await;
            }
        };

        trpl::join(fut1, fut2).await;
    });
}
```

<span class="caption">示例 17-8：使用 `trpl::join` 等待两个匿名 future</span>

运行这段代码时，我们会看到两个 future 都运行到完成：

```text
hi number 1 from the first task!
hi number 1 from the second task!
hi number 2 from the first task!
hi number 2 from the second task!
hi number 3 from the first task!
hi number 3 from the second task!
hi number 4 from the first task!
hi number 4 from the second task!
hi number 5 from the first task!
hi number 6 from the first task!
hi number 7 from the first task!
hi number 8 from the first task!
hi number 9 from the first task!
```

现在，你每次都会看到完全相同的顺序，这与使用线程时以及在示例 17-7 中使用 `trpl::spawn_task` 时看到的情况很不一样。这是因为 `trpl::join` 函数是 _公平的_：它以相同的频率检查每个 future，在它们之间交替，只要另一个 future 已就绪，就不会让其中一个抢先运行。使用线程时，由操作系统决定检查哪个线程以及让它运行多久。使用异步 Rust 时，由运行时决定检查哪个任务。（在实践中，细节会更复杂，因为异步运行时在管理并发时可能在底层使用操作系统线程，因此要为运行时保证公平性可能需要更多工作——但仍然是可能的！）运行时不必为每个操作都保证公平，它们通常会提供不同的 API，让你选择是否需要公平。

试试下面这些等待 future 的不同写法，看看会发生什么：

- 去掉任意一个或两个循环外面的 async 块。
- 在定义每个 async 块之后立即等待它。
- 只把第一个循环包进 async 块，并在第二个循环体结束后等待它产生的 future。

作为额外挑战，看看你能否在运行代码 _之前_ 说出每种情况的输出！

<!-- 旧标题，不要移除，否则链接可能失效 -->

<a id="message-passing"></a>
<a id="counting-up-on-two-tasks-using-message-passing"></a>

### 使用消息传递在两个任务之间发送数据

在 future 之间共享数据同样不会陌生：我们再次使用消息传递，但这次要用这些类型和函数的异步版本。我们会走一条与第 16 章 [“用消息传递在线程之间传输数据”][message-passing-threads]<!-- ignore --> 一节略有不同的路线，以说明基于线程的并发与基于 future 的并发之间的一些关键区别。在示例 17-9 中，我们先从一个 async 块开始——_不_ 像派生独立线程那样派生独立任务。

<span class="filename">文件名: src/main.rs</span>

```rust
extern crate trpl; // mdbook 测试需要

fn main() {
    trpl::block_on(async {
        let (tx, mut rx) = trpl::channel();

        let val = String::from("hi");
        tx.send(val).unwrap();

        let received = rx.recv().await.unwrap();
        println!("received '{received}'");
    });
}
```

<span class="caption">示例 17-9：创建一个 async 通道，把两半分别赋给 `tx` 和 `rx`</span>

这里使用 `trpl::channel`，也就是第 16 章中与线程一起使用的多生产者、单消费者通道 API 的异步版本。async 版的 API 与基于线程的版本只有一点小小的区别：它使用可变的接收端 `rx`，而不是不可变的；它的 `recv` 方法会生成一个需要我们等待的 future，而不是直接产出值。现在，我们可以从发送端向接收端发送消息了。注意，我们不必派生单独的线程，甚至不必派生任务；只需等待 `rx.recv` 调用即可。

`std::mpsc::channel` 中同步的 `Receiver::recv` 方法会一直阻塞，直到收到消息。`trpl::Receiver::recv` 方法不会，因为它是异步的。它不阻塞，而是把控制权交还给运行时，直到收到消息或通道的发送端关闭。相比之下，我们不等待 `send` 调用，因为它不会阻塞。它不需要阻塞，因为发送消息的目标通道是无界的。

> 注意：由于所有这些异步代码都运行在 `trpl::block_on` 调用中的 async 块里，块中的所有内容都可以避免阻塞。然而，块 _外面_ 的代码会在 `block_on` 函数返回之前阻塞。这正是 `trpl::block_on` 函数的全部意义：它让你 _选择_ 在何处对某组异步代码进行阻塞，也就是在何处从同步代码切换到异步代码，或反方向切换。

这个例子有两点值得注意。第一，消息会立即到达。第二，虽然这里使用了 future，但还没有并发。示例中的所有事情都按顺序发生，就像没有涉及 future 时一样。

我们先来解决第一点：发送一系列消息，并在消息之间休眠，如示例 17-10 所示。

<span class="filename">文件名: src/main.rs</span>

```rust,ignore
extern crate trpl; // mdbook 测试需要

use std::time::Duration;

fn main() {
    trpl::block_on(async {
        let (tx, mut rx) = trpl::channel();

        let vals = vec![
            String::from("hi"),
            String::from("from"),
            String::from("the"),
            String::from("future"),
        ];

        for val in vals {
            tx.send(val).unwrap();
            trpl::sleep(Duration::from_millis(500)).await;
        }

        while let Some(value) = rx.recv().await {
            println!("received '{value}'");
        }
    });
}
```

<span class="caption">示例 17-10：在 async 通道上收发多条消息，并在每条消息之间用 `await` 休眠</span>

除了发送消息，我们还需要接收它们。在这种情况下，由于知道会收到多少条消息，我们可以手动调用 `rx.recv().await` 四次。但在实际中，我们通常要等待 _未知_ 数量的消息，因此需要一直等待，直到确定没有更多消息为止。

在示例 16-10 中，我们用 `for` 循环处理从同步通道收到的所有条目。然而，Rust 目前还没有办法对 _异步产生_ 的一系列条目使用 `for` 循环，因此需要使用一种之前没见过的循环：`while let` 条件循环。它是我们在第 6 章 [“用 `if let` 和 `let...else` 写简洁的控制流”][if-let]<!-- ignore --> 一节中见过的 `if let` 结构的循环版本。只要指定的模式仍然能匹配值，循环就会继续执行。

`rx.recv` 调用产生一个 future，我们等待它。运行时会暂停这个 future，直到它就绪。消息到达时，future 会解析为 `Some(message)`；每到达一条消息，就解析一次。通道关闭时，无论之前是否到达过消息，future 都会改为解析为 `None`，表示没有更多值了，因此我们应停止轮询——也就是停止等待。

`while let` 循环把这一切串起来。如果调用 `rx.recv().await` 的结果是 `Some(message)`，我们就能取得消息，并像使用 `if let` 那样在循环体中使用它。如果结果是 `None`，循环就结束。每次循环完成时，都会再次到达这个等待点，因此运行时又会暂停它，直到下一条消息到达。

现在，代码已经能成功发送并接收所有消息。然而，还有两个问题。第一，消息并不是每隔半秒到达一条，而是在程序启动 2 秒（2000 毫秒）后一起到达。第二，这个程序也永远不会退出！它会一直等待新消息，你需要用 <kbd>ctrl</kbd>-<kbd>C</kbd> 才能将它关闭。

#### 单个 async 块内的代码按线性顺序执行

我们先来看看，为什么消息要在完整延迟之后一起到达，而不是每条之间都有延迟。在给定的 async 块中，`await` 关键字在代码中出现的顺序，也就是程序运行时执行它们的顺序。

示例 17-10 中只有一个 async 块，因此其中的一切都按线性顺序运行。这里仍然没有并发。所有 `tx.send` 调用都会发生，中间穿插着所有 `trpl::sleep` 调用及其对应的等待点。只有在这之后，`while let` 循环才有机会走到 `recv` 调用上的任何 `await` 点。

为了得到期望的行为，也就是每条消息之间都有休眠延迟，我们需要把 `tx` 和 `rx` 的操作分别放进各自的 async 块，如示例 17-11 所示。这样运行时就可以像示例 17-8 那样，使用 `trpl::join` 分别执行它们。同样，我们等待的是调用 `trpl::join` 的结果，而不是各个单独的 future。如果我们按顺序等待各个 future，最终又会回到串行流程——这恰好是我们 _不_ 想做的事。

<span class="filename">文件名: src/main.rs</span>

```rust,ignore
extern crate trpl; // mdbook 测试需要

use std::time::Duration;

fn main() {
    trpl::block_on(async {
        let (tx, mut rx) = trpl::channel();

        let tx_fut = async {
            let vals = vec![
                String::from("hi"),
                String::from("from"),
                String::from("the"),
                String::from("future"),
            ];

            for val in vals {
                tx.send(val).unwrap();
                trpl::sleep(Duration::from_millis(500)).await;
            }
        };

        let rx_fut = async {
            while let Some(value) = rx.recv().await {
                println!("received '{value}'");
            }
        };

        trpl::join(tx_fut, rx_fut).await;
    });
}
```

<span class="caption">示例 17-11：把 `send` 和 `recv` 分别放进自己的 `async` 块，并等待这些块对应的 future</span>

使用示例 17-11 中更新后的代码后，消息会每隔 500 毫秒打印一条，而不是在 2 秒后一下子全部涌出。

#### 把所有权移进 async 块

不过，程序仍然永远不会退出，原因在于 `while let` 循环与 `trpl::join` 之间的相互作用：

- 由 `trpl::join` 返回的 future，只有在传给它的 _两个_ future 都完成后才会完成。
- `tx_fut` 这个 future 在发送完 `vals` 中的最后一条消息并完成随后的休眠之后结束。
- `rx_fut` 这个 future 要等到 `while let` 循环结束后才会完成。
- `while let` 循环要等到等待 `rx.recv` 的结果为 `None` 时才结束。
- 只有通道的另一端关闭，等待 `rx.recv` 才会返回 `None`。
- 只有我们调用 `rx.close`，或者发送端 `tx` 被丢弃时，通道才会关闭。
- 我们没有在任何地方调用 `rx.close`，而 `tx` 要等传给 `trpl::block_on` 的最外层 async 块结束后才会被丢弃。
- 这个块无法结束，因为它阻塞在 `trpl::join` 的完成上，于是我们又回到了这个列表的开头。

现在，发送消息的 async 块只是 _借用_ 了 `tx`，因为发送消息并不需要所有权。但如果我们能把 `tx` _移动_ 进那个 async 块，它就会在块结束时被丢弃。第 13 章 [“捕获引用还是移动所有权”][capture-or-move]<!-- ignore --> 一节讲过如何在闭包中使用 `move` 关键字；正如第 16 章 [“在线程中使用 `move` 闭包”][move-threads]<!-- ignore --> 一节所讨论的，使用线程时我们经常需要把数据移动进闭包。async 块的基本机制相同，因此 `move` 关键字用于 async 块的方式与用于闭包的方式一样。

在示例 17-12 中，我们把发送消息所用的块从 `async` 改成 `async move`。

<span class="filename">文件名: src/main.rs</span>

```rust
extern crate trpl; // mdbook 测试需要

use std::time::Duration;

fn main() {
    trpl::block_on(async {
        let (tx, mut rx) = trpl::channel();

        let tx_fut = async move {
            // --省略--
            let vals = vec![
                String::from("hi"),
                String::from("from"),
                String::from("the"),
                String::from("future"),
            ];

            for val in vals {
                tx.send(val).unwrap();
                trpl::sleep(Duration::from_millis(500)).await;
            }
        };

        let rx_fut = async {
            while let Some(value) = rx.recv().await {
                println!("received '{value}'");
            }
        };

        trpl::join(tx_fut, rx_fut).await;
    });
}
```

<span class="caption">示例 17-12：示例 17-11 代码的修订版，完成后能正确关闭</span>

运行 _这个_ 版本的代码时，它会在最后一条消息发送并接收完毕后优雅地关闭。接下来，我们看看要从不止一个 future 发送数据时，需要做哪些改动。

#### 用 `join!` 宏连接多个 future

这条 async 通道也是多生产者通道，因此如果想从多个 future 发送消息，可以在 `tx` 上调用 `clone`，如示例 17-13 所示。

<span class="filename">文件名: src/main.rs</span>

```rust
extern crate trpl; // mdbook 测试需要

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
                trpl::sleep(Duration::from_millis(500)).await;
            }
        };

        let rx_fut = async {
            while let Some(value) = rx.recv().await {
                println!("received '{value}'");
            }
        };

        let tx_fut = async move {
            let vals = vec![
                String::from("more"),
                String::from("messages"),
                String::from("for"),
                String::from("you"),
            ];

            for val in vals {
                tx.send(val).unwrap();
                trpl::sleep(Duration::from_millis(1500)).await;
            }
        };

        trpl::join!(tx1_fut, tx_fut, rx_fut);
    });
}
```

<span class="caption">示例 17-13：在 async 块里使用多个生产者</span>

首先，我们克隆 `tx`，在第一个 async 块外面创建 `tx1`。然后像之前处理 `tx` 那样，把 `tx1` 移动进那个块。之后，我们把原来的 `tx` 移动进一个 _新的_ async 块，以稍慢一些的延迟发送更多消息。我们碰巧把这个新 async 块放在接收消息的 async 块之后，但其实也可以放在它前面。关键在于等待 future 的顺序，而不是创建它们的顺序。

两个发送消息的 async 块都必须是 `async move` 块，这样 `tx` 和 `tx1` 才会在各自块结束时被丢弃。否则，又会回到最初的那个无限循环。

最后，我们把 `trpl::join` 换成 `trpl::join!`，以处理多出来的那个 future：`join!` 宏可以等待任意数量的 future，只要 future 的数量在编译时已知。本章后面会讨论如何等待数量未知的一组 future。

现在，我们看到两个发送 future 发来的全部消息；而且由于两个发送 future 在发送后的延迟略有不同，消息也会按这些不同的间隔被接收：

```text
received 'hi'
received 'more'
received 'from'
received 'the'
received 'messages'
received 'future'
received 'for'
received 'you'
```

我们已经探讨了如何用消息传递在 future 之间发送数据、async 块中的代码如何按顺序执行、如何把所有权移动进 async 块，以及如何连接多个 future。接下来，我们讨论如何以及为什么要告诉运行时它可以切换到另一个任务。

[thread-spawn]: ch16-01-threads.html#creating-a-new-thread-with-spawn
[join-handles]: ch16-01-threads.html#waiting-for-all-threads-to-finish
[message-passing-threads]: ch16-02-message-passing.html
[if-let]: ch06-03-if-let.html
[capture-or-move]: ch13-01-closures.html#capturing-references-or-moving-ownership
[move-threads]: ch16-01-threads.html#using-move-closures-with-threads
