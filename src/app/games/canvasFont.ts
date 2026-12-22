// canvas 的 font 不解析 CSS 变量，写 var() 会整条失效并退回 10px，这里用具体字体名
const FAMILY = '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", system-ui, sans-serif';

export const canvasFont = (size: number, weight: 400 | 500 | 600 | 700 = 600) => `${weight} ${Math.round(size)}px ${FAMILY}`;
