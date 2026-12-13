# 一起 · 双人同步看听

从星球单聊的输入工具区打开「一起」，对方固定为当前聊天对象。群组不支持，即使只有两名成员。双方都要进入同一聊天。对方暂时不在线时，可把邀请文字填入草稿，确认后再发送。

## 双方的权利

1. 选择一个视频、至多 30 张照片、一首本地歌曲。发出前标明总量、接收者、可能走 TURN 和可保留完整原件（包括照片定位等元数据）。仅分享有权发送的内容。邀请 2 分钟过期，对方同意前不建连。不申请相机，语音另行点击开启。
2. 本地文件先完整传输，双方可以下载原件，不作阅后即焚承诺。使用有序可靠 DataChannel、背压、逐块 SHA-256 校验，总量先限 256 MiB，文件就绪后再解码。协商失败、格式不兼容时明确提示。双方可控，播放/拖动/翻页以服务器确认顺序为准。语音与标注不写入原件。
3. 在照片上或暂停的视频帧上点按、画线。按媒体内容矩形归一化，两端相同，保留页码与时间，支持撤销、清除。可保存带标记的画面 PNG。双方都可以收藏时间点、发送表情，回看收藏，独立静音。媒体区可以收起，聊天不离开。
4. 音乐默认选择本地音频，支持 MP3、M4A、WAV、OGG 和 WebM。在线曲库入口暂时关闭。确认来源可用且符合许可后，可在构建时设置 `NEXT_PUBLIC_TOGETHER_ONLINE_MUSIC=true` 恢复入口。
5. 结束时直接返回聊天。需要的原件或标注画面请在结束前主动保存。结束后不再生成票根或总结消息。

## 验收

- 双用户、不同设备宽度。私聊与房间内非受邀用户不能读取或控制，跨房、过期、离开、断线、撤权、中途取消均停止同步。
- 传输完成前不能播放；校验异常不就绪。两端原件一致，支持自动直连或中继和按部署强制 TURN。播放进度、相册序号、画线位置、回看时间点保持一致。
- 本地音乐可传输、播放、暂停和保存。启用在线曲库时另验搜索、共同歌单和切歌。浅色深色、窄屏、键盘焦点可用。
- 已接受的活动断线后保留 30 秒，恢复时重新同步进度。数据通道失效时文件可能重传，详见[连接恢复](planet-connection-recovery.md)。

## 接入说明

- 复用星球的 `/im` 和 `requireJoinedRoom`，只向两个参与 socket 单播。邀请、信令和控制分离，服务端校验参与者、房间、活动 ID、媒体版本、文件清单和标记载荷。以服务端时间和最近一次校时结果同步，播放用短暂预留时间，定时纠偏。本地音视频完整校验并读取元数据后即可报告就绪。单端短暂缓冲不会触发全局暂停。双方就绪后才允许播放，浏览器拦截自动播放时需要再点一次。画线在抬手时提交，另一端同步显示。
- WebRTC 读取已有 `WEBRTC_STUN_URLS`、`WEBRTC_TURN_URLS`、`WEBRTC_TURN_SECRET`、`WEBRTC_RELAY_ONLY`。不要把密钥传到客户端。先用测试部署的 `WEBRTC_RELAY_ONLY=true` 在不同网络上检查两端是否显示「TURN 中继」。走中继会消耗中继流量。无 TURN 时只能尝试直连，配置不完整会明确报错。生产使用 HTTPS。
- 媒体以 16 KiB 分片发送，每 1 MiB 确认一次 SHA-256。接收方只在完整校验之后创建 File 对象。文件由浏览器管理，可能占用较多内存，当前没有断点续传或可恢复的磁盘缓存。应用不代存原件。退出时丢弃临时引用。
- [Musopen 录音来源](https://archive.org/details/MusopenCollectionAsFlac) 标注 [Public Domain Mark 1.0](https://creativecommons.org/publicdomain/mark/1.0/)。Neon 收录了此合集的 145 条 MP3 元数据，从 [Metadata API](https://archive.org/metadata/MusopenCollectionAsFlac) 按小时后台核对可用性。浏览器直接请求 archive.org 的媒体。访问和下载受来源可用性、地区和当地权利限制。
- 可选 [Jamendo 开发者门户](https://devportal.jamendo.com/) 的只读应用。仅当部署符合 [使用条款](https://devportal.jamendo.com/api_terms_of_use) 和相关曲目授权时，在服务端运行环境或本地 .env.local 配置 `JAMENDO_CLIENT_ID`，重启进程。未配置则不出现该入口。无需客户端密钥、写权限或自建音乐服务器。接口仅接受搜索关键词、页码和已知曲目 ID。禁止用该渠道绕过下载限制。

## 验证命令

```sh
node --test src/server/chat/*.test.js src/server/webrtc/*.test.js src/server/together/*.test.js scripts/webrtc.test.cjs scripts/whiteboard.test.cjs
pnpm build
WEBRTC_TOGETHER_ONLY=1 node scripts/webrtc-browser.cjs
```

浏览器脚本沿用现有 Playwright 测试环境，使用两份独立会话、模拟麦克风、WebM、带 AAC 音轨的 H.264 MP4 和测试音频，默认用真实 WebRTC 直连。可通过测试专用的 `TOGETHER_LOCAL_RELAY` 传入临时 TURN 测试密钥，使用本机 34790 端口的 coturn 强制中继。测试只在允许 WebRTC 且支持本机回环通信的环境运行。
