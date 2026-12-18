# 人と獣の体を作り直す手順

```bash
git clone --depth 1 https://github.com/makehumancommunity/makehuman mh
git clone --depth 1 https://github.com/makehumancommunity/mpfb2 mpfb
git clone https://github.com/una-dinosauria/cmu-mocap cmu
gcc -O3 -march=native -ffast-math -shared -fPIC tools/human/c.c -o tools/human/out/c.so -lm
python3 tools/human/mesh.py mh mpfb   # 体と服の形
python3 tools/human/ao.py             # かげり（2分ほど）
python3 tools/human/skin.py mpfb      # 肌の絵 → assets/skin_*.webp
python3 tools/human/anim.py cmu       # 動き。使う区間は clips.json
python3 tools/human/pack.py           # まとめ → src/view/people.ts
```

numpy、scipy、opencv が必要です。
