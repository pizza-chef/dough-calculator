<script lang="ts">
  import DoughForm from './components/DoughForm.svelte'
  import ResetControl from './components/ResetControl.svelte'
  import Results from './components/Results.svelte'
  import SavedDoughs from './components/SavedDoughs.svelte'
  import SummaryBar from './components/SummaryBar.svelte'
  import { locale as browserLocale } from './lib/locale'
  import { doughState, type DoughState } from './lib/state.svelte'

  interface Props {
    /** The state to use; tests pass their own, the app uses the shared instance. */
    appState?: DoughState
    locale?: string
  }

  let { appState = doughState, locale = browserLocale }: Props = $props()

  // Autosave the inputs on every change and keep the saved list in step with
  // other tabs ($effect needs component init). The state instance is fixed for
  // the component's lifetime, so reading the initial value of the prop here is
  // intended.
  // svelte-ignore state_referenced_locally
  appState.startAutosave()
  // svelte-ignore state_referenced_locally
  appState.startSync()
</script>

<div class="page">
  <header class="header">
    <h1>Dough Calculator</h1>
    <p class="tagline">Pizza dough by baker’s percentages</p>
  </header>

  <main>
    <div class="inputs">
      <DoughForm {appState} {locale} />
      <ResetControl onreset={() => appState.reset()} />
      <SummaryBar result={appState.result} {locale} />
    </div>

    <Results result={appState.result} doughType={appState.inputs.doughType} {locale} />

    <SavedDoughs {appState} {locale} />
  </main>

  <footer class="footer">
    <p>All weights in grams. Percentages are of the total flour. Yeast is instant dry yeast.</p>
  </footer>
</div>

<style>
  .page {
    width: 100%;
    max-width: 35rem;
    margin: 0 auto;
    padding: max(1rem, env(safe-area-inset-top, 0px)) var(--page-pad-x)
      max(1rem, env(safe-area-inset-bottom, 0px));
  }

  .header h1 {
    margin: 0;
    font-size: 1.75rem;
    line-height: 1.2;
  }

  .tagline {
    margin: 0.25rem 0 1rem;
    color: var(--muted);
  }

  .inputs {
    /* The summary bar is sticky inside this block: it rides along at the bottom
       of the screen while the inputs scroll and stops just above the results. */
    position: relative;
  }

  .footer {
    margin-top: 1.5rem;
    color: var(--muted);
    font-size: 0.9375rem;
    text-align: center;
  }
</style>
