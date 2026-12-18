# 孤島の灯（ことうのひ）

ブラウザで遊ぶ、一人称視点のオープンワールドクラフトサバイバルゲーム。Three.js と TypeScript で作っています。PC とスマホに対応しています。

## 動かす

Node.js 22.18 以上が必要です。

```
npm install
npm run dev      # http://localhost:5173 で遊べる。保存すると自動で組み立て直す
npm run build    # dist/ に公開用のファイルを作る
npm test         # ルールのテスト（画面なし）
npm run check    # 型の確認
```

`dist/` の中身をどの静的サーバーに置いても動きます。`index.html` を直接開いても、ブラウザの制限で動きません。

## いまできること

- 約500 m四方の島（番号ごとに形が変わる）。採集、道具、料理、建築、夜の獣
- マス目式の持ち物（30マス、リュックで50マス）、装備枠4つ、食事枠
- 第1章「灯台の火」を最後まで

「みんなで遊ぶ」は準備中です。通信はまだありません。

## 中身

コードを直す人と AI は、先に [AGENTS.md](AGENTS.md) を読んでください。

## 素材

- 写真と立体の素材：[Poly Haven](https://polyhaven.com/)（CC0）。`tools/photo.py`、`tools/mesh.mjs`、`tools/ship.mjs` で軽くしたものを入れています
- 題字：[Yuji Boku](https://github.com/Kinutafontfactory/Yuji) の字形（SIL Open Font License）
- 音：すべてその場で合成
