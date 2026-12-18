// 物と作り方の表。数字の調整はここだけ見ればよい。
export const DAY = 720, NIGHT = 360, CYCLE = DAY + NIGHT;
export type Item = 'stick' | 'stone' | 'fiber' | 'wood' | 'resin' | 'shell' | 'berry' | 'mush' | 'cshell' | 'cmush' | 'hide' | 'fang' | 'compass' | 'axe' | 'pick' | 'spear' | 'hammer' | 'torch' | 'bandage' | 'coat' | 'pack' | 'pan' | 'pot' | 'saute' | 'sauce' | 'fry' | 'soup' | 'jam' | 'stew' | 'hoe' | 'can' | 'rod' | 'bow' | 'arrow' | 'seedw' | 'wheat' | 'imo' | 'carrot' | 'meat' | 'cmeat' | 'iwashi' | 'ayu' | 'tai' | 'koi' | 'cfish' | 'cbig' | 'bread' | 'cimo' | 'plate' | 'nikujaga' | 'feather' | 'iore' | 'coal' | 'iron' | 'cactus' | 'bone' | 'iaxe' | 'ipick' | 'ispear' | 'sword' | 'bsword' | 'lhat' | 'lvest' | 'lpants' | 'fhat' | 'fpants' | 'chat' | 'cvest' | 'cpants' | 'ihat' | 'ivest' | 'ipants' | 'bhat' | 'bvest' | 'bpants' | 'mark';
export interface ItemDef { name: string; desc: string; size: [number, number]; stack: number; worn?: boolean; tool?: { dur: number; dmg: number; tree?: number; rock?: number; reach: number; cd: number }; food?: number; hp?: number; warm?: number; /** 飲み食いすると、ほてりが引く */ cool?: number; /** 防具。at は 0頭 1胴 2足 */ arm?: { at: 0 | 1 | 2; def: number; cold: number; heat: number } }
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
  coat: { name: '毛皮の外套', desc: '厚い毛皮。雪山でも凍えにくい', size: [2, 3], stack: 1, arm: { at: 1, def: 3, cold: .5, heat: -.3 } },
  pan: { name: 'フライパン', desc: '石を平らに削ったもの。焚き火の上に置くと、炒め物が作れる', size: [2, 3], stack: 1 },
  pot: { name: '鍋', desc: '石をくり抜いたもの。焚き火の上に置くと、煮込みが作れる', size: [2, 2], stack: 1 },
  fry: { name: 'きのこ炒め', desc: '歯ごたえがいい', size: [1, 1], stack: 10, food: 34, hp: 6 },
  saute: { name: '貝ときのこのソテー', desc: '香りだけで腹が鳴る', size: [1, 1], stack: 10, food: 40, hp: 12 },
  sauce: { name: '貝の赤い実ソース', desc: '甘ずっぱくて、力が出る', size: [1, 1], stack: 10, food: 34, hp: 18 },
  jam: { name: '赤い実の煮つめ', desc: '甘くて、傷にも効く', size: [1, 1], stack: 10, food: 18, hp: 22 },
  soup: { name: '磯の汁', desc: '体の芯から温まる', size: [1, 1], stack: 10, food: 36, hp: 8, warm: 45 },
  stew: { name: '島の寄せ鍋', desc: 'これがあれば、夜を越す力がつく', size: [1, 1], stack: 10, food: 60, hp: 25, warm: 60 },
  pack: { name: 'リュック', desc: '専用の枠に入れると、持ち物が50マスに広がる', size: [3, 3], stack: 1 },
  hoe: { name: '鍬', desc: '草地を耕して畑にする', size: [2, 3], stack: 1, tool: { dur: 120, dmg: 8, reach: 3, cd: .7 } },
  can: { name: 'じょうろ', desc: '水辺でくみ、畑にまく。ぬれた畑は2倍早く育つ', size: [2, 2], stack: 1, tool: { dur: 10, dmg: 2, reach: 3, cd: .6 } },
  rod: { name: '釣り竿', desc: '水に向けて振ると糸が飛ぶ。浮きが沈んだら、もう一度振る', size: [1, 5], stack: 1, tool: { dur: 50, dmg: 2, reach: 2, cd: .6 } },
  bow: { name: '弓', desc: '押し続けて引き、離すと矢が飛ぶ。長く引くほど強い', size: [1, 4], stack: 1, tool: { dur: 120, dmg: 4, reach: 2, cd: .45 } },
  arrow: { name: '矢', desc: '弓で射る。持ち物に入っていれば使える', size: [1, 2], stack: 30 },
  seedw: { name: '麦の種', desc: '背の高い草にまじっている。畑にまく', size: [1, 1], stack: 30 },
  wheat: { name: '麦', desc: '3つ焼くとパンになる', size: [1, 2], stack: 20 },
  imo: { name: '芋', desc: '焼くとうまい。畑に植えると増える', size: [1, 1], stack: 20, food: 6, hp: -4 },
  carrot: { name: 'にんじん', desc: '生でも食べられる。畑に植えると増える', size: [1, 1], stack: 20, food: 12 },
  meat: { name: '生肉', desc: '焼いてから食べる', size: [1, 1], stack: 10, food: 10, hp: -12 },
  cmeat: { name: '焼き肉', desc: '力がわく', size: [1, 1], stack: 10, food: 38, hp: 8 },
  iwashi: { name: 'いわし', desc: '海の小さな魚', size: [1, 1], stack: 10, food: 8, hp: -4 },
  ayu: { name: 'あゆ', desc: '川の小さな魚', size: [1, 1], stack: 10, food: 8, hp: -4 },
  tai: { name: '鯛', desc: '海の大物', size: [2, 1], stack: 5, food: 14, hp: -4 },
  koi: { name: '鯉', desc: '川と湖の大物', size: [2, 1], stack: 5, food: 14, hp: -4 },
  cfish: { name: '焼き魚', desc: '皮がぱりっとしている', size: [1, 1], stack: 10, food: 28, hp: 5 },
  cbig: { name: '大きな焼き魚', desc: 'これだけで腹がふくれる', size: [2, 1], stack: 5, food: 55, hp: 14 },
  bread: { name: 'パン', desc: '焼きたてはいい匂いがする', size: [1, 1], stack: 10, food: 36, hp: 4 },
  cimo: { name: '焼き芋', desc: 'ほくほくして甘い', size: [1, 1], stack: 10, food: 30, hp: 4, warm: 15 },
  plate: { name: '肉野菜炒め', desc: 'にんじんが甘い', size: [1, 1], stack: 10, food: 55, hp: 16 },
  nikujaga: { name: '肉じゃが', desc: '帰る場所の味がする', size: [1, 1], stack: 10, food: 75, hp: 30, warm: 50 },
  feather: { name: '羽根', desc: '矢をまっすぐ飛ばす', size: [1, 1], stack: 20 },
  iore: { name: '鉄鉱石', desc: '赤茶けた岩から採れる。炉で溶かす', size: [1, 1], stack: 10 },
  coal: { name: '石炭', desc: '黒い岩から採れる。長く、熱く燃える', size: [1, 1], stack: 10 },
  iron: { name: '鉄', desc: '丈夫な道具や防具になる', size: [1, 1], stack: 10 },
  cactus: { name: 'サボテンの実', desc: 'みずみずしい。ほてった体が冷える', size: [1, 1], stack: 10, food: 10, cool: 45 },
  bone: { name: '主の骨', desc: '主を倒すと手に入る。鉄より硬く、軽い', size: [1, 2], stack: 10 },
  mark: { name: '夜の王のしるし', desc: '島でいちばん強い者の証', size: [1, 1], stack: 1 },
  iaxe: { name: '鉄の斧', desc: '木を2倍早く切れる', size: [2, 3], stack: 1, tool: { dur: 260, dmg: 20, tree: 2, reach: 2.9, cd: .68 } },
  ipick: { name: '鉄のつるはし', desc: '岩を2倍早く砕ける', size: [2, 3], stack: 1, tool: { dur: 260, dmg: 16, rock: 2, reach: 2.9, cd: .74 } },
  ispear: { name: '鉄の槍', desc: '遠い間合いから突ける', size: [1, 5], stack: 1, tool: { dur: 240, dmg: 36, reach: 3.8, cd: .76 } },
  sword: { name: '鉄の剣', desc: 'すばやく振れる', size: [1, 4], stack: 1, tool: { dur: 280, dmg: 30, reach: 3, cd: .56 } },
  bsword: { name: '主の剣', desc: '主の骨から削り出した刃', size: [1, 4], stack: 1, tool: { dur: 600, dmg: 58, reach: 3.2, cd: .56 } },
  lhat: { name: '革の帽子', desc: '獣の皮をなめした防具', size: [2, 2], stack: 1, arm: { at: 0, def: 2, cold: .06, heat: 0 } },
  lvest: { name: '革の胴着', desc: '獣の皮をなめした防具', size: [2, 3], stack: 1, arm: { at: 1, def: 4, cold: .1, heat: 0 } },
  lpants: { name: '革の足袋', desc: '獣の皮をなめした防具', size: [2, 2], stack: 1, arm: { at: 2, def: 2, cold: .06, heat: 0 } },
  fhat: { name: '毛皮の帽子', desc: '耳まで暖かい', size: [2, 2], stack: 1, arm: { at: 0, def: 1, cold: .2, heat: -.15 } },
  fpants: { name: '毛皮の足袋', desc: '雪に埋まっても足先が冷えない', size: [2, 2], stack: 1, arm: { at: 2, def: 1, cold: .22, heat: -.15 } },
  chat: { name: '麻の笠', desc: '強い日ざしをさえぎる', size: [2, 2], stack: 1, arm: { at: 0, def: 1, cold: 0, heat: .3 } },
  cvest: { name: '麻の衣', desc: '風が通って涼しい', size: [2, 3], stack: 1, arm: { at: 1, def: 1, cold: 0, heat: .4 } },
  cpants: { name: '麻の足袋', desc: '焼けた砂でも熱くない', size: [2, 2], stack: 1, arm: { at: 2, def: 1, cold: 0, heat: .2 } },
  ihat: { name: '鉄の兜', desc: '硬い。暑い所では蒸れる', size: [2, 2], stack: 1, arm: { at: 0, def: 4, cold: .05, heat: -.1 } },
  ivest: { name: '鉄の鎧', desc: '硬い。暑い所では蒸れる', size: [2, 3], stack: 1, arm: { at: 1, def: 8, cold: .08, heat: -.15 } },
  ipants: { name: '鉄のすね当て', desc: '硬い。暑い所では蒸れる', size: [2, 2], stack: 1, arm: { at: 2, def: 4, cold: .05, heat: -.1 } },
  bhat: { name: '主の兜', desc: '寒さも暑さも通さない', size: [2, 2], stack: 1, arm: { at: 0, def: 6, cold: .27, heat: .27 } },
  bvest: { name: '主の鎧', desc: '寒さも暑さも通さない', size: [2, 3], stack: 1, arm: { at: 1, def: 12, cold: .36, heat: .36 } },
  bpants: { name: '主のすね当て', desc: '寒さも暑さも通さない', size: [2, 2], stack: 1, arm: { at: 2, def: 6, cold: .27, heat: .27 } },
};
export type Bag = Partial<Record<Item, number>>;
/** field は建てるのではなく、鍬で作る */
export type Build = 'fire' | 'floor' | 'wall' | 'door' | 'roof' | 'bed' | 'fence' | 'gate' | 'swall' | 'lamp' | 'slamp' | 'forge' | 'field';
export const CRAFT: { out: Item; need: Bag; stage: number; n?: number }[] = [
  { out: 'axe', need: { stick: 2, stone: 2, fiber: 2 }, stage: 0 },
  { out: 'pick', need: { stick: 2, stone: 3, fiber: 2 }, stage: 0 },
  { out: 'spear', need: { stick: 3, stone: 1, fiber: 2 }, stage: 0 },
  { out: 'torch', need: { stick: 1, fiber: 2, resin: 1 }, stage: 0 },
  { out: 'hoe', need: { stick: 2, stone: 3, fiber: 2 }, stage: 0 },
  { out: 'can', need: { wood: 4, resin: 1, fiber: 2 }, stage: 0 },
  { out: 'rod', need: { stick: 3, fiber: 5 }, stage: 0 },
  { out: 'bow', need: { stick: 3, fiber: 6, resin: 1 }, stage: 0 },
  { out: 'arrow', need: { stick: 2, stone: 1, fiber: 1 }, stage: 0, n: 5 },
  { out: 'bandage', need: { fiber: 4, berry: 1 }, stage: 0 },
  { out: 'pack', need: { hide: 2, fiber: 10, stick: 2 }, stage: 0 },
  { out: 'pan', need: { stone: 6, stick: 2, resin: 1 }, stage: 0 },
  { out: 'pot', need: { stone: 12, resin: 2, fiber: 4 }, stage: 0 },
  { out: 'lhat', need: { hide: 1, fiber: 4 }, stage: 0 }, { out: 'lvest', need: { hide: 3, fiber: 6 }, stage: 0 }, { out: 'lpants', need: { hide: 2, fiber: 4 }, stage: 0 },
  { out: 'fhat', need: { hide: 2, feather: 2, fiber: 4 }, stage: 0 }, { out: 'coat', need: { hide: 4, fiber: 6 }, stage: 0 }, { out: 'fpants', need: { hide: 2, feather: 2, fiber: 4 }, stage: 0 },
  { out: 'chat', need: { fiber: 14, stick: 2 }, stage: 0 }, { out: 'cvest', need: { fiber: 24 }, stage: 0 }, { out: 'cpants', need: { fiber: 14 }, stage: 0 },
  { out: 'iaxe', need: { iron: 3, stick: 2, fiber: 2 }, stage: 0 }, { out: 'ipick', need: { iron: 3, stick: 2, fiber: 2 }, stage: 0 }, { out: 'ispear', need: { iron: 2, stick: 4, fiber: 2 }, stage: 0 }, { out: 'sword', need: { iron: 4, wood: 1, hide: 1 }, stage: 0 },
  { out: 'ihat', need: { iron: 4, hide: 1 }, stage: 0 }, { out: 'ivest', need: { iron: 8, hide: 2 }, stage: 0 }, { out: 'ipants', need: { iron: 5, hide: 1 }, stage: 0 },
  { out: 'bsword', need: { bone: 4, iron: 4, hide: 2 }, stage: 0 }, { out: 'bhat', need: { bone: 3, iron: 3, hide: 1 }, stage: 0 }, { out: 'bvest', need: { bone: 6, iron: 6, hide: 2 }, stage: 0 }, { out: 'bpants', need: { bone: 4, iron: 4, hide: 1 }, stage: 0 },
];
export const BUILD: Record<Build, { name: string; desc: string; need: Bag; stage: number; hp: number }> = {
  fire: { name: '焚き火', desc: '暖まる、料理する、獣を遠ざける', need: { stone: 5, stick: 4 }, stage: 0, hp: 60 },
  floor: { name: '土台', desc: '家の床。ほかの土台につながる', need: { wood: 4 }, stage: 0, hp: 200 },
  wall: { name: '壁', desc: '土台の縁に立てる', need: { wood: 3 }, stage: 0, hp: 110 },
  door: { name: '扉つきの壁', desc: '開け閉めできる', need: { wood: 3, fiber: 2 }, stage: 0, hp: 90 },
  roof: { name: '屋根', desc: '壁のある土台にかける', need: { wood: 2, fiber: 4 }, stage: 0, hp: 90 },
  fence: { name: '柵', desc: '獣も動物も越えられない。端どうしがつながる', need: { wood: 2 }, stage: 0, hp: 80 },
  gate: { name: '柵の戸', desc: '柵の間に置く。開け閉めできる', need: { wood: 2, fiber: 1 }, stage: 0, hp: 80 },
  swall: { name: '石垣', desc: '腰より高い石の囲い。端どうしがつながる', need: { stone: 5 }, stage: 0, hp: 300 },
  lamp: { name: 'ランプ', desc: '夜になるとひとりでに灯る。まわりに獣が寄らない', need: { wood: 2, resin: 2, fiber: 1 }, stage: 0, hp: 60 },
  slamp: { name: '石灯籠', desc: '遠くまで照らす。まわりに獣が寄らない', need: { stone: 8, resin: 3 }, stage: 0, hp: 300 },
  forge: { name: '炉', desc: '鉄鉱石を溶かして、鉄を取り出す', need: { stone: 20, resin: 3 }, stage: 0, hp: 400 },
  field: { name: '畑', desc: '鍬で草地を耕すとできる', need: {}, stage: 99, hp: 1 },
  bed: { name: '寝床', desc: '目覚める場所になる。屋根の下なら夜を越せる', need: { wood: 2, fiber: 8 }, stage: 0, hp: 60 },
};
export const REPAIR_NEED: Bag = { wood: 20, stone: 20, resin: 5, fang: 3 };

// ---- 料理。焚き火の上に何を置くかで、使える枠と作れる物が変わる
export type Cooker = 'fire' | 'pan' | 'pot' | 'forge';
export const COOKER: Record<Cooker, { name: string; ins: number; outs: number; verb: string }> = { fire: { name: '焚き火', ins: 2, outs: 2, verb: '焼く物' }, pan: { name: 'フライパン', ins: 3, outs: 6, verb: '炒める物' }, pot: { name: '鍋', ins: 4, outs: 10, verb: '煮る物' }, forge: { name: '炉', ins: 2, outs: 6, verb: '溶かす物' } };
export const FUEL: Bag = { stick: 35, wood: 110, resin: 80, coal: 260 };
/** 作物。t は、かわいた畑で実るまでの秒数 */
export const CROPS: Partial<Record<Item, { name: string; t: number; out: [Item, number, number][] }>> = { seedw: { name: '麦', t: 620, out: [['wheat', 2, 4], ['seedw', 1, 2]] }, imo: { name: '芋', t: 760, out: [['imo', 3, 5]] }, carrot: { name: 'にんじん', t: 680, out: [['carrot', 2, 4]] } };
/** 昼の動物 */
export type Kind = 'deer' | 'boar' | 'fox' | 'gull';
export const ANIMALS: Record<Kind, { name: string; hp: number; walk: number; run: number; fear: number; loot: [Item, number, number][] }> = { deer: { name: '鹿', hp: 34, walk: 1.1, run: 8.4, fear: 12, loot: [['meat', 2, 4], ['hide', 1, 2]] }, boar: { name: 'いのしし', hp: 52, walk: 1, run: 6.4, fear: 0, loot: [['meat', 3, 5], ['hide', 1, 2], ['fang', 1, 1]] }, fox: { name: 'きつね', hp: 18, walk: 1.2, run: 7.6, fear: 10, loot: [['hide', 1, 1], ['meat', 1, 1]] }, gull: { name: 'かもめ', hp: 6, walk: .5, run: 6, fear: 6, loot: [['feather', 2, 4], ['meat', 1, 1]] } };
export const DISH: { at: Cooker[]; need: Bag; out: Item; n: number; t: number }[] = [
  { at: ['fire', 'pan'], need: { shell: 1 }, out: 'cshell', n: 1, t: 8 },
  { at: ['fire', 'pan'], need: { mush: 1 }, out: 'cmush', n: 1, t: 8 },
  { at: ['fire', 'pan'], need: { meat: 1 }, out: 'cmeat', n: 1, t: 11 },
  { at: ['fire', 'pan'], need: { iwashi: 1 }, out: 'cfish', n: 1, t: 9 },
  { at: ['fire', 'pan'], need: { ayu: 1 }, out: 'cfish', n: 1, t: 9 },
  { at: ['fire', 'pan'], need: { tai: 1 }, out: 'cbig', n: 1, t: 14 },
  { at: ['fire', 'pan'], need: { koi: 1 }, out: 'cbig', n: 1, t: 14 },
  { at: ['fire', 'pan'], need: { imo: 1 }, out: 'cimo', n: 1, t: 12 },
  { at: ['fire', 'pan'], need: { wheat: 3 }, out: 'bread', n: 1, t: 14 },
  { at: ['pan'], need: { meat: 1, carrot: 1 }, out: 'plate', n: 1, t: 14 },
  { at: ['pot'], need: { meat: 1, imo: 2, carrot: 1 }, out: 'nikujaga', n: 2, t: 26 },
  { at: ['forge'], need: { iore: 2 }, out: 'iron', n: 1, t: 12 },
  { at: ['pan'], need: { mush: 2 }, out: 'fry', n: 1, t: 10 },
  { at: ['pan'], need: { shell: 1, mush: 1 }, out: 'saute', n: 1, t: 12 },
  { at: ['pan'], need: { shell: 1, berry: 2 }, out: 'sauce', n: 1, t: 12 },
  { at: ['pot'], need: { berry: 4 }, out: 'jam', n: 2, t: 16 },
  { at: ['pot'], need: { shell: 2, mush: 1 }, out: 'soup', n: 2, t: 20 },
  { at: ['pot'], need: { shell: 2, mush: 2, berry: 2 }, out: 'stew', n: 2, t: 26 },
];

// ---- 土地。番号は world.ts と同じ。cold と heat は [昼, 夜] の強さ（草原の夜の寒さが1）
export const LANDS: { name: string; cold: [number, number]; heat: [number, number]; farm: string; col: [number, number, number] }[] = [
  { name: '草原', cold: [0, 1], heat: [0, 0], farm: '', col: [134, 152, 88] }, { name: '貝の浜', cold: [0, .9], heat: [0, 0], farm: '', col: [176, 178, 122] },
  { name: '沼', cold: [0, 1.1], heat: [0, 0], farm: '', col: [84, 98, 66] }, { name: '深い森', cold: [0, 1], heat: [0, 0], farm: '', col: [58, 90, 52] },
  { name: '風の高原', cold: [.3, 1.4], heat: [0, 0], farm: '', col: [158, 172, 108] }, { name: '雪山', cold: [1.5, 2.6], heat: [0, 0], farm: '雪の下の土は凍っている', col: [232, 236, 240] },
  { name: '赤い谷', cold: [0, 1.1], heat: [.45, 0], farm: '', col: [182, 108, 74] }, { name: '火山', cold: [0, 0], heat: [1.7, 1.4], farm: '灰の上では育たない', col: [78, 68, 68] },
  { name: '砂漠', cold: [0, 1.5], heat: [1.4, 0], farm: '砂地は耕せない', col: [222, 192, 134] }, { name: '紅葉の森', cold: [.1, 1.1], heat: [0, 0], farm: '', col: [190, 120, 60] },
  { name: '黒い丘', cold: [.4, 1.3], heat: [0, 0], farm: '何も育たない土だ', col: [76, 70, 86] },
];
// ---- 主。番号は土地の番号と同じ。最後の1体は、ほかの10体をすべて倒すと現れる
export type Move = 'slam' | 'charge' | 'throw' | 'dig' | 'dive' | 'bite' | 'rain' | 'call';
/** r 大きさ、w 出やすさ、d 届く広さ、n 数、hit 痛さ */
export interface Atk { m: Move; w: number; hit: number; d?: number; n?: number }
export const BOSSES: { name: string; hp: number; r: number; spd: number; gap: number; iron: number; atk: Atk[] }[] = [
  { name: '牙王', hp: 420, r: 1.5, spd: 3.4, gap: 2.0, iron: 2, atk: [{ m: 'charge', w: 3, hit: 20 }, { m: 'bite', w: 2, hit: 14 }, { m: 'slam', w: 1, hit: 14, d: 4.2 }] },
  { name: '大蟹', hp: 620, r: 2.2, spd: 2.8, gap: 1.8, iron: 3, atk: [{ m: 'bite', w: 3, hit: 18 }, { m: 'slam', w: 2, hit: 20, d: 4.6 }, { m: 'throw', w: 2, hit: 14, d: 2.4, n: 3 }] },
  { name: '泥の獣', hp: 760, r: 1.6, spd: 3.6, gap: 1.6, iron: 3, atk: [{ m: 'bite', w: 3, hit: 18 }, { m: 'throw', w: 3, hit: 16, d: 2.6, n: 3 }, { m: 'charge', w: 1, hit: 20 }] },
  { name: '森の主', hp: 900, r: 1.7, spd: 4.2, gap: 1.7, iron: 4, atk: [{ m: 'charge', w: 3, hit: 24 }, { m: 'slam', w: 3, hit: 20, d: 5 }, { m: 'rain', w: 1, hit: 18, d: 2.2, n: 5 }] },
  { name: '大鷲', hp: 820, r: 1.8, spd: 4.4, gap: 1.7, iron: 4, atk: [{ m: 'dive', w: 4, hit: 24, d: 3.6 }, { m: 'throw', w: 2, hit: 15, d: 2.2, n: 4 }, { m: 'bite', w: 2, hit: 16 }] },
  { name: '氷の巨人', hp: 1500, r: 2.0, spd: 2.5, gap: 1.5, iron: 6, atk: [{ m: 'slam', w: 4, hit: 30, d: 5.2 }, { m: 'throw', w: 3, hit: 22, d: 2.8, n: 2 }, { m: 'rain', w: 2, hit: 20, d: 2.4, n: 7 }] },
  { name: '岩の巨人', hp: 1350, r: 2.0, spd: 2.5, gap: 1.6, iron: 8, atk: [{ m: 'slam', w: 4, hit: 28, d: 5 }, { m: 'throw', w: 3, hit: 22, d: 3, n: 2 }, { m: 'charge', w: 1, hit: 26 }] },
  { name: '溶岩の巨人', hp: 1800, r: 2.1, spd: 2.7, gap: 1.3, iron: 8, atk: [{ m: 'slam', w: 4, hit: 32, d: 5.4 }, { m: 'throw', w: 3, hit: 24, d: 3, n: 3 }, { m: 'rain', w: 3, hit: 24, d: 2.6, n: 8 }] },
  { name: '砂の大蛇', hp: 1200, r: 1.7, spd: 4.0, gap: 1.3, iron: 5, atk: [{ m: 'dig', w: 5, hit: 28, d: 3.8 }, { m: 'throw', w: 2, hit: 18, d: 2.4, n: 4 }, { m: 'bite', w: 2, hit: 20 }] },
  { name: '火狐', hp: 980, r: 1.2, spd: 6.4, gap: 1.1, iron: 5, atk: [{ m: 'throw', w: 4, hit: 18, d: 2.4, n: 5 }, { m: 'charge', w: 3, hit: 20 }, { m: 'bite', w: 2, hit: 16 }] },
  { name: '夜の王', hp: 5200, r: 2.6, spd: 4.2, gap: 1.2, iron: 0, atk: [{ m: 'charge', w: 3, hit: 32 }, { m: 'slam', w: 3, hit: 32, d: 6 }, { m: 'rain', w: 3, hit: 26, d: 2.8, n: 10 }, { m: 'throw', w: 2, hit: 24, d: 3, n: 5 }, { m: 'bite', w: 2, hit: 28 }, { m: 'call', w: 1, hit: 0, n: 2 }] },
];
export const LORD = 10;
