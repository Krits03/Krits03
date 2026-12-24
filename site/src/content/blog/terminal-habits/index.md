---
title: "让终端更顺手的几个小习惯"
description: "不是换一套更酷的 Shell，而是把每天重复敲的那几下变得省力一点。"
date: 2026-11-28
authors:
  - wkr
tags:
  - 技术
  - 生活
---

折腾工具很容易跑偏：花一整个下午配色、装插件、调提示符，最后真正提速的却是几个很朴素的习惯。下面这几条是我留下来的，都低成本、随时可撤。

## 用 ripgrep 代替 grep

`rg` 默认忽略 `.gitignore` 里的文件、支持正则、输出带行号和颜色，速度也快得多：

```bash title="在项目里找某个函数"
rg "getPosts" src/
```

想看上下文加 `-C 3`，只看文件名加 `-l`，几乎不需要再翻手册。

## 用 zoxide 管常用目录

`cd` 记不住深层路径，zoxide 会记住你常去的地方，按访问频率排序：

```bash
z blog        # 跳到最近访问过、名字含 blog 的目录
zi            # 交互式选择
```

装完把 `eval "$(zoxide init bash)"`（或 zsh / fish 对应行）放进 shell 配置即可，不改变原有的 `cd` 行为。

## 把高频命令收进短别名

别攒一大堆花哨别名，只留每天真会敲的：

```bash title="~/.bashrc 中挑出来的几行"
alias gs='git status --short'
alias gl='git log --oneline --graph --decorate -20'
alias ll='ls -alh'
alias reload='source ~/.bashrc'
```

判断标准很简单：**一周内用过三次以上才配拥有别名**。

## 命令历史要能搜

把上下键绑定成「按前缀搜索历史」，比翻几百条记录快得多：

```bash
bind '"\e[A": history-search-backward'
bind '"\e[B": history-search-forward'
```

于是敲 `git ` 再按上键，只会在 `git` 开头的命令之间来回跳。

:::tip[少即是多]
shell 配置我尽量控制在一屏以内。启动变慢、换机器要重装一堆依赖、某个插件升级后行为变了——这些隐性成本往往比省下的几秒更多。
:::

## 留一个「冷启动」测试

偶尔用干净环境登一次服务器或新容器，看看自己的配置是不是过于依赖某台机器上的私货。能顺畅跑起来的那套，才是真正可复用的工作流。

工具是拿来用的，不是拿来陈列。能让手指少动几下、让思路少被打断几次，就够了。
