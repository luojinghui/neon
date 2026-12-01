const storageKey = 'neon:games:launch';

export type HubView = 'arcade' | 'party';
type HubPosition = { view: HubView; id: string; offset: number };

function isPosition(value: unknown): value is HubPosition {
  if (!value || typeof value !== 'object') return false;
  const place = value as Partial<HubPosition>;
  return (place.view === 'arcade' || place.view === 'party') && typeof place.id === 'string'
    && typeof place.offset === 'number' && Number.isFinite(place.offset);
}

export function rememberHubPosition(view: HubView, element: HTMLElement) {
  const place: HubPosition = { view, id: element.id, offset: element.getBoundingClientRect().top };
  // Back/forward restores this specific list entry. The in-game return link
  // creates a new entry, so it also needs the last launch in this browser tab.
  history.replaceState({ ...history.state, gameHubPosition: place }, '');
  if (view === 'arcade') {
    try { sessionStorage.setItem(storageKey, JSON.stringify(place)); } catch { /* Storage is optional. */ }
  }
}

export function readHubPosition(): HubPosition | null {
  const entry: unknown = history.state?.gameHubPosition;
  if (isPosition(entry)) return entry;

  const url = new URL(location.href);
  const from = url.searchParams.get('from');
  let position: HubPosition | null = null;
  try {
    if (from) {
      const launch: unknown = JSON.parse(sessionStorage.getItem(storageKey) || 'null');
      if (isPosition(launch) && launch.id === `game-${from}`) position = launch;
    }
    sessionStorage.removeItem(storageKey);
  } catch { /* A direct visit can still open the library normally. */ }
  if (from) {
    url.searchParams.delete('from');
    history.replaceState({ ...history.state, gameHubPosition: position }, '', url);
  }
  return position;
}
