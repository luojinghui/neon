import { clock, labels, png, type Invitation, type Mark } from './types';

export interface Ticket {
  id: string;
  title: string;
  names: string[];
  started: number;
  seconds: number;
  marks: string[];
  reactions: number;
  contents: string[];
  sources: string[];
}
export function makeTicket(s: Invitation, started: number, marks: Mark[], reactions: number): Ticket {
  return {
    id: s.id,
    title: labels[s.mode],
    names: s.names,
    started,
    seconds: Math.max(0, Math.floor((Date.now() - started) / 1000)),
    reactions,
    marks: marks.map((m) =>
      s.mode === 'album'
        ? `第 ${m.index + 1} 张`
        : `${s.queue.length ? '曲 ' + (m.index + 1) + ' · ' : ''}${clock(m.at)}`
    ),
    contents: s.queue.length ? s.queue.map((t) => t.title + ' · ' + t.artist) : s.files.map((f) => f.name),
    sources: s.queue.map((t) => t.link)
  };
}
const key = 'neon.together.tickets.v1';
export function history(): Ticket[] {
  try {
    const value = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}
export function storeTickets(tickets: Ticket[]) {
  localStorage.setItem(key, JSON.stringify(tickets.slice(0, 30)));
}
export function saveTicket(t: Ticket) {
  // The exported keepsake uses a fixed print palette independent of the site skin.
  const c = document.createElement('canvas');
  c.width = 1120;
  c.height = 760;
  const g = c.getContext('2d')!;
  const bg = g.createLinearGradient(0, 0, 1120, 760);
  bg.addColorStop(0, '#ffedd7');
  bg.addColorStop(1, '#ffc7a0');
  g.fillStyle = bg;
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#fffcf6';
  g.beginPath();
  g.roundRect(55, 55, 1010, 650, 36);
  g.fill();
  const fontFamily = getComputedStyle(document.body).fontFamily;
  const label = (text: string, x: number, y: number, size: number, color = '#50352f') => {
    g.fillStyle = color;
    g.font = `600 ${size}px ${fontFamily}`;
    g.fillText(text, x, y, 910);
  };
  label('NEON   /   星球纪念票', 108, 150, 30, '#bb5224');
  label('NO. ' + t.id.slice(0, 8).toUpperCase(), 780, 150, 24);
  label(t.title, 108, 265, 66);
  label(t.names.join('   ×   '), 108, 343, 38);
  label(t.contents[0].slice(0, 46) + (t.contents.length > 1 ? '   等 ' + t.contents.length + ' 项' : ''), 108, 406, 27);
  label(new Date(t.started).toLocaleString('zh-CN') + '    ·    相伴 ' + clock(t.seconds), 108, 478, 28);
  g.setLineDash([8, 10]);
  g.strokeStyle = '#ebc5aa';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(55, 536);
  g.lineTo(1065, 536);
  g.stroke();
  label(`共同标记 ${t.marks.length} 次    ·    表情 ${t.reactions} 次`, 108, 610, 28);
  label(t.marks.slice(0, 5).join('   ') || '留住这一刻', 108, 661, 24, '#bb5224');
  png(c, '星球纪念票-' + t.id.slice(0, 8));
}
