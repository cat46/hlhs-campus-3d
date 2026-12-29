import { floorLabel, inside, pending, roomLabel, search, type Building, type Campus, type Room, linkNotes, elevatorNote } from '../data/campus.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
function el<K extends keyof HTMLElementTagNameMap>(tag: K, text = '', cls = '') {
  const n = document.createElement(tag);
  n.textContent = text;
  if (cls) n.className = cls;
  return n;
}

export class Panel {
  constructor(private campus: Campus, private choose: (b: Building, room?: Room) => void, private home: () => void, private view: (b: Building, index: number) => void, private visit: (b: Building) => void) {
    const q = $<HTMLInputElement>('q');
    q.oninput = () => this.list();
    q.onkeydown = (e) => { if (e.key === 'Enter') $('results').querySelector('button')?.click(); };
    $('back').onclick = () => { this.list(); this.home(); };
    const box = $<HTMLDialogElement>('pending');
    $('todo').onclick = () => { box.showModal(); box.scrollTop = 0; };
    $('close').onclick = () => box.close();
    $('pendingList').replaceChildren(...pending(campus).map((g) => {
      const d = el('section');
      d.append(el('h3', `${g.title}（${g.items.length}）`), el('p', g.items.join('、')));
      return d;
    }));
    this.list();
  }

  list() {
    const q = $<HTMLInputElement>('q').value, hits = search(this.campus, q);
    $('card').hidden = true;
    $('browse').hidden = false;
    $('results').replaceChildren(...hits.map(({ building: b, room, place }) => {
      const li = el('li'), go = el('button');
      go.style.setProperty('--c', b.color);
      go.append(el('strong', place !== undefined ? b.detail!.views[place]!.name : room ? roomLabel(room) : b.name), el('span', place !== undefined ? '戶外場地' : room ? `${b.name} ${floorLabel(room.floor)}` : `${b.floors.value} 層`));
      go.onclick = () => { this.choose(b, room); if (place === undefined) return; this.view(b, place); $('found').textContent = `目前畫面：${b.detail!.views[place]!.name}`; $('found').hidden = false; };
      li.append(go);
      return li;
    }));
    $('none').hidden = hits.length > 0;
  }

  show(b: Building, room?: Room) {
    $('browse').hidden = true;
    $('card').hidden = false;
    $('name').textContent = b.name;
    $('en').textContent = b.nameEn ?? '';
    $('found').textContent = room ? `${roomLabel(room)}在 ${floorLabel(room.floor)}` : '';
    $('found').hidden = !room;
    const floors = [...new Set([...Array.from({ length: b.floors.value }, (_, i) => i + 1), ...b.rooms.value.map((r) => r.floor)])].sort((x, y) => y - x);
    $('floors').replaceChildren(...floors.map((f) => {
      const li = el('li', '', room?.floor === f ? 'on' : ''), rooms = b.rooms.value.filter((r) => r.floor === f);
      li.append(el('b', floorLabel(f)), el('span', rooms.map(roomLabel).join('、') || (b.zone === 'dorm' ? '不公開' : '待確認')));
      return li;
    }));
    const notes = [elevatorNote(b), ...(b.notes ?? []).map((n) => n.value), ...linkNotes(this.campus, b)].filter(Boolean);
    $('notes').hidden = !notes.length;
    $('notes').textContent = notes.join('');
    $('views').hidden = !b.detail;
    $('views').replaceChildren(...(b.detail?.views ?? []).map((v, i) => { const n = el('button', v.name); n.onclick = () => this.view(b, i); return n; }));
    $('visit').hidden = !inside(b.center, this.campus.site.campus);
    $('visit').onclick = () => this.visit(b);
    const missing = [b.floorHeight.value === null && '樓高', b.entrances.value === null && '出入口', b.stairs.value === null && '樓梯', !b.detail && '外觀'].filter(Boolean);
    $('status').textContent = b.detail ? `依校方照片${Object.values(b.detail.sizes).some((f) => f.verified) ? '與實測尺寸' : ''}建模。未量測的尺寸為推估，列在待確認清單。` : `${missing.join('、')}待確認，目前為示意量體。`;
    $('panel').scrollTop = 0;
  }
}
