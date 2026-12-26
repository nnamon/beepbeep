<script lang="ts">
  // Your own texts: choose one, paste one or open a .txt file. They are saved
  // in this browser, and the LICW exercises, Copy drill and Send drill share them.
  import { onMount } from 'svelte';
  import Button from './Button.svelte';
  import Select from './Select.svelte';
  import { deleteText, listTexts, saveText, type SavedText } from '../lib/state/texts';
  import { cardsFromText } from '../lib/train/cards';
  import { settings } from '../lib/state/settings.svelte';

  let {
    texts = $bindable([]),
    value,
    perLine = false,
    onchange,
  }: {
    texts?: SavedText[];
    /** The chosen text's id. One that has gone falls back to the first left. */
    value: string | null;
    perLine?: boolean;
    onchange: (id: string | null) => void;
  } = $props();

  onMount(async () => (texts = await listTexts().catch(() => [])));

  const chosen = $derived(texts.find((t) => t.id === value) ?? texts[0]);
  /** What it will play: the lines or words with Morse in them. */
  const playable = $derived(chosen ? cardsFromText(chosen.text, perLine).filter((c) => c.cw) : []);
  let adding = $state(false);
  let newName = $state('');
  let newText = $state('');
  let error = $state('');

  async function add(name: string, text: string) {
    try {
      const t = await saveText(name, text);
      texts = await listTexts();
      onchange(t.id);
      error = '';
    } catch {
      error = 'The text could not be saved because browser storage is unavailable.';
      return;
    }
    adding = false;
    newName = '';
    newText = '';
  }

  async function open(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const f = input.files?.[0];
    if (!f) return;
    let text: string;
    try {
      text = await f.text();
    } catch {
      error = 'That file could not be read. Nothing was saved.';
      return;
    } finally {
      // The same file can be chosen again after it has been changed.
      input.value = '';
    }
    if (!cardsFromText(text, false).some((c) => c.cw)) {
      error = 'That file has no characters BeepBeep can play. Nothing was saved.';
      return;
    }
    await add(f.name.replace(/\.[^.]+$/, ''), text);
  }

  async function remove() {
    if (!chosen) return;
    if (!confirm(`Delete "${chosen.name}"? Any other exercise using it will switch to your first saved text.`)) return;
    try {
      await deleteText(chosen.id);
      texts = await listTexts();
    } catch {
      error = 'The text could not be deleted because browser storage is unavailable.';
      return;
    }
    onchange(texts[0]?.id ?? null);
  }
</script>

<div class="texts">
  {#if texts.length}
    <div class="row">
      <Select label="Text" options={texts.map((t) => ({ value: t.id, label: t.name }))} value={chosen?.id ?? texts[0].id} {onchange} />
      <Button kind="quiet" onclick={remove}>Delete</Button>
    </div>
    {#if chosen}
      {#if playable.length}
        <p class="preview mono">{playable[0].cw}</p>
        <p class="muted small">
          {playable.length === 1 ? `1 ${perLine ? 'line' : 'word'} of Morse` : `${playable.length} ${perLine ? 'lines' : 'words'} of Morse, each played on its own`}. The first is shown above.
        </p>
      {:else}
        <p class="warn">This text has no characters BeepBeep can play. Paste or open another one.</p>
      {/if}
    {/if}
  {:else}
    <p class="muted">No texts yet. Paste one or open a .txt file{settings.licwEnrolled ? ' (such as a class handout)' : ''}. You can also use Morse Browser files.</p>
  {/if}
  {#if adding}
    <label class="field"><span class="label">Name</span><input bind:value={newName} placeholder="BC2 phrases" /></label>
    <label class="field"><span class="label">Text</span><textarea bind:value={newText} rows="6" spellcheck="false"></textarea></label>
    <div class="row">
      <Button kind="primary" onclick={() => add(newName, newText)} disabled={!newText.trim()}>Save text</Button>
      <Button kind="quiet" onclick={() => (adding = false)}>Cancel</Button>
    </div>
  {:else}
    <div class="row">
      <Button onclick={() => (adding = true)}>Paste text</Button>
      <label class="file"><input type="file" accept=".txt,text/plain" onchange={open} /><span>Open a .txt file</span></label>
    </div>
  {/if}
  {#if error}<p class="warn">{error}</p>{/if}
</div>

<style>
  /* The first line or word it plays, up to two lines of it. */
  .preview {
    display: -webkit-box;
    overflow: hidden;
    overflow-wrap: anywhere;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
  }

  .texts {
    display: flex;
    flex-direction: column;
    gap: var(--s-2);
  }

  .row {
    display: flex;
    flex-wrap: wrap;
    gap: var(--s-1);
    align-items: flex-end;
  }

  .field {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  input:not([type='file']),
  textarea {
    border: var(--hairline) solid var(--muted);
    border-radius: var(--radius);
    background: var(--surface);
    color: var(--ink);
    padding: var(--s-1);
    font: inherit;
    font-size: var(--size-field);
    max-width: 560px;
  }

  textarea {
    font-family: var(--font-mono);
    resize: vertical;
  }

  .file {
    display: inline-flex;
    align-items: center;
    min-height: var(--target);
    padding: 0 var(--s-2);
    border: var(--hairline) solid var(--line);
    border-radius: var(--radius);
    cursor: pointer;
  }

  .file input {
    position: absolute;
    width: 1px;
    height: 1px;
    opacity: 0;
  }

  .file:focus-within {
    outline: 2px solid var(--signal);
    outline-offset: 2px;
  }

  .small {
    font-size: var(--size-s);
  }

  p.small {
    font-size: var(--size-m);
  }

  .warn {
    border-left: 2px solid var(--signal);
    padding-left: var(--s-1);
  }
</style>
