import { mount } from 'svelte';
import './ds.css';
import App from './App.svelte';
import './pwa.svelte.js';
import './wakelock.js';
import { initInstall } from './frost-app/install.svelte.js';
import { initStats } from './stats.js';

initInstall({ frostOnly: false });
initStats({ frostOnly: false });
mount(App, { target: document.getElementById('app') });
