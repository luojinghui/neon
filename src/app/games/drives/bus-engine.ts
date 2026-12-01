export const stations = [
  { name: '蕨叶总站', x: 56, y: 124 }, { name: '蘑菇集市', x: 162, y: 46 },
  { name: '风铃井', x: 182, y: 170 }, { name: '云朵坡', x: 321, y: 180 },
  { name: '萤灯湖', x: 287, y: 68 }, { name: '月桂山', x: 416, y: 101 }
];
export const passengers = [
  { name: '灯笼水母', from: 0, to: 4, ability: '照亮隧道', mark: 'jelly' },
  { name: '蒲公英怪', from: 1, to: 3, ability: '飞越断桥', mark: 'seed' },
  { name: '邮差狸', from: 4, to: 5, ability: '下车赠一格油', mark: 'cat' }
];
export interface RoadLink { a: number; b: number; cost: number; requires?: number }
export const links: RoadLink[] = [
  { a: 0, b: 1, cost: 2 }, { a: 0, b: 2, cost: 2 }, { a: 1, b: 2, cost: 2 },
  { a: 1, b: 4, cost: 1, requires: 0 }, { a: 2, b: 3, cost: 1, requires: 1 },
  { a: 2, b: 4, cost: 3 }, { a: 3, b: 4, cost: 2 }, { a: 3, b: 5, cost: 2 }, { a: 4, b: 5, cost: 2 }
];
export type Ticket = 'waiting' | 'aboard' | 'delivered';
export function newBus() {
  return { stop: 0, fuel: 12, tickets: passengers.map((): Ticket => 'waiting'), trips: 0, note: '水母在总站等车。' };
}
export type BusState = ReturnType<typeof newBus>;
export function board(s: BusState, i: number): BusState {
  if (s.tickets[i] !== 'waiting' || passengers[i].from !== s.stop || s.tickets.filter(t => t === 'aboard').length >= 2) return s;
  return { ...s, tickets: s.tickets.map((t, j) => j === i ? 'aboard' : t), note: passengers[i].name + '上车了。' };
}
export function connections(s: BusState) {
  return links.filter(l => l.a === s.stop || l.b === s.stop).map(l => ({
    ...l, dest: l.a === s.stop ? l.b : l.a,
    reason: l.requires !== undefined && s.tickets[l.requires] !== 'aboard' ? '需要' + passengers[l.requires].name : l.cost > s.fuel ? '灯油不足' : ''
  }));
}
export function travel(s: BusState, dest: number): BusState {
  const link = connections(s).find(l => l.dest === dest);
  if (!link || link.reason) return s;
  const arrivals: string[] = [];
  let fuel = s.fuel - link.cost;
  const tickets = s.tickets.map((ticket, i): Ticket => {
    if (ticket !== 'aboard' || passengers[i].to !== dest) return ticket;
    arrivals.push(passengers[i].name);
    if (i === 2) fuel++;
    return 'delivered';
  });
  return { tickets, fuel, stop: dest, trips: s.trips + 1,
    note: arrivals.length ? arrivals.join('、') + '到站了。' : '抵达' + stations[dest].name + '。' };
}
export function busOutcome(s: BusState) {
  if (s.tickets.every(t => t === 'delivered')) return 'won';
  if (connections(s).some(l => !l.reason)) return 'playing';
  // A passenger waiting here may open an otherwise impassable road.
  if (passengers.some((_, i) => connections(board(s, i)).some(l => !l.reason))) return 'playing';
  return 'lost';
}
