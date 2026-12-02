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
  }: {
    initialContent: EssayContent;
    showSentences?: boolean;
    editor?: Editor;
    onchange?: (editor: Editor) => void;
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
      onTransaction: ({ editor }) => onchange?.(editor),
    });
    editor = instance;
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
