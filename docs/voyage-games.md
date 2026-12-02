# 星游 · 守住最后一盏灯

游戏可从 `/games/beacon` 和星球聊天室的星游小窗进入。灯塔场景使用随主题绘制的 SVG，不请求外部图片或字体。

| 入口 | 玩法 |
| --- | --- |
| `/games/beacon` | 在四个灯座建造、升级脉冲、霜环和棱镜灯；每两点能量可建造或升级一次。五波之间获得补给，切到后台或最小化小窗会暂停推进。 |

规则回归：`pnpm test:voyage`。启动自定义服务后，设置 `VOYAGE_QA_URL`（默认 `http://127.0.0.1:3146`）、`PLAYWRIGHT_MODULE_PATH` 和可选的 `CHROMIUM_EXECUTABLE_PATH`，执行 `pnpm test:voyage:browser`。浏览器回归会创建临时测试星球，请指向本地服务和隔离的数据文件。
