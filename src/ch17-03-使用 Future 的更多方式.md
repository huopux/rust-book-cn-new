<!-- 旧标题，不要移除，否则链接可能失效 -->

<a id="yielding"></a>

### 把控制权交还给运行时

回想一下[“我们的第一个异步程序”][async-program]<!-- ignore -->一节：在每个等待点，如果正在等待的 future 尚未就绪，Rust 会借此机会让运行时暂停当前任务并切换到另一个任务。反过来也成立：Rust _只_ 在等待点暂停 async 块并把控制权交还给运行时。等待点之间的代码都是同步的。

这意味着，如果你在一个 async 块中执行了大量工作，期间却没有等待点，那么这个 future 会阻止其他 future 取得进展。有时你会听到人们说这个 future 把其他 future _饿死_（starve）了。在某些情况下，这可能没什么大不了。然而，如果你正在做某种开销很大的准备或长时间运行的工作，或者有一个会无限期地执行某项任务的 future，就需要考虑何时、在何处把控制权交还给运行时。

我们来模拟一个长时间运行的操作，以说明这种“饿死”问题，然后探讨如何解决它。示例 17-14 引入了一个 `slow` 函数。

<span class="filename">文件名: src/main.rs</span>

```rust
extern crate trpl; // mdbook 测试需要

use std::{thread, time::Duration};

fn main() {
    trpl::block_on(async {
        // 稍后我们会在这里调用 `slow`
    });
}

fn slow(name: &str, ms: u64) {
    thread::sleep(Duration::from_millis(ms));
    println!("'{name}' ran for {ms}ms");
}
```

<span class="caption">示例 17-14：使用 `thread::sleep` 模拟慢操作</span>

这段代码使用 `std::thread::sleep` 而不是 `trpl::sleep`，因此调用 `slow` 会阻塞当前线程若干毫秒。我们可以用 `slow` 代表现实中那些既耗时又阻塞的操作。

在示例 17-15 中，我们用 `slow` 在一对 future 中模拟这类 CPU 密集型工作。

<span class="filename">文件名: src/main.rs</span>

```rust
extern crate trpl; // mdbook 测试需要

use std::{thread, time::Duration};

fn main() {
    trpl::block_on(async {
        let a = async {
            println!("'a' started.");
            slow("a", 30);
            slow("a", 10);
            slow("a", 20);
            trpl::sleep(Duration::from_millis(50)).await;
            println!("'a' finished.");
        };

        let b = async {
            println!("'b' started.");
            slow("b", 75);
            slow("b", 10);
            slow("b", 15);
            slow("b", 350);
            trpl::sleep(Duration::from_millis(50)).await;
            println!("'b' finished.");
        };

        trpl::select(a, b).await;
    });
}

fn slow(name: &str, ms: u64) {
    thread::sleep(Duration::from_millis(ms));
    println!("'{name}' ran for {ms}ms");
}
```

<span class="caption">示例 17-15：调用 `slow` 函数模拟慢操作</span>

每个 future 都是在执行完许多缓慢操作 _之后_，才把控制权交还给运行时。运行这段代码，你会看到这样的输出：

```text
'a' started.
'a' ran for 30ms
'a' ran for 10ms
'a' ran for 20ms
'b' started.
'b' ran for 75ms
'b' ran for 10ms
'b' ran for 15ms
'b' ran for 350ms
'a' finished.
```

与示例 17-5 中用 `trpl::select` 让两个抓取 URL 的 future 竞速一样，`a` 一完成，`select` 仍会立即结束。然而，两个 future 对 `slow` 的调用之间并没有交错。`a` future 会完成自己的全部工作，直到等待 `trpl::sleep` 调用；接着 `b` future 也会完成自己的全部工作，直到等待它自己的 `trpl::sleep` 调用；最后 `a` future 完成。要让两个 future 在各自的慢任务之间都能取得进展，就需要等待点，以便把控制权交还给运行时。这意味着我们需要某种可以等待的东西！

其实在示例 17-15 中已经能看到这种交接：如果去掉 `a` future 末尾的 `trpl::sleep`，它就会直接完成，`b` future 根本不会运行。下面我们先试着用 `trpl::sleep` 函数，让各个操作轮流让出取得进展的机会，如示例 17-16 所示。

<span class="filename">文件名: src/main.rs</span>

```rust
extern crate trpl; // mdbook 测试需要

use std::{thread, time::Duration};

fn main() {
    trpl::block_on(async {
        let one_ms = Duration::from_millis(1);

        let a = async {
            println!("'a' started.");
            slow("a", 30);
            trpl::sleep(one_ms).await;
            slow("a", 10);
            trpl::sleep(one_ms).await;
            slow("a", 20);
            trpl::sleep(one_ms).await;
            println!("'a' finished.");
        };

        let b = async {
            println!("'b' started.");
            slow("b", 75);
            trpl::sleep(one_ms).await;
            slow("b", 10);
            trpl::sleep(one_ms).await;
            slow("b", 15);
            trpl::sleep(one_ms).await;
            slow("b", 350);
            trpl::sleep(one_ms).await;
            println!("'b' finished.");
        };

        trpl::select(a, b).await;
    });
}

fn slow(name: &str, ms: u64) {
    thread::sleep(Duration::from_millis(ms));
    println!("'{name}' ran for {ms}ms");
}
```

<span class="caption">示例 17-16：使用 `trpl::sleep` 让各个操作轮流让出取得进展的机会</span>

在每次调用 `slow` 之间，我们都添加了带等待点的 `trpl::sleep` 调用。现在，两个 future 的工作交错执行了：

```text
'a' started.
'a' ran for 30ms
'b' started.
'b' ran for 75ms
'a' ran for 10ms
'b' ran for 10ms
'a' ran for 20ms
'b' ran for 15ms
'a' finished.
```

`a` future 仍然会先运行一小段时间，再把控制权交给 `b`，因为它在调用 `trpl::sleep` 之前先调用了 `slow`。但在此之后，只要其中一个 future 到达等待点，二者就会轮流切换。这里我们在每次调用 `slow` 之后都进行了切换，不过也可以按照自己认为最合理的方式拆分工作。

不过，我们在这里并不真的想 _休眠_：我们只想尽快取得进展。我们只是需要把控制权交还给运行时。可以直接使用 `trpl::yield_now` 函数做到这一点。在示例 17-17 中，我们把所有那些 `trpl::sleep` 调用都换成了 `trpl::yield_now`。

<span class="filename">文件名: src/main.rs</span>

```rust
extern crate trpl; // mdbook 测试需要

use std::{thread, time::Duration};

fn main() {
    trpl::block_on(async {
        let a = async {
            println!("'a' started.");
            slow("a", 30);
            trpl::yield_now().await;
            slow("a", 10);
            trpl::yield_now().await;
            slow("a", 20);
            trpl::yield_now().await;
            println!("'a' finished.");
        };

        let b = async {
            println!("'b' started.");
            slow("b", 75);
            trpl::yield_now().await;
            slow("b", 10);
            trpl::yield_now().await;
            slow("b", 15);
            trpl::yield_now().await;
            slow("b", 350);
            trpl::yield_now().await;
            println!("'b' finished.");
        };

        trpl::select(a, b).await;
    });
}

fn slow(name: &str, ms: u64) {
    thread::sleep(Duration::from_millis(ms));
    println!("'{name}' ran for {ms}ms");
}
```

<span class="caption">示例 17-17：使用 `yield_now` 让各个操作轮流让出取得进展的机会</span>

这段代码既更清楚地表达了真实意图，也可能比使用 `sleep` 快得多——因为像 `sleep` 使用的这类定时器，通常对时间粒度有上限。例如，我们这里使用的这版 `sleep`，即使传入 `Duration` 为一纳秒，也至少会休眠一毫秒。再次强调，现代计算机很 _快_：一毫秒内能完成很多事情！

这意味着，即使是计算密集型任务，async 也可能有用，具体取决于程序还在做什么，因为它提供了一种有用的工具，用来组织程序不同部分之间的关系（代价则是异步状态机的开销）。这是 _协作式多任务_（cooperative multitasking）的一种形式：每个 future 都有权决定何时通过等待点交出控制权。因此，每个 future 也有责任避免阻塞太久。在一些基于 Rust 的嵌入式操作系统中，这是 _唯一_ 的多任务形式！

当然，在现实代码中，你不会每写一行都在函数调用之间插入等待点。以这种方式让出控制权虽然相对便宜，但并非没有代价。在很多情况下，硬要把一个计算密集型任务拆开，反而会让它慢不少，所以有时候让某个操作短暂阻塞，对 _整体_ 性能更有利。始终要实际测量，看看代码真正的性能瓶颈在哪里。不过，如果你 _确实_ 看到大量原本应该并发进行的工作却变成了串行，那么这个底层机制就值得记在心里了！

### 自己构建异步抽象

我们也可以把 future 组合起来，创造新的模式。例如，可以用已经掌握的异步构建块构建一个 `timeout` 函数。完成之后，这个结果本身又是另一个构建块，可以用来创造更多异步抽象。

示例 17-18 展示了我们希望这个 `timeout` 如何配合一个慢 future 工作。

<span class="filename">文件名: src/main.rs</span>

```rust,ignore,does_not_compile
extern crate trpl; // mdbook 测试需要

use std::time::Duration;

fn main() {
    trpl::block_on(async {
        let slow = async {
            trpl::sleep(Duration::from_secs(5)).await;
            "Finally finished"
        };

        match timeout(slow, Duration::from_secs(2)).await {
            Ok(message) => println!("Succeeded with '{message}'"),
            Err(duration) => {
                println!("Failed after {} seconds", duration.as_secs())
            }
        }
    });
}
```

<span class="caption">示例 17-18：使用我们设想中的 `timeout` 为慢操作设置时限</span>

我们来实现它！先考虑 `timeout` 的 API：

- 它本身必须是一个 async 函数，这样我们才能等待它。
- 它的第一个参数应该是要运行的 future。可以把它写成泛型，以适用于任何 future。
- 第二个参数是最长等待时间。如果使用 `Duration`，可以很方便地传给 `trpl::sleep`。
- 它应该返回 `Result`。如果 future 成功完成，`Result` 就是 `Ok`，其中包含 future 产出的值。如果先超时，`Result` 就是 `Err`，其中包含超时等待的时长。

示例 17-19 展示了这个声明。

<span class="filename">文件名: src/main.rs</span>

```rust,ignore,does_not_compile
extern crate trpl; // mdbook 测试需要

use std::time::Duration;

fn main() {
    trpl::block_on(async {
        let slow = async {
            trpl::sleep(Duration::from_secs(5)).await;
            "Finally finished"
        };

        match timeout(slow, Duration::from_secs(2)).await {
            Ok(message) => println!("Succeeded with '{message}'"),
            Err(duration) => {
                println!("Failed after {} seconds", duration.as_secs())
            }
        }
    });
}

async fn timeout<F: Future>(
    future_to_try: F,
    max_time: Duration,
) -> Result<F::Output, Duration> {
    // 实现代码会放在这里！
}
```

<span class="caption">示例 17-19：定义 `timeout` 的签名</span>

这样就满足了类型方面的目标。现在考虑需要实现的 _行为_：我们希望让传入的 future 与时长竞速。可以用 `trpl::sleep` 根据该时长创建一个定时器 future，再用 `trpl::select` 让这个定时器与调用方传入的 future 一起运行。

在示例 17-20 中，我们通过对等待 `trpl::select` 的结果进行匹配，来实现 `timeout`。

<span class="filename">文件名: src/main.rs</span>

```rust
extern crate trpl; // mdbook 测试需要

use std::time::Duration;

use trpl::Either;

// --省略--

fn main() {
    trpl::block_on(async {
        let slow = async {
            trpl::sleep(Duration::from_secs(5)).await;
            "Finally finished"
        };

        match timeout(slow, Duration::from_secs(2)).await {
            Ok(message) => println!("Succeeded with '{message}'"),
            Err(duration) => {
                println!("Failed after {} seconds", duration.as_secs())
            }
        }
    });
}

async fn timeout<F: Future>(
    future_to_try: F,
    max_time: Duration,
) -> Result<F::Output, Duration> {
    match trpl::select(future_to_try, trpl::sleep(max_time)).await {
        Either::Left(output) => Ok(output),
        Either::Right(_) => Err(max_time),
    }
}
```

<span class="caption">示例 17-20：用 `select` 和 `sleep` 定义 `timeout`</span>

`trpl::select` 的实现并不公平：它总是按参数传入的顺序进行轮询（其他 `select` 实现会随机选择先轮询哪个参数）。因此，我们把 `future_to_try` 作为第一个参数传给 `select`，这样即使 `max_time` 很短，它也有机会完成。如果 `future_to_try` 先完成，`select` 会返回 `Left`，其中包含 `future_to_try` 的输出。如果定时器先完成，`select` 会返回 `Right`，其中包含定时器的输出 `()`。

如果 `future_to_try` 成功完成，我们得到 `Left(output)`，就返回 `Ok(output)`。如果睡眠定时器先到期，我们得到 `Right(())`，就用 `_` 忽略那个 `()`，并改为返回 `Err(max_time)`。

这样，我们就用另外两个异步辅助工具构建出了一个可用的 `timeout`。如果运行代码，它会在超时后打印失败的情形：

```text
Failed after 2 seconds
```

由于 future 可以与其他 future 组合，你可以用更小的异步构建块构建出非常强大的工具。例如，可以用同样的思路把超时与重试结合起来，再用到网络调用之类的操作上（如示例 17-5 中的操作）。

在实践中，你通常直接使用 `async` 和 `await`，其次才会使用 `select` 这样的函数和 `join!` 这样的宏，来控制最外层 future 如何执行。

到这里，我们已经看到了几种同时处理多个 future 的方法。接下来，我们看看如何用 _流_（stream）按时间顺序处理一连串 future。

[async-program]: ch17-01-futures-and-syntax.html#our-first-async-program
