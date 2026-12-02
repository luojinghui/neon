export const drives = {
  sling: {
    title: '松手过弯', english: 'Slingshot Coast', genre: '单键竞速', location: '白崖海岸',
    tagline: '钩住弯心，在海风里甩出一道弧线',
    briefing: '按住赛道挂索，车头对准方格旗时松手。连续通过五道弯门。',
    control: '按住与松开', goal: '通过 5 道旗门', tone: 'accent'
  },
  rally: {
    title: '后备箱拉力赛', english: 'Precious Cargo', genre: '山路驾驶', location: '松岭公路',
    tagline: '看一眼后备箱，再决定这一脚油门',
    briefing: '按住山路加速，遇到陡坡松手减速，把货物完好送到山顶。',
    control: '油门与滑行', goal: '完成一份订单', tone: 'warning'
  },
  rover: {
    title: '客厅远征队', english: 'Carpet Expedition', genre: '机关探索', location: '午后客厅',
    tagline: '把拖鞋推成桥，搭扫地机去找球',
    briefing: '在地毯上滑动一步，或按方向键开车。推拖鞋搭桥，找回三个房间里的网球。',
    control: '滑动或方向键', goal: '找回 3 颗网球', tone: 'info'
  },
  nightbus: {
    title: '顺路捎只怪', english: 'Moonline Express', genre: '路线冒险', location: '月桂森林',
    tagline: '两张车票，载一车月光穿过森林',
    briefing: '点本站接乘客，点相邻车站出发。在灯油用完前送三位小怪回家。',
    control: '选乘客与站点', goal: '送达 3 位乘客', tone: 'success'
  }
} as const;

export type DriveId = keyof typeof drives;
export const driveIds = Object.keys(drives) as DriveId[];
export function isDriveId(id: string): id is DriveId {
  return Object.prototype.hasOwnProperty.call(drives, id);
}
