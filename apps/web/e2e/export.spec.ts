import { readFile } from 'node:fs/promises';
import { expect, test, type APIRequestContext } from '@playwright/test';

async function seedEssay(request: APIRequestContext): Promise<string> {
  const essay = await (
    await request.post('/api/essays', { data: { title: 'Pourquoi écrire ?' } })
  ).json();
  const section = essay.sections[0];
  await request.post(`/api/essays/${essay.id}/ops`, {
    data: {
      ops: [
        {
          type: 'setStructure',
          sections: [
            { id: section.id, title: 'Introduction', paragraphIds: [section.paragraphs[0].id] },
          ],
        },
        {
          type: 'setParagraph',
          paragraphId: section.paragraphs[0].id,
          sentences: [
            {
              id: 'st_e2eexpt00001',
              runs: [
                { text: 'Écrire oblige à ', marks: [] },
                { text: 'ralentir', marks: ['italic'] },
                { text: '.', marks: [] },
              ],
            },
          ],
        },
      ],
    },
  });
  return essay.id;
}

test('Export : Markdown (texte affiché), Word et PDF (via l’API)', async ({ page, request }) => {
  const id = await seedEssay(request);
  await page.goto(`/essays/${id}`);
  const editor = page.locator('.essay-prose');
  await expect(editor).toContainText('Écrire oblige à ralentir.');

  // Texte ajouté juste avant l'export : « **bien** » devient du gras (règle de saisie de
  // l'éditeur), « 2 * 3 » reste un astérisque, échappé dans le markdown
  await editor.locator('span[data-sid="st_e2eexpt00001"]').click();
  await page.keyboard.press('End');
  await page.keyboard.type(' Et c’est **bien** : 2 * 3 = 6.');

  await page.getByRole('button', { name: 'Exporter' }).click();
  let download = page.waitForEvent('download');
  await page.getByRole('menuitem', { name: /Markdown/ }).click();
  const md = await download;
  expect(md.suggestedFilename()).toBe('pourquoi-ecrire.md');
  expect(await readFile((await md.path())!, 'utf8')).toBe(
    '# Pourquoi écrire ?\n\n## Introduction\n\nÉcrire oblige à *ralentir*. Et c’est **bien** : 2 \\* 3 = 6.\n',
  );

  await page.getByRole('button', { name: 'Exporter' }).click();
  download = page.waitForEvent('download');
  await page.getByRole('menuitem', { name: /Word/ }).click();
  const docx = await download;
  expect(docx.suggestedFilename()).toBe('pourquoi-ecrire.docx');
  const bytes = await readFile((await docx.path())!);
  expect(bytes.subarray(0, 2).toString()).toBe('PK'); // archive zip (format Office)
  expect(bytes.length).toBeGreaterThan(2000);

  await page.getByRole('button', { name: 'Exporter' }).click();
  download = page.waitForEvent('download');
  await page.getByRole('menuitem', { name: /PDF/ }).click();
  const pdf = await download;
  expect(pdf.suggestedFilename()).toBe('pourquoi-ecrire.pdf');
  expect((await readFile((await pdf.path())!)).subarray(0, 5).toString()).toBe('%PDF-');
});
