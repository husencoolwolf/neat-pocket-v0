<script>
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { auth } from '$lib/stores/auth.js';

  onMount(() => {
    if ($auth.isLoggedIn) {
      goto('/dashboard');
    } else {
      goto('/login');
    }
  });
</script>
