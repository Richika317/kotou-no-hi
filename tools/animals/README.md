# 動物の体を作り直す手順
元の素材はすべて CC0。鹿といのしし：ToxSam/cc0-models-Polygonal-Mind（projects/MomusPark の DeerArmature.glb、PigArmature.glb）。きつねとかもめ：scottpetrovic/mesh2motion-app（static/assets/fox/model.glb、bird/variations/seagull.glb）。
4つの glb を1つのフォルダに置き、`node tools/animals/extract.mjs <そのフォルダ>` を実行すると、`src/view/zoo.ts` と `assets/zoo_*.webp` ができる。
