---
title: "Git worktree：把多分支并行开发变得干净"
description: "不用反复 stash、也不用克隆第二份仓库，用 git worktree 给每个任务配一个独立工作目录。"
date: 2026-12-20
authors:
  - wkr
tags:
  - 技术
  - 开发
---

同时处理两个需求时，最烦的不是写代码，而是来回切换分支：先 `git stash`，改完再 `git stash pop`，一不小心就把半截改动带到了别的分支上。`git worktree` 就是为这个场景准备的 —— **同一个仓库，多个工作目录，各自独立检出不同分支**。

## 基本用法

假设你正在 `main` 上开发，突然要修一个线上 bug：

```bash title="从 main 拉出一个独立工作目录"
git worktree add ../kr-zhan-hotfix -b fix/login-redirect main
```

于是多出一个 `../kr-zhan-hotfix` 目录，里面已经切好了 `fix/login-redirect` 分支。原目录纹丝不动，不用 stash，也不用担心未提交的改动。

修完、提交、合并之后，清理这个工作目录：

```bash title="移除工作目录"
git worktree remove ../kr-zhan-hotfix
# 如果分支也不再需要
git branch -d fix/login-redirect
```

查看当前所有工作树：

```bash
git worktree list
```

## 和「再 clone 一份」有什么区别

| 方案 | 对象库 | 磁盘占用 | 分支互通 | 清理成本 |
| --- | --- | --- | --- | --- |
| 再 clone 一次 | 独立一份 | 翻倍 | 需要 push/fetch | 删整个目录 |
| `git stash` 切换 | 共用 | 很低 | 是 | 容易忘记 pop |
| `git worktree` | 共用 | 只多一份工作区 | 天然共享 | 一条命令 |

关键点在于 **worktree 共享同一个 `.git` 对象库**：在一个目录里提交的 commit，另一个目录立刻可见，不需要 push 或 fetch。

## 我常用的几个习惯

### 目录放到仓库同级

用 `../<repo>-<task>` 的命名，避免在仓库内部嵌套工作树 —— 嵌套目录容易被构建工具扫描进去，也会让 `.gitignore` 变复杂。

### 给长期分支留固定工作树

比如文档分支、发布预览分支，可以用 `--detach` 检出某个 tag 做临时验证：

```bash
git worktree add --detach ../kr-zhan-release v2.0.1
```

:::tip[别直接在 detached 工作树里提交]
`--detach` 适合构建、验证、回滚测试。要改代码记得先 `-b` 建分支，否则提交会悬在 HEAD 上，清理工作树时容易被当成垃圾收集掉。
:::

### 定期清理过期元数据

如果手工删除了某个工作目录（而不是用 `git worktree remove`），Git 会残留登记信息，再次检出同名路径时报错。用下面这条命令修剪：

```bash
git worktree prune
```

## 一个小坑

worktree 之间共享 `.git`，但 **不共享未跟踪文件和本地配置**：`node_modules`、`.env`、编辑器状态都得各自准备一份。对于依赖很重的项目，这部分磁盘开销仍要考虑；轻量项目则几乎感受不到。

配合 `git status{:bash}` 和清晰的目录命名，worktree 能省掉大量「我刚才改到哪去了」的心智负担。对我这种经常一边写文章一边修服务的人来说，它已经成了日常必备。
