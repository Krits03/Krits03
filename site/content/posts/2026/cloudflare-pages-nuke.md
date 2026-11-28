---
title: 删掉Cloudflare Pages 部署>100的项目
description: 删一个不用的 Pages 项目，控制台没反应、API 报错——部署超过 100 个就删不掉。写两个 Bash 脚本清到 100 以下，顺手把项目送走。
date: 2026-11-28 19:45:00
updated: 2026-11-28 19:55:00
categories: [技术]
aside: [toc]
tags: [Cloudflare, Pages, CLI, Bash, 运维]
---

想删掉一个已经停用的 Pages 项目，点了删除按钮，转了几圈，然后什么都没发生。

换到 CLI 上试，同样失败。翻官方文档才看到一句轻描淡写的说明：**项目部署数超过 100 个时，无法删除该项目**，Cloudflare 团队已知，正在跟进。

也就是说，删不掉不是权限问题、不是缓存问题，是产品限制。官方给的变通办法只有一个：先把部署一个个删到 100 以下。

## 现场：118 个部署

出问题的是 `site` 这个项目（曾经挂在 blog-ykb.pages.dev）。数字不用猜，接口直接给：

```bash
cf pages deployments list --project-name site --per-page 1 2>&1 \
  | sed -n 's/^result_info: //p' | jq -r '.total_count'
# 118
```

拆开看更清楚：

```bash
for e in production preview; do
  echo -n "$e: "
  cf pages deployments list --project-name site --env $e --per-page 1 2>&1 \
    | sed -n 's/^result_info: //p' | jq -r '.total_count'
done
# production: 116
# preview: 2
```

116 个生产部署，106 个 success、7 个 failure、还有 5 个一直卡在 `queued`（`started_on` 是 `null`）。这个项目的构建队列其实早就坏了，只是没人注意。

## 手动删是不现实的

118 个部署，每个都要点进详情、点删除、确认一遍，列表还 25 个一页。删到第 20 个的时候人已经麻了，而且极易误删当前正在服务的那个。

所以写脚本。但在动手之前，有几条线必须先划好：

1. **只留当前生产部署。** 判断依据是 `cf pages get` 返回的 `canonical_deployment`，不是 `latest_deployment`——后者可能是个排队中、甚至已经失败的部署。认不出来就直接退出，一个都别删。
2. **每轮重新拉第一页。** 删掉一批之后，原来的第 2 页会整体前移，按页码翻着删必然漏。每轮都取 `page=1`，删到总数降到目标为止。
3. **限流 + 失败即停。** 并发删 4 个，任何一个失败就停在这一批之后，不继续往下滚。
4. **默认 dry-run。** 不显式设 `DRY_RUN=0` 就只打印清单，什么都不动。

## 顺手踩到的几个 cf CLI 坑

这台机器上的 `cf` 是 1.0.0-rc.x，和网上抄来的老写法差别不小：

| 现象 | 原因 |
| --- | --- |
| `Unknown command: project` | 新版没有 `cf pages project` 子命令，直接 `cf pages list` / `get` / `delete` |
| `[8000024] Invalid list options` | `--per-page` 上限是 **25**，传 100 直接 400 |
| 管道里 jq 报 `Invalid numeric literal` | 输出走 **stderr**，首行是 `result_info: {...}`，得先剥掉 |
| 加了 `-q` 列表就空了 | `-q` 会把 deployments list 的输出吞掉 |
| 认错"当前部署" | 列表里的 `aliases` 全是空数组，只能靠 `canonical_deployment` 判断 |

第一条坑很典型：文档和教程里的命令是 `cf pages deployments delete <id> --project-name <p>`，新版仍然支持，但项目级的命令改名了。照着旧文盲敲，第一步就卡住。

## 跑起来

先 dry-run，确认它认对了生产部署、删的也都不是它：

```bash
pages-prune site
# 保留生产部署: 0524434f-f3f5-48f0-9347-43694b53a533
# [dry-run] 共 118 个，本轮将删 24 个:
#   d7be09a4-b4c5-4803-9fc5-fccbbc14f88e
#   9f4cf787-4cda-465d-beba-c60eca3ac941
#   ...
```

确认无误再真删：

```bash
DRY_RUN=0 pages-prune site
```

五轮下来：

```text
轮次 1: 删除 24 个（累计 24，剩余 94）
轮次 2: 删除 24 个（累计 48，剩余 70）
轮次 3: 删除 24 个（累计 72，剩余 46）
轮次 4: 删除 24 个（累计 96，剩余 22）
轮次 5: 删除 21 个（累计 117，剩余 1）
完成: 共 1 个部署（<= 1），已删除 117
```

117 个部署，零失败。剩下那 1 个就是 `0524434f`。

到这一步，项目已经可以删了：

```bash
cf pages delete site --force
```

删完验证一下，不放心就两处都看：

```text
$ cf pages get site
[8000007] Project not found.

$ curl -o /dev/null -w '%{http_code}\n' https://xxxxxxx.pages.dev
000
```

项目没了，域名也不再解析。

## 删之前要想清楚的代价

删项目不是删部署，它一次性带走：部署历史（包括所有回滚目标）、环境变量、自定义域名绑定、构建配置、GitHub 集成。

我这次的场景是确定不要了，所以接受这个代价。如果你只是"部署太多"，更稳妥的选择是只跑 `pages-prune`，把项目留下来——清理完照样能继续部署。

真要重建的话，步骤是：新建同名项目 → 重新绑定仓库（`root_dir: site`、`pnpm generate`、输出 `dist`）→ 补回环境变量（`NODE_VERSION=22.23.4`、`API_KEY`、`SHOW_LINK=false`）。GitHub 那边不用动，但 Cloudflare 侧的集成得重新装。

## 复盘

- **Preview 部署是会无限长的。** 这个项目 `preview_deployment_setting: all`，每次 push 都产出一个新的 preview 部署，加上主分支的生产部署，两三个月就过百了。定期清一次，或者把 preview 限制到指定分支，比事后抢救省事。
- **卡住的构建会把数字撑大。** 那 5 个永远 `queued` 的部署，不清理就永远算在 100 里，还挡着队列。删除它们顺带把队列清了。
- **破坏性脚本的默认值应该是安全。** dry-run 默认开、认不出目标就退出、失败即停——这三条让我在真删之前先看了一眼清单，省掉一次事故。

> 顺带一提，这套流程后来被压成了一个命令 `pages-nuke`：清部署 → 复查数量 → 手输项目名确认 → 删项目。日常只用一句 `DRY_RUN=0 pages-nuke <project>`。

## 源码

### pages-prune

只清旧部署，保留当前生产部署，默认 dry-run。

```bash
#!/usr/bin/env bash
# 批量删除 Cloudflare Pages 项目的旧部署（适配 cf 1.0.0-rc.x，per_page 上限 25）
# 用法: pages-prune <project> [keep_extra] [throttle]
#   keep_extra : 除当前生产(canonical)部署外，额外保留的最新部署数，默认 0
#   throttle   : 并发删除数，默认 4
#   DRY_RUN=1（默认）只列出要删的；DRY_RUN=0 才真删
set -uo pipefail

usage() {
  cat <<'EOF'
pages-prune — 批量删除 Cloudflare Pages 项目的旧部署

用法:
  pages-prune <project> [keep_extra] [throttle]
  pages-prune -h | --help

参数:
  project      Pages 项目名（cf pages list 里的 name）
  keep_extra   除当前生产部署(canonical_deployment)外，额外保留的最新部署数，默认 0
  throttle     并发删除数，默认 4

环境变量:
  DRY_RUN=1    默认。只列出本轮会删哪些部署，不动线上
  DRY_RUN=0    真正执行删除

示例:
  pages-prune site                  # 先看清单
  DRY_RUN=0 pages-prune site        # 只保留生产部署
  DRY_RUN=0 pages-prune site 3 8    # 额外保留 3 个较新部署，并发 8

保护:
  - 认不出当前生产部署时直接退出，一个都不删
  - 任一删除失败则在该批次后停止
  - 每轮从第 1 页重新拉取列表，不受删除导致的翻页漂移影响
EOF
}

case "${1:-}" in -h|--help|"") usage; [[ -z "${1:-}" ]] && exit 1; exit 0;; esac

PROJECT="$1"
KEEP="${2:-0}"
THROTTLE="${3:-4}"
DRY="${DRY_RUN:-1}"

json() { sed -n '/^[\[{]/,$p'; }

canon="$(cf pages get "$PROJECT" 2>&1 | json \
  | jq -r '.canonical_deployment.id // .latest_deployment.id // empty' | head -1)"
if [[ -z "$canon" ]]; then
  echo "FATAL: 无法识别 $PROJECT 的当前生产部署，未做任何删除。" >&2
  exit 1
fi
echo "保留生产部署: $canon"

removed=0; round=0
while :; do
  round=$((round+1))
  [[ $round -gt 60 ]] && { echo "FATAL: 轮次过多，停止" >&2; exit 1; }

  out="$(cf pages deployments list --project-name "$PROJECT" --per-page 25 --page 1 2>&1)"
  total="$(printf '%s\n' "$out" | sed -n 's/^result_info: //p' | jq -r '.total_count // empty')"
  [[ -z "$total" ]] && { echo "FATAL: 取部署列表失败:" >&2; echo "$out" >&2; exit 1; }

  target=$((KEEP + 1))
  if (( total <= target )); then
    echo "完成: 共 $total 个部署（<= $target），已删除 $removed"
    break
  fi

  mapfile -t ids < <(printf '%s\n' "$out" | json \
    | jq -r --arg c "$canon" --argjson k "$KEEP" \
        '[.[] | select(.id != $c)] | .[$k:] | .[].id')

  (( ${#ids[@]} == 0 )) && { echo "FATAL: 无可删项但 total=$total，停止" >&2; exit 1; }

  if [[ "$DRY" == "1" ]]; then
    echo "[dry-run] 共 $total 个，本轮将删 ${#ids[@]} 个:"
    printf '  %s\n' "${ids[@]}"
    echo "[dry-run] 结束（设 DRY_RUN=0 执行）"
    exit 0
  fi

  printf '%s\n' "${ids[@]}" > /tmp/prune-batch.$$
  if ! xargs -r -P "$THROTTLE" -a /tmp/prune-batch.$$ -I{} bash -c '
        if cf pages deployments delete "$1" --project-name "$2" --force --allow-aliased >/dev/null 2>/tmp/prune-err.$$; then
          echo "ok $1"
        else
          echo "FAIL $1: $(tr -d "\n" </tmp/prune-err.$$ | cut -c1-200)"
          exit 255
        fi' _ {} "$PROJECT"; then
    echo "FATAL: 删除失败，按计划在当前批次后停止。" >&2
    exit 2
  fi
  n=${#ids[@]}
  removed=$((removed+n))
  echo "轮次 $round: 删除 $n 个（累计 $removed，剩余 $((total-n))）"
  rm -f /tmp/prune-batch.$$
done
```

### pages-nuke

一条命令走完「清旧部署 → 删项目」，依赖上面的 `pages-prune`。

```bash
#!/usr/bin/env bash
# 一条命令走完：清旧部署 → 删 Pages 项目（应对 >100 部署无法删除的问题）
set -uo pipefail

usage() {
  cat <<'EOF'
pages-nuke — 清旧部署 → 删 Pages 项目（解决部署 >100 导致项目删不掉）

用法:
  pages-nuke <project> [keep_extra]
  pages-nuke -h | --help

参数:
  project      Pages 项目名
  keep_extra   清理时额外保留的最新部署数，默认 0（只留当前生产部署）

环境变量:
  DRY_RUN=1    默认。走一遍流程并打印清单，不删任何东西
  DRY_RUN=0    真删；删项目前需手输项目名确认

示例:
  pages-nuke site
  DRY_RUN=0 pages-nuke site

流程与保护:
  1) 调 pages-prune 清旧部署（保留 canonical 生产部署）
  2) 复查部署数，仍 >100 或读取失败则拒绝删项目
  3) 手输项目名确认后才 cf pages delete <project> --force

注意: 删项目会永久丢失部署历史、环境变量、自定义域名绑定；
      GitHub 自动部署需之后重新创建项目并重新绑定。
EOF
}

case "${1:-}" in -h|--help|"") usage; [[ -z "${1:-}" ]] && exit 1; exit 0;; esac

PROJECT="$1"
KEEP="${2:-0}"
DRY="${DRY_RUN:-1}"
PRUNE="${PRUNE_BIN:-$HOME/.local/bin/pages-prune}"

[[ -x "$PRUNE" ]] || { echo "找不到 $PRUNE" >&2; exit 1; }

echo "== 1/2 清理 $PROJECT 的旧部署 =="
DRY_RUN="$DRY" "$PRUNE" "$PROJECT" "$KEEP" 4 || exit $?

if [[ "$DRY" == "1" ]]; then
  echo "== 2/2 [dry-run] 之后将执行: cf pages delete $PROJECT --force =="
  exit 0
fi

left="$(cf pages deployments list --project-name "$PROJECT" --per-page 25 --page 1 2>&1 \
  | sed -n 's/^result_info: //p' | jq -r '.total_count // empty')"
if [[ -z "$left" ]] || (( left > 100 )); then
  echo "FATAL: 部署数仍为 ${left:-未知}（>100 或读取失败），不删项目。" >&2
  exit 1
fi
echo "剩余部署 $left 个，准备删除项目 $PROJECT"

read -r -p "永久删除项目 $PROJECT 及其所有配置，输入项目名确认: " ans
[[ "$ans" == "$PROJECT" ]] || { echo "未确认，已取消（部署清理已生效）。"; exit 1; }

echo "== 2/2 删除项目 =="
cf pages delete "$PROJECT" --force
if cf pages get "$PROJECT" >/dev/null 2>&1; then
  echo "警告: 项目仍存在" >&2; exit 2
fi
echo "完成: $PROJECT 已删除"
```

## 参考

- Cloudflare Pages 文档中 "Delete a project with a high number of deployments" 一节：<https://developers.cloudflare.com/pages/>
- `cf pages deployments delete --help`、`cf pages get --help`（1.0.0-rc.6 实测）
