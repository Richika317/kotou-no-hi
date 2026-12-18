# 孤島の灯（ことうのひ）

ブラウザで遊ぶ、大きな島で暮らす一人称視点のクラフトゲーム。畑、釣り、狩り、家づくりを、好きな順に楽しめます。Three.js と TypeScript で作っています。PC とスマホに対応しています。

**遊ぶ：https://richika317.github.io/kotou-no-hi/**

## 動かす

Node.js 22.18 以上が必要です。

```
npm install
npm run dev      # http://localhost:5173 で遊べる。保存すると自動で組み立て直す
npm run build    # dist/ に公開用のファイルを作る
npm test         # ルールのテスト（画面なし）
npm run check    # 型の確認
npm run e2e      # 本物のキーと指の操作、3人での通信の確認（Chrome が必要）
```

`main` に送ると、GitHub Actions がテストをして公開ページを更新します。`dist/` の中身をどの静的サーバーに置いても動きます。`index.html` を直接開いても、ブラウザの制限で動きません。

## いまできること

- さしわたし約5 kmの島（番号ごとに形が変わる）。草原、貝の浜、沼、深い森、高原、雪山、赤い谷、火山、砂漠、紅葉の森、黒い丘。地図つき
- 土地ごとの寒さと暑さ。革、毛皮、麻、鉄、主の骨の防具で防ぐ
- 各地の主10体と、すべて倒すと黒い丘に現れる夜の王
- 鉄鉱石と石炭を掘り、炉で鉄を溶かして、道具と防具を作る
- 畑（鍬で耕し、種をまき、じょうろで水をやる）、釣り（海と川で魚がちがう）、弓での狩り。鹿、猪、狐、かもめ
- 建築。土台、壁、屋根のほか、柵、石垣、戸、ランプ、石灯籠
- 獣は夜だけ。拠点の近くには出ず、柵や明かりを越えられない。「獣を出さない」設定もある
- マス目式の持ち物（30マス、リュックで50マス）、装備枠4つ、食事枠、料理
- やることの目安になる「くらしの手引き」15項目と、島の老人
- 最大8人の協力プレイ。1人が部屋を作り、ほかの人は6けたの番号か招待のリンクで入る

## みんなで遊ぶしくみ

部屋を作った人のブラウザで島が動き、ほかの人のブラウザが直接つながります（[PeerJS](https://peerjs.com/)、WebRTC）。専用のサーバーはありません。つなぐ相手を探すときだけ、PeerJS の無料の仲介サーバーを使います。

- 部屋を作った人がやめると、部屋は閉じます。島のセーブは、その人のブラウザに残ります
- 会社や学校の回線では、つながらないことがあります
- 直接つながるため、同じ部屋の人には通信の情報（IPアドレス）が技術的には見えます。番号は知り合いだけに教えてください

## 中身

コードを直す人と AI は、先に [AGENTS.md](AGENTS.md)（決まりと作り）と [HANDOFF.md](HANDOFF.md)（今の状態と、次にやること）を読んでください。

## 素材

- 写真と立体の素材：[Poly Haven](https://polyhaven.com/)（CC0）。`tools/photo.py`、`tools/mesh.mjs`、`tools/ship.mjs` で軽くしたものを入れています
- 人と獣の体：[MakeHuman](https://static.makehumancommunity.org/)（CC0）の人体から、`tools/human/` で作っています
- 人の動き：[CMU Graphics Lab Motion Capture Database](http://mocap.cs.cmu.edu/)（自由に利用可。NSF EIA-0196217 の助成で作られたもの）。BVH への変換は Bruce Hahne
- 動物：鹿と猪は [cc0-models-Polygonal-Mind](https://github.com/ToxSam/cc0-models-Polygonal-Mind)、狐とかもめは [mesh2motion-app](https://github.com/scottpetrovic/mesh2motion-app)（どちらもCC0）。`tools/animals/` で取り出しています
- 題字：[Yuji Boku](https://github.com/Kinutafontfactory/Yuji) の字形（SIL Open Font License）
- 音：すべてその場で合成
