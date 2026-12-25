// The bar every page shares. A page is listed here only when it really works.
const ICON = { home: 'M3 11 12 4l9 7M5.5 9.5V20h13V9.5', habits: 'M5 5 4 19M10 5 9 19M15 5l-1 14M20 5l-1 14M2 15 22 8', train: 'M3 9v6M6.5 6v12M6.5 12h11M17.5 6v12M21 9v6', library: 'M4 4h6.500v6.500H4ZM13.500 4H20v6.500h-6.500ZM4 13.500h6.500V20H4ZM13.500 13.500H20V20h-6.500Z' };
const PAGES = [['/today.html', 'habits', 'Habits'], ['/train.html', 'train', 'Exercise', '/myweek.html'], ['/library.html', 'library', 'Library']];
const nav = document.querySelector('.nav');
nav.innerHTML = `<b class="brand">No Excuses</b>${PAGES.map(([href, icon, name, also]) => `<a href="${href}" ${[href, also].includes(location.pathname) ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[icon]}"/></svg>${name}</a>`).join('')}`;
nav.style.setProperty('--n', PAGES.length);
