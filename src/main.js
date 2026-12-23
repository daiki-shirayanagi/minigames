import { mount } from 'svelte';
import './ds.css';
import App from './App.svelte';
import './pwa.svelte.js';
import './wakelock.js';
import { initInstall } from './frost-app/install.svelte.js';

initInstall({ frostOnly: false });
mount(App, { target: document.getElementById('app') });
