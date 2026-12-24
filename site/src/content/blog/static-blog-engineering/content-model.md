---
title: "一、把内容当作结构化数据"
description: "frontmatter 尽量精简且可校验，正文只保留少量稳定的 Markdown 扩展。"
date: 2026-10-31
order: 1
authors:
  - wkr
tags:
  - 开发
---

内容层最常见的问题，是慢慢把模板的组件能力写进文章里。今天嵌一个自定义卡片，明天塞一段带参数的短代码，等到想换引擎时，才发现几百篇文章里全是专有语法。

## frontmatter 只放必要字段

我的文章 frontmatter 控制在八行以内：

```yaml title="一篇博文的元信息"
title: "文章标题"
description: "一两句话的摘要，同时用于列表与 SEO"
date: 2026-12-24
authors: [wkr]
tags: [技术, 开发]
draft: false
```

用 schema 在构建时校验字段类型（`z.coerce.date()`、`z.array(z.string())` 等），比上线后才发现某篇文章日期格式不对要省事得多。

:::tip[描述字段别省]
`description` 同时服务文章页摘要、列表卡片、RSS 与 Open Graph。写的时候多花十秒，后面到处都受益。
:::

## 正文扩展越少越好

我只保留四类在 Markdown 生态里足够通用的语法：

- 告警块（callout）：`:::note[说明]` / `:::warning[注意]`
- 代码块语言标注与行内语法高亮
- 行内与块级数学公式
- 标准的表格、列表、链接

```markdown title="告警块示例"
:::warning[注意]
对象存储开启了版本控制后，删除对象仍会产生删除标记，直接清空 `bucket` 并不会立刻降低存储用量。
:::
```

这些语法在任一现代静态引擎里都能找到对应实现，不会因为某次升级而集体失效。

## 文件命名即路由

用目录结构表达层级，比维护一张 URL 映射表轻松：

```text
src/content/blog/
  hello-kr-zhan/index.md
  static-blog-engineering/
    index.md
    content-model.md
    build-and-deploy.md
```

一篇文章一个目录、配图放在同级 `assets/`，移动文章时资源跟着走，不容易出现断链。
