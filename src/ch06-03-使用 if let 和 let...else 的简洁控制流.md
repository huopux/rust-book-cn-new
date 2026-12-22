## 使用 `if let` 和 `let...else` 的简洁控制流

`if let` 语法让我们以一种不那么冗长的方式结合 `if` 和 `let`，来处理只匹配一个模式的值而忽略其他模式的情况。考虑示例 6-6 中的程序，它匹配 `config_max` 变量中的一个 `Option<u8>` 值，但只希望在值是 `Some` 成员时执行代码。

```rust
fn main() {
    let config_max = Some(3u8);
    match config_max {
        Some(max) => println!("The maximum is configured to be {max}"),
        _ => (),
    }
}
```

<span class="caption">示例 6-6：一个只关心当值为 `Some` 时执行代码的 `match`</span>

如果值是 `Some`，我们通过在模式中把值绑定到变量 `max`，打印出 `Some` 成员中的值。我们不想对 `None` 值做任何事情。为了满足 `match` 表达式的要求，我们必须在处理完一个成员后加上 `_ => ()`，这种要多写的样板代码很烦人。

不过我们可以使用 `if let` 这种更短的方式编写。如下代码与示例 6-6 中的 `match` 行为一致：

```rust
fn main() {
    let config_max = Some(3u8);
    if let Some(max) = config_max {
        println!("The maximum is configured to be {max}");
    }
}
```

`if let` 语法获取通过等号分隔的一个模式和一个表达式。它的工作方式与 `match` 相同，这里的表达式对应 `match` 而模式则对应第一个分支。在这个例子中，模式是 `Some(max)`，`max` 绑定了 `Some` 内部的值。接着就可以在 `if let` 块的代码中使用 `max`，就像在相应的 `match` 分支中使用 `max` 一样。`if let` 块中的代码只有在值匹配该模式时才会运行。

使用 `if let` 意味着编写更少代码，更少的缩进和更少的样板代码。然而，这样会失去 `match` 强制要求的穷尽性检查，这种检查确保你不会忘记处理任何情况。`match` 和 `if let` 之间的选择依赖特定的环境以及增加简洁度和失去穷尽性检查的权衡取舍。

换句话说，可以认为 `if let` 是 `match` 的一个语法糖，它当值匹配某一模式时执行代码而忽略所有其他值。

可以在 `if let` 中包含一个 `else`。`else` 块中的代码与 `match` 表达式中的 `_` 分支块中的代码相同，这样的 `match` 表达式就等同于 `if let` 和 `else`。回忆一下示例 6-4 中 `Coin` 枚举的定义，其 `Quarter` 成员也包含一个 `UsState` 值。如果想要计数所有不是 25 美分的硬币的同时也报告 25 美分硬币所属的州，可以使用这样一个 `match` 表达式：

```rust
#[derive(Debug)]
enum UsState {
    Alabama,
    Alaska,
    // --snip--
}

enum Coin {
    Penny,
    Nickel,
    Dime,
    Quarter(UsState),
}

fn main() {
    let coin = Coin::Penny;
    let mut count = 0;
    match coin {
        Coin::Quarter(state) => println!("State quarter from {state:?}!"),
        _ => count += 1,
    }
}
```

或者可以使用这样的 `if let` 和 `else` 表达式：

```rust
#[derive(Debug)]
enum UsState {
    Alabama,
    Alaska,
    // --snip--
}

enum Coin {
    Penny,
    Nickel,
    Dime,
    Quarter(UsState),
}

fn main() {
    let coin = Coin::Penny;
    let mut count = 0;
    if let Coin::Quarter(state) = coin {
        println!("State quarter from {state:?}!");
    } else {
        count += 1;
    }
}
```

## 用 `let...else` 保持在“快乐路径”上

常见的模式是：当值存在时做一些计算，否则返回一个默认值。继续我们那个带 `UsState` 值的硬币例子，如果我们想根据 25 美分硬币上那个州的“年龄”说点有趣的话，可能会在 `UsState` 上引入一个方法来检查州的年龄，像这样：

```rust
#[derive(Debug)] // 这样稍后就能查看状态
enum UsState {
    Alabama,
    Alaska,
    // --snip--
}

impl UsState {
    fn existed_in(&self, year: u16) -> bool {
        match self {
            UsState::Alabama => year >= 1819,
            UsState::Alaska => year >= 1959,
            // -- snip --
        }
    }
}

enum Coin {
    Penny,
    Nickel,
    Dime,
    Quarter(UsState),
}

fn describe_state_quarter(coin: Coin) -> Option<String> {
    if let Coin::Quarter(state) = coin {
        if state.existed_in(1900) {
            Some(format!("{state:?} is pretty old, for America!"))
        } else {
            Some(format!("{state:?} is relatively new."))
        }
    } else {
        None
    }
}

fn main() {
    if let Some(desc) = describe_state_quarter(Coin::Quarter(UsState::Alaska)) {
        println!("{desc}");
    }
}
```

然后，我们可能想用 `if let` 来匹配硬币的类型，并在条件的代码块内引入一个 `state` 变量，如示例 6-7 所示。

```rust
#[derive(Debug)] // 这样稍后就能查看状态
enum UsState {
    Alabama,
    Alaska,
    // --snip--
}

impl UsState {
    fn existed_in(&self, year: u16) -> bool {
        match self {
            UsState::Alabama => year >= 1819,
            UsState::Alaska => year >= 1959,
            // -- snip --
        }
    }
}

enum Coin {
    Penny,
    Nickel,
    Dime,
    Quarter(UsState),
}

fn describe_state_quarter(coin: Coin) -> Option<String> {
    if let Coin::Quarter(state) = coin {
        if state.existed_in(1900) {
            Some(format!("{state:?} is pretty old, for America!"))
        } else {
            Some(format!("{state:?} is relatively new."))
        }
    } else {
        None
    }
}

fn main() {
    if let Some(desc) = describe_state_quarter(Coin::Quarter(UsState::Alaska)) {
        println!("{desc}");
    }
}
```

<span class="caption">示例 6-7：通过在 `if let` 中嵌套条件判断，检查某个州在 1900 年是否已经存在</span>

这样做能完成任务，但它把工作推到了 `if let` 语句的代码块里，而如果要做的事情更复杂，可能就很难看清顶层各个分支之间到底是什么关系。我们也可以利用表达式会产生一个值这一点，要么从 `if let` 中产出 `state`，要么提前返回，如示例 6-8 所示。（用 `match` 也可以做类似的事情。）

```rust
#[derive(Debug)] // 这样稍后就能查看状态
enum UsState {
    Alabama,
    Alaska,
    // --snip--
}

impl UsState {
    fn existed_in(&self, year: u16) -> bool {
        match self {
            UsState::Alabama => year >= 1819,
            UsState::Alaska => year >= 1959,
            // -- snip --
        }
    }
}

enum Coin {
    Penny,
    Nickel,
    Dime,
    Quarter(UsState),
}

fn describe_state_quarter(coin: Coin) -> Option<String> {
    let state = if let Coin::Quarter(state) = coin {
        state
    } else {
        return None;
    };

    if state.existed_in(1900) {
        Some(format!("{state:?} is pretty old, for America!"))
    } else {
        Some(format!("{state:?} is relatively new."))
    }
}

fn main() {
    if let Some(desc) = describe_state_quarter(Coin::Quarter(UsState::Alaska)) {
        println!("{desc}");
    }
}
```

<span class="caption">示例 6-8：使用 `if let` 产出一个值或者提前返回</span>

不过，这样写也有它自己别扭的地方！`if let` 的一个分支产出一个值，而另一个分支则直接从函数返回。

为了让这种常见的模式表达起来更舒服，Rust 提供了 `let...else`。`let...else` 语法左边是一个模式，右边是一个表达式，和 `if let` 非常相似，但它没有 `if` 分支，只有一个 `else` 分支。如果模式匹配，它会把模式中的值绑定到外层作用域中。如果模式**不**匹配，程序将流入 `else` 分支，而这个分支必须从函数返回。

在示例 6-9 中，你可以看到用 `let...else` 代替 `if let` 之后，示例 6-8 是什么样子。

```rust
#[derive(Debug)] // 这样稍后就能查看状态
enum UsState {
    Alabama,
    Alaska,
    // --snip--
}

impl UsState {
    fn existed_in(&self, year: u16) -> bool {
        match self {
            UsState::Alabama => year >= 1819,
            UsState::Alaska => year >= 1959,
            // -- snip --
        }
    }
}

enum Coin {
    Penny,
    Nickel,
    Dime,
    Quarter(UsState),
}

fn describe_state_quarter(coin: Coin) -> Option<String> {
    let Coin::Quarter(state) = coin else {
        return None;
    };

    if state.existed_in(1900) {
        Some(format!("{state:?} is pretty old, for America!"))
    } else {
        Some(format!("{state:?} is relatively new."))
    }
}

fn main() {
    if let Some(desc) = describe_state_quarter(Coin::Quarter(UsState::Alaska)) {
        println!("{desc}");
    }
}
```

<span class="caption">示例 6-9：使用 `let...else` 让函数的执行流程更清晰</span>

注意这样一来，函数主体就保持在“快乐路径”上，而不像 `if let` 那样让两个分支有截然不同的控制流。

如果你的程序遇到一个使用 `match` 表达起来过于啰嗦的逻辑，记住 `if let` 和 `let...else` 也在你的 Rust 工具箱中。

## 总结

现在我们涉及到了如何使用枚举来创建有一系列可列举值的自定义类型。我们也展示了标准库的 `Option<T>` 类型是如何帮助你利用类型系统来避免出错的。当枚举值包含数据时，你可以根据需要处理多少情况来选择使用 `match` 或 `if let` 来获取并使用这些值。

你的 Rust 程序现在能够使用结构体和枚举在自己的作用域内表现其内容了。在你的 API 中使用自定义类型保证了类型安全：编译器会确保你的函数只会得到它期望的类型的值。

为了向你的用户提供一个组织良好的 API，它使用起来很直观并且只向用户暴露他们确实需要的部分，那么现在就让我们转向 Rust 的模块系统吧。
