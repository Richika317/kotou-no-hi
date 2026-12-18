# このプロジェクトを直す AI と人へ

日本語のゲームです。画面の文、コメント、やり取りは日本語で書きます。

今の状態、次にやること、はまりやすい所は [HANDOFF.md](HANDOFF.md) にあります。作業が終わったら、HANDOFF.md も新しくします。

## 決まり

1. **`src/sim/` は画面に触れない。** three.js、DOM、音を import しない。部屋の主のブラウザでも、テストでも、同じ物を動かすため
2. 画面側（`src/main.ts`、`src/view/`）から状態を変えるときは、必ず `sim.cmd(pid, {...})` を通す。起きたことは `sim.flush()` の出来事で受け取る
3. 数字（強さ、材料、大きさ、料理）は `src/sim/data.ts` だけで決める
4. 直したら `npm run check` と `npm test` を通す。ルールを変えたらテストも足す
5. **セーブを壊さない。** 形式を変えるときは `save()` の `v` を上げ、`Sim.load` に前の形式からの変換を書く。`src/sim/world.ts` で乱数を使う順番を変えると、物の番号がずれて既存のセーブが壊れる
6. 画面の文は短く、はっきり書く。PC とスマホ（横、縦）の両方で確かめる

## どこに何があるか

| 場所 | 中身 |
|---|---|
| `src/sim/data.ts` | 物、作り方、建物、料理の表 |
| `src/sim/sim.ts` | ルール本体。命令、時間、獣、保存 |
| `src/sim/inv.ts` | マス目の持ち物 |
| `src/sim/hearth.ts` | 焚き火、フライパン、鍋 |
| `src/sim/world.ts` | 島の形と11の土地。置いてある物は、32 m四方ごとに、近づいたときに作る（`cell`、`node`） |
| `src/sim/boss.ts` | 主の動き。攻撃は、前ぶれの円（`Zone`）を置いてから当てる |
| `src/sim/story.ts` | くらしの手引き（`GUIDE`）と老人の会話 |
| `src/main.ts` | 起動、操作、1コマごとの更新、建築モード |
| `src/view/gfx.ts` | 光、空、霧、最後の画面処理、画質の設定 |
| `src/view/ground.ts` `plants.ts` `models.ts` | 地面と海、草木と岩、建物・道具・人物・獣・火 |
| `src/view/human.ts` `folk.ts` | 人と獣の体（骨、動きを混ぜる、手足を届かせる）と、仲間・老人・獣・自分の腕 |
| `src/view/people.ts` | `tools/human/` が作る。手で直さない |
| `src/view/beasts.ts` `zoo.ts` | 動物の体と動き。`zoo.ts` は `tools/animals/` が作る。手で直さない |
| `src/view/bosses.ts` | 主の姿、攻撃の円、すみかの石と光、溶岩、天気 |
| `src/view/map.ts` | 島の地図の絵 |
| `src/view/settings.ts` | 設定の項目。1行足せば1つ増える。キーの割り当ても |
| `src/view/ui.ts` + `index.html` | 画面の部品と見た目（CSS は index.html の中） |
| `src/view/icons.ts` | 3D モデルを撮って持ち物の絵にする |
| `src/view/meshes.ts` `ship.ts` `logo.ts` | `tools/` が作る。手で直さない |
| `src/net.ts` | 通信。`Host`（部屋の主。本物の Sim を動かす）、`Client` と `Mirror`（客。差分を受け取り、自分の動きだけ先に進める）。送る形を変えたら `VER` を上げる |
| `tools/multi.mjs` | 3つのブラウザを実際につなぐ確認 |
| `tools/e2e.mjs` | 本物のキー、マウス、指で動かす確認（Chrome が必要） |
| `tools/ui.mjs` | 持ち物などの画面を、PC・スマホ横・スマホ縦で撮る |
| `tools/shot.mjs` + `scenes.mjs` | 決めた場面を `shots/` に撮る。例：`node tools/shot.mjs hut night` |

## 1つ足すときの手順

- **物**：`data.ts` の `Item` と `ITEMS`（大きさ `size`、重ねられる数 `stack`）→ 絵の形を `icons.ts` の `EXTRA` か `models.ts` の `TOOLS`
- **作り方**：`data.ts` の `CRAFT`。`stage` はいまは全部 0（最初から作れる）
- **建物**：`data.ts` の `BUILD` → 置ける条件を `sim.ts` の `snap` → 形を `models.ts` の `BUILDS`
- **作物**：`data.ts` の `CROPS` → 育つ姿を `models.ts` の `CROP`
- **動物**：`data.ts` の `ANIMALS` → 体を `tools/animals/extract.mjs` で作り、`beasts.ts` で動かす
- **土地**：`world.ts` の `B` と `raw`（形）、`data.ts` の `LANDS`（名前、寒さ、暑さ）、`ground.ts`（色）、`main.ts` の `climate`（空気の色）
- **主**：`data.ts` の `BOSSES`（番号は土地と同じ）→ 姿を `bosses.ts` の `BossV`
- **防具**：`ITEMS` の `arm`（頭0、胴1、足2、守り、寒さよけ、暑さよけ）→ 絵を `icons.ts`
- **料理**：`data.ts` の `DISH`
- **会話**：`story.ts` の `TALK`

## 目指すもの

脱出ではなく、大きな島での、のんびりした暮らし。敵は夜だけ（主は、すみかに近づいたときだけ）。拠点の近くには出さず、柵や明かりで防げるようにする。道のりは長くてよい。

## これから作るもの

[HANDOFF.md](HANDOFF.md) の「次にやること」を見てください。
