export type Point = [east: number, north: number];
/** 每項資料都帶來源與核實狀態；value 為 null 代表待確認 */
export interface Fact<T> { value: T; verified: boolean; source: string | null }
export interface Room { name: string; floor: number; type: 'class' | 'room' | 'aed' }
export interface Building {
  id: string; name: string; nameEn: string | null; zone: 'campus' | 'dorm' | 'outside'; color: string;
  center: Point; heading: number; footprint: Point[]; footprintSource: string; footprintVerified: boolean;
  floors: Fact<number>; floorHeight: Fact<number | null>; entrances: Fact<Point[] | null>; stairs: Fact<Point[] | null>;
  rooms: Fact<Room[]>; audio: { script: string | null; captions: string[] };
}
export interface Strip { width: number; line: Point[] }
export interface Campus {
  meta: {
    school: string; schoolYear: number; attribution: string;
    location: { lat: number; lon: number; verified: boolean; source: string };
    scale: Fact<number>;
  };
  buildings: Building[];
  site: {
    campus: Point[]; dorm: Point[]; lawns: Point[][]; courts: { name: string; shape: Point[] }[];
    stadium: { name: string; ground: Point[]; track: Point[]; infield: Point[] };
    shoreWoods: Point[]; paths: Strip[]; roads: Strip[];
    walkways: { shapes: Point[][]; height: Fact<number | null> }; neighbours: Point[][];
  };
  gate: { name: string; at: Point; verified: boolean; source: string };
  tours: unknown[];
}

/** 樓高尚未提供時，只供畫面示意的高度（公尺）。不寫回 campus.json。 */
export const PLACEHOLDER_FLOOR_HEIGHT = 3.6;
export const floorHeight = (b: Building) => b.floorHeight.value ?? PLACEHOLDER_FLOOR_HEIGHT;
export const buildingHeight = (b: Building) => b.floors.value * floorHeight(b);

export const roomLabel = (r: Room) => (r.type === 'class' ? `${r.name} 班教室` : r.name);
export const floorLabel = (f: number) => (f < 0 ? '地下室' : `${f} 樓`);

export interface Hit { building: Building; room?: Room }

/** 搜尋樓名、處室、班級。三位數是班級名稱，不代表樓層。 */
export function search(campus: Campus, text: string): Hit[] {
  const q = text.trim().toLowerCase();
  if (!q) return campus.buildings.map((building) => ({ building }));
  return campus.buildings.flatMap((building): Hit[] => {
    const named = building.name.includes(q) || (building.nameEn ?? '').toLowerCase().includes(q);
    const rooms = building.rooms.value.filter((r) => roomLabel(r).toLowerCase().includes(q));
    return [...(named ? [{ building }] : []), ...rooms.map((room) => ({ building, room }))];
  });
}

/** 由資料本身產生待確認清單，不另外維護一份 */
export function pending(campus: Campus): { title: string; items: string[] }[] {
  const names = (test: (b: Building) => boolean) => campus.buildings.filter(test).map((b) => b.name);
  const emptyFloors = campus.buildings.filter((b) => b.zone === 'campus').flatMap((b) =>
    Array.from({ length: b.floors.value }, (_, i) => i + 1)
      .filter((f) => !b.rooms.value.some((r) => r.floor === f)).map((f) => `${b.name} ${f} 樓`));
  const { location, scale } = campus.meta;
  return [
    { title: '全校比例與經緯度', items: [...(scale.verified ? [] : ['比例']), ...(location.verified ? [] : ['經緯度'])] },
    { title: '樓層高度', items: names((b) => b.floorHeight.value === null) },
    { title: '出入口位置', items: names((b) => b.entrances.value === null) },
    { title: '樓梯位置', items: names((b) => b.stairs.value === null) },
    { title: '樓層用途', items: emptyFloors },
    { title: '連通走廊高度', items: campus.site.walkways.height.value === null ? ['連通走廊'] : [] },
    { title: '已有資料，等待核實樓層數', items: names((b) => !b.floors.verified) },
  ].filter((g) => g.items.length);
}

export async function loadCampus(): Promise<Campus> {
  const res = await fetch('./data/campus.json');
  if (!res.ok) throw new Error(`校園資料讀取失敗（${res.status}）`);
  return res.json();
}
