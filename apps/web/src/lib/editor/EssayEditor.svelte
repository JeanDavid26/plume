<script lang="ts">
  import { onMount } from 'svelte';
  import { Editor } from '@tiptap/core';
  import { newId } from '@plume/shared';
  import { contentToDoc, type EssayContent } from './convert.js';
  import { createEditorExtensions } from './extensions.js';
  import { sentenceOutlineKey } from './plugins/outline.js';

  let {
    initialContent,
    showSentences = false,
    editor = $bindable(),
    onchange,
    onready,
    onselection,
  }: {
    initialContent: EssayContent;
    showSentences?: boolean;
    editor?: Editor;
    /** Le document a changé (frappe, segmentation…). */
    onchange?: (editor: Editor) => void;
    /** L'éditeur est prêt, contenu initial chargé. */
    onready?: (editor: Editor) => void;
    /** Le curseur ou la sélection a bougé. */
    onselection?: (editor: Editor) => void;
  } = $props();

  let element: HTMLDivElement;

  onMount(() => {
    const instance = new Editor({
      element,
      extensions: createEditorExtensions(newId),
      content: contentToDoc(initialContent, () => newId('paragraph')).toJSON(),
      editorProps: {
        attributes: { class: 'essay-prose', lang: 'fr', spellcheck: 'true' },
      },
      onUpdate: ({ editor }) => onchange?.(editor),
      onSelectionUpdate: ({ editor }) => onselection?.(editor),
    });
    editor = instance;
    onready?.(instance);
    return () => instance.destroy();
  });

  $effect(() => {
    const show = showSentences;
    if (editor && sentenceOutlineKey.getState(editor.state) !== show) {
      editor.view.dispatch(editor.state.tr.setMeta(sentenceOutlineKey, show));
    }
  });
</script>

<div bind:this={element} class="essay-editor"></div>
