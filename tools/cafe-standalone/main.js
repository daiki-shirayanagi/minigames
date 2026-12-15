// claude.ai などに単体で置くための入口（PWA なし・ほそぼそ珈琲だけ）
import { mount } from 'svelte';
import '../../src/ds.css';
import Cafe from '../../src/games/Cafe.svelte';

mount(Cafe, { target: document.getElementById('app'), props: { game: { id: 'cafe', title: 'ほそぼそ珈琲', color: '#e0a86a', standalone: true } } });
