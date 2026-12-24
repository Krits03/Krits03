import type { SvgComponent } from "astro/types"
import Email from "@/assets/icons/email.svg"
import GitHub from "@/assets/icons/github.svg"
import RSS from "@/assets/icons/rss.svg"

export const SITE = {
  title: "Kr.Zhan",
  subtitle: "KKrr233",
  description: "wKr 的个人博客，分享知识、记录实践，一名开源爱好者。",
  locale: "zh-CN",
  dir: "ltr",
  defaultPageImage: "/static/og.png",
  defaultPostImage: "/static/og.png",
  copyright: "CC BY-NC-SA 4.0",
  copyrightUrl: "https://creativecommons.org/licenses/by-nc-sa/4.0/deed.zh-hans",
  since: "2026-03-07",
} as const

export const NAVIGATION = [
  { href: "/blog", label: "文章" },
  { href: "/tags", label: "分类" },
  { href: "/projects", label: "项目" },
  { href: "/friends", label: "友链" },
  { href: "/about", label: "关于" },
]

export const SOCIALS: { href: string; label: string; icon: SvgComponent }[] = [
  { href: "https://github.com/Krits03", label: "GitHub", icon: GitHub },
  { href: "mailto:me@wkr-dev.top", label: "Email", icon: Email },
  { href: "/rss.xml", label: "RSS", icon: RSS },
]
