---
title: "自建服务的最小安全清单：反代、TLS、限流与备份"
description: "把服务放到公网上之前，我会逐条过一遍这份清单——不追求绝对安全，但要把最常见的低级错误挡在门外。"
date: 2026-12-06
authors:
  - wkr
tags:
  - 安全
  - 技术
---

自建服务最危险的时刻，往往不是被精细攻击，而是「先跑起来再说」的那半小时：端口直接裸奔、用了默认密码、忘了开自动更新。与其记一堆攻防技巧，不如把最容易漏掉的几件事做成清单，每次上线前照着过一遍。

## 1. 不要直接暴露应用端口

应用只监听本地回环地址，由反向代理统一处理公网流量、TLS 与压缩：

```nginx title="只让反代访问本地服务"
server {
    listen 80;
    server_name example.kr-zhan.top;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    server_name example.kr-zhan.top;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

应用侧用 `--host 127.0.0.1` 或配置绑定地址，确保就算防火墙规则被误改，端口也不会直接暴露到公网。

## 2. TLS 自动续期并验证

证书过期比没证书更常见。用 Caddy 可以几乎零配置地自动申请与续期：

```text title="Caddy 反向代理示例"
service.kr-zhan.top {
    reverse_proxy 127.0.0.1:3000
    encode gzip zstd
}
```

如果用 Nginx + Certbot，记得加一条定时任务，并**真的测过一次续期 dry-run**，而不是等三个月后收到一封过期告警。

:::warning[别把 443 之外的管理口映射到公网]
数据库、Redis、Docker Remote API、面板后台都属于「一旦暴露就很麻烦」的服务。需要远程管理时走 SSH 隧道或 WireGuard/Tailscale，不要图省事直接映射端口。
:::

## 3. 给会写数据的接口加限流

评论提交、登录、表单这类接口是刷子最爱光顾的地方。以 Nginx 为例，对提交路径做一层粗略限速：

```nginx
limit_req_zone $binary_remote_addr zone=submit:10m rate=5r/m;

location /api/comment {
    limit_req zone=submit burst=3 nodelay;
    proxy_pass http://127.0.0.1:3000;
}
```

再配合 Cap 这类轻量人机验证，能挡掉绝大多数无脑脚本，又不必引入沉重的第三方验证码服务。

## 4. 日志、更新与备份

这三件事平时最容易被忽略，出事时却最救命：

| 项目 | 最低要求 | 检查频率 |
| --- | --- | --- |
| 系统更新 | 开启自动安全更新 | 每周看一次失败日志 |
| 访问日志 | 保留至少 30 天，定期轮转 | 每月抽查异常 UA |
| 数据备份 | 自动 + 异地 + 可恢复演练 | 每季度恢复一次 |

**备份一定要验证能否恢复**。没演练过的备份，本质上只是「希望它有用」的一堆文件。

## 5. 一条最小清单

- [ ] 应用只监听 `127.0.0.1`，公网流量统一走反代
- [ ] HTTPS 强制跳转，证书自动续期且测过续期
- [ ] 管理端口不直接暴露，远程访问走 VPN 或隧道
- [ ] 写接口有限流 + 人机验证
- [ ] 使用最小权限账号，禁用密码登录改用密钥
- [ ] 有自动备份，并且做过至少一次恢复演练

安全不是一次配置完就结束的状态，而是一组不断复查的习惯。把上面这几条固定下来，已经足以避开个人自建服务里 90% 的坑。
