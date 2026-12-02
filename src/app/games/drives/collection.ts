export const drives = {
  sling: {
    title: '松手过弯', english: 'Slingshot Coast', genre: '单键竞速', location: '白崖海岸',
    tagline: '钩住弯心，在海风里甩出一道弧线',
    briefing: '按住赛道挂索，车头对准方格旗时松手。连续通过五道弯门。',
    control: '按住与松开', goal: '通过 5 道旗门', tone: 'accent'
  }
} as const;

export type DriveId = keyof typeof drives;
export const driveIds = Object.keys(drives) as DriveId[];
export function isDriveId(id: string): id is DriveId {
  return Object.prototype.hasOwnProperty.call(drives, id);
}
