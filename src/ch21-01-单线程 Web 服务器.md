## 构建单线程 Web 服务器

我们先让一个单线程的 Web 服务器跑起来。开始之前，先快速了解一下构建 Web 服务器会用到的协议。这些协议的细节超出了本书的范围，不过简短的概述会给你提供所需的信息。

Web 服务器涉及的两个主要协议是**超文本传输协议**（*Hypertext Transfer Protocol*，*HTTP*）和**传输控制协议**（*Transmission Control Protocol*，*TCP*）。这两个协议都是**请求-响应**（*request-response*）协议，也就是说，**客户端**（*client*）发起请求，**服务端**（*server*）监听请求并向客户端提供响应。请求与响应的内容由协议本身定义。

TCP 是更底层的协议，它描述了信息如何从一台服务器传递到另一台服务器的细节，但并没有规定这些信息是什么。HTTP 构建在 TCP 之上，定义了请求和响应的内容。从技术上讲，把 HTTP 用在其他协议上也是可以的，不过在绝大多数情况下，HTTP 都通过 TCP 发送数据。我们要处理的就是 TCP 和 HTTP 请求与响应的原始字节数据。

### 监听 TCP 连接

我们的 Web 服务器需要监听 TCP 连接，所以先做这一部分。标准库提供了 `std::net` 模块，可以让我们完成这件事。照老样子新建一个项目：

```console
$ cargo new hello
     Created binary (application) `hello` project
$ cd hello
```

现在把示例 21-1 中的代码写进 *src/main.rs*，作为起点。这段代码会在本地地址 `127.0.0.1:7878` 上监听传入的 TCP 流。一旦收到流，它就会打印 `Connection established!`。

<span class="filename">文件名: src/main.rs</span>

```rust
use std::net::TcpListener;

fn main() {
    let listener = TcpListener::bind("127.0.0.1:7878").unwrap();

    for stream in listener.incoming() {
        let stream = stream.unwrap();

        println!("Connection established!");
    }
}
```

<span class="caption">示例 21-1：监听传入的流，并在收到流时打印一条消息</span>

借助 `TcpListener`，我们可以在地址 `127.0.0.1:7878` 上监听 TCP 连接。在这个地址中，冒号前面的部分是代表你这台计算机的 IP 地址（每台计算机上都是这个地址，并不特指作者们的计算机），`7878` 则是端口号。我们选择这个端口有两个原因：HTTP 通常不会用这个端口，所以我们的服务器不太可能和你机器上正在运行的其他 Web 服务器发生冲突；而且在电话的九宫格键盘上，7878 对应的字母正好拼出 *rust*。

在这个场景中，`bind` 函数的作用类似于 `new` 函数，它会返回一个新的 `TcpListener` 实例。这个函数之所以叫 `bind`，是因为在网络领域，连接到某个端口进行监听被称为“绑定到端口”（binding to a port）。

`bind` 函数返回一个 `Result<T, E>`，这说明绑定可能会失败，比如我们运行了程序的两个实例，于是有两个程序同时监听同一个端口。因为我们只是为了学习才编写这个基础服务器，所以不用操心如何处理这类错误；一旦出错，我们用 `unwrap` 直接终止程序就好。

`TcpListener` 上的 `incoming` 方法返回一个迭代器，它给出一连串的流（更准确地说，是 `TcpStream` 类型的流）。一条**流**（*stream*）代表客户端与服务端之间一条打开的连接。**连接**（*connection*）指整个请求与响应的过程：客户端连接到服务端，服务端生成响应，然后服务端关闭连接。因此，我们会从 `TcpStream` 中读取数据，看看客户端发送了什么，然后把自己的响应写进流里，把数据送回客户端。总的来说，这个 `for` 循环会依次处理每一个连接，产生一连串流供我们处理。

目前，我们对流的处理就是调用 `unwrap`：如果流中有任何错误，就终止程序；如果没有任何错误，程序就打印一条消息。下一个示例里，我们会为成功的情况添加更多功能。客户端连接到服务端时，`incoming` 方法之所以可能返回错误，是因为我们实际上迭代的并不是连接，而是**连接尝试**（*connection attempts*）。连接可能因为很多原因而失败，其中不少与操作系统有关。例如，很多操作系统对同时打开的连接数都有限制；超过这个数量的新连接尝试就会产生错误，直到有一些已打开的连接被关闭为止。

让我们试试这段代码！在终端中执行 `cargo run`，然后在浏览器中加载 *127.0.0.1:7878*。浏览器应该会显示一条类似“Connection reset”（连接被重置）的错误信息，因为服务端目前还没有发回任何数据。但是看看终端，你应该会看到几条在浏览器连接服务端时打印出来的消息！

```text
     Running `target/debug/hello`
Connection established!
Connection established!
Connection established!
```

有时一次浏览器请求会打印出多条消息；这可能是因为浏览器在请求页面的同时，还会请求其他资源，比如显示在浏览器标签页上的 *favicon.ico* 图标。

也可能是因为服务端没有响应任何数据，浏览器在反复尝试连接。当 `stream` 在循环末尾离开作用域并被丢弃时，连接会作为 `drop` 实现的一部分被关闭。浏览器有时会通过重试来处理已关闭的连接，因为问题可能只是暂时的。

浏览器有时还会在不发送任何请求的情况下向服务端打开多条连接，这样如果之后*真的*要发送请求，这些请求就能进行得更快。出现这种情况时，无论连接上有没有请求，我们的服务端都会看到每一条连接。比如很多基于 Chrome 的浏览器版本就会这样做；你可以使用隐私浏览模式，或者换一个浏览器，来关闭这项优化。

重要的是，我们已经成功拿到了一个 TCP 连接的句柄！

记得在运行完某个版本的代码后，按 <kbd>ctrl</kbd>-<kbd>C</kbd> 停止程序。之后每次修改完代码，都要重新执行 `cargo run` 启动程序，确保你运行的是最新的代码。

### 读取请求

让我们实现从浏览器读取请求的功能！为了把“先取得连接”和“再对连接做些处理”这两件事分开，我们会新建一个处理连接的函数。在这个新的 `handle_connection` 函数中，我们从 TCP 流里读取数据并打印出来，这样就能看到浏览器发来的数据。把代码改成示例 21-2 的样子。

<span class="filename">文件名: src/main.rs</span>

```rust
use std::{
    io::{BufReader, prelude::*},
    net::{TcpListener, TcpStream},
};

fn main() {
    let listener = TcpListener::bind("127.0.0.1:7878").unwrap();

    for stream in listener.incoming() {
        let stream = stream.unwrap();

        handle_connection(stream);
    }
}

fn handle_connection(mut stream: TcpStream) {
    let buf_reader = BufReader::new(&stream);
    let http_request: Vec<_> = buf_reader
        .lines()
        .map(|result| result.unwrap())
        .take_while(|line| !line.is_empty())
        .collect();

    println!("Request: {http_request:#?}");
}
```

<span class="caption">示例 21-2：从 `TcpStream` 读取数据并打印出来</span>

我们把 `std::io::BufReader` 和 `std::io::prelude` 引入作用域，以便使用那些能让我们读写流的 trait 和类型。在 `main` 函数的 `for` 循环中，我们不再打印“连接已建立”之类的消息，而是调用新的 `handle_connection` 函数，把 `stream` 传给它。

在 `handle_connection` 函数中，我们创建一个新的 `BufReader` 实例，它包装了对 `stream` 的引用。`BufReader` 通过替我们管理对 `std::io::Read` trait 方法的调用来提供缓冲。

我们创建一个名为 `http_request` 的变量，用来收集浏览器发送给我们服务端的请求的每一行。通过添加 `Vec<_>` 类型标注，我们表明要把这些行收集到一个 vector 里。

`BufReader` 实现了 `std::io::BufRead` trait，它提供了 `lines` 方法。`lines` 方法每当遇到换行字节时就把数据流切开，返回一个元素为 `Result<String, std::io::Error>` 的迭代器。为了得到每一个 `String`，我们对每个 `Result` 调用 `map` 和 `unwrap`。如果数据不是合法的 UTF-8，或者从流中读取时出了问题，`Result` 就可能是错误。同样，正式的程序应该更妥善地处理这些错误，但为了简单起见，我们选择在出错时直接让程序停下。

浏览器通过连续发送两个换行符来表示一个 HTTP 请求结束，所以为了从流中取得一个请求，我们会一直取行，直到遇到一个空字符串为止。把这些行收集到 vector 之后，我们用易读的调试格式把它们打印出来，好看看 Web 浏览器发给我们服务端的指令是什么。

让我们试试这段代码！启动程序，再一次在浏览器中发起请求。注意浏览器里仍然会出现错误页面，不过终端中程序的输出现在看起来大致是这样的：

```console
$ cargo run
   Compiling hello v0.1.0 (file:///projects/hello)
    Finished `dev` profile [unoptimized + debuginfo] target(s) in 0.42s
     Running `target/debug/hello`
Request: [
    "GET / HTTP/1.1",
    "Host: 127.0.0.1:7878",
    "User-Agent: Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:99.0) Gecko/20100101 Firefox/99.0",
    "Accept: text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
    "Accept-Language: en-US,en;q=0.5",
    "Accept-Encoding: gzip, deflate, br",
    "DNT: 1",
    "Connection: keep-alive",
    "Upgrade-Insecure-Requests: 1",
    "Sec-Fetch-Dest: document",
    "Sec-Fetch-Mode: navigate",
    "Sec-Fetch-Site: none",
    "Sec-Fetch-User: ?1",
    "Cache-Control: max-age=0",
]
```

根据浏览器的不同，你可能会得到稍有差异的输出。既然现在打印出了请求数据，只要看看请求第一行里 `GET` 后面的路径，就能明白为什么一次浏览器请求会产生多个连接。如果重复出现的连接请求的都是 */*，我们就知道浏览器在反复尝试获取 */*，因为它没有从我们的程序那里得到响应。

我们来拆解一下这些请求数据，理解浏览器在向我们的程序请求什么。

<!-- 旧标题，不要移除，否则链接可能失效 -->

<a id="a-closer-look-at-an-http-request"></a>
<a id="looking-closer-at-an-http-request"></a>

### 更仔细地看看 HTTP 请求

HTTP 是一个基于文本的协议，一个请求采用这样的格式：

```text
Method Request-URI HTTP-Version CRLF
headers CRLF
message-body
```

第一行是**请求行**（*request line*），其中包含客户端所请求内容的信息。请求行的第一部分表示所用的方法（method），比如 `GET` 或 `POST`，它描述了客户端是如何发起这个请求的。我们的客户端使用的是 `GET` 请求，意思是它在请求获取信息。

请求行的下一部分是 */*，表示客户端所请求的**统一资源标识符**（*uniform resource identifier*，*URI*）：URI 和**统一资源定位符**（*uniform resource locator*，*URL*）差不多，但并不完全一样。URI 和 URL 之间的区别对于我们本章的目的并不重要，不过 HTTP 规范使用的术语是 *URI*，所以在这里，我们可以在脑子里把 *URI* 替换成 *URL* 来理解。

最后一部分是客户端使用的 HTTP 版本，接着请求行以一个 CRLF 序列结束。（*CRLF* 代表回车（*carriage return*）和换行（*line feed*），都是打字机时代留下的术语！）CRLF 序列也可以写成 `\r\n`，其中 `\r` 是回车符，`\n` 是换行符。*CRLF 序列*把请求行与请求数据的其余部分分隔开。注意，当 CRLF 被打印出来时，我们看到的是另起一行，而不是 `\r\n`。

看看目前运行程序收到的请求行数据，我们可以看到 `GET` 是方法，*/* 是请求 URI，`HTTP/1.1` 是版本。

在请求行之后，从 `Host:` 开始往下的其余各行都是首部（header）。`GET` 请求没有请求体。

换一个浏览器发起请求，或者请求另一个地址，比如 *127.0.0.1:7878/test*，看看请求数据会有什么变化。

现在我们知道了浏览器在请求什么，给它回一些数据吧！

### 编写响应

我们要实现向客户端请求发送响应数据的功能。响应采用如下格式：

```text
HTTP-Version Status-Code Reason-Phrase CRLF
headers CRLF
message-body
```

第一行是**状态行**（*status line*），其中包含响应所使用的 HTTP 版本、概括请求结果的数字状态码，以及对该状态码作出文字说明的原因短语。CRLF 序列之后是任意数量的首部，接着是另一个 CRLF 序列，最后是响应体。

下面是一个响应示例，它使用 HTTP 1.1 版本，状态码为 200，原因短语为 OK，没有首部，也没有响应体：

```text
HTTP/1.1 200 OK\r\n\r\n
```

状态码 200 是标准的成功响应。这段文本就是一个极小的成功 HTTP 响应。让我们把它写进流里，作为对成功请求的响应！在 `handle_connection` 函数中，去掉原来打印请求数据的 `println!`，换成示例 21-3 中的代码。

<span class="filename">文件名: src/main.rs</span>

```rust
use std::{
    io::{BufReader, prelude::*},
    net::{TcpListener, TcpStream},
};

fn main() {
    let listener = TcpListener::bind("127.0.0.1:7878").unwrap();

    for stream in listener.incoming() {
        let stream = stream.unwrap();

        handle_connection(stream);
    }
}

fn handle_connection(mut stream: TcpStream) {
    let buf_reader = BufReader::new(&stream);
    let http_request: Vec<_> = buf_reader
        .lines()
        .map(|result| result.unwrap())
        .take_while(|line| !line.is_empty())
        .collect();

    let response = "HTTP/1.1 200 OK\r\n\r\n";

    stream.write_all(response.as_bytes()).unwrap();
}
```

<span class="caption">示例 21-3：向流中写入一个极小的成功 HTTP 响应</span>

新增的第一行定义了 `response` 变量，用来保存成功响应的数据。然后，我们对 `response` 调用 `as_bytes`，把字符串数据转换成字节。`stream` 上的 `write_all` 方法接收一个 `&[u8]`，并把这些字节直接发送到连接中。因为 `write_all` 操作可能会失败，所以我们像之前一样对任何错误结果使用 `unwrap`。同样，在真实的应用中，这里还需要添加错误处理。

做完这些修改，我们来运行代码并发起一次请求。我们不再向终端打印任何数据，所以除了 Cargo 的输出之外，不会再看到别的内容。当你在浏览器中加载 *127.0.0.1:7878* 时，应该会得到一个空白页面，而不是错误。你刚刚亲手编写了接收 HTTP 请求并发送响应的代码！

### 返回真正的 HTML

让我们来实现返回比空白页面更多内容的功能。在项目目录的根目录下新建一个文件 *hello.html*，不要建在 *src* 目录里。里面放什么 HTML 都可以；示例 21-4 展示了一种可能的内容。

<span class="filename">文件名: hello.html</span>

```html
<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <title>Hello!</title>
  </head>
  <body>
    <h1>Hello!</h1>
    <p>Hi from Rust</p>
  </body>
</html>
```

<span class="caption">示例 21-4：一个用来作为响应返回的 HTML 文件示例</span>

这是一个极简的 HTML5 文档，包含一个标题和一小段文字。为了在收到请求时从服务端返回它，我们要按示例 21-5 所示修改 `handle_connection`，让它读取 HTML 文件，把它作为响应体加到响应中，再发送出去。

<span class="filename">文件名: src/main.rs</span>

```rust
use std::{
    fs,
    io::{BufReader, prelude::*},
    net::{TcpListener, TcpStream},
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
    let buf_reader = BufReader::new(&stream);
    let http_request: Vec<_> = buf_reader
        .lines()
        .map(|result| result.unwrap())
        .take_while(|line| !line.is_empty())
        .collect();

    let status_line = "HTTP/1.1 200 OK";
    let contents = fs::read_to_string("hello.html").unwrap();
    let length = contents.len();

    let response =
        format!("{status_line}\r\nContent-Length: {length}\r\n\r\n{contents}");

    stream.write_all(response.as_bytes()).unwrap();
}
```

<span class="caption">示例 21-5：把 *hello.html* 的内容作为响应体发送</span>

我们在 `use` 语句中添加了 `fs`，把标准库的文件系统模块引入作用域。把文件内容读取为字符串的代码应该看起来很熟悉；我们在 I/O 项目里读取文件内容时就用过它，见示例 12-4。

接下来，我们用 `format!` 把文件内容作为成功响应的响应体加进去。为了确保 HTTP 响应有效，我们添加了 `Content-Length` 首部，把它设成响应体的大小——在本例中，就是 `hello.html` 的大小。

用 `cargo run` 运行这段代码，并在浏览器中加载 *127.0.0.1:7878*；你应该会看到 HTML 被渲染出来！

目前，我们忽略了 `http_request` 中的请求数据，只是无条件地返回 HTML 文件的内容。这意味着如果你在浏览器中请求 *127.0.0.1:7878/something-else*，你仍然会得到同样的 HTML 响应。眼下，我们的服务端功能非常有限，还做不到大多数 Web 服务器会做的事。我们希望根据请求来定制响应，只对格式良好的 */* 请求返回 HTML 文件。

### 验证请求并有选择地响应

现在，无论客户端请求什么，我们的 Web 服务器都会返回文件里的 HTML。让我们增加一些功能：在返回 HTML 文件之前，先检查浏览器请求的是不是 */*；如果浏览器请求的是别的任何内容，就返回一个错误。为此，我们需要按示例 21-6 所示修改 `handle_connection`。新代码会把收到的请求内容与我们已知的 */* 请求的样子进行比较，并添加 `if` 和 `else` 块来分别处理不同的请求。

<span class="filename">文件名: src/main.rs</span>

```rust
use std::{
    fs,
    io::{BufReader, prelude::*},
    net::{TcpListener, TcpStream},
};

fn main() {
    let listener = TcpListener::bind("127.0.0.1:7878").unwrap();

    for stream in listener.incoming() {
        let stream = stream.unwrap();

        handle_connection(stream);
    }
}
// --snip--

fn handle_connection(mut stream: TcpStream) {
    let buf_reader = BufReader::new(&stream);
    let request_line = buf_reader.lines().next().unwrap().unwrap();

    if request_line == "GET / HTTP/1.1" {
        let status_line = "HTTP/1.1 200 OK";
        let contents = fs::read_to_string("hello.html").unwrap();
        let length = contents.len();

        let response = format!(
            "{status_line}\r\nContent-Length: {length}\r\n\r\n{contents}"
        );

        stream.write_all(response.as_bytes()).unwrap();
    } else {
        // 其他请求
    }
}
```

<span class="caption">示例 21-6：把对 */* 的请求与其他请求区别处理</span>

我们只会查看 HTTP 请求的第一行，因此不再把整个请求读进一个 vector，而是调用 `next` 取得迭代器的第一个元素。第一个 `unwrap` 负责处理 `Option`，如果迭代器里没有元素就终止程序。第二个 `unwrap` 负责处理 `Result`，效果和示例 21-2 中 `map` 里的那个 `unwrap` 一样。

接下来，我们检查 `request_line` 是否等于发往 */* 路径的 GET 请求的请求行。如果相等，`if` 块就返回 HTML 文件的内容。

如果 `request_line` **不**等于发往 */* 路径的 GET 请求，那就说明我们收到了别的请求。稍后我们会在 `else` 块里添加代码，用来响应所有其他请求。

现在运行代码并请求 *127.0.0.1:7878*，你应该会得到 *hello.html* 中的 HTML。如果发出其他任何请求，比如 *127.0.0.1:7878/something-else*，你就会遇到连接错误，就像运行示例 21-1 和示例 21-2 中的代码时看到的那样。

现在，把示例 21-7 中的代码加到 `else` 块里，返回一个状态码为 404 的响应，表示没有找到请求的内容。我们还会返回一些 HTML，让浏览器渲染出一个页面，向最终用户说明这个响应。

<span class="filename">文件名: src/main.rs</span>

```rust
use std::{
    fs,
    io::{BufReader, prelude::*},
    net::{TcpListener, TcpStream},
};

fn main() {
    let listener = TcpListener::bind("127.0.0.1:7878").unwrap();

    for stream in listener.incoming() {
        let stream = stream.unwrap();

        handle_connection(stream);
    }
}

fn handle_connection(mut stream: TcpStream) {
    let buf_reader = BufReader::new(&stream);
    let request_line = buf_reader.lines().next().unwrap().unwrap();

    if request_line == "GET / HTTP/1.1" {
        let status_line = "HTTP/1.1 200 OK";
        let contents = fs::read_to_string("hello.html").unwrap();
        let length = contents.len();

        let response = format!(
            "{status_line}\r\nContent-Length: {length}\r\n\r\n{contents}"
        );

        stream.write_all(response.as_bytes()).unwrap();
    // --snip--
    } else {
        let status_line = "HTTP/1.1 404 NOT FOUND";
        let contents = fs::read_to_string("404.html").unwrap();
        let length = contents.len();

        let response = format!(
            "{status_line}\r\nContent-Length: {length}\r\n\r\n{contents}"
        );

        stream.write_all(response.as_bytes()).unwrap();
    }
}
```

<span class="caption">示例 21-7：请求不是 */* 时，返回状态码 404 和一个错误页面</span>

在这里，我们的响应包含一个状态行，状态码为 404，原因短语为 `NOT FOUND`。响应体将是 *404.html* 文件中的 HTML。你需要参照 *hello.html* 的位置，在它旁边创建一个 *404.html* 文件来作为错误页面；同样，里面放什么 HTML 都可以，也可以使用示例 21-8 中的示例 HTML。

<span class="filename">文件名: 404.html</span>

```html
<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <title>Hello!</title>
  </head>
  <body>
    <h1>Oops!</h1>
    <p>Sorry, I don't know what you're asking for.</p>
  </body>
</html>
```

<span class="caption">示例 21-8：任何 404 响应所返回页面的内容示例</span>

做完这些修改，再次运行服务器。请求 *127.0.0.1:7878* 应该返回 *hello.html* 的内容，而其他任何请求，比如 *127.0.0.1:7878/foo*，应该返回 *404.html* 中的错误 HTML。

<!-- 旧标题，不要移除，否则链接可能失效 -->

<a id="a-touch-of-refactoring"></a>

### 重构

目前，`if` 和 `else` 块中有很多重复的代码：它们都在读取文件，并把文件内容写进流里。唯一的区别在于状态行和文件名。我们把这些区别提取到 `if` 和 `else` 各自的分支里，让它们把状态行和文件名的值赋给变量，从而让代码更简洁；之后，读取文件和写入响应的代码就可以无条件地使用这些变量。示例 21-9 展示了替换掉原来那两个大块 `if`、`else` 之后的结果。

<span class="filename">文件名: src/main.rs</span>

```rust
use std::{
    fs,
    io::{BufReader, prelude::*},
    net::{TcpListener, TcpStream},
};

fn main() {
    let listener = TcpListener::bind("127.0.0.1:7878").unwrap();

    for stream in listener.incoming() {
        let stream = stream.unwrap();

        handle_connection(stream);
    }
}
// --snip--

fn handle_connection(mut stream: TcpStream) {
    // --snip--
    let buf_reader = BufReader::new(&stream);
    let request_line = buf_reader.lines().next().unwrap().unwrap();

    let (status_line, filename) = if request_line == "GET / HTTP/1.1" {
        ("HTTP/1.1 200 OK", "hello.html")
    } else {
        ("HTTP/1.1 404 NOT FOUND", "404.html")
    };

    let contents = fs::read_to_string(filename).unwrap();
    let length = contents.len();

    let response =
        format!("{status_line}\r\nContent-Length: {length}\r\n\r\n{contents}");

    stream.write_all(response.as_bytes()).unwrap();
}
```

<span class="caption">示例 21-9：重构 `if` 和 `else` 块，让它们只包含两种情况中不同的代码</span>

现在，`if` 和 `else` 块只负责以元组的形式返回合适的状态行和文件名；接着，我们按照第 19 章讨论过的做法，在 `let` 语句中用模式进行解构，把这两个值分别赋给 `status_line` 和 `filename`。

原先重复的代码现在位于 `if` 和 `else` 块之外，并使用 `status_line` 和 `filename` 两个变量。这样更容易看出两种情况之间的差异；而且如果以后想改变读取文件或写入响应的方式，只需要在一个地方修改代码。示例 21-9 中代码的行为与示例 21-7 相同。

好极了！我们现在有了一个用大约 40 行 Rust 代码写成的简单 Web 服务器，它能对一个请求返回一个包含内容的页面，并对其他所有请求返回 404 响应。

目前，我们的服务器运行在单线程中，这意味着它一次只能处理一个请求。让我们通过模拟一些慢请求来看看这会带来什么问题。之后，我们会改造它，让服务器能够同时处理多个请求。
