// Approximate offline fallback only. City label points from antvis/china-geojson 1.0.0.
// Old posts must not send precise coordinates to a third party when someone reads them.
import centers from './city-centers.json';
import type { MomentLocation } from './types';

export const coordinates = /(?:当前位置\s*·\s*)?-?\d+\.\d+\s*[,，]\s*-?\d+\.\d+/;
const points = Object.entries(centers);
export function nearestCity(latitude: number, longitude: number) {
  let result = '';
  let distance = 45;
  const scale = Math.cos((latitude * Math.PI) / 180);
  for (const [name, [lon, lat]] of points) {
    const km = Math.hypot(latitude - lat, (longitude - lon) * scale) * 111.195;
    if (km < distance) {
      result = name;
      distance = km;
    }
  }
  return result;
}

export function locationName({ label, latitude, longitude }: MomentLocation) {
  if (!coordinates.test(label)) return label;
  const city = latitude != null && longitude != null ? nearestCity(latitude, longitude) : '';
  return city ? city + '附近' : '已分享位置';
}
