// The door to the example week.
import { enter } from '/tour.js';
const button = document.getElementById('enter'), wrong = document.getElementById('wrong');
button.onclick = async () => {
  button.disabled = true;
  try {
    if (await enter()) return location.replace('/');
    wrong.textContent = 'This browser already has your own notes. Log in to keep them.';
  } catch (error) { console.error(error); wrong.textContent = 'No connection. Check your internet and try again.'; }
  button.disabled = false;
};
