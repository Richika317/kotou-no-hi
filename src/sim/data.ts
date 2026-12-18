// 物と作り方の表。数字の調整はここだけ見ればよい。
export const DAY = 720, NIGHT = 360, CYCLE = DAY + NIGHT;
export type Item = 'stick' | 'stone' | 'fiber' | 'wood' | 'resin' | 'shell' | 'berry' | 'mush' | 'cshell' | 'cmush' | 'hide' | 'fang' | 'compass' | 'axe' | 'pick' | 'spear' | 'hammer' | 'torch' | 'bandage' | 'coat' | 'pack' | 'pan' | 'pot' | 'saute' | 'sauce' | 'fry' | 'soup' | 'jam' | 'stew';
export interface ItemDef { name: string; desc: string; size: [number, number]; stack: number; worn?: boolean; tool?: { dur: number; dmg: number; tree?: number; rock?: number; reach: number; cd: number }; food?: number; hp?: number; warm?: number }
export const ITEMS: Record<Item, ItemDef> = {
  stick: { name: '木の枝', desc: '道具の柄や焚き火の薪になる', size: [1, 2], stack: 10 },
  stone: { name: '石', desc: '割ると鋭い刃になる', size: [1, 1], stack: 10 },
  fiber: { name: '草の繊維', desc: '背の高い草から採れる。結ぶのに使う', size: [1, 1], stack: 20 },
  wood: { name: '木材', desc: '斧で木を切ると手に入る', size: [1, 3], stack: 10 },
  resin: { name: '松やに', desc: '針葉樹からときどき採れる。よく燃える', size: [1, 1], stack: 10 },
  shell: { name: '貝', desc: '生でも食べられるが、腹をこわしやすい', size: [1, 1], stack: 10, food: 8, hp: -6 },
  berry: { name: '赤い実', desc: '甘ずっぱい。少しだけ腹がふくれる', size: [1, 1], stack: 20, food: 9 },
  mush: { name: 'きのこ', desc: '焼いてから食べたほうがいい', size: [1, 1], stack: 10, food: 6, hp: -8 },
  cshell: { name: '焼き貝', desc: '潮の香りがする。よく腹がふくれる', size: [1, 1], stack: 10, food: 26, hp: 4 },
  cmush: { name: '焼ききのこ', desc: '香ばしい。腹がふくれる', size: [1, 1], stack: 10, food: 20, hp: 3 },
  hide: { name: '獣の皮', desc: '厚くて暖かい。外套になる', size: [2, 2], stack: 5 },
  fang: { name: '獣の牙', desc: '黒く、冷たい', size: [1, 1], stack: 10 },
  compass: { name: '古い羅針盤', desc: '針は島の中央を指したまま動かない', size: [1, 1], stack: 1 },
  axe: { name: '石の斧', desc: '木を切る', size: [2, 3], stack: 1, tool: { dur: 70, dmg: 11, tree: 1, reach: 2.9, cd: .72 } },
  pick: { name: '石のつるはし', desc: '岩を砕く', size: [2, 3], stack: 1, tool: { dur: 70, dmg: 9, rock: 1, reach: 2.9, cd: .8 } },
  spear: { name: '石の槍', desc: '獣に届く長さがある', size: [1, 5], stack: 1, tool: { dur: 60, dmg: 19, reach: 3.7, cd: .78 } },
  hammer: { name: '木づち', desc: '叩いて建物を直す。建築モードがあれば、なくても困らない', size: [2, 2], stack: 1, tool: { dur: 1e9, dmg: 5, reach: 5, cd: .5 } },
  torch: { name: 'たいまつ', desc: '持つと明るい。獣がひるむ。3分で燃え尽きる', size: [1, 2], stack: 1, tool: { dur: 180, dmg: 7, reach: 2.8, cd: .7 } },
  bandage: { name: '包帯', desc: '体力を35回復する', size: [1, 1], stack: 5, hp: 35 },
  coat: { name: '毛皮の外套', desc: '装備枠に入れると、寒さが半分になる', size: [2, 3], stack: 1, worn: true },
  pan: { name: 'フライパン', desc: '石を平らに削ったもの。焚き火の上に置くと、炒め物が作れる', size: [2, 3], stack: 1 },
  pot: { name: '鍋', desc: '石をくり抜いたもの。焚き火の上に置くと、煮込みが作れる', size: [2, 2], stack: 1 },
  fry: { name: 'きのこ炒め', desc: '歯ごたえがいい', size: [1, 1], stack: 10, food: 34, hp: 6 },
  saute: { name: '貝ときのこのソテー', desc: '香りだけで腹が鳴る', size: [1, 1], stack: 10, food: 40, hp: 12 },
  sauce: { name: '貝の赤い実ソース', desc: '甘ずっぱくて、力が出る', size: [1, 1], stack: 10, food: 34, hp: 18 },
  jam: { name: '赤い実の煮つめ', desc: '甘くて、傷にも効く', size: [1, 1], stack: 10, food: 18, hp: 22 },
  soup: { name: '磯の汁', desc: '体の芯から温まる', size: [1, 1], stack: 10, food: 36, hp: 8, warm: 45 },
  stew: { name: '島の寄せ鍋', desc: 'これがあれば、夜を越す力がつく', size: [1, 1], stack: 10, food: 60, hp: 25, warm: 60 },
  pack: { name: 'リュック', desc: '専用の枠に入れると、持ち物が50マスに広がる', size: [3, 3], stack: 1 },
};
export type Bag = Partial<Record<Item, number>>;
export type Build = 'fire' | 'floor' | 'wall' | 'door' | 'roof' | 'bed';
export const CRAFT: { out: Item; need: Bag; stage: number }[] = [
  { out: 'axe', need: { stick: 2, stone: 2, fiber: 2 }, stage: 0 },
  { out: 'pick', need: { stick: 2, stone: 3, fiber: 2 }, stage: 0 },
  { out: 'spear', need: { stick: 3, stone: 1, fiber: 2 }, stage: 0 },
  { out: 'torch', need: { stick: 1, fiber: 2, resin: 1 }, stage: 0 },
  { out: 'bandage', need: { fiber: 4, berry: 1 }, stage: 0 },
  { out: 'pack', need: { hide: 2, fiber: 10, stick: 2 }, stage: 0 },
  { out: 'pan', need: { stone: 6, stick: 2, resin: 1 }, stage: 0 },
  { out: 'pot', need: { stone: 12, resin: 2, fiber: 4 }, stage: 2 },
  { out: 'coat', need: { hide: 4, fiber: 6 }, stage: 2 },
];
export const BUILD: Record<Build, { name: string; desc: string; need: Bag; stage: number; hp: number }> = {
  fire: { name: '焚き火', desc: '暖まる、料理する、獣を遠ざける', need: { stone: 5, stick: 4 }, stage: 0, hp: 60 },
  floor: { name: '土台', desc: '家の床。ほかの土台につながる', need: { wood: 4 }, stage: 2, hp: 200 },
  wall: { name: '壁', desc: '土台の縁に立てる', need: { wood: 3 }, stage: 2, hp: 110 },
  door: { name: '扉つきの壁', desc: '開け閉めできる', need: { wood: 3, fiber: 2 }, stage: 2, hp: 90 },
  roof: { name: '屋根', desc: '壁のある土台にかける', need: { wood: 2, fiber: 4 }, stage: 2, hp: 90 },
  bed: { name: '寝床', desc: '目覚める場所になる。屋根の下なら夜を越せる', need: { wood: 2, fiber: 8 }, stage: 2, hp: 60 },
};
export const REPAIR_NEED: Bag = { wood: 20, stone: 20, resin: 5, fang: 3 };

// ---- 料理。焚き火の上に何を置くかで、使える枠と作れる物が変わる
export type Cooker = 'fire' | 'pan' | 'pot';
export const COOKER: Record<Cooker, { name: string; ins: number; outs: number; verb: string }> = { fire: { name: '焚き火', ins: 2, outs: 2, verb: '焼く物' }, pan: { name: 'フライパン', ins: 3, outs: 6, verb: '炒める物' }, pot: { name: '鍋', ins: 4, outs: 10, verb: '煮る物' } };
export const FUEL: Bag = { stick: 35, wood: 110, resin: 80 };
export const DISH: { at: Cooker[]; need: Bag; out: Item; n: number; t: number }[] = [
  { at: ['fire', 'pan'], need: { shell: 1 }, out: 'cshell', n: 1, t: 8 },
  { at: ['fire', 'pan'], need: { mush: 1 }, out: 'cmush', n: 1, t: 8 },
  { at: ['pan'], need: { mush: 2 }, out: 'fry', n: 1, t: 10 },
  { at: ['pan'], need: { shell: 1, mush: 1 }, out: 'saute', n: 1, t: 12 },
  { at: ['pan'], need: { shell: 1, berry: 2 }, out: 'sauce', n: 1, t: 12 },
  { at: ['pot'], need: { berry: 4 }, out: 'jam', n: 2, t: 16 },
  { at: ['pot'], need: { shell: 2, mush: 1 }, out: 'soup', n: 2, t: 20 },
  { at: ['pot'], need: { shell: 2, mush: 2, berry: 2 }, out: 'stew', n: 2, t: 26 },
];
