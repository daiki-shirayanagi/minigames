import { mount } from 'svelte';
import './ds.css';
import App from './App.svelte';
import './pwa.svelte.js';
import './wakelock.js';

mount(App, { target: document.getElementById('app') });
