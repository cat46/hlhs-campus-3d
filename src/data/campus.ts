export type Point = [east: number, north: number];
/** 每項資料都帶來源與核實狀態；value 為 null 代表待確認 */
export interface Fact<T> { value: T; verified: boolean; source: string | null }
/** 兩棟之間的通道；open 為平時是否可通行，步行導覽依此判斷 */
export interface Link { between: [string, string]; floors: number[]; kind: string; open: Fact<boolean | null>; /** 兩端樓層不同時，各棟自己的樓層 */ at?: Record<string, number> }
export interface Room { name: string; floor: number; type: 'class' | 'room' | 'aed' | 'note' }
export interface Building {
  id: string; name: string; /** 別稱，只供搜尋 */ aliases?: string[]; nameEn: string | null; zone: 'campus' | 'dorm' | 'outside'; color: string;
  center: Point; heading: number; footprint: Point[]; footprintSource: string; footprintVerified: boolean;
  floors: Fact<number>; floorHeight: Fact<number | null>; entrances: Fact<Point[] | null>; stairs: Fact<Point[] | null>;
  rooms: Fact<Room[]>; notes?: Fact<string>[];
  /** 有這個欄位就表示該棟有電梯；停靠樓層與搭乘方式未知時為 null */
  elevator?: { floors: Fact<number[] | null>; access: Fact<string | null> }; audio: { script: string | null; captions: string[] }; detail?: Detail;
  /** 所在地面相對大門側的高度，沒有時為 0 */ ground?: Fact<number>;
  /** 步行「走過去看」的站立點 [東, 北]；沒有時自動挑選 */ visit?: Point;
  /** 整棟平時是否開放；沒有這個欄位代表尚未另外註明 */ open?: Fact<boolean>;
  /** 不開放的樓層，步行時不能進入 */ closedFloors?: Fact<number[]>;
}
type Rect = [x0: number, z0: number, x1: number, z1: number];
type Spot = [x: number, z: number, y: number];
/** 已建細部模型的建築。座標為建築區域座標（公尺）：X 沿長向，Z 負向為正面 */
interface DetailBase { origin: Point; sizes: Record<string, Fact<number>>; /** room：搜尋這個空間時直接帶到此視角 */
  views: { name: string; eye: Spot; look: Spot; room?: string; /** 戶外場地，可直接搜尋 */ place?: boolean }[] }
/** 門廊兩側的開間數 */
interface Bays { baysSouthWest: number; baysNorthEast: number; baysSource?: string }
export interface ZhongxiaoDetail extends DetailBase, Bays { kind: 'zhongxiao'; terraces: Point[]; steps: Point; garden: Garden }
/** endWall：東北端開口，沿牆由海側往中庭側的比例起訖、高度起訖、是否為花磚 */
export interface RenaiDetail extends DetailBase, Bays { kind: 'renai'; linkStart: number; endWall: [f0: number, f1: number, y0: number, y1: number, screen: number][] }
/** court：忠孝樓往信義樓連廊的範圍 x0、x1、z0、z1 */
export interface HepingDetail extends DetailBase { kind: 'heping'; court: [x0: number, x1: number, z0: number, z1: number]; garden: Garden }
/** steps、link：2 樓欄杆在天橋台階與忠孝樓連廊處的開口；deck：平台天橋兩側邊線與柱位（x、z、轉角） */
export interface XinyiDetail extends DetailBase { kind: 'xinyi'; bays: number; steps: Point; link: Point; deck: { left: Point[]; right: Point[]; leftRails: number; columns: [x: number, z: number, turn: number][] }; garden: Garden }
type Span4 = [x0: number, x1: number, z0: number, z1: number];
/** box：前段 3 樓外挑方盒；wing：後棟；pavilion、backBox：入口側與路側外凸量體的 x 範圍 */
export interface OldLibraryDetail extends DetailBase { kind: 'oldlibrary'; box: Span4; wing: Span4; pavilion: Point; backBox: Point; garden: Garden }
/** brickEnd：西南端磚牆的 z 界線；westFin、eastRibs：兩端出挑牆板與壁柱的 z；tower：路側樓梯塔的 x 範圍 */
export interface LibraryDetail extends DetailBase { kind: 'library'; brickEnd: number; westFin: number; eastRibs: [number, number, number]; tower: Point; garden: Garden }
/** 綜合大樓。northBridge：往科學樓空橋的 x 範圍；northEnd：科學樓牆面距離；terrace：2 樓露台 x0、x1 與外緣 z；southEnd：空橋接忠孝樓處 x、z、高度 */
export interface ComplexDetail extends DetailBase { kind: 'complex'; northBridge: Point; northEnd: number; terrace: [number, number, number]; southEnd: Spot; southWidth: number; garden: Garden }
/** 科學樓。bays 由西南往東北：O 開放走廊、P 實牆、W 裝窗。face：操場側牆面 z；end：東北端 x；fifth：5 樓的開間起訖；door：空橋與坡道門的開間；sign：字牌與開間；flag：旗桿 x、z */
export interface ScienceDetail extends DetailBase { kind: 'science'; southWest: string[]; northEast: string[]; face: number; end: number; fifth: Point; door: number; sign: [string, number][]; flag: Point; garden: Garden }
/** 藝能大樓。endBays：兩側端牆的開間數；sign：正面字牌，由右往左 */
export interface ArtsDetail extends DetailBase { kind: 'arts'; endBays: number; sign: string; garden: Garden }
/** 體育館。baysLong、baysWide：長短向的柱網格數；sign：大門字牌，由右往左 */
export interface GymDetail extends DetailBase { kind: 'gym'; baysLong: number; baysWide: number; sign: string; garden: Garden }
/** 傳達室與校門，皆為區域座標。body：[x0,x1,z0,z1]；lane：柵欄機兩端的 x；gateLine：大門線的 z；pier：伸縮門另一端門柱的 x；steps：[x,z0,z1,高] */
export interface GatehouseDetail extends DetailBase { kind: 'gatehouse'; body: [number, number, number, number]; eaveEnd: number; lane: Point; gateLine: number; /** 出入口順坡的起訖 z */ ramp: Point; pier: number; pillar: Point; post: Point; wallEnds: Point; banyan: Point; steps: [number, number, number, number]; sign: string; garden: Garden }
/** 游泳池。bands：波浪屋頂的段數；terrace：西南側平台的 x0、x1、z0、z1 */
export interface PoolDetail extends DetailBase { kind: 'pool'; bands: number; terrace: Span4; garden: Garden }
/** 觀海平台（下方為車棚）。lane：低一階的走道 x 範圍；gate：往仁愛樓斜坡缺口的 x 範圍 */
export interface DeckDetail extends DetailBase { kind: 'deck'; lane: Point; gate: Point; /** 平時是否開放，步行導覽依此判斷 */ open: Fact<boolean>; garden: Garden }
/** 體育館海側的白色大樓。sections：由西南往東北，鐵皮屋、較高段、平屋頂段的 x 分界 */
export interface AnnexDetail extends DetailBase { kind: 'annex'; sections: [number, number, number, number] }
/** 學生宿舍，只含外觀。part：哪一棟；walls：基地矮牆的 z 與 x 起訖 */
export interface DormDetail extends DetailBase { kind: 'dorm'; part: 'one' | 'two' | 'three' | 'dining' | 'lounge'; walls?: [z: number, x0: number, x1: number][]; garden?: Garden }
/** 郭子究音樂文化館與故居。mirror：左右相反；shutters：後側凸窗有木板雨戶；walls、signs 為區域座標，signs.at 為 [x, z, 離地高] */
export interface HouseDetail extends DetailBase { kind: 'house'; part: 'one' | 'two' | 'three' | 'four' | 'home'; mirror: boolean; shutters: boolean; walls?: { kind: 'old' | 'new' | 'low' | 'gate' | 'lattice'; from: Point; to: Point; height: number }[]; signs?: { text: string; size: number; at: Spot; front: boolean; ink: string; ground: string }[]; garden?: Garden }
export type Detail = HouseDetail | DormDetail | AnnexDetail | PoolDetail | DeckDetail | GatehouseDetail | GymDetail | ArtsDetail | ScienceDetail | ComplexDetail | LibraryDetail | ZhongxiaoDetail | RenaiDetail | HepingDetail | XinyiDetail | OldLibraryDetail;
/** 忠孝、仁愛兩棟之間的庭院與前後庭；surfaces 依序鋪設 */
export interface Garden { verified: boolean; source: string; surfaces: { kind: string; rect: Rect }[]; lines: Rect[]; beds: Rect[]; trees: Spot[]; shrubs: Spot[]; palms?: Spot[]; /** 無障礙停車格的藍線 */ blue?: Rect[]; /** 黃色標線 */ yellow?: Rect[] }
/** 操場低地，採綜合大樓區域座標。near：建築兩側由高到低的 [z, 高處 x, 低處 x]；far、side：遠端與側邊漸升範圍；back：沿科學樓牆面的界線 */
export interface Terrain { drop: Fact<number>; origin: Point; heading: number;
  /** 坡頂與坡腳：每列為 [Z, 坡頂 X, 坡腳 X]，中間各段平滑銜接 */ edge: [number, number, number][];
  /** 低地在西南與海側結束的範圍 */ far: Point; sea: Point;
  /** 科學館側的邊坡；west 是科學館以西改沿校地邊界 */ back: { x: number; at: number; slope: number; inset: Point; west: { x: Point; at: number } };
  /** 仁愛樓與車棚一帶也比忠孝樓低。區域座標同仁愛樓：從 top 往 foot 逐漸下降；east 每列為 [Z, 開始回升的 X, 回到原高的 X] */ renai: { drop: number; verified: boolean; source: string; origin: Point; heading: number; top: number; foot: number; east: [number, number, number][] } }
/** 看台。axis：沿哪一軸延伸；at：最低一階的位置；outward：往外的方向；miter：與相鄰看台斜接的一端 */
export interface Stand { axis: 'x' | 'z'; at: number; outward: 1 | -1; from: number; to: number; sections: number; depth: number; rise: number; steps: number; raise: number; miter: -1 | 0 | 1; colours: string[] }
/** 球場與看台，採藝能大樓的區域座標 */
export interface Sports { verified: boolean; source: string; origin: Point; heading: number; tennis: { pad: Rect; courts: Rect[] }; basketball: { pad: Rect; courts: number }; /** 籃球場靠馬路側。steps 為場邊看台（不通往馬路），hedge 為看台後方綠籬，plaza 為旁邊的水泥地 */ volleyball: { pad: Rect; court: Rect; steps: Rect; hedge: Rect; plaza: Rect }; /** 往田徑場的門：x 與兩端 z */ gate: { at: [number, number, number]; open: Fact<boolean> }; lamps: Point[]; stands: Stand[]; runway: Rect }
export interface Strip { width: number; line: Point[] }
/** 導覽的一站。巡禮用 view（建築編號與視角名稱）或 eye、look（東、北、高）；路線用 at，face 為停下時面向的位置 */
export interface Stop { name: string; text: string; view?: [building: string, name: string]; eye?: [number, number, number]; look?: [number, number, number]; /** 範圍較大的場景 */ wide?: boolean; at?: Point; face?: Point; audio: { script: string | null; captions: string[] } }
export interface Tour { id: string; name: string; kind: 'tour' | 'route'; verified: boolean; source: string; note?: string; path?: Point[]; stops: Stop[] }
export interface Campus {
  meta: {
    school: string; schoolYear: number; attribution: string;
    location: { lat: number; lon: number; verified: boolean; source: string };
    scale: Fact<number>;
  };
  buildings: Building[];
  site: {
    campus: Point[]; dorm: Point[]; lawns: Point[][]; courts: { name: string; shape: Point[] }[];
    stadium: { name: string; ground: Point[]; track: Point[]; infield: Point[]; grass: Point[] };
    /** 校區與宿舍以外、需要整平的基地 */ yards: Point[][]; shoreWoods: Point[]; paths: Strip[]; roads: Strip[];
    walkways: { shapes: Point[][]; height: Fact<number | null> }; neighbours: Point[][];
    /** 校門外可以步行到的範圍；shoulders 是路面與庭院之間的平緩路肩 */ outside: { verified: boolean; source: string; areas: { name: string; shape: Point[] }[]; shoulders: Point[][] };
    terrain: Terrain; sports: Sports;
  };
  gate: { name: string; at: Point; verified: boolean; source: string };
  links: Link[];
  tours: Tour[];
}

/** 樓高尚未提供時，只供畫面示意的高度（公尺）。不寫回 campus.json。 */
export const PLACEHOLDER_FLOOR_HEIGHT = 3.6;
/** 1 樓地板相對校園地面（大門側）的高度；sunken 為 1 樓所在地面較低的量 */
export const plinth = (b: Building) => (b.ground?.value ?? 0) + (b.detail?.sizes.plinth?.value ?? 0) - (b.detail?.sizes.sunken?.value ?? 0);
export const floorHeight = (b: Building) => b.floorHeight.value ?? b.detail?.sizes.crestHeight?.value ?? (b.detail?.sizes.clearHeight && b.detail.sizes.clearHeight.value + b.detail.sizes.slab!.value) ?? PLACEHOLDER_FLOOR_HEIGHT;
export const buildingHeight = (b: Building) => b.floors.value * floorHeight(b);

export const roomLabel = (r: Room) => (r.type === 'class' ? `${r.name} 班教室` : r.name);
export const floorLabel = (f: number) => (f < 0 ? '地下室' : `${f} 樓`);

/** 資訊卡上的電梯說明 */
export const elevatorNote = ({ elevator: e }: Building) => {
  if (!e) return '';
  const known = [e.floors.value && `停 ${e.floors.value.join('、')} 樓`, e.access.value].filter(Boolean), missing = [!e.floors.value && '停靠樓層', !e.access.value && '搭乘方式'].filter(Boolean);
  return `有電梯，${[...known, ...(missing.length ? [`${missing.join('與')}待確認`] : [])].join('，')}。`;
};

/** 資訊卡上的通道說明 */
export const linkNotes = (campus: Campus, b: Building) => campus.links.filter((l) => l.between.includes(b.id)).map((l) => {
  const next = l.between.find((id) => id !== b.id)!, level = l.at && l.at[next] !== l.at[b.id] ? ` ${l.at[next]} 樓` : '';
  const other = campus.buildings.find((x) => x.id === next)!.name + level, at = `${l.at ? l.at[b.id] : l.floors.join('、')} 樓${l.kind}`;
  if (l.open.value === null) return `${at}連接${other}，平時是否開放待確認。`;
  return l.open.value ? `${at}與${other}相通。` : `${at}連接${other}，平時不開放通行。`;
});

export interface Hit { building: Building; room?: Room; /** 戶外場地的視角編號 */ place?: number }

/** 搜尋樓名、處室、班級。三位數是班級名稱，不代表樓層；note 只是樓層說明，不列入搜尋。 */
export function search(campus: Campus, text: string): Hit[] {
  const q = text.trim().toLowerCase();
  if (!q) return campus.buildings.map((building) => ({ building }));
  return campus.buildings.flatMap((building): Hit[] => {
    const named = building.name.includes(q) || !!building.aliases?.some((a) => a.includes(q)) || (building.nameEn ?? '').toLowerCase().includes(q);
    const rooms = building.rooms.value.filter((r) => r.type !== 'note' && roomLabel(r).toLowerCase().includes(q));
    // 樓層還不知道的電梯，先帶到整棟
    const lift = building.elevator && !building.elevator.floors.value && '電梯'.includes(q);
    const places = (building.detail?.views ?? []).flatMap((v, place) => (v.place && v.name.includes(q) ? [{ building, place }] : []));
    return [...(named || lift ? [{ building }] : []), ...places, ...rooms.map((room) => ({ building, room }))];
  });
}

export const inside = ([x, y]: Point, poly: Point[]) => poly.reduce((hit, [ax, ay], i) => {
  const [bx, by] = poly[(i + 1) % poly.length]!;
  return ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax ? !hit : hit;
}, false);
/** 到輪廓邊線的距離，內外皆為正 */
export const edgeDistance = ([x, y]: Point, poly: Point[]) => Math.min(...poly.map(([ax, ay], i) => {
  const [bx, by] = poly[(i + 1) % poly.length]!, l = (bx - ax) ** 2 + (by - ay) ** 2, t = l ? Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / l)) : 0;
  return Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay));
}));
/** 腳底高度所在的樓層；地下與低於 1 樓時回傳 0 或負值 */
export const floorAt = (b: Building, y: number) => Math.floor((y - plinth(b) + 0.6) / floorHeight(b)) + 1;
/** 步行時顯示的所在位置 */
export function placeAt({ buildings, site }: Campus, p: Point, y: number): string {
  const near = buildings.filter((b) => b.zone !== 'dorm').map((b) => ({ b, d: inside(p, b.footprint) ? 0 : edgeDistance(p, b.footprint) })).sort((a, b) => a.d - b.d)[0];
  if (near && near.d < 0.5) {
    const f = floorAt(near.b, y);
    return near.b.detail?.kind !== 'deck' && f >= 1 && f <= near.b.floors.value ? `${near.b.name} ${f} 樓` : near.b.name;
  }
  const court = site.courts.find((c) => inside(p, c.shape));
  if (court) return court.name;
  const area = [...site.outside.areas].reverse().find((a) => inside(p, a.shape));
  if (area && !inside(p, site.campus)) return area.name;
  if (near && near.d < 15) return `${near.b.name}旁`;
  return inside(p, site.stadium.ground) ? site.stadium.name : '校園內';
}

const SIZE_NAMES: Record<string, string> = {
  mainLength: '兩層主體長', setback: '主體退縮', hallHeight: '單層部分屋頂高', stackHeight: '方形煙道高', ridgeHeight: '屋頂最高點', canopyLength: '弧頂走廊長', galleryLength: '外走廊段長', stairWidth: '樓梯間寬', towerHeight: '樓梯塔高', endBay: '端部開間寬', splitAt: '兩段分界位置', roofHeight: '平屋頂高', blockHeight: '較高段屋頂高', shedEave: '鐵皮屋簷高', shedRidge: '鐵皮屋屋脊高', width: '寬度', eaveHeight: '屋簷高', crestHeight: '高段屋頂最高點', lowCrestHeight: '低段屋頂最高點', bowFoot: '拱形雨棚落腳高', bowHeight: '拱形雨棚頂高', bowOut: '拱形雨棚出挑', terraceHeight: '西南側平台高', deckHeight: '平台高出校園地面', gap: '平台到海側矮牆的距離', wingBack: '籃球場側翼棟往海側突出', wingShort: '體育館側翼棟內縮',
  slab: '樓板厚度', length: '全長', bay: '柱距', roomDepth: '教室深度', rearLine: '背面牆位置', porticoWidth: '門廊寬度',
  porticoDepth: '門廊深度', porticoHeight: '門廊柱高', porticoCentre: '門廊中心偏移', wingLength: '端部樓梯間長度',
  clearHeight: '地板到天花板', corridorWidth: '中庭側走廊寬', seaCorridorWidth: '海側走道寬', depth: '建築深度', plinth: '1 樓地板高出地面', basementDepth: '地下室樓梯深度', hallWidth: '穿堂寬度', shortBay: '門廊旁短開間',
  endSouthWest: '西南端位置', endNorthEast: '東北端位置', linkWidth: '兩端連廊寬', sideStairWidth: '側樓梯寬', sideLandingWidth: '側樓梯平台長', sideLandingDepth: '側樓梯平台深',
  drumRadius: '圓弧端半徑', drumStraight: '圓弧端直段長', endGap: '與信義樓間距', canopyHeight: '頂樓露台淨高', canopyReach: '弧形屋簷出挑', balconyDepth: '外挑陽台深', terraceDepth: '2 樓環狀平台寬', bridgeLength: '與仁愛樓連橋長', mosaicDepth: '磁磚量體外凸', grandStairWidth: '海側大階梯寬', courtLinkHeight: '忠孝樓往信義樓連廊起點高', courtLinkEnd: '忠孝樓往信義樓連廊終點高', parapetHeight: '女兒牆高', deckRise: '天橋平台高出 2 樓', topHeight: '3 樓地板到屋簷', roofRise: '屋脊高出屋簷', eaveReach: '屋簷出挑', finReach: '兩端牆板出挑', boxHeight: '3 樓方盒高', overhang: '3 樓兩側外挑', arcadeDepth: '入口柱廊深', pavilionDepth: '入口上方外凸', towerReach: '樓梯塔外凸', towerRise: '塔樓高出女兒牆', towerWidth: '角塔寬', sunken: '1 樓所在的操場側地面，低於大門側', gapWidth: '兩段之間凹縫寬', archDepth: '拱形牆外凸', archStep: '拱形間距', lowerGround: '操場側地面低於正面', boxReach: '4 樓外挑', bowReach: '弧形窗帶外凸', porchReach: '大門雨庇深', wingWidth: '兩翼正面寬', pillarHeight: '校名石柱高', banyanHeight: '榕樹高', louvreHeight: '2 樓百葉窗高', fasciaHeight: '大屋簷高', fasciaFlare: '大屋簷上緣外斜', recess: '正面中段退縮', backRecess: '背面中段退縮',
};

/** 由資料本身產生待確認清單，不另外維護一份 */
export function pending(campus: Campus): { title: string; items: string[] }[] {
  const names = (test: (b: Building) => boolean) => campus.buildings.filter(test).map((b) => b.name);
  const emptyFloors = campus.buildings.filter((b) => b.zone === 'campus').flatMap((b) =>
    Array.from({ length: b.floors.value }, (_, i) => i + 1)
      .filter((f) => !b.rooms.value.some((r) => r.floor === f)).map((f) => `${b.name} ${f} 樓`));
  const { location, scale } = campus.meta;
  return [
    { title: '全校比例與經緯度', items: [...(scale.verified ? [] : ['比例']), ...(location.verified ? [] : ['經緯度'])] },
    { title: '現在的名稱', items: names((b) => b.name.includes('待確認')) },
    { title: '樓層高度', items: names((b) => b.floorHeight.value === null) },
    { title: '出入口位置', items: names((b) => b.entrances.value === null) },
    { title: '樓梯位置', items: names((b) => b.stairs.value === null) },
    { title: '電梯停靠樓層與搭乘方式', items: names((b) => !!b.elevator && (!b.elevator.floors.value || !b.elevator.access.value)) },
    { title: '樓層用途', items: emptyFloors },
    ...campus.buildings.map((b) => ({ title: `${b.name}：以照片推估的尺寸`, items: Object.entries(b.detail?.sizes ?? {}).filter(([, f]) => !f.verified).map(([k, f]) => `${SIZE_NAMES[k] ?? k} ${f.value} 公尺`) })),
    { title: '建築輪廓', items: campus.buildings.filter((b) => b.footprintSource.includes('待確認')).map((b) => `${b.name}：${b.footprintSource}`) },
    { title: '連通走廊高度', items: campus.site.walkways.height.value === null ? ['連通走廊'] : [] },
    { title: '通道是否開放', items: campus.links.filter((l) => l.open.value === null).map((l) => `${l.between.map((id) => campus.buildings.find((b) => b.id === id)!.name).join('—')} ${l.floors.join('、')} 樓${l.kind}`) },
    { title: '地形高低差', items: campus.site.terrain.drop.verified ? [] : [`小操場、體育館與藝能大樓比忠孝樓低約 ${campus.site.terrain.drop.value} 公尺，坡道長度與坡度為示意`, `仁愛樓與車棚一帶比忠孝樓低約 ${campus.site.terrain.renai.drop} 公尺（依照片推估），以及仁愛樓與和平樓之間怎麼接`, '田徑場的地面高度'] },
    { title: '球場與看台', items: campus.site.sports.verified ? [] : [campus.site.sports.source] },
    { title: '導覽的站點與路線終點', items: campus.tours.filter((t) => !t.verified).map((t) => `${t.name}：${t.stops.map((s) => s.name).join('、')}`) },
    { title: '已有資料，等待核實樓層數', items: names((b) => !b.floors.verified) },
  ].filter((g) => g.items.length);
}

declare const __DATA_VERSION__: string;

export async function loadCampus(): Promise<Campus> {
  const res = await fetch(`./data/campus.json?v=${__DATA_VERSION__}`);
  if (!res.ok) throw new Error(`校園資料讀取失敗（${res.status}）`);
  return res.json();
}
