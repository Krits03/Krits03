import type { SvgComponent } from "astro/types"
import Email from "@/assets/icons/email.svg"
import GitHub from "@/assets/icons/github.svg"
import RSS from "@/assets/icons/rss.svg"

export const SITE = {
  title: "Kr.Zhan",
  description: "wKr 的个人博客，分享知识，一名开源爱好者。",
  locale: "zh-CN",
  dir: "ltr",
  defaultPageImage: "/static/opengraph-image.png",
  defaultPostImage: "/static/1200x630.png",
} as const

export const NAVIGATION = [
  { href: "/blog", label: "博客" },
  { href: "/about", label: "关于" },
  { href: "/links", label: "友链" },
]

export const SOCIALS: { href: string; label: string; icon: SvgComponent }[] = [
  { href: "https://github.com/Krits03", label: "GitHub", icon: GitHub },
  { href: "mailto:me@wkr-dev.top", label: "Email", icon: Email },
  { href: "/rss.xml", label: "RSS", icon: RSS },
]
