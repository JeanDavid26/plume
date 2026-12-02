import { describe, expect, it } from 'vitest';
import { renderMarkdown } from './markdown.js';

describe('renderMarkdown', () => {
  it('rend paragraphes, retours à la ligne et mises en forme', () => {
    expect(renderMarkdown('Un **gras** et *italique*\nsuite\n\nDeux `code`')).toBe(
      '<p>Un <strong>gras</strong> et <em>italique</em><br>suite</p><p>Deux <code>code</code></p>',
    );
  });

  it('rend listes, citations et titres', () => {
    expect(renderMarkdown('- a\n- b')).toBe('<ul><li>a</li><li>b</li></ul>');
    expect(renderMarkdown('1. a\n2. b')).toBe('<ol><li>a</li><li>b</li></ol>');
    expect(renderMarkdown('> cité')).toBe('<blockquote>cité</blockquote>');
    expect(renderMarkdown('## Titre')).toBe('<h4>Titre</h4>');
  });

  it('rend les liens http(s) et refuse les autres schémas', () => {
    expect(renderMarkdown('[source](https://exemple.org/a)')).toBe(
      '<p><a href="https://exemple.org/a" target="_blank" rel="noopener noreferrer">source</a></p>',
    );
    expect(renderMarkdown('[x](javascript:alert(1))')).toBe('<p>[x](javascript:alert(1))</p>');
  });

  it('échappe tout HTML saisi', () => {
    expect(renderMarkdown('<img src=x onerror=alert(1)> **<b>**')).toBe(
      '<p>&lt;img src=x onerror=alert(1)&gt; <strong>&lt;b&gt;</strong></p>',
    );
  });

  it('n’interprète pas le contenu du code', () => {
    expect(renderMarkdown('`**pas gras**`')).toBe('<p><code>**pas gras**</code></p>');
  });

  it('renvoie une chaîne vide pour une note vide', () => {
    expect(renderMarkdown('  \n ')).toBe('');
  });
});
