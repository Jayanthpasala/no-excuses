// Logged in? Then keep this phone and the account the same.
if (localStorage.getItem('account')) import('/cloud.js').then((cloud) => cloud.follow()).catch(console.error);
