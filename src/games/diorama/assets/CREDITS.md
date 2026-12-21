# 素材のクレジット

すべて [Poly Haven](https://polyhaven.com/) の CC0（パブリックドメイン）素材を、軽くするために縮小・減面・再圧縮したもの。

- テクスチャ: sparse_grass（草地）, stony_dirt_path（小道）, brown_mud_leaves_01（水辺）, brown_mud_rocks_01（島の側面・土）, rock_face_03（島の側面・岩）
  - `*_col.webp` = 色、`*_nrm.webp` = (法線X, 法線Y, 粗さ)
- HDRI: kloofendal_overcast_puresky → 明るさだけ取り出して `sky_lum.webp`（値は 1/2.5）
- モデル: rock_moss_set_01, rock_07, dead_tree_trunk, tree_stump_01, fern_02, stone_fire_pit
  - gltf-transform で減面・テクスチャ 512px webp・meshopt 圧縮し、バイナリを埋め込んだ glTF（`.gltf.json`）にしたもの

# 散歩する人

- `walker.gltf.json`: Meshy（meshy-t2.5 で形、meshy-7 で色付け、Mixamo 互換の骨と歩きのアニメーション）で作ったもの。テクスチャを 512px webp にして meshopt 圧縮
