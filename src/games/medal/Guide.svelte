<script>
  // 📖 で開く遊び方の説明。数字と当たりの一覧は、できるだけルールの値から作る
  import { JEWELS, PUSH_COINS, PUSH_CHAIN, TOWER, GUARD_SEC, DICE_REFUND, WIDE_SEC, lotteryFor } from './jewels.js';
  import { CHAPTERS, LAST, FACES, DICE_MAX } from './story.js';
  import { EARN_YEN, EARN_SEC } from './shop.js';
  import { PRIZES } from './prize/prizes.js';

  let { machine } = $props();

  const TABS = ['ゲームの流れ', 'ジュエル', 'すごろく'];
  let tab = $state(0), page = $state();
  function show(i) { tab = i; page.scrollTop = 0; }

  const prizes = (kind) => lotteryFor(kind).list.map((c) => c.label);
  const small = $derived([
    { kind: 'pink', name: 'ピンク', what: 'ルーレット', text: `止まった所の賞をゲット！ 🗝️はカギ、💎は左の台にジュエル1個、BP はボーナスプッシュ。`, prizes: prizes('pink') },
    { kind: 'yellow', name: 'イエロー', what: '横穴ガード', text: `${GUARD_SEC}秒間、左右の壁の横穴がふさがる！ 続けて落とすと、時間がのびる。` },
    { kind: 'green', name: 'グリーン', what: 'チャッカー拡大', text: `${WIDE_SEC}秒間、チャッカーの幅が2倍に！ さいころをためるチャンス。` },
    { kind: 'purple', name: 'パープル', what: 'ボーナスプッシュ（BP）確定', text: `左の台にメダル${PUSH_COINS}枚を足して、まとめてプッシュ！ 最大${PUSH_CHAIN}連チャン。` },
  ]);
  const big = [
    { kind: 'ruby', name: 'ルビー', what: 'RED JP チャンス', text: '落としたルビーが、そのまま右の円盤へ。JP の穴に止まれば、大きな💰が降りてきて、RED JP を全部獲得！', prizes: prizes('ruby') },
    { kind: 'sapphire', name: 'サファイア', what: 'BLUE JP 確定', text: '落とすだけで、流れ星と一緒に BLUE JP の枚数が全部降ってくる！' },
    { kind: 'topaz', name: 'トパーズ', what: 'タワーチャンス', text: `落としたトパーズが、そのまま右の円盤へ。止まった穴の枚数だけ、タワー枚数がアップ！ タワーの穴に止まれば、たまった枚数のメダルタワーが出現。`, note: `タワー枚数は${TOWER.start}枚から。タワーか、カギの財宝が出ると${TOWER.start}枚に戻る`, prizes: prizes('topaz') },
  ];
  const squares = [
    ['数字', '', 'メダル払い出し', '書いてある枚数'],
    ['💎', '', 'ジュエル', '左の台に、ジュエル1個とメダル'],
    ['🎲1', '', 'さいころ', 'さいころを1回分プラス'],
    ['BP', 'push', 'ボーナスプッシュ', 'パープルと同じ、連チャンつきのプッシュ。ジュエル1個つき'],
    ['🎮', 'mini', 'ミニゲーム', 'クリアでジュエルとメダル'],
    ['💰', 'mini', 'メダルを賭けるミニゲーム', '勝てば賭けたメダルが増える'],
    ['👑', 'goal', 'ゴール', 'ミニゲームに勝てば章クリア！'],
  ];
</script>

{#snippet jewels(list)}
  <ul class="jewels">
    {#each list as j (j.kind)}
      <li style="--c:{JEWELS[j.kind].color}">
        <i class:big={JEWELS[j.kind].big}></i>
        <div>
          <h4>{j.name}<em>{j.what}</em></h4>
          <p>{j.text}</p>
          {#if j.prizes}<p class="prizes">{#each j.prizes as z}<span>{z}</span>{/each}</p>{/if}
          {#if j.note}<p class="note">※{j.note}</p>{/if}
        </div>
      </li>
    {/each}
  </ul>
{/snippet}

<div class="tabs">
  {#each TABS as t, i}<button aria-pressed={tab === i} onclick={() => show(i)}>{t}</button>{/each}
</div>
<!-- svelte-ignore a11y_no_noninteractive_tabindex (キーボードでもスクロールできるように) -->
<div class="page" bind:this={page} tabindex="0" role="region" aria-label={TABS[tab]}>
  {#if tab === 0}
    <p class="lead">ジュエルを落として、<wbr />大量メダルをねらえ！</p>
    <ol class="steps">
      <li><h4>メダルを入れよう</h4><p>「メダル投入」を押すと1枚、長押しで連続投入。手前に落ちたメダルが、あなたのもの！ 左右の壁の、赤く光る横穴に落ちたメダルは、もどってこない。</p></li>
      <li><h4>チャッカーをねらおう</h4><p>左右に動く光る輪が、チャッカー。メダルが通ると、すごろくのさいころを1回振れる！</p></li>
      <li><h4>スモールジュエルを落とそう</h4><p>落としたジュエルの色で、ルーレットやチャッカー拡大がスタート。</p></li>
      <li><h4>ボーナスプッシュ（BP）で一気に落とそう</h4><p>ごほうびのジュエルは、左のボーナスプッシャーにたまる。プッシュが起きると、メダルと一緒に下の台へ！</p></li>
      <li><h4>ビッグジュエルでジャックポット！</h4><p>すごろくの章クリアや、ミニゲームの大成功で登場。手前まで押して落とせば、大量メダルのチャンス！</p></li>
    </ol>
    <h3>こんな時は</h3>
    <dl class="help">
      <dt>ジュエルがなくなった</dt><dd>チャッカーをねらおう。すごろくのマスで、ジュエルと BP が手に入る。</dd>
      <dt>メダルが足りない</dt><dd>「コインを買う」で増やせる。お金はゲームの中だけのもので、{EARN_SEC / 60}分遊ぶごとに{EARN_YEN}円もらえる。</dd>
      <dt>メダルがたまった</dt><dd>「台をかえる」から「←」でゲームセンターに戻り、「景品交換所」へ。メダル{PRIZES[0].price.toLocaleString()}枚から景品と交換でき、もらった景品は「家の棚」に飾れる。</dd>
    </dl>
    <p class="note">※メダルとお金は、ゲームセンターのどの台でも共通。盤面、JP、タワー枚数、カギ、すごろくは台ごとに自動で保存<br />※投入した枚数と獲得した枚数に合わせて、ルーレットやさいころなどの当たりやすさは変わる</p>
  {:else if tab === 1}
    <h3>スモールジュエル</h3>
    {@render jewels(small)}
    <h3>🗝️カギ</h3>
    <p>カギを{machine.keys}本集めると、メイン台がせり上がって傾き、のっているメダルとジュエルが滝のように落ちる！ さらに滝の奥の秘密の扉がひらいて、画面の上の TOWER と同じ枚数の財宝を獲得。</p>
    <dl class="help">
      <dt>集め方</dt><dd>ピンクのジュエルを落として、ルーレットで🗝️に止まると1本。</dd>
      <dt>見かた</dt><dd>画面の上の「🗝️0/{machine.keys}」が、集めた本数と必要な本数。</dd>
    </dl>
    <p class="note">※扉がひらくと、カギは0本、TOWER は{TOWER.start}枚に戻る<br />※必要な本数は台によって違い、集めたカギは台ごとに残る</p>
    <h3>ビッグジュエル</h3>
    {@render jewels(big)}
    <p class="note">※RED JP と BLUE JP は、メダルを入れるほど増える<br />※画面の上の TOWER が、今のタワー枚数<br />※当たったメダルは、台の上から降ってくる</p>
  {:else}
    <p class="lead">マスを進んで、<wbr />ゴールの👑をめざせ！</p>
    <p>メダルがチャッカーを通ると、さいころを1回振る。さいころの目は {FACES.join('、')}。0 が出たら、進まずにひと休み。</p>
    <p>1つの章は{LAST + 1}マス。さいころは{DICE_MAX}回分までためておける。</p>
    <p>画面の上にあるマスの列を押すと、全体マップが見られる。</p>
    <h3>マスの種類</h3>
    <ul class="squares">
      {#each squares as [mark, look, name, text]}
        <li><span class="sq {look}">{mark}</span><div><h4>{name}</h4><p>{text}</p></div></li>
      {/each}
    </ul>
    <h3>章クリアのごほうび</h3>
    <p>メダルの払い出しに加えて、ビッグジュエルが登場！ {CHAPTERS.map((c, i) => `第${i + 1}章は${JEWELS[c.gem].name}`).join('、')}。章が進むと、次の物語が始まる。</p>
    <p class="note">※ミニゲームの難しさや倍率は毎回変わる。台がよく出ている時ほど、手ごわくなりやすい<br />※ミニゲームで大成功した時も、ビッグジュエルが出る<br />※さいころがいっぱいの時、🎲のマスの分は、1回につきメダル{DICE_REFUND}枚になる</p>
  {/if}
</div>

<style>
  .tabs { display: flex; gap: 6px; margin-top: var(--s-3); }
  .tabs button {
    flex: 1; min-height: 44px; padding: 0 4px; white-space: nowrap; cursor: pointer;
    border: 2px solid var(--line); border-radius: var(--r-pill); background: none; color: var(--text); font: 800 var(--fs-xs)/1 var(--font);
  }
  .tabs button[aria-pressed='true'] { border-color: var(--accent); background: var(--accent); color: var(--on-accent); }
  /* 説明だけをスクロールさせ、見出しと閉じるボタンはいつも見せる */
  .page { flex: 1; min-height: 0; margin-top: var(--s-3); overflow: auto; touch-action: pan-y; text-align: left; }
  h3 { margin-top: var(--s-5); font-size: var(--fs-md); font-weight: 900; color: var(--accent); }
  h3:first-child { margin-top: 0; }
  h4 { margin: 0; font-size: var(--fs-sm); font-weight: 900; line-height: 1.5; }
  p, dl { font-size: var(--fs-sm); line-height: 1.6; }
  p, ol, ul, dl, dd { margin: 0; padding: 0; }
  ol, ul { list-style: none; }
  h3 + *, .lead + * { margin-top: var(--s-3); }
  .lead { text-align: center; font-size: var(--fs-md); font-weight: 900; line-height: 1.5; color: #ffe9a3; word-break: keep-all; }
  .note { margin-top: var(--s-2); font-size: var(--fs-xs); color: var(--text-dim); }
  li { display: flex; gap: var(--s-3); }
  li + li { margin-top: var(--s-4); }
  li > div { flex: 1; min-width: 0; }
  .steps { counter-reset: step; }
  .steps li { display: block; position: relative; padding-left: 40px; counter-increment: step; }
  .steps li::before {
    content: counter(step); position: absolute; left: 0; top: 0; width: 28px; height: 28px; display: grid; place-items: center;
    border-radius: 50%; background: #f0be4a; color: #3a0d1e; font-weight: 900;
  }
  .steps h4 { font-size: 1rem; line-height: 28px; }
  .jewels i {
    width: 24px; height: 24px; margin: 2px 4px 0; flex: none; border-radius: 50%;
    background: radial-gradient(circle at 34% 28%, #fff 0 9%, transparent 34%), var(--c);
    box-shadow: inset 0 -4px 7px rgba(0, 0, 0, .35);
  }
  .jewels i.big { width: 28px; height: 28px; margin: 2px 2px 0; box-shadow: inset 0 -5px 9px rgba(0, 0, 0, .35), 0 0 0 2px #f0be4a; }
  .jewels h4 { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 8px; }
  .jewels em { padding: 1px 10px; border-radius: var(--r-pill); border: 2px solid var(--c); font-size: var(--fs-xs); font-style: normal; }
  .jewels .prizes { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 4px; }
  .prizes span { padding: 1px 8px; border-radius: 6px; background: #14206b; color: #ffe9a3; font-size: var(--fs-xs); font-weight: 800; }
  .sq { width: 44px; height: 30px; flex: none; display: grid; place-items: center; border-radius: 6px; background: #14206b; color: #ffe9a3; font-size: 13px; font-weight: 900; box-shadow: inset 0 0 0 1px rgba(240, 190, 74, .45); }
  .sq.mini { background: #0b7f86; }
  .sq.push { background: #6a2bc0; color: #fff; }
  .sq.goal { background: #f0be4a; }
  p + .help { margin-top: var(--s-3); }
  .help dt { font-weight: 900; }
  .help dd + dt { margin-top: var(--s-3); }
</style>
