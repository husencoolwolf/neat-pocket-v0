import { writable } from 'svelte/store';

export const auth = writable({
  user: null,
  isLoggedIn: false
});
