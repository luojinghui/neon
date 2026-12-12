# Neon Web

## 开发

```bash
$ pnpm start
```

- 首次配置或更换电脑见 [本地开发配置清单](docs/local-development-setup.md)。
- Windows 自动初始化见 [Windows 本地开发](docs/windows-dev-codex.md)。

## 构建

```bash
$ pnpm build
```

## 安全

- GitHub Actions、服务器最小权限用户、SSH key 与 Secrets 配置见
  [安全部署配置](docs/secure-deployment.md)。
- STUN 服务配置、公网验证与日常运维见 [STUN 运维记录](docs/stun-server.md)。

## PWA

- 安装配置、主题色、图标生成和设备验收见 [PWA 外观与安装](docs/pwa.md)。

## 云传接力

- 多台设备配对、剪贴板共享、文件直传和网络要求见 [云传接力](docs/cloud-relay.md)。

## 星球通话

- 音视频模块、交互、TURN 部署和设备验收见 [星球音视频通话](docs/planet-calls.md)。

## 星河聊天与个人中心

- [产品设计](docs/unified-chat-design.md) · [聊天、联系人与通知](docs/direct-messages.md) · [一起](docs/together.md)。

## MCP

- 用户只需个人中心 UUID，配置 `https://luojh.com/mcp` 即可使用云传、广场、星河四个工具，发布后返回可复制链接，见 [MCP 集成指南](public/mcp.md)；网站部署说明见 [MCP 接入与部署](docs/mcp.md)。
