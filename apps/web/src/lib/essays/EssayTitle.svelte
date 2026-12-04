<script lang="ts">
  import { ESSAY_TITLE_MAX } from '@plume/shared';

  let {
    value,
    oninput,
    onleave,
    autofocus = false,
  }: {
    value: string;
    oninput: (title: string) => void;
    /** Entrée ou flèche bas en fin de titre : on passe au texte. */
    onleave: () => void;
    autofocus?: boolean;
  } = $props();

  let field = $state<HTMLTextAreaElement>();

  // Hauteur ajustée au contenu (le titre peut tenir sur plusieurs lignes)
  function resize() {
    if (!field) return;
    field.style.height = 'auto';
    field.style.height = `${field.scrollHeight}px`;
  }

  $effect(() => {
    void value;
    resize();
  });

  $effect(() => {
    if (autofocus) field?.focus();
  });

  function handleInput(event: Event & { currentTarget: HTMLTextAreaElement }) {
    // Un titre tient sur une ligne : les retours à la ligne collés deviennent des espaces
    const raw = event.currentTarget.value;
    const clean = raw.replace(/[\r\n]+/g, ' ');
    if (clean !== raw) event.currentTarget.value = clean;
    oninput(clean);
    resize();
  }

  function onkeydown(event: KeyboardEvent & { currentTarget: HTMLTextAreaElement }) {
    const el = event.currentTarget;
    const atEnd = el.selectionStart === el.value.length && el.selectionEnd === el.value.length;
    if (event.key === 'Enter' || (event.key === 'ArrowDown' && atEnd)) {
      event.preventDefault();
      onleave();
    }
  }
</script>

<textarea
  bind:this={field}
  {value}
  rows="1"
  maxlength={ESSAY_TITLE_MAX}
  placeholder="Titre"
  aria-label="Titre de l’essai"
  spellcheck="true"
  oninput={handleInput}
  {onkeydown}
  class="essay-title mb-8 block w-full resize-none overflow-hidden bg-transparent font-title text-[28px] leading-tight font-semibold tracking-tight text-ink outline-none placeholder:text-ink-faint/70"
></textarea>
