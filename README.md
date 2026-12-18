# 孤島の灯（ことうのひ）

ブラウザで遊ぶ、一人称視点のオープンワールドクラフトサバイバルゲーム。Three.js と TypeScript で作っています。PC とスマホに対応しています。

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

- 約500 m四方の島（番号ごとに形が変わる）。採集、道具、料理、建築、夜の獣
- マス目式の持ち物（30マス、リュックで50マス）、装備枠4つ、食事枠
- 第1章「灯台の火」を最後まで

- 最大8人の協力プレイ。1人が部屋を作り、ほかの人は6けたの番号か招待のリンクで入る

## みんなで遊ぶしくみ

部屋を作った人のブラウザで島が動き、ほかの人のブラウザが直接つながります（[PeerJS](https://peerjs.com/)、WebRTC）。専用のサーバーはありません。つなぐ相手を探すときだけ、PeerJS の無料の仲介サーバーを使います。

- 部屋を作った人がやめると、部屋は閉じます。島のセーブは、その人のブラウザに残ります
- 会社や学校の回線では、つながらないことがあります
- 直接つながるため、同じ部屋の人には通信の情報（IPアドレス）が技術的には見えます。番号は知り合いだけに教えてください

## 中身

コードを直す人と AI は、先に [AGENTS.md](AGENTS.md) を読んでください。

## 素材

- 写真と立体の素材：[Poly Haven](https://polyhaven.com/)（CC0）。`tools/photo.py`、`tools/mesh.mjs`、`tools/ship.mjs` で軽くしたものを入れています
- 人と獣の体：[MakeHuman](https://static.makehumancommunity.org/)（CC0）の人体から、`tools/human/` で作っています
- 人の動き：[CMU Graphics Lab Motion Capture Database](http://mocap.cs.cmu.edu/)（自由に利用可。NSF EIA-0196217 の助成で作られたもの）。BVH への変換は Bruce Hahne
- 題字：[Yuji Boku](https://github.com/Kinutafontfactory/Yuji) の字形（SIL Open Font License）
- 音：すべてその場で合成
