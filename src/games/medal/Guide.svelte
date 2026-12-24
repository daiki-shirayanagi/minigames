<script>
  // 📖 で開く遊び方の説明。数字はできるだけルールの値から作る
  import { JEWELS, PUSH_COINS, PUSH_CHAIN } from './jewels.js';
  import { EARN_YEN, EARN_SEC } from './shop.js';

  let { machine } = $props();

  const small = $derived([
    ['pink', 'ピンク', `ルーレットを回す。メダル、🗝️カギ、💎ジュエル、PUSH（ボーナスプッシュ）のどれかが当たる。この台はカギ${machine.keys}本でメダルタワーが出る。`],
    ['yellow', 'イエロー', 'すごろくのさいころを振って進む。'],
    ['green', 'グリーン', 'イエローと同じく、すごろくを進む。止まったマスやゴールでもらえるメダルが2倍。'],
    ['purple', 'パープル', `ボーナスプッシュ。左の台にメダルが${PUSH_COINS}枚落ち、押し台がまとめて押し出す。当たりが続くと最大${PUSH_CHAIN}回まで連チャン。`],
  ]);
  const big = [
    ['ruby', 'ルビー', '右の円盤で抽選。RED JP の全部か半分、メダル30枚か50枚、メダルタワーのどれかが必ず当たる。'],
    ['sapphire', 'サファイア', 'BLUE JP の枚数を、抽選なしでそのままもらえる。'],
    ['topaz', 'トパーズ', '右の円盤で倍率（2・3・5倍）を抽選。すごろくで今いるマスの枚数にかけて、さらに30枚もらえる。枚数のないマスでは10枚として数える。'],
  ];
  const squares = [
    ['数字', 'その枚数のメダルと、左の台にジュエル1個'],
    ['💎', '左の台にジュエル1個とメダル'],
    ['P1 P2', 'その回数のボーナスプッシュと、左の台にジュエル1個'],
    ['🎮', 'ミニゲーム'],
    ['🎲', 'メダルを賭けるミニゲーム'],
    ['👑', 'ゴール。ミニゲームに勝つと章クリア'],
  ];
</script>

{#snippet jewels(list)}
  <ul class="jewels">
    {#each list as [kind, name, text] (kind)}
      <li>
        <i class:big={JEWELS[kind].big} style="--c:{JEWELS[kind].color}"></i>
        <div><b>{name}</b><p>{text}</p></div>
      </li>
    {/each}
  </ul>
{/snippet}

<h3>ゲームの進め方</h3>
<ol class="steps">
  <li>「メダル投入」でメダルを入れる。長押しすると続けて入る。</li>
  <li>たまったメダルが押されて手前に落ちると、手持ちのメダルになる。</li>
  <li>ジュエルを手前に落とすと、色ごとの効果が起きる。</li>
  <li>当たったメダルは台の上から降ってくる。それがまた、メダルやジュエルを押し出す。</li>
</ol>

<h3>小さいジュエル</h3>
{@render jewels(small)}

<h3>ビッグジュエル</h3>
<p>すごろくの章クリアか、ミニゲームの大成功で出てくる。</p>
{@render jewels(big)}
<p>RED JP と BLUE JP は、メダルを入れるほど増える。</p>

<h3>すごろくのマス</h3>
<dl>
  {#each squares as [mark, text]}<dt>{mark}</dt><dd>{text}</dd>{/each}
</dl>
<p>さいころで砂嵐が出ると、マスをもどる。</p>

<h3>左の台（ボーナスプッシャー）</h3>
<p>ごほうびのジュエルとメダルは、まず左の台にたまる。ボーナスプッシュが起きると、下の台へ落ちてくる。</p>

<h3>こまった時は</h3>
<p>下の台のジュエルがなくなったら、そのままメダルを入れていくと、ランプの精がジュエルを届けてくれる。</p>
<p>メダルが足りなくなったら「コインを買う」へ。お金はゲームの中だけのもので、{EARN_SEC / 60}分遊ぶごとに{EARN_YEN}円もらえる。</p>

<style>
  h3 { margin-top: var(--s-5); font-size: var(--fs-md); font-weight: 900; color: var(--accent); }
  h3:first-child { margin-top: 0; }
  p, li, dl { font-size: var(--fs-sm); line-height: 1.7; }
  p, ol, ul, dl { margin: var(--s-2) 0 0; }
  .steps { padding-left: 1.5em; }
  .steps li + li { margin-top: var(--s-1); }
  .jewels { padding: 0; list-style: none; }
  .jewels li { display: flex; gap: var(--s-3); }
  .jewels li + li { margin-top: var(--s-3); }
  .jewels div { flex: 1; min-width: 0; }
  .jewels p { margin: 0; }
  .jewels i {
    width: 24px; height: 24px; margin: 2px 4px 0; flex: none; border-radius: 50%;
    background: radial-gradient(circle at 34% 28%, #fff 0 9%, transparent 34%), var(--c);
    box-shadow: inset 0 -4px 7px rgba(0, 0, 0, .35);
  }
  .jewels i.big { width: 28px; height: 28px; margin: 2px 2px 0; box-shadow: inset 0 -5px 9px rgba(0, 0, 0, .35), 0 0 0 2px #f0be4a; }
  dl { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: var(--s-1) var(--s-3); }
  dt { font-weight: 900; }
  dd { margin: 0; }
</style>
