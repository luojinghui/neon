# 云记与通用文档查看器

个人中心的 `/profile?section=notes` 只向本人展示云记。文档默认私有，开启分享后，持有链接的人可以通过 `/notes/[token]` 读取当前内容。关闭分享或删除文档后，旧链接失效。重新开启会生成新链接。已被他人读取的内容无法收回。

## 入口与编辑

- 业务附件使用 `@/components/documents` 的 `DocumentAttachment`。待发送附件传入 `file` 和 `replace`，编辑会更新待发送文件。已发布的同源附件传入 `url`，用户可先存入自己的云记再编辑。
- `DocumentViewer` 默认阅读，点笔形图标进入编辑。暂停输入 700 毫秒、退出编辑或离开页面时尝试保存。版本冲突可以另存副本。保存失败时尝试在当前标签页的 sessionStorage 留下草稿。
- HTML 在隔离框架内展示静态内容。脚本、外部资源和表单提交均被禁用。仅显示内嵌的常见位图，外部图片使用占位。文档下载会保留原文件中未编辑的部分，包括脚本。
- Markdown 支持直接编辑文本与表格，代码块保留原样。JSON 采用树形视图，过大、过深或格式异常时切换到带校验的文本框。

## 运行和备份

使用 Node.js 24 内置 SQLite。数据库位于用户资料文件 `USER_PROFILE_DATA_FILE` 所在目录下的 `notes/library.sqlite`。部署时将这个目录置于持久化存储，备份时使用 SQLite 在线备份或停写后复制，并一同保留用户资料。身份校验沿用站点现有的浏览器 UUID，清除浏览器数据前应先备份身份。

每篇 UTF-8 文档最多 5 MiB，每个用户最多 100 MiB、1000 篇。服务端接口挂载在 `/api/notes`，代理需要允许 JSON 请求体和 PATCH、DELETE 方法。

## 验证

- `pnpm test:notes` 在临时目录验证持久化、权限、分享撤销及版本冲突。
- 启动使用独立数据目录的本机服务后，运行 `NOTES_QA_URL=http://127.0.0.1:3106 pnpm test:notes:browser`。可用 `CHROMIUM_EXECUTABLE_PATH` 指定 Chromium。测试会创建临时用户和文档。
