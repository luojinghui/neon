# 烟花音效来源

以下 Wikimedia Commons 录音的文件页均标为 Public domain（公有领域），核对日期为 2026-12-12。

- [Fireworks nijmegen 2009](https://commons.wikimedia.org/wiki/File:Fireworks_nijmegen_2009.ogg)，lezer。截取约 75.85、98.12、106.95 和 189.62 秒处的爆响与环境回声。
- [Part of fireworks](https://commons.wikimedia.org/wiki/File:Part_of_fireworks.ogg)，stephan。截取约 17.70、20.49 和 23.11 秒处的低频部分。
- [Fireworks](https://commons.wikimedia.org/wiki/File:Fireworks.ogg)，Stephan。截取约 92.47 和 100.92 秒处的高频瞬态。

bloom-0 至 bloom-3 为上述片段经剪辑、变速、分频、混音后，加入合成余响及不规则爆裂声制作的四种音色。升空声由 Web Audio 实时合成。文件以 32 kHz 单声道 MP3 随站点分发，播放时按位置混入立体声。

## 内置配乐

`starlight.mp3` 是使用 OpenAI Sound 为新版烟花秀生成的原创钢琴与弦乐配乐。剪去末尾静音后，导出为 120 秒、32 kHz、96 kbps 的立体声 MP3。许愿前的乐段在约 101 秒处收束，102 秒起的尾奏留给许愿后的齐放与落款。替换音源时需同步检查 `stage/band.ts` 中的分段时间。
