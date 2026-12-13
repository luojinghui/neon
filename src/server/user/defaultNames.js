const { randomInt } = require('node:crypto');

// Each row is a style. Columns are independent length buckets, from one to five characters.
const styles = [
  {
    weight: 35,
    names: [
      '屿 岚 澜 川 林 禾 鹿 风 汐 野 雾 森 鲸 竹 雪 鹤 山 溪 松 羽 岛 潮',
      '听澜 见山 南风 林深 清野 鹿鸣 远舟 山眠 归云 轻舟 白露 远山 云川 青屿 见鹿 青岚 春野 岚溪 流萤 暮雪',
      '云深处 云见山 山有木 见南山 南风起 林间鹿 岛屿蓝 山海间 雾里花 林见鹿 鹿与森 山之南 江上月 听雨声',
      '松间听雨 云间拾月 山野来信 林间寻鹿 月下听风 日落山海 花间听雨 山野漫游 云海听风 溪畔拾月 江南听雨 湖畔观星 竹下煮茶',
      '风吹过山野 山野的来信 去山间听雨 山间一朵云 风吹麦浪起 云深不知处 山海皆可期'
    ]
  },
  {
    weight: 30,
    names: [
      '眠 暖 安 夏 晚 浅 念 初 宁 望 微 晴 秋 梦 悠 静 柔',
      '云眠 知夏 初晴 晚宁 知秋 浅夏 初见 念安 温言 向晚 南栀 亦然 沐光 云舒 如初 清欢 余温',
      '晚风眠 风知意 等风来 听风吟 夏未央 春日迟 风不语 云知秋 花未眠 晚来风 风入怀 夏日晴',
      '晚风知意 月色温柔 南风有信 清风不语 山海如初 晚霞成诗 森林未眠 微光可期 春日来信 夏夜未眠 清风入怀 春风有约 暮色温柔 晚风轻语 等晚风来',
      '晚风与星河 等一场花开 风里有诗句 与晚风同行 落日与晚霞 春天的回信 等风也等春 晚风轻轻吹'
    ]
  },
  {
    weight: 25,
    names: [
      '星 月 光 云 辰 曦 夜 晨 暮 夕 曜 霞 晖',
      '星野 晚星 月白 星眠 星屿 星晚 月隐 晨曦 星海 星河 星云 月影 极光 星尘 月湾',
      '月见川 星落野 小星屿 星与月 月下眠 沐星光 星河里 望星辰 追光者 月半弯 星野川 云间客',
      '星河来信 银河日记 星光入梦 星野诗人 月光信使 星辰有约 银河过客 星河漫游 星海拾光 银河入梦 星海旅人 月球漫游 宇宙回声',
      '住在月亮上 去银河看海 星星睡着了 藏一颗星星 星河入梦来 月光收藏家 来自小星球 银河里的猫 想去看星星 借一点月光'
    ]
  },
  {
    weight: 5,
    names: [
      '白 予 墨 青 南 归 舟 远 言 诗 序 简 弦',
      '屿白 予安 青禾 书言 江晚 若水 亦安 初白 晚宁 归舟 清禾 望舒 知意',
      '林知夏 江晚舟 许清欢 暮云间 月初白 晚归人 林知意 许知夏',
      '云舒月白 白露为霜 清风徐来 轻舟已过 云淡风轻',
      '明月照松间 海上生明月 清泉石上流 一叶小轻舟'
    ]
  },
  {
    weight: 5,
    names: [
      '欢 甜 闲 糖 橙 茶 桃 满',
      '小满 云朵 鹿屿 晴天 午后 微甜 慢慢 好梦 欢喜 小岛 橘子 白茶 奶糖',
      '云朵朵 白日梦 云小满 小月亮 小宇宙 橘子海 小鹿鹿',
      '人间小满 海盐微风 云朵收藏 月亮邮局 橘子星球 小岛日记 收藏月光',
      '月亮不打烊 云朵收藏家 月亮便利店 人间好时节 写信给月亮'
    ]
  }
];
const lengthWeights = [5, 30, 30, 25, 10];

const words = text => text.split(' ');
const places = words('山间 山野 山中 山南 湖畔 溪畔 江畔 海边 岸边 江南 南岸 海上 松间 林间 竹下 树下 花间 柳下 窗前 檐下 庭前 桥上 舟中 小院 长街 古巷 云间 云端 雾里 山谷 小岛 林中 村口 田间 河畔 山顶 山城 海岛 西窗 东篱 南山');
const scenes = words('山野 青山 远山 云海 森林 海岸 江南 山谷 长夏 初雪 南风 白露 清风 晚风 暮色 春日 夏夜 落日 午后 清晨 星河 银河 星海 月光 星光 星云 极光 月色 晚星 晚霞 小岛 橘子 花海 云朵 星屿 晨雾 烟雨 微风 深秋 初夏 月亮 星空 草原 雪山 海风');
const givenNames = words('知夏 予安 听澜 清禾 亦安 初白 知秋 书言 若水 向晚 晚宁 清欢 星野 远舟 归舟 云舒 望舒 知意 清和 安然 之遥 沐风 初晴 念安 怀瑾 知遥 见山 见鹿 青岚 南枝 予墨 晚舟');
const excluded = new Set(words('夜野 晨辰 夕辰 清晴 微安 亦意 怀意 苍海 青海 南海 北海 春潮来 青山伴我'));
const pools = styles.map(style => style.names.map(text => new Set(words(text))));

// Cross styles only in compatible grammatical slots. Do not splice arbitrary characters.
function combine(style, ...parts) {
  function append(prefix, index) {
    if (index === parts.length) {
      if (!excluded.has(prefix)) pools[style][prefix.length - 1].add(prefix);
      return;
    }
    for (const part of parts[index]) {
      if (![...part].some(char => prefix.includes(char))) append(prefix + part, index + 1);
    }
  }
  append('', 0);
}

// 自然诗意
combine(0, [...'青白远清南北晓暮春秋云晴寒碧苍静'], [...'山川屿岚溪洲湖林松竹野海泉']);
combine(0, places, [...'风雨雪云月星鹿雾花']);
combine(0, ['听'], words('春雨 松涛 潮声 海浪 秋雨'));
combine(0, places, words('听雨 听风 听雪 寻风 寻梦 寻春 看云 望月 观星 看雪 赏月 读诗 写诗 等风 拾光 追云 等晴 听琴 漫步 小憩 看花 听蝉 赏花 听歌 追光 拾月 看日出 看日落 等花开 听风吟 看流星 望星河 等春来 看晚霞 等月升 听雨声'));
combine(0, places, ['一'], words('朵云 片云 缕风 阵风 场雨 场雪 束光 颗星 弯月 盏灯 首诗 支歌 只猫 朵花 片叶'));
combine(0, places, words('一梦 清梦 小记 来信 笔记 随笔 诗人 旅人 旅客 风声 月色 晚风 晨光 星光 微光 落日 夕阳 暮色 细雨 春雨 流萤 白露 初雪 晨雾'));
combine(0, ['看', '等'], places, words('雨落 花开 风起 雪落 云起 日出 月升'));

// 温柔浪漫
combine(1, [...'初知念予向若亦安清浅晚微悠静惜怀'], [...'夏秋晴安宁然意暖月雪雨云梦']);
combine(1, words('晚风 春风 清风 南风 秋风 明月 流云 朝霞 星光 晚霞 初雪 晨曦 暮色 细雨 花香 春潮'), [...'来眠']);
combine(1, ['等'], words('风来 雨落 雪落 花开 潮起 春来 风起 叶落'));
combine(1, scenes, words('来信 有约 如诗 如画 入梦 成诗 寄语 寄梦 物语 絮语 诗篇 随想 序曲 回声 日记 手记 小记 散记 随笔 印象'));
combine(1, scenes, ['与'], words('星河 明月 远山 清风 飞鸟 花海 云朵 晚霞 落日 微光 大海 月亮 流星 晨光 诗歌 春天 夏天 白云 星空'));
combine(1, [...'听见等盼望寻追迎沐揽'], words('春风 晚风 海风 清风'));
combine(1, ['等', '迎', '盼', '遇', '追', '寻', '揽'], words('晨光 星光 月光 落日 晚霞 朝阳 暖阳 微光 春光 晨曦 夕阳 星辰 明月'));
combine(1, ['等', '伴', '随'], words('风来 雨落 雪落 花开 潮起 春来 风起 叶落 云起 月升 日出 星落'));
combine(1, ['写给', '寄给', '遇见', '邂逅', '收藏', '拥抱', '等候'], scenes);

// 星河宇宙
combine(2, [...'星月云夜晨暮晓夕晴晚曦'], [...'光河海影野屿辰岚舟白眠澜']);
combine(2, words('星河 银河 星海 星云 月球 月亮 星空 星野 宇宙'), ['里']);
combine(2, [...'星月云夜暮晚'], givenNames);
combine(2, words('星河 银河 星野 星海 星云 星屿 星原 月球 月海 月湾 宇宙 深空 星际 云端 夜空 天际 星光 月光 极光 星空 星尘 星辰'), words('旅人 旅者 来客 诗人 信使 过客 漫游 漫步 游记 笔记 漫想 电台 来信 物语 回声 日记 绮梦 远行 幻想 序曲 之旅 之歌 漂流 收藏家 观测员 旅行家 漫游者 探险家 旅行者 记录者'));
combine(2, places, ['的'], words('星光 月光 星河 星星 月亮 宇宙 星海 流星 银河 星辰 星空 星云'));
combine(2, ['寄往', '来自', '飞往', '漫游', '路过', '奔赴', '走向', '穿越'], words('银河 星野 星海 星云 星屿 星原 月球 月海 月湾 宇宙 深空 星空 云端 夜空 天际 星河'));

// 简约笔名
combine(3, [...'林江沈苏陆顾许叶程宋温白陈余夏方周唐秦南季舒乔柳黎简田洛安云'], givenNames);
combine(3, words('青山 白云 明月 春风 清风 流云 轻舟 远山 落日 江南'), words('入画 入诗 如故 依旧 悠然 伴我 入梦'));
combine(3, places, words('一首诗 一卷书 一页诗 一幅画 一支曲 一封信'));
combine(3, [...'林江沈苏陆顾许叶程宋温白陈余夏方周唐秦南季舒乔柳黎简'], words('听风吟 见南山 望星河 知春晓 望江南'));

// 生活治愈
combine(4, ['小'], words('星星 月亮 太阳 橘子 云朵 白兔 海豚 鲸鱼 桃子 树叶 石头 花猫 松鼠 青柠'));
combine(4, scenes, words('邮局 电台 小店 旅店 花店 书店 茶馆 驿站 画室 酒馆 小屋 小铺 商店 剧场'));
combine(4, scenes, words('便利店 收藏家 杂货铺 放映厅 咖啡馆 小卖部 图书馆 俱乐部 博物馆 唱片店 甜品店 照相馆 工作室'));

const catalog = pools.map((row, i) => row.map((pool, j) => ({
  featured: words(styles[i].names[j]),
  all: [...pool]
})));

function weightedIndex(weights, draw) {
  let ticket = draw(100);
  return weights.findIndex(weight => (ticket -= weight) < 0);
}

function generateDefaultName(taken = new Set(), draw = randomInt) {
  const style = weightedIndex(styles.map(item => item.weight), draw);
  const length = weightedIndex(lengthWeights, draw);
  const { featured, all } = catalog[style][length];
  // Prefer reviewed examples, then try alternatives without changing either weight.
  if (draw(100) < 40) {
    const name = featured[draw(featured.length)];
    if (!taken.has(name)) return name;
  }
  const start = draw(all.length);
  for (let i = 0; i < all.length; i++) {
    const name = all[(start + i) % all.length];
    if (!taken.has(name)) return name;
  }
  return all[start];
}

module.exports = { catalog, generateDefaultName };
