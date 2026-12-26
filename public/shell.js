// The bar every page shares. On a phone the last three are reached from Home and Exercise.
const ICON = { home: 'M3 11 12 4l9 7M5.500 9.500V20h13V9.500', habits: 'M5 5 4 19M10 5 9 19M15 5l-1 14M20 5l-1 14M2 15 22 8', train: 'M3 9v6M6.500 6v12M6.500 12h11M17.500 6v12M21 9v6', food: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM12 7.500a4.500 4.500 0 1 0 0 9 4.500 4.500 0 0 0 0-9Z', mic: 'M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3ZM5.500 11a6.500 6.500 0 0 0 13 0M12 17.500V21' };
const PAGES = [['/', 'home', 'Home'], ['/today.html', 'habits', 'Habits'], ['/talk.html', 'mic', 'Speak'], ['/train.html', 'train', 'Exercise', '/myweek.html'], ['/food.html', 'food', 'Food'], ['/library.html', '', 'Library'], ['/health.html', '', 'Health'], ['/week.html', '', 'My report']];
const here = location.pathname === '/index.html' ? '/' : location.pathname;
document.querySelector('.nav').innerHTML = `<a class="brand" href="/">No Excuses</a>${PAGES.map(([href, icon, name, also]) => { const svg = icon && `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[icon]}"/></svg>`; return `<a href="${href}" class="${icon === 'mic' ? 'speak' : icon ? '' : 'far'}" ${[href, also].includes(here) ? 'aria-current="page"' : ''}>${icon === 'mic' ? `<i>${svg}</i>` : svg}${name}</a>`; }).join('')}`;
import '/follow.js';
navigator.serviceWorker?.register('/worker.js').catch(console.error);
