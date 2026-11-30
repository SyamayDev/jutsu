import '@fontsource-variable/inter/wght.css';
import './ui/styles/fonts-jp.css';
import './ui/styles/base.css';
import './ui/styles/start.css';
import './ui/styles/chrome.css';
import './ui/styles/stage.css';
import { App } from './app/App';
import { env } from './app/env';
import { initLang } from './i18n';

initLang();

const container = document.getElementById('app');
if (container) {
  const app = new App(container);
  if (env.debug) {
    (window as unknown as { __APP__: App }).__APP__ = app;
  }
}
