// Logged in? Then keep this phone and the account the same. Only looking around? Then say so.
import { account, follow, guest } from '/cloud.js';
if (guest()) import('/tour.js').then((tour) => tour.onPage()).catch(console.error); else if (account()) follow();
