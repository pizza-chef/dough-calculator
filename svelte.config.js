/** @type {import("@sveltejs/vite-plugin-svelte").SvelteConfig} */
export default {
  compilerOptions: {
    // Svelte 5 runes only: no `export let`, `$:`, `on:click` or createEventDispatcher.
    runes: true,
  },
}
