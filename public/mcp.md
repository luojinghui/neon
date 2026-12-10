# luojh.com MCP 集成指南

使用 MCP，可以让 AI 帮你发布云传、读取云传、发布广场和发布星河。发布成功后，AI 会直接给出可复制的分享链接。

服务地址固定为 **`https://luojh.com/mcp`**，本文档地址为 **`https://luojh.com/mcp.md`**。你只需填写自己的 **UUID**，不需要配置数据库、服务器目录或共享令牌。支持远程 HTTP 的客户端不需要在本机运行网站或安装 Node.js。

## 1. 获取自己的 UUID

1. 打开 [luojh.com](https://luojh.com)，进入自己的个人中心。
2. 在「资料」页找到 UUID，点击「复制」。
3. 将下方配置中的「替换为自己的UUID」换成复制的值。

必须使用 luojh.com 上的个人资料 UUID，本地测试网站或其他设备的身份可能不同。UUID 是你的身份凭据，请只保存在自己的客户端配置中，不要公开。

## 2. 配置 MCP 客户端

### Cursor 等使用 mcpServers 的客户端

```json
{
  "mcpServers": {
    "luojh": {
      "url": "https://luojh.com/mcp",
      "headers": {
        "Authorization": "Bearer 替换为自己的UUID"
      }
    }
  }
}
```

`Bearer` 后保留一个空格，只替换 UUID。保存后重新连接或启用 `luojh`，应出现下方四个工具。参见 [Cursor 官方 MCP 配置](https://cursor.com/docs/mcp)。

### VS Code 使用 servers 的配置

在 `.vscode/mcp.json` 或用户 MCP 配置中加入：

```json
{
  "servers": {
    "luojh": {
      "type": "http",
      "url": "https://luojh.com/mcp",
      "headers": {
        "Authorization": "Bearer 替换为自己的UUID"
      }
    }
  }
}
```

不要混用 `servers` 与 `mcpServers` 两种顶层格式。参见 [VS Code MCP 文档](https://code.visualstudio.com/docs/agent-customization/mcp-servers)。

## 3. 功能一览

| 模块 | 工具 | 功能 | 有效期 | 可复制内容 `copyText` |
| --- | --- | --- | --- | --- |
| 云传 | `publish_cloud` | 发布文字、图片和附件 | 7 天 | 查看密码 + 链接 |
| 云传 | `read_cloud` | 凭查看密码读取正文和附件 | — | 查看密码 + 链接 |
| 广场 | `publish_plaza` | 公开发布文字、图片和附件 | 7 天 | 广场分享链接 |
| 星河 | `publish_moment` | 以自己的身份发布一条星语，支持图片、视频和附件 | 长期 | 星语详情链接 |

所有请求都用配置中的 UUID 确认身份，无需每次向 AI 提供。星河作者自动使用该 UUID 对应的个人资料。云传的「查看密码」只用于读取某条云传，与个人 UUID 无关。

可以直接对 AI 说：

- 「用 luojh 把这段文字发布到云传，给我复制链接。」
- 「用 luojh 读取查看密码为 abcd 的云传，并查看其中的图片。」
- 「把这段文字和附件发布到 luojh 广场，把链接给我。」
- 「用 luojh 在我的星河发布这段文字和图片。」

发布会创建真实内容，重复发布会产生多条记录。广场和星河所有访客可见。

## 4. 发布后复制链接

三个发布工具都会返回 `viewUrl` 和 `copyText`，与网站上「复制链接」按钮得到的内容一致：

| 模块 | `viewUrl` 格式 | `copyText` 示例 |
| --- | --- | --- |
| 云传 | `https://luojh.com/cloud?pwd=<密码>` | `云传查看密码：abcd`<br>`链接：https://luojh.com/cloud?pwd=abcd` |
| 广场 | `https://luojh.com/cloud?tab=plaza&id=<消息ID>` | `https://luojh.com/cloud?tab=plaza&id=Ab3dE5fG` |
| 星河 | `https://luojh.com/moments/<星语ID>` | `https://luojh.com/moments/<星语ID>` |

服务会提示 AI 在发布成功后把 `copyText` 单独放进代码块原样展示，在多数客户端中点击代码块的复制按钮即可复制。MCP 服务运行在远端，不会直接写入你的系统剪贴板。若 AI 没有展示链接，可以追问「把 copyText 给我」。

## 5. 工具参数

### 发布云传、广场或星河

三个发布工具输入格式相同，文字和文件至少提供一项：

```json
{
  "text": "项目说明和附件",
  "files": [
    {
      "name": "说明.txt",
      "mimeType": "text/plain",
      "data": "aGVsbG8="
    }
  ]
}
```

只发布文字时可省略 `files`。`data` 是完整文件字节的标准 Base64，不能带 `data:` 前缀、空格或换行。附件需要由客户端或 AI 读取并编码；只提供本机路径或外部图片链接不会自动上传。

发布到星河时，`image/jpeg`、`image/png`、`image/webp`、`image/gif` 作为图片展示，`video/mp4`、`video/webm`、`video/quicktime` 作为视频展示，其余类型作为普通附件。

### 返回结果

| 工具 | 主要字段 |
| --- | --- |
| `publish_cloud` | `password`、`messageId`、`expiresAt`、`files`、`viewUrl`、`copyText` |
| `publish_plaza` | `messageId`、`expiresAt`、`files`、`viewUrl`、`copyText` |
| `publish_moment` | `id`、`author`、`media`、`attachments`、`createdAt`、`viewUrl`、`copyText`、`apiUrl` |

### 凭密码读取云传

```json
{
  "password": "abcd",
  "includeFileContent": true
}
```

查看密码为 2–4 位字母或数字，不区分大小写。网站上传时可选 2–4 位密码，MCP 发布时自动生成 4 位密码。`includeFileContent` 默认 false，只返回正文与附件链接；设为 true 时同时返回完整内容：PNG/JPEG/GIF/WebP 以图片返回，其余以内嵌资源返回，展示效果取决于客户端。

## 6. 仅支持 stdio 的客户端

可使用项目提供的远程桥接脚本。获取 Neon 项目并安装依赖，准备 Node.js 20 或更新版本，然后配置：

```json
{
  "mcpServers": {
    "luojh": {
      "command": "node",
      "args": ["C:/path/to/neon/scripts/neon-mcp.cjs"],
      "env": {
        "NEON_UUID": "替换为自己的UUID"
      }
    }
  }
}
```

脚本路径按实际位置填写。脚本默认连接 `https://luojh.com/mcp`，不连接本机数据库。支持 HTTP 的客户端优先使用第 2 节配置。

当前使用 UUID 请求头认证，没有 OAuth 登录页面。只接受 OAuth、且不支持自定义请求头或 stdio 的客户端暂时无法接入。

## 7. 限制

- 每次最多 9 个文件，单个最多 16 MiB，解码后合计最多 32 MiB。
- 云传和广场正文最多 100000 字符，星河正文最多 10000 字符。
- 星河 JPEG/PNG/WebP 单张最多 12 MiB；GIF、视频及其他附件同时受 MCP 单个 16 MiB 限制。
- 文件名不能包含目录、连续 `..` 或控制字符；星河附件名称最多保留 120 字符。
- 读取完整附件同样受单个及合计大小限制，大文件请关闭 `includeFileContent`，通过附件链接下载。
- 客户端可能有更小的消息限制，大文件更适合使用链接。

## 8. 常见问题

| 现象 | 处理方式 |
| --- | --- |
| 401，身份无效 | 重新到 luojh.com 个人中心复制 UUID；检查 `Bearer` 后的空格 |
| 404，MCP 服务未启用 | 网站版本未更新或服务已关闭，联系网站维护者 |
| 403，来源或 Host 不允许 | 检查地址是否为 `https://luojh.com/mcp` |
| 云传内容未找到 | 检查查看密码，内容可能已超过 7 天 |
| 工具没有收到文件 | 确认客户端已把文件真实字节编码放入 `files[].data` |
| 发布成功但没看到链接 | 让 AI 展示结果中的 `copyText` 或 `viewUrl` |
| 网络中断或发布响应丢失 | 先到网站确认是否已发布，再决定是否重发 |

用户配置中不需要填写 `MCP_AUTH_TOKEN`、`MCP_OWNER_UUID`、`MONGODB_URI` 或任何服务器目录。
