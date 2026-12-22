<!-- 旧标题，不要移除，否则链接可能失效 -->

<a id="turning-our-single-threaded-server-into-a-multithreaded-server"></a>
<a id="from-single-threaded-to-multithreaded-server"></a>

## 从单线程服务器到多线程服务器

目前服务器会依次处理每一个请求，意味着它在完成第一个连接的处理之前不会处理第二个连接。如果服务器正接收越来越多的请求，这类串行操作会使性能越来越差。如果一个请求花费很长时间来处理，随后而来的请求则不得不等待这个长请求结束，即便这些新请求可以很快就处理完。我们需要修复这种情况，不过首先让我们实际看看这个问题。

<!-- 旧标题，不要移除，否则链接可能失效 -->

<a id="simulating-a-slow-request-in-the-current-server-implementation"></a>

### 模拟慢请求

让我们看看一个处理缓慢的请求会如何影响对当前服务器实现发出的其他请求。示例 21-10 实现了对 */sleep* 请求的处理，用一个模拟的慢响应让服务器在回应之前休眠五秒。

<span class="filename">文件名: src/main.rs</span>

```rust
use std::{
    fs,
    io::{BufReader, prelude::*},
    net::{TcpListener, TcpStream},
    thread,
    time::Duration,
};
// --snip--

fn main() {
    let listener = TcpListener::bind("127.0.0.1:7878").unwrap();

    for stream in listener.incoming() {
        let stream = stream.unwrap();

        handle_connection(stream);
    }
}

fn handle_connection(mut stream: TcpStream) {
    // --snip--

    let buf_reader = BufReader::new(&stream);
    let request_line = buf_reader.lines().next().unwrap().unwrap();

    let (status_line, filename) = match &request_line[..] {
        "GET / HTTP/1.1" => ("HTTP/1.1 200 OK", "hello.html"),
        "GET /sleep HTTP/1.1" => {
            thread::sleep(Duration::from_secs(5));
            ("HTTP/1.1 200 OK", "hello.html")
        }
        _ => ("HTTP/1.1 404 NOT FOUND", "404.html"),
    };

    // --snip--

    let contents = fs::read_to_string(filename).unwrap();
    let length = contents.len();

    let response =
        format!("{status_line}\r\nContent-Length: {length}\r\n\r\n{contents}");

    stream.write_all(response.as_bytes()).unwrap();
}
```

<span class="caption">示例 21-10：通过休眠五秒来模拟慢请求</span>

既然现在有三种情况，我们就从 `if` 改用了 `match`。我们需要显式地对 `request_line` 的一个切片做匹配，才能和字符串字面量进行模式匹配；`match` 不会像相等性比较方法那样自动进行引用和解引用。

第一个分支和示例 21-9 中的 `if` 块相同。第二个分支匹配对 */sleep* 的请求。收到这个请求时，服务器会先休眠五秒，再渲染成功的 HTML 页面。第三个分支和示例 21-9 中的 `else` 块相同。

你可以看出我们的服务器有多原始：真正的库识别多种请求的方式要简洁得多！

用 `cargo run` 启动服务器。然后打开两个浏览器窗口：一个访问 *http://127.0.0.1:7878*，另一个访问 *http://127.0.0.1:7878/sleep*。如果像之前一样多访问几次 */*，你会看到它响应得很快。可是如果你先访问 */sleep*，再加载 */*，就会看到 */* 要一直等到 `sleep` 睡满五秒才会加载出来。

有不少办法可以避免请求排在一个慢请求后面，包括像第 17 章那样使用 async；我们这次要实现的则是线程池。

### 使用线程池提高吞吐量

*线程池*（thread pool）是一组已经生成的线程，它们随时待命，准备处理任务。当程序收到一个新任务，就会把池中的一个线程分配给这个任务，由该线程处理它。在第一个线程处理任务的同时，池中其余的线程可以接手其间到来的其他任务。第一个线程处理完自己的任务后，会回到空闲线程的池子里，准备处理新任务。线程池让你可以并发处理连接，从而提高服务器的吞吐量。

我们会把池中的线程数限制在较小的数量，以保护自己免受 DoS 攻击；如果程序每收到一个请求就新建一个线程，那么有人向我们的服务器发起一千万次请求，就能耗尽服务器的全部资源，把请求处理拖到停摆。

所以，我们不会无限制地生成线程，而是让线程池里固定数量的线程等待任务。到来的请求会被送进线程池处理。线程池会维护一个存放到来请求的队列。池中的每个线程从队列里取出一个请求，处理它，然后再向队列要下一个请求。借助这种设计，我们最多可以并发处理 *`N`* 个请求，其中 *`N`* 是线程数。如果每个线程都在响应耗时的请求，后面的请求仍然可能在队列里积压，不过和之前相比，在到达那个地步之前，我们能应付的耗时请求更多了。

这个办法只是提高 Web 服务器吞吐量的众多方法之一。你还可以探索 fork/join 模型、单线程异步 I/O 模型和多线程异步 I/O 模型。如果你对这个话题感兴趣，可以多读读其他解决方案，再试着把它们实现出来；用 Rust 这样的底层语言，这些方案都是可能的。

在开始实现线程池之前，先聊聊使用线程池的代码应该是什么样子。设计代码的时候，先写客户端接口有助于引导你的设计。先按照你希望调用的方式把 API 的结构定下来，然后在这个结构里实现功能，而不是先实现功能、再回头设计公有 API。

和我们在第 12 章的项目里使用测试驱动开发类似，这里我们要使用编译器驱动开发（compiler-driven development）。先写出调用我们想要的函数的代码，然后看编译器给出什么错误，据此决定下一步改什么才能让代码工作。不过在动手之前，我们先来探索一种不会采用的起始做法。

<!-- 旧标题，不要移除，否则链接可能失效 -->

<a id="code-structure-if-we-could-spawn-a-thread-for-each-request"></a>

#### 为每个请求生成一个线程

首先，来看看如果为每一个连接都新建一个线程，代码会是什么样子。前面说过，由于可能会无限制地生成线程，这不是我们的最终方案，但它是一个起点，可以先让我们得到一个能工作的多线程服务器。之后我们再把线程池作为改进加进去，对比这两种方案也会更容易。

示例 21-11 展示了对 `main` 的修改：在 `for` 循环中为每个流生成一个新线程来处理。

<span class="filename">文件名: src/main.rs</span>

```rust
use std::{
    fs,
    io::{BufReader, prelude::*},
    net::{TcpListener, TcpStream},
    thread,
    time::Duration,
};

fn main() {
    let listener = TcpListener::bind("127.0.0.1:7878").unwrap();

    for stream in listener.incoming() {
        let stream = stream.unwrap();

        thread::spawn(|| {
            handle_connection(stream);
        });
    }
}

fn handle_connection(mut stream: TcpStream) {
    let buf_reader = BufReader::new(&stream);
    let request_line = buf_reader.lines().next().unwrap().unwrap();

    let (status_line, filename) = match &request_line[..] {
        "GET / HTTP/1.1" => ("HTTP/1.1 200 OK", "hello.html"),
        "GET /sleep HTTP/1.1" => {
            thread::sleep(Duration::from_secs(5));
            ("HTTP/1.1 200 OK", "hello.html")
        }
        _ => ("HTTP/1.1 404 NOT FOUND", "404.html"),
    };

    let contents = fs::read_to_string(filename).unwrap();
    let length = contents.len();

    let response =
        format!("{status_line}\r\nContent-Length: {length}\r\n\r\n{contents}");

    stream.write_all(response.as_bytes()).unwrap();
}
```

<span class="caption">示例 21-11：为每个流生成一个新线程</span>

正如你在第 16 章学到的，`thread::spawn` 会创建一个新线程，然后在新线程中运行闭包里的代码。如果你运行这段代码，在浏览器中加载 */sleep*，再打开两个浏览器标签页加载 */*，确实会看到发往 */* 的请求不必等 */sleep* 结束。不过，正如我们提到的，这最终会让系统不堪重负，因为你在毫无限制地创建新线程。

你可能还记得第 17 章讲过，这正是 async 和 await 大显身手的那类场景！搭建线程池的时候请记着这一点，想一想同样的场景换成 async 会有什么不同、又有什么相同。

<!-- 旧标题，不要移除，否则链接可能失效 -->

<a id="creating-a-similar-interface-for-a-finite-number-of-threads"></a>

#### 创建有限数量的线程

我们希望线程池用起来差不多、让人熟悉，这样从线程切换到线程池时，使用我们 API 的代码不用大改。示例 21-12 展示了我们想用来代替 `thread::spawn` 的 `ThreadPool` 结构体的假想接口。

<span class="filename">文件名: src/main.rs</span>

```rust
use std::{
    fs,
    io::{BufReader, prelude::*},
    net::{TcpListener, TcpStream},
    thread,
    time::Duration,
};

fn main() {
    let listener = TcpListener::bind("127.0.0.1:7878").unwrap();
    let pool = ThreadPool::new(4);

    for stream in listener.incoming() {
        let stream = stream.unwrap();

        pool.execute(|| {
            handle_connection(stream);
        });
    }
}

fn handle_connection(mut stream: TcpStream) {
    let buf_reader = BufReader::new(&stream);
    let request_line = buf_reader.lines().next().unwrap().unwrap();

    let (status_line, filename) = match &request_line[..] {
        "GET / HTTP/1.1" => ("HTTP/1.1 200 OK", "hello.html"),
        "GET /sleep HTTP/1.1" => {
            thread::sleep(Duration::from_secs(5));
            ("HTTP/1.1 200 OK", "hello.html")
        }
        _ => ("HTTP/1.1 404 NOT FOUND", "404.html"),
    };

    let contents = fs::read_to_string(filename).unwrap();
    let length = contents.len();

    let response =
        format!("{status_line}\r\nContent-Length: {length}\r\n\r\n{contents}");

    stream.write_all(response.as_bytes()).unwrap();
}
```

<span class="caption">示例 21-12：我们理想的 `ThreadPool` 接口</span>

我们用 `ThreadPool::new` 创建一个线程数可配置的线程池，这里是四个线程。然后在 `for` 循环里，`pool.execute` 的接口和 `thread::spawn` 类似，接收一个闭包，由线程池为每个流运行它。我们需要实现 `pool.execute`，让它接收闭包并交给池中的一个线程去运行。这段代码现在还不能编译，不过我们会试一试，让编译器来指导我们怎么改。

<!-- 旧标题，不要移除，否则链接可能失效 -->

<a id="building-the-threadpool-struct-using-compiler-driven-development"></a>

#### 用编译器驱动开发构建 `ThreadPool`

按示例 21-12 修改 *src/main.rs*，然后让 `cargo check` 给出的编译器错误来驱动我们的开发。下面是我们得到的第一个错误：

```console
$ cargo check
    Checking hello v0.1.0 (file:///projects/hello)
error[E0433]: cannot find type `ThreadPool` in this scope
  --> src/main.rs:11:16
   |
11 |     let pool = ThreadPool::new(4);
   |                ^^^^^^^^^^ use of undeclared type `ThreadPool`

For more information about this error, try `rustc --explain E0433`.
error: could not compile `hello` (bin "hello") due to 1 previous error
```

很好！这个错误告诉我们，需要一个 `ThreadPool` 类型或模块，那我们现在就来建一个。我们的 `ThreadPool` 实现会和 Web 服务器具体做的工作无关。所以，我们把 `hello` crate 从二进制 crate 改成库 crate，用它来存放 `ThreadPool` 的实现。改成库 crate 之后，我们也可以把这个独立的线程池库用在做任何需要线程池的事情上，而不只是处理 Web 请求。

创建 *src/lib.rs* 文件，内容如下，这是目前我们能给出的最简单的 `ThreadPool` 结构体定义：

<span class="filename">文件名: src/lib.rs</span>

```rust
pub struct ThreadPool;
```

然后编辑 *main.rs*，在 *src/main.rs* 开头加入如下代码，把库 crate 中的 `ThreadPool` 引入作用域：

<span class="filename">文件名: src/main.rs</span>

```rust
use hello::ThreadPool;
use std::{
    fs,
    io::{BufReader, prelude::*},
    net::{TcpListener, TcpStream},
    thread,
    time::Duration,
};

fn main() {
    let listener = TcpListener::bind("127.0.0.1:7878").unwrap();
    let pool = ThreadPool::new(4);

    for stream in listener.incoming() {
        let stream = stream.unwrap();

        pool.execute(|| {
            handle_connection(stream);
        });
    }
}

fn handle_connection(mut stream: TcpStream) {
    let buf_reader = BufReader::new(&stream);
    let request_line = buf_reader.lines().next().unwrap().unwrap();

    let (status_line, filename) = match &request_line[..] {
        "GET / HTTP/1.1" => ("HTTP/1.1 200 OK", "hello.html"),
        "GET /sleep HTTP/1.1" => {
            thread::sleep(Duration::from_secs(5));
            ("HTTP/1.1 200 OK", "hello.html")
        }
        _ => ("HTTP/1.1 404 NOT FOUND", "404.html"),
    };

    let contents = fs::read_to_string(filename).unwrap();
    let length = contents.len();

    let response =
        format!("{status_line}\r\nContent-Length: {length}\r\n\r\n{contents}");

    stream.write_all(response.as_bytes()).unwrap();
}
```

这段代码仍然不能工作，不过我们再检查一次，看看下一个需要解决的错误：

```console
$ cargo check
    Checking hello v0.1.0 (file:///projects/hello)
error[E0599]: no associated function or constant named `new` found for struct `ThreadPool` in the current scope
  --> src/main.rs:12:28
   |
12 |     let pool = ThreadPool::new(4);
   |                            ^^^ associated function or constant not found in `ThreadPool`

For more information about this error, try `rustc --explain E0599`.
error: could not compile `hello` (bin "hello") due to 1 previous error
```

这个错误说明，接下来我们需要为 `ThreadPool` 创建一个名为 `new` 的关联函数。我们还知道，`new` 需要有一个可以接受 `4` 作为实参的参数，并返回一个 `ThreadPool` 实例。先来实现一个具备这些特征的最简单的 `new` 函数：

<span class="filename">文件名: src/lib.rs</span>

```rust
pub struct ThreadPool;

impl ThreadPool {
    pub fn new(size: usize) -> ThreadPool {
        ThreadPool
    }
}
```

我们选择 `usize` 作为 `size` 参数的类型，因为负数个线程没有任何意义。我们还知道，这个 `4` 会用作存放线程的集合中元素的数量，而 `usize` 正是为此准备的，正如第 3 章[“整数类型”][integer-types]<!-- ignore -->一节中讨论的那样。

再检查一次代码：

```console
$ cargo check
    Checking hello v0.1.0 (file:///projects/hello)
error[E0599]: no method named `execute` found for struct `ThreadPool` in the current scope
  --> src/main.rs:17:14
   |
17 |         pool.execute(|| {
   |         -----^^^^^^^ method not found in `ThreadPool`

For more information about this error, try `rustc --explain E0599`.
error: could not compile `hello` (bin "hello") due to 1 previous error
```

现在报错是因为 `ThreadPool` 上还没有 `execute` 方法。回想一下[“创建有限数量的线程”](#creating-a-finite-number-of-threads)<!-- ignore -->一节，我们决定让线程池拥有和 `thread::spawn` 类似的接口。另外，我们要实现 `execute` 函数，让它接收传入的闭包并交给池中的空闲线程去运行。

我们会在 `ThreadPool` 上定义 `execute` 方法，让它接收一个闭包作为参数。回忆第 13 章的[“将捕获的值移出闭包”][moving-out-of-closures]<!-- ignore -->，闭包作为参数时可以使用三个不同的 trait：`Fn`、`FnMut` 和 `FnOnce`。我们需要决定这里该用哪一种闭包。我们最终要做的事情和标准库的 `thread::spawn` 实现类似，所以可以看看 `thread::spawn` 的签名对参数有什么约束。文档里是这样写的：

```rust
pub fn spawn<F, T>(f: F) -> JoinHandle<T>
    where
        F: FnOnce() -> T,
        F: Send + 'static,
        T: Send + 'static,
```

`F` 类型参数是我们这里关心的；`T` 类型参数和返回值有关，我们不关心它。可以看到，`spawn` 用 `FnOnce` 作为 `F` 的 trait bound。这大概率也是我们想要的，因为最终我们会把 `execute` 收到的参数传给 `spawn`。我们还可以进一步确信 `FnOnce` 就是我们要的 trait，因为执行某个请求的线程只会执行那个请求的闭包一次，这正好对应 `FnOnce` 里的 `Once`。

`F` 类型参数还有 trait bound `Send` 和生命周期 bound `'static`，它们在我们的场景里也很有用：我们需要 `Send` 把闭包从一个线程转移到另一个线程；需要 `'static` 则是因为我们不知道线程要执行多久。让我们在 `ThreadPool` 上定义一个 `execute` 方法，它接收带有这些 bound 的泛型参数 `F`：

<span class="filename">文件名: src/lib.rs</span>

```rust
pub struct ThreadPool;

impl ThreadPool {
    // --snip--
    pub fn new(size: usize) -> ThreadPool {
        ThreadPool
    }

    pub fn execute<F>(&self, f: F)
    where
        F: FnOnce() + Send + 'static,
    {
    }
}
```

`FnOnce` 后面的 `()` 仍然要写，因为这个 `FnOnce` 表示的是一个不接收参数、返回单元类型 `()` 的闭包。和函数定义一样，签名里可以省略返回类型，但即使没有参数，括号还是得有。

再强调一次，这是 `execute` 方法最简单的实现：它什么都不做，我们只是想让代码先编译通过。再检查一次：

```console
$ cargo check
    Checking hello v0.1.0 (file:///projects/hello)
    Finished `dev` profile [unoptimized + debuginfo] target(s) in 0.24s
```

编译通过了！不过注意，如果你试着 `cargo run` 并在浏览器里发起请求，就会看到本章开头见过的那些浏览器错误。我们的库其实还没有调用传给 `execute` 的闭包！

> 注意：你可能听过一句关于 Haskell 和 Rust 这类编译器严格的语言的说法：“只要代码能编译，它就能工作。”但这句话并不普遍成立。我们的项目能编译，可它什么都没做！如果我们在构建一个真实、完整的项目，这时候就该开始写单元测试，检查代码不仅能编译，*而且* 行为也符合预期。

想一想：如果我们要执行的是一个 future 而不是闭包，这里会有什么不同？

#### 在 `new` 中验证线程数量

我们还没有对 `new` 和 `execute` 的参数做任何处理。现在来实现这两个函数，让它们按我们想要的方式工作。先从 `new` 说起。之前我们为 `size` 参数选了无符号类型，因为线程数为负的线程池没有意义。可是，线程数为零的线程池同样没有意义，而零却是一个完全合法的 `usize` 值。我们要加一段代码，在返回 `ThreadPool` 实例之前检查 `size` 是否大于零；如果收到零，就用 `assert!` 宏让程序 panic，如示例 21-13 所示。

<span class="filename">文件名: src/lib.rs</span>

```rust
pub struct ThreadPool;

impl ThreadPool {
    /// Create a new ThreadPool.
    ///
    /// The size is the number of threads in the pool.
    ///
    /// # Panics
    ///
    /// The `new` function will panic if the size is zero.
    pub fn new(size: usize) -> ThreadPool {
        assert!(size > 0);

        ThreadPool
    }

    // --snip--
    pub fn execute<F>(&self, f: F)
    where
        F: FnOnce() + Send + 'static,
    {
    }
}
```

<span class="caption">示例 21-13：实现 `ThreadPool::new`，在 `size` 为零时 panic</span>

我们还用文档注释给 `ThreadPool` 补了一些文档。注意我们遵循了良好的文档习惯，专门加了一节指出函数可能 panic 的情况，就像第 14 章讨论过的那样。试试运行 `cargo doc --open`，点开 `ThreadPool` 结构体，看看为 `new` 生成的文档长什么样！

除了像这里这样加 `assert!` 宏，我们也可以把 `new` 改成 `build` 并返回 `Result`，就像 I/O 项目里示例 12-9 的 `Config::build` 那样。但在这个例子里，我们决定把“创建一个没有任何线程的线程池”当作不可恢复的错误。如果你有兴趣挑战一下，可以试着写出下面签名的 `build` 函数，和 `new` 比较比较：

```rust
pub fn build(size: usize) -> Result<ThreadPool, PoolCreationError> {
```

#### 创建用来存放线程的空间

现在我们已经能确认存进池子里的线程数合法了，可以创建这些线程，并在返回之前把它们存进 `ThreadPool` 结构体里。可是，怎么“存”一个线程呢？再看看 `thread::spawn` 的签名：

```rust
pub fn spawn<F, T>(f: F) -> JoinHandle<T>
    where
        F: FnOnce() -> T,
        F: Send + 'static,
        T: Send + 'static,
```

`spawn` 返回一个 `JoinHandle<T>`，其中 `T` 是闭包返回的类型。我们也来试试用 `JoinHandle`，看看会怎样。在我们的场景里，传给线程池的闭包只负责处理连接，不返回任何东西，所以 `T` 会是单元类型 `()`。

示例 21-14 中的代码能够编译，但它还没有创建任何线程。我们改了 `ThreadPool` 的定义，让它持有一个存放 `thread::JoinHandle<()>` 实例的 vector；以容量 `size` 初始化这个 vector；设置了一个 `for` 循环，之后会在里面写创建线程的代码；最后返回一个包含这些线程的 `ThreadPool` 实例。

<span class="filename">文件名: src/lib.rs</span>

```rust
use std::thread;

pub struct ThreadPool {
    threads: Vec<thread::JoinHandle<()>>,
}

impl ThreadPool {
    // --snip--
    /// Create a new ThreadPool.
    ///
    /// The size is the number of threads in the pool.
    ///
    /// # Panics
    ///
    /// The `new` function will panic if the size is zero.
    pub fn new(size: usize) -> ThreadPool {
        assert!(size > 0);

        let mut threads = Vec::with_capacity(size);

        for _ in 0..size {
            // 创建一些线程并把它们存进 vector
        }

        ThreadPool { threads }
    }
    // --snip--

    pub fn execute<F>(&self, f: F)
    where
        F: FnOnce() + Send + 'static,
    {
    }
}
```

<span class="caption">示例 21-14：为 `ThreadPool` 创建一个用来存放线程的 vector</span>

我们把 `std::thread` 引进了库 crate 的作用域，因为 `ThreadPool` 中 vector 元素的类型要用到 `thread::JoinHandle`。

收到合法的数量后，`ThreadPool` 会新建一个容量为 `size` 的 vector。`with_capacity` 和 `Vec::new` 做的事一样，但有一个重要区别：它会预先在 vector 里分配空间。既然我们知道要往 vector 里放 `size` 个元素，提前分配就比使用 `Vec::new` 稍微高效一点——后者会在插入元素的过程中不断调整自身大小。

再运行一次 `cargo check`，应该就能通过了。

<!-- 旧标题，不要移除，否则链接可能失效 -->
<a id="a-worker-struct-responsible-for-sending-code-from-the-threadpool-to-a-thread"></a>

#### 把代码从 `ThreadPool` 发送给线程

我们在示例 21-14 的 `for` 循环里留了一条关于创建线程的注释。这里来看看线程到底怎么创建。标准库用 `thread::spawn` 来创建线程，它要求拿到线程一创建就应该运行的代码。可我们的情况是，先创建线程，让它们 *等待* 之后才发送来的代码。标准库的线程实现里没有现成的办法，只能我们自己手动实现。

我们会在线程池和线程之间引入一个新的数据结构来管理这种行为。这个数据结构叫 *Worker*，这是线程池实现里常见的叫法。`Worker` 会取走需要运行的代码，并在自己的线程里执行它。

想想餐馆厨房里的伙计：他们等着顾客下单，订单来了，就负责接单并把菜做出来。

我们不在线程池里存 `JoinHandle<()>` 实例的 vector，而是存 `Worker` 结构体的实例。每个 `Worker` 存一个 `JoinHandle<()>` 实例。然后，我们在 `Worker` 上实现一个方法，它接收要运行的闭包，把它发给已经在运行的线程去执行。我们还会给每个 `Worker` 一个 `id`，这样在打日志或调试时，就能区分池中不同的 `Worker` 实例了。

下面是以这种方式搭好 `Worker` 之后，创建 `ThreadPool` 时会走的新流程。把闭包发送给线程的代码，我们稍后再实现：

1. 定义一个 `Worker` 结构体，持有一个 `id` 和一个 `JoinHandle<()>`。
2. 把 `ThreadPool` 改成持有一个 `Worker` 实例的 vector。
3. 定义一个 `Worker::new` 函数，接收一个 `id` 编号，返回一个 `Worker` 实例，里面存着这个 `id` 和一个用空闭包生成的线程。
4. 在 `ThreadPool::new` 中，用 `for` 循环的计数器生成 `id`，用这个 `id` 创建一个新的 `Worker`，再把它存进 vector。

如果你想挑战一下，可以先自己实现这些改动，再看示例 21-15 的代码。

准备好了吗？示例 21-15 给出了一种完成上述修改的写法。

<span class="filename">文件名: src/lib.rs</span>

```rust
use std::thread;

pub struct ThreadPool {
    workers: Vec<Worker>,
}

impl ThreadPool {
    // --snip--
    /// Create a new ThreadPool.
    ///
    /// The size is the number of threads in the pool.
    ///
    /// # Panics
    ///
    /// The `new` function will panic if the size is zero.
    pub fn new(size: usize) -> ThreadPool {
        assert!(size > 0);

        let mut workers = Vec::with_capacity(size);

        for id in 0..size {
            workers.push(Worker::new(id));
        }

        ThreadPool { workers }
    }
    // --snip--

    pub fn execute<F>(&self, f: F)
    where
        F: FnOnce() + Send + 'static,
    {
    }
}

struct Worker {
    id: usize,
    thread: thread::JoinHandle<()>,
}

impl Worker {
    fn new(id: usize) -> Worker {
        let thread = thread::spawn(|| {});

        Worker { id, thread }
    }
}
```

<span class="caption">示例 21-15：修改 `ThreadPool`，让它存放 `Worker` 实例，而不是直接存放线程</span>

我们把 `ThreadPool` 上字段的名字从 `threads` 改成了 `workers`，因为现在它存的是 `Worker` 实例，不再是 `JoinHandle<()>` 实例。我们用 `for` 循环里的计数器作为 `Worker::new` 的参数，并把每个新建的 `Worker` 存进名为 `workers` 的 vector。

外部代码（比如 *src/main.rs* 里的服务器）不需要知道 `ThreadPool` 内部用 `Worker` 结构体的实现细节，所以 `Worker` 结构体和它的 `new` 函数都是私有的。`Worker::new` 函数使用传给它的 `id`，并存下一个 `JoinHandle<()>` 实例，这个实例是用空闭包生成新线程时创建的。

> 注意：如果操作系统因为系统资源不足而无法创建线程，`thread::spawn` 会 panic。这会让整个服务器跟着 panic，即使前面已经有些线程创建成功了。为了简单起见，这种行为可以接受；但在生产级的线程池实现里，你大概会想用 [`std::thread::Builder`][builder]<!-- ignore --> 以及它的 [`spawn`][builder-spawn]<!-- ignore --> 方法，后者返回 `Result`。

这段代码能够编译，并且会存下传给 `ThreadPool::new` 的参数所指定数量的 `Worker` 实例。不过我们 *还是* 没有处理从 `execute` 收到的闭包。接下来看看怎么做。

#### 通过通道向线程发送请求

下一个要解决的问题是，传给 `thread::spawn` 的闭包什么都不做。目前，我们在 `execute` 方法里拿到了想执行的闭包；可在创建 `ThreadPool` 的过程中创建每个 `Worker` 时，我们就需要给 `thread::spawn` 一个要运行的闭包。

我们希望刚创建的那些 `Worker` 结构体从 `ThreadPool` 持有的队列里取出要运行的代码，再把代码发给自己的线程去运行。

我们在第 16 章学过的通道——两个线程之间通信的简单方式——正好适合这个场景。我们会用通道充当任务队列，`execute` 通过它把任务从 `ThreadPool` 发给各个 `Worker` 实例，`Worker` 再把任务交给自己的线程。计划是这样的：

1. `ThreadPool` 创建一个通道，并持有发送端。
2. 每个 `Worker` 持有接收端。
3. 新建一个 `Job` 结构体，用来存放要沿通道发送的闭包。
4. `execute` 方法通过发送端发送它想执行的任务。
5. 在各自的线程里，`Worker` 循环遍历接收端，执行收到的每一个任务里的闭包。

先从在 `ThreadPool::new` 中创建通道、并让 `ThreadPool` 实例持有发送端开始，如示例 21-16 所示。`Job` 结构体现在还没有存放任何东西，但它会成为我们沿通道发送的元素类型。

<span class="filename">文件名: src/lib.rs</span>

```rust
use std::{sync::mpsc, thread};

pub struct ThreadPool {
    workers: Vec<Worker>,
    sender: mpsc::Sender<Job>,
}

struct Job;

impl ThreadPool {
    // --snip--
    /// Create a new ThreadPool.
    ///
    /// The size is the number of threads in the pool.
    ///
    /// # Panics
    ///
    /// The `new` function will panic if the size is zero.
    pub fn new(size: usize) -> ThreadPool {
        assert!(size > 0);

        let (sender, receiver) = mpsc::channel();

        let mut workers = Vec::with_capacity(size);

        for id in 0..size {
            workers.push(Worker::new(id));
        }

        ThreadPool { workers, sender }
    }
    // --snip--

    pub fn execute<F>(&self, f: F)
    where
        F: FnOnce() + Send + 'static,
    {
    }
}

struct Worker {
    id: usize,
    thread: thread::JoinHandle<()>,
}

impl Worker {
    fn new(id: usize) -> Worker {
        let thread = thread::spawn(|| {});

        Worker { id, thread }
    }
}
```

<span class="caption">示例 21-16：修改 `ThreadPool`，让它存放一个发送 `Job` 实例的通道发送端</span>

在 `ThreadPool::new` 里，我们创建了新通道，并让线程池持有发送端。这段代码能顺利编译。

接下来，在线程池创建通道的同时，试着把接收端传给每个 `Worker`。我们知道接收端要在 `Worker` 实例生成的线程里使用，所以会在闭包里引用 `receiver` 参数。示例 21-17 中的代码还差一点才能编译。

<span class="filename">文件名: src/lib.rs</span>

```rust
use std::{sync::mpsc, thread};

pub struct ThreadPool {
    workers: Vec<Worker>,
    sender: mpsc::Sender<Job>,
}

struct Job;

impl ThreadPool {
    // --snip--
    /// Create a new ThreadPool.
    ///
    /// The size is the number of threads in the pool.
    ///
    /// # Panics
    ///
    /// The `new` function will panic if the size is zero.
    pub fn new(size: usize) -> ThreadPool {
        assert!(size > 0);

        let (sender, receiver) = mpsc::channel();

        let mut workers = Vec::with_capacity(size);

        for id in 0..size {
            workers.push(Worker::new(id, receiver));
        }

        ThreadPool { workers, sender }
    }
    // --snip--

    pub fn execute<F>(&self, f: F)
    where
        F: FnOnce() + Send + 'static,
    {
    }
}

// --snip--


struct Worker {
    id: usize,
    thread: thread::JoinHandle<()>,
}

impl Worker {
    fn new(id: usize, receiver: mpsc::Receiver<Job>) -> Worker {
        let thread = thread::spawn(|| {
            receiver;
        });

        Worker { id, thread }
    }
}
```

<span class="caption">示例 21-17：把接收端传给每个 `Worker`</span>

我们做了一些小而直观的修改：把接收端传进 `Worker::new`，然后在闭包中使用它。

试着检查这段代码时，会得到这样的错误：

```console
$ cargo check
    Checking hello v0.1.0 (file:///projects/hello)
error[E0382]: use of moved value: `receiver`
  --> src/lib.rs:26:42
   |
21 |         let (sender, receiver) = mpsc::channel();
   |                      -------- move occurs because `receiver` has type `std::sync::mpsc::Receiver<Job>`, which does not implement the `Copy` trait
...
25 |         for id in 0..size {
   |         ----------------- inside of this loop
26 |             workers.push(Worker::new(id, receiver));
   |                                          ^^^^^^^^ value moved here, in previous iteration of loop
   |
note: consider changing this parameter type in method `new` to borrow instead if owning the value isn't necessary
  --> src/lib.rs:47:33
   |
47 |     fn new(id: usize, receiver: mpsc::Receiver<Job>) -> Worker {
   |        --- in this method       ^^^^^^^^^^^^^^^^^^^ this parameter takes ownership of the value

For more information about this error, try `rustc --explain E0382`.
error: could not compile `hello` (lib) due to 1 previous error
```

这段代码试图把 `receiver` 传给多个 `Worker` 实例。这行不通，第 16 章讲过：Rust 提供的通道实现是多 *生产者*、单 *消费者* 的。也就是说，不能简单克隆通道的消费端来修好这段代码。我们也不想把同一条消息发给多个消费者；我们想要的是一个消息队列和多个 `Worker` 实例，让每条消息只被处理一次。

另外，从通道队列里取出任务需要修改 `receiver`，所以各个线程需要一种能安全地共享并修改 `receiver` 的方式，否则可能出现竞态条件（第 16 章讲过）。

回忆第 16 章讨论过的线程安全智能指针：要在多个线程之间共享所有权，同时允许线程修改那个值，就需要 `Arc<Mutex<T>>`。`Arc` 让多个 `Worker` 实例共同拥有接收端，`Mutex` 保证一次只有一个 `Worker` 能从接收端拿到任务。示例 21-18 展示了需要做的修改。

<span class="filename">文件名: src/lib.rs</span>

```rust
use std::{
    sync::{Arc, Mutex, mpsc},
    thread,
};
// --snip--

pub struct ThreadPool {
    workers: Vec<Worker>,
    sender: mpsc::Sender<Job>,
}

struct Job;

impl ThreadPool {
    // --snip--
    /// Create a new ThreadPool.
    ///
    /// The size is the number of threads in the pool.
    ///
    /// # Panics
    ///
    /// The `new` function will panic if the size is zero.
    pub fn new(size: usize) -> ThreadPool {
        assert!(size > 0);

        let (sender, receiver) = mpsc::channel();

        let receiver = Arc::new(Mutex::new(receiver));

        let mut workers = Vec::with_capacity(size);

        for id in 0..size {
            workers.push(Worker::new(id, Arc::clone(&receiver)));
        }

        ThreadPool { workers, sender }
    }

    // --snip--

    pub fn execute<F>(&self, f: F)
    where
        F: FnOnce() + Send + 'static,
    {
    }
}

// --snip--

struct Worker {
    id: usize,
    thread: thread::JoinHandle<()>,
}

impl Worker {
    fn new(id: usize, receiver: Arc<Mutex<mpsc::Receiver<Job>>>) -> Worker {
        // --snip--
        let thread = thread::spawn(|| {
            receiver;
        });

        Worker { id, thread }
    }
}
```

<span class="caption">示例 21-18：使用 `Arc` 和 `Mutex` 在 `Worker` 实例之间共享接收端</span>

在 `ThreadPool::new` 里，我们把接收端放进一个 `Arc` 和一个 `Mutex`。每新建一个 `Worker`，就克隆一次 `Arc` 来增加引用计数，这样各个 `Worker` 实例就能共享接收端的所有权。

改完之后，代码能编译了！越来越接近了！

#### 实现 `execute` 方法

终于可以来实现 `ThreadPool` 上的 `execute` 方法了。我们还要把 `Job` 从结构体改成一个 trait 对象的类型别名，这个 trait 对象就是 `execute` 接收到的闭包的类型。正如第 20 章[“类型同义词与类型别名”][type-aliases]<!-- ignore -->一节所讨论的，类型别名能让我们把很长的类型缩短，用起来更方便。看示例 21-19。

<span class="filename">文件名: src/lib.rs</span>

```rust
use std::{
    sync::{Arc, Mutex, mpsc},
    thread,
};

pub struct ThreadPool {
    workers: Vec<Worker>,
    sender: mpsc::Sender<Job>,
}

// --snip--

type Job = Box<dyn FnOnce() + Send + 'static>;

impl ThreadPool {
    // --snip--
    /// Create a new ThreadPool.
    ///
    /// The size is the number of threads in the pool.
    ///
    /// # Panics
    ///
    /// The `new` function will panic if the size is zero.
    pub fn new(size: usize) -> ThreadPool {
        assert!(size > 0);

        let (sender, receiver) = mpsc::channel();

        let receiver = Arc::new(Mutex::new(receiver));

        let mut workers = Vec::with_capacity(size);

        for id in 0..size {
            workers.push(Worker::new(id, Arc::clone(&receiver)));
        }

        ThreadPool { workers, sender }
    }

    pub fn execute<F>(&self, f: F)
    where
        F: FnOnce() + Send + 'static,
    {
        let job = Box::new(f);

        self.sender.send(job).unwrap();
    }
}

// --snip--

struct Worker {
    id: usize,
    thread: thread::JoinHandle<()>,
}

impl Worker {
    fn new(id: usize, receiver: Arc<Mutex<mpsc::Receiver<Job>>>) -> Worker {
        let thread = thread::spawn(|| {
            receiver;
        });

        Worker { id, thread }
    }
}
```

<span class="caption">示例 21-19：为存放每个闭包的 `Box` 创建一个 `Job` 类型别名，然后把任务沿通道发送出去</span>

用从 `execute` 拿到的闭包创建好新的 `Job` 实例之后，我们把它沿通道的发送端发出去。这里对 `send` 调用了 `unwrap`，用来处理发送失败的情况。比如，如果我们让所有线程都停止运行，接收端就不再接收新消息，这时发送就可能失败。目前我们还无法让线程停止运行：只要线程池还在，线程就会一直执行下去。之所以用 `unwrap`，是因为我们知道这种失败不会发生，只是编译器不知道。

不过还没完！在 `Worker` 里，传给 `thread::spawn` 的闭包仍然只是 *引用* 了通道的接收端。我们需要让这个闭包一直循环，向通道的接收端请求任务，拿到任务就执行。我们来按示例 21-20 修改 `Worker::new`。

<span class="filename">文件名: src/lib.rs</span>

```rust
use std::{
    sync::{Arc, Mutex, mpsc},
    thread,
};

pub struct ThreadPool {
    workers: Vec<Worker>,
    sender: mpsc::Sender<Job>,
}

type Job = Box<dyn FnOnce() + Send + 'static>;

impl ThreadPool {
    /// Create a new ThreadPool.
    ///
    /// The size is the number of threads in the pool.
    ///
    /// # Panics
    ///
    /// The `new` function will panic if the size is zero.
    pub fn new(size: usize) -> ThreadPool {
        assert!(size > 0);

        let (sender, receiver) = mpsc::channel();

        let receiver = Arc::new(Mutex::new(receiver));

        let mut workers = Vec::with_capacity(size);

        for id in 0..size {
            workers.push(Worker::new(id, Arc::clone(&receiver)));
        }

        ThreadPool { workers, sender }
    }

    pub fn execute<F>(&self, f: F)
    where
        F: FnOnce() + Send + 'static,
    {
        let job = Box::new(f);

        self.sender.send(job).unwrap();
    }
}

struct Worker {
    id: usize,
    thread: thread::JoinHandle<()>,
}

// --snip--

impl Worker {
    fn new(id: usize, receiver: Arc<Mutex<mpsc::Receiver<Job>>>) -> Worker {
        let thread = thread::spawn(move || {
            loop {
                let job = receiver.lock().unwrap().recv().unwrap();

                println!("Worker {id} got a job; executing.");

                job();
            }
        });

        Worker { id, thread }
    }
}
```

<span class="caption">示例 21-20：在 `Worker` 实例的线程中接收并执行任务</span>

这里，我们先在 `receiver` 上调用 `lock` 获取互斥锁，然后调用 `unwrap`，一旦出错就 panic。如果互斥锁处于 *被污染（poisoned）* 状态，获取锁就可能失败；这种情况发生在别的线程持有锁时 panic 了，没有释放锁。在这种情形下，调用 `unwrap` 让当前线程 panic 是正确的做法。你也可以把这个 `unwrap` 换成 `expect`，配上对自己有意义的错误信息。

如果成功拿到了互斥锁，就调用 `recv` 从通道接收一个 `Job`。最后的 `unwrap` 同样会越过这里的错误；错误可能发生在持有发送端的线程已经关闭时，这和 `send` 方法在接收端关闭时返回 `Err` 类似。

`recv` 调用会阻塞，所以如果还没有任务，当前线程就会一直等，直到有任务可用。`Mutex<T>` 保证同一时刻只有一个 `Worker` 线程在请求任务。

我们的线程池现在能工作了！用 `cargo run` 运行它，再发起一些请求：

```console
$ cargo run
   Compiling hello v0.1.0 (file:///projects/hello)
warning: field `workers` is never read
 --> src/lib.rs:7:5
  |
6 | pub struct ThreadPool {
  |            ---------- field in this struct
7 |     workers: Vec<Worker>,
  |     ^^^^^^^
  |
  = note: `#[warn(dead_code)]` on by default

warning: fields `id` and `thread` are never read
  --> src/lib.rs:48:5
   |
47 | struct Worker {
   |        ------ fields in this struct
48 |     id: usize,
   |     ^^
49 |     thread: thread::JoinHandle<()>,
   |     ^^^^^^

warning: `hello` (lib) generated 2 warnings
    Finished `dev` profile [unoptimized + debuginfo] target(s) in 4.91s
     Running `target/debug/hello`
Worker 0 got a job; executing.
Worker 2 got a job; executing.
Worker 1 got a job; executing.
Worker 3 got a job; executing.
Worker 0 got a job; executing.
Worker 2 got a job; executing.
Worker 1 got a job; executing.
Worker 3 got a job; executing.
Worker 0 got a job; executing.
Worker 2 got a job; executing.
```

成功了！现在我们有了一个能异步执行连接的线程池。创建的线程永远不会超过四个，所以即使服务器收到大量请求，系统也不会被压垮。如果向 */sleep* 发起请求，服务器还能让别的线程去处理其他请求。

> 注意：如果你同时在多个浏览器窗口打开 */sleep*，它们可能会一个接一个地加载，每次间隔五秒。有些浏览器出于缓存的原因，会把同一请求的多个实例串行执行。这个限制不是我们的 Web 服务器造成的。

现在是时候停下来想一想：如果我们用 future 而不是闭包来表示要做的工作，示例 21-18、21-19 和 21-20 里的代码会有什么不同？哪些类型会变？方法的签名会不会不一样，如果会，又该怎么改？代码里哪些部分会保持不变？

在第 17 章和第 19 章学了 `while let` 循环之后，你可能会好奇，为什么我们不把 `Worker` 线程的代码写成示例 21-21 那样。

<span class="filename">文件名: src/lib.rs</span>

```rust
use std::{
    sync::{Arc, Mutex, mpsc},
    thread,
};

pub struct ThreadPool {
    workers: Vec<Worker>,
    sender: mpsc::Sender<Job>,
}

type Job = Box<dyn FnOnce() + Send + 'static>;

impl ThreadPool {
    /// Create a new ThreadPool.
    ///
    /// The size is the number of threads in the pool.
    ///
    /// # Panics
    ///
    /// The `new` function will panic if the size is zero.
    pub fn new(size: usize) -> ThreadPool {
        assert!(size > 0);

        let (sender, receiver) = mpsc::channel();

        let receiver = Arc::new(Mutex::new(receiver));

        let mut workers = Vec::with_capacity(size);

        for id in 0..size {
            workers.push(Worker::new(id, Arc::clone(&receiver)));
        }

        ThreadPool { workers, sender }
    }

    pub fn execute<F>(&self, f: F)
    where
        F: FnOnce() + Send + 'static,
    {
        let job = Box::new(f);

        self.sender.send(job).unwrap();
    }
}

struct Worker {
    id: usize,
    thread: thread::JoinHandle<()>,
}
// --snip--

impl Worker {
    fn new(id: usize, receiver: Arc<Mutex<mpsc::Receiver<Job>>>) -> Worker {
        let thread = thread::spawn(move || {
            while let Ok(job) = receiver.lock().unwrap().recv() {
                println!("Worker {id} got a job; executing.");

                job();
            }
        });

        Worker { id, thread }
    }
}
```

<span class="caption">示例 21-21：使用 `while let` 的 `Worker::new` 另一种实现</span>

这段代码能编译也能运行，但得不到我们想要的线程行为：一个慢请求仍然会让其他请求等着。原因有点微妙：`Mutex` 结构体没有公有的 `unlock` 方法，因为锁的所有权取决于 `lock` 方法返回的 `LockResult<MutexGuard<T>>` 里那个 `MutexGuard<T>` 的生命周期。这样，借用检查器就能在编译时强制规定：除非持有锁，否则不能访问由 `Mutex` 保护的数据。可是，如果我们不留意 `MutexGuard<T>` 的生命周期，这种实现也可能让锁被持有的时间比预期更长。

示例 21-20 中的代码使用 `let job = receiver.lock().unwrap().recv().unwrap();`，它能正常工作，是因为用了 `let`，等号右边表达式里用到的临时值会在 `let` 语句结束时立刻被丢弃。然而，`while let`（以及 `if let` 和 `match`）要等到整个关联块结束才会丢弃临时值。在示例 21-21 里，锁会在调用 `job()` 的整个期间一直被持有，这意味着其他 `Worker` 实例无法接收任务。

[type-aliases]: ch20-03-advanced-types.html#type-synonyms-and-type-aliases
[integer-types]: ch03-02-data-types.html#integer-types
[moving-out-of-closures]: ch13-01-closures.html#moving-captured-values-out-of-closures
[builder]: ../std/thread/struct.Builder.html
[builder-spawn]: ../std/thread/struct.Builder.html#method.spawn
