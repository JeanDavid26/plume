import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet, type EditorView } from '@tiptap/pm/view';
import type { IdGenerator } from '@plume/shared';
import {
  insertParagraph,
  nearestSlot,
  slotTarget,
  type DropSlot,
  type HandleBlock,
} from '../block-handles.js';
import { applyMove } from '../structure.js';

/** Bloc en cours de glisser (atténué dans l'éditeur), ou null. */
export const blockHandlesKey = new PluginKey<HandleBlock | null>('blockHandles');

function draggedDecoration(view: EditorView['state'], block: HandleBlock): DecorationSet {
  const decos: Decoration[] = [];
  view.doc.descendants((node, pos) => {
    const type = block.kind === 'section' ? 'section' : 'paragraph';
    if (node.type.name === type && node.attrs.id === block.id) {
      decos.push(Decoration.node(pos, pos + node.nodeSize, { class: 'is-dragged-block' }));
      return false;
    }
    return node.type.name === 'section' || node.type.name === 'doc';
  });
  return DecorationSet.create(view.doc, decos);
}

const PLUS_ICON =
  '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>';
const GRIP_ICON =
  '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></svg>';

function button(label: string, icon: string, className: string): HTMLButtonElement {
  const el = document.createElement('button');
  el.type = 'button';
  el.tabIndex = -1; // au clavier : Alt+↑/↓ dans le plan
  el.className = className;
  el.setAttribute('aria-label', label);
  el.title = label;
  el.innerHTML = icon;
  return el;
}

/** Sections et paragraphes de l'éditeur, dans l'ordre du texte (depuis le DOM). */
function sectionElements(view: EditorView): HTMLElement[] {
  return [...view.dom.querySelectorAll<HTMLElement>(':scope > section[data-id]')];
}
function paragraphElements(section: HTMLElement): HTMLElement[] {
  return [...section.querySelectorAll<HTMLElement>(':scope > p[data-id]')];
}

/**
 * Poignées au survol d'un bloc de l'éditeur, à sa gauche :
 * - « + » ajoute un paragraphe vide après le paragraphe (en tête de section pour un titre) ;
 * - « ⠿ » se glisse pour déplacer le paragraphe, ou la section entière depuis son titre.
 * Les déplacements passent par les mêmes commandes que le plan (IDs conservés, annulables).
 */
export function blockHandlesPlugin(newId: IdGenerator): Plugin {
  return new Plugin<HandleBlock | null>({
    key: blockHandlesKey,
    state: {
      init: () => null,
      apply: (tr, value) => {
        const meta = tr.getMeta(blockHandlesKey) as HandleBlock | null | undefined;
        return meta === undefined ? value : meta;
      },
    },
    props: {
      decorations(state) {
        const block = blockHandlesKey.getState(state);
        return block ? draggedDecoration(state, block) : DecorationSet.empty;
      },
    },
    view(view) {
      const wrapper = view.dom.parentElement!;
      const handles = document.createElement('div');
      handles.className = 'block-handles';
      handles.hidden = true;
      const add = button('Ajouter un paragraphe', PLUS_ICON, 'block-handle');
      const grip = button('Glisser pour déplacer', GRIP_ICON, 'block-handle block-handle-grip');
      handles.append(add, grip);
      const indicator = document.createElement('div');
      indicator.className = 'block-drop-indicator';
      indicator.hidden = true;
      wrapper.append(handles, indicator);

      // Bloc survolé, repéré par ID : ProseMirror peut remplacer son élément à tout moment
      let current: { block: HandleBlock; sectionId: string } | null = null;

      /** Élément du bloc (titre ou paragraphe), retrouvé par ID dans le DOM actuel. */
      function elementOf(block: HandleBlock): HTMLElement | null {
        return block.kind === 'paragraph'
          ? view.dom.querySelector<HTMLElement>(`p[data-id="${CSS.escape(block.id)}"]`)
          : view.dom.querySelector<HTMLElement>(`section[data-id="${CSS.escape(block.id)}"]`);
      }
      let drag: { slot: DropSlot | null } | null = null;

      const hide = () => {
        if (!drag) handles.hidden = true;
      };

      function show(el: HTMLElement) {
        const section = el.closest<HTMLElement>('section[data-id]');
        if (!section) return;
        const sectionId = section.dataset.id!;
        const block: HandleBlock =
          el.tagName === 'P'
            ? { kind: 'paragraph', id: el.dataset.id! }
            : { kind: 'section', id: sectionId };
        current = { block, sectionId };
        const box = el.getBoundingClientRect();
        const origin = wrapper.getBoundingClientRect();
        const lineHeight = parseFloat(getComputedStyle(el).lineHeight) || 24;
        handles.style.top = `${box.top - origin.top + (lineHeight - 24) / 2}px`;
        handles.hidden = false;
        add.title =
          block.kind === 'section'
            ? 'Ajouter un paragraphe en tête de section'
            : 'Ajouter un paragraphe';
        add.setAttribute('aria-label', add.title);
        grip.title =
          block.kind === 'section'
            ? 'Glisser pour déplacer la section'
            : 'Glisser pour déplacer le paragraphe';
        grip.setAttribute('aria-label', grip.title);
      }

      function onMove(event: MouseEvent) {
        if (drag) return;
        const el = (event.target as HTMLElement).closest<HTMLElement>(
          'p[data-id], h2.section-title',
        );
        if (el && view.dom.contains(el)) show(el);
      }

      // ---------- « + » ----------

      function onAdd(event: MouseEvent) {
        event.preventDefault();
        if (!current) return;
        const afterId = current.block.kind === 'paragraph' ? current.block.id : null;
        insertParagraph(current.sectionId, afterId, newId)(view.state, view.dispatch);
        view.focus();
        handles.hidden = true;
      }

      // ---------- Glisser ----------

      function slotsFor(block: HandleBlock): DropSlot[] {
        const sections = sectionElements(view);
        const slots: DropSlot[] = [];
        if (block.kind === 'section') {
          for (const s of sections) {
            slots.push({
              kind: 'section',
              beforeId: s.dataset.id!,
              y: s.getBoundingClientRect().top,
            });
          }
          const last = sections.at(-1);
          if (last)
            slots.push({ kind: 'section', beforeId: null, y: last.getBoundingClientRect().bottom });
          return slots;
        }
        for (const s of sections) {
          const paragraphs = paragraphElements(s);
          for (const p of paragraphs) {
            slots.push({
              kind: 'paragraph',
              sectionId: s.dataset.id!,
              beforeId: p.dataset.id!,
              y: p.getBoundingClientRect().top,
            });
          }
          const last = paragraphs.at(-1);
          if (last) {
            slots.push({
              kind: 'paragraph',
              sectionId: s.dataset.id!,
              beforeId: null,
              y: last.getBoundingClientRect().bottom,
            });
          }
        }
        return slots;
      }

      function onDragMove(event: MouseEvent) {
        if (!drag || !current) return;
        const slot = nearestSlot(slotsFor(current.block), event.clientY);
        drag.slot = slot;
        if (!slot) return;
        const origin = wrapper.getBoundingClientRect();
        indicator.style.top = `${slot.y - origin.top - 1}px`;
        indicator.hidden = false;
      }

      function endDrag(apply: boolean) {
        document.removeEventListener('mousemove', onDragMove);
        document.removeEventListener('mouseup', onDrop);
        document.removeEventListener('keydown', onDragKey, true);
        const slot = drag?.slot ?? null;
        drag = null;
        indicator.hidden = true;
        document.body.classList.remove('is-dragging-block');
        if (blockHandlesKey.getState(view.state)) {
          view.dispatch(
            view.state.tr.setMeta(blockHandlesKey, null).setMeta('addToHistory', false),
          );
        }
        handles.hidden = true;
        if (!apply || !slot || !current) return;
        const target = slotTarget(current.block, slot, {
          sections: sectionElements(view).map((s) => s.dataset.id!),
          paragraphsOf: (id) => {
            const s = sectionElements(view).find((el) => el.dataset.id === id);
            return s ? paragraphElements(s).map((p) => p.dataset.id!) : [];
          },
        });
        if (target) applyMove(target, newId)(view.state, view.dispatch);
      }

      const onDrop = () => endDrag(true);
      function onDragKey(event: KeyboardEvent) {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        event.stopPropagation();
        endDrag(false);
      }

      function onGripDown(event: MouseEvent) {
        if (event.button !== 0 || !current) return;
        event.preventDefault();
        drag = { slot: null };
        document.body.classList.add('is-dragging-block');
        view.dispatch(
          view.state.tr.setMeta(blockHandlesKey, current.block).setMeta('addToHistory', false),
        );
        document.addEventListener('mousemove', onDragMove);
        document.addEventListener('mouseup', onDrop);
        document.addEventListener('keydown', onDragKey, true);
      }

      view.dom.addEventListener('mousemove', onMove);
      view.dom.addEventListener('keydown', hide);
      wrapper.addEventListener('mouseleave', hide);
      add.addEventListener('mousedown', (e) => e.preventDefault());
      add.addEventListener('click', onAdd);
      grip.addEventListener('mousedown', onGripDown);

      return {
        update() {
          // Le bloc survolé a pu disparaître (supprimé, fusionné)
          if (current && !drag && !elementOf(current.block)) {
            current = null;
            hide();
          }
        },
        destroy() {
          // Pas de transaction pendant la destruction : on retire seulement les écouteurs
          document.removeEventListener('mousemove', onDragMove);
          document.removeEventListener('mouseup', onDrop);
          document.removeEventListener('keydown', onDragKey, true);
          document.body.classList.remove('is-dragging-block');
          view.dom.removeEventListener('mousemove', onMove);
          view.dom.removeEventListener('keydown', hide);
          wrapper.removeEventListener('mouseleave', hide);
          handles.remove();
          indicator.remove();
        },
      };
    },
  });
}
