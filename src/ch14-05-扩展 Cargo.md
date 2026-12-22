## 使用自定义命令扩展 Cargo

Cargo 的设计让你不必修改 Cargo 本身，就能用新的子命令扩展它。如果你的 `$PATH` 中有一个名为 `cargo-something` 的二进制文件，就可以通过运行 `cargo something` 来把它当作 Cargo 的子命令运行。像这样的自定义命令，在运行 `cargo --list` 时也会列出来。能用 `cargo install` 安装扩展，然后像内置的 Cargo 工具那样运行它们，正是 Cargo 设计上非常方便的一点！

## 总结

通过 Cargo 和 [crates.io](https://crates.io/)<!-- ignore --> 分享代码，是 Rust 生态能服务于许多不同任务的原因之一。Rust 的标准库小而稳定，但 crate 易于分享、使用和改进，而且改进的节奏不必和语言本身一致。不要羞于把你觉得有用的代码分享到 [crates.io](https://crates.io/)<!-- ignore --> 上；它很可能对别人也有用！
