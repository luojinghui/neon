export const drives = {
  sling: {
    title: '松手过弯', english: 'Slingshot Coast', genre: '单键竞速', location: '白崖海岸',
    tagline: '钩住弯心，在海风里甩出一道弧线',
    briefing: '穿过五道海岸弯门。入弯前按住牵引索，车头对准出口旗门时松手。每次偏离赛道消耗一次救援。',
    control: '按住与松开', goal: '通过 5 道旗门', tone: 'accent'
  },
  rally: {
    title: '后备箱拉力赛', english: 'Precious Cargo', genre: '山路驾驶', location: '松岭公路',
    tagline: '看一眼后备箱，再决定这一脚油门',
    briefing: '挑一单货物，再选一条山路。按住油门提速，松开会减速。驶过陡坡前控制车速，按订单要求抵达山顶。',
    control: '油门与滑行', goal: '完成一份订单', tone: 'warning'
  },
  rover: {
    title: '客厅远征队', english: 'Carpet Expedition', genre: '机关探索', location: '午后客厅',
    tagline: '把拖鞋推成桥，搭扫地机去找球',
    briefing: '开着遥控车找回三个房间里的网球。把拖鞋推入地板缺口就能过桥，驶上扫地机会被送到另一座充电台。',
    control: '方向键或十字键', goal: '找回 3 颗网球', tone: 'info'
  },
  nightbus: {
    title: '顺路捎只怪', english: 'Moonline Express', genre: '路线冒险', location: '月桂森林',
    tagline: '两张车票，载一车月光穿过森林',
    briefing: '夜班小巴只有两个座位。接上水母可以穿隧道，载着蒲公英可以飞过断桥。在灯油耗尽前，把三位小怪送到各自的站。',
    control: '选乘客与站点', goal: '送达 3 位乘客', tone: 'success'
  }
} as const;

export type DriveId = keyof typeof drives;
export const driveIds = Object.keys(drives) as DriveId[];
export function isDriveId(id: string): id is DriveId {
  return Object.prototype.hasOwnProperty.call(drives, id);
}
