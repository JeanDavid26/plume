import type { AddressInfo } from 'node:net';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { CreatedApiToken, Essay, HintView } from '@plume/shared';
import { ReviewTokens } from '../auth/review-tokens';
import { createTestApp, type TestAgent, type TestApp } from '../testing/test-app';

jest.setTimeout(120_000);

let t: TestApp;
let url: URL;
let ada: TestAgent;
let adaId: string;
let essay: Essay;

beforeAll(async () => {
  t = await createTestApp();
  await t.app.listen(0, '127.0.0.1');
  const { port } = t.app.getHttpServer().address() as AddressInfo;
  url = new URL(`http://127.0.0.1:${port}/api/mcp`);
});
afterAll(() => t.close());
afterEach(() => t.reset());

// Ada : un essai de deux sections, la première avec une phrase fautive
beforeEach(async () => {
  const session = await t.login('Ada');
  ada = session.agent;
  adaId = session.user.id;
  essay = Essay.parse((await ada.post('/api/essays').send({ title: 'La dette' })).body);
  const firstSection = essay.sections[0]!;
  await ada
    .post(`/api/essays/${essay.id}/ops`)
    .send({
      ops: [
        {
          type: 'setStructure',
          sections: [
            {
              id: firstSection.id,
              title: 'Constat',
              paragraphIds: [firstSection.paragraphs[0]!.id],
            },
            { id: 'sc_mcpsecond001', title: 'Pistes', paragraphIds: ['pg_mcpsecond001'] },
          ],
        },
        {
          type: 'setParagraph',
          paragraphId: firstSection.paragraphs[0]!.id,
          sentences: [
            { id: 'st_mcpfirst0001', runs: [{ text: 'Je sais pas quoi faire.', marks: [] }] },
          ],
        },
        {
          type: 'setParagraph',
          paragraphId: 'pg_mcpsecond001',
          sentences: [
            { id: 'st_mcpsecond001', runs: [{ text: 'On verra plus tard.', marks: [] }] },
          ],
        },
      ],
    })
    .expect(200);
});

async function connect(token: string): Promise<Client> {
  const client = new Client({ name: 'test', version: '0' });
  await client.connect(
    new StreamableHTTPClientTransport(url, {
      requestInit: { headers: { Authorization: `Bearer ${token}` } },
    }),
  );
  return client;
}

async function call(client: Client, name: string, args: Record<string, unknown> = {}) {
  const result = (await client.callTool({ name, arguments: args })) as {
    content: { type: string; text: string }[];
    isError?: boolean;
  };
  return { text: result.content[0]!.text, isError: result.isError === true };
}
const data = async (client: Client, name: string, args?: Record<string, unknown>) =>
  JSON.parse((await call(client, name, args)).text) as Record<string, unknown>;

const hint = {
  sentenceId: 'st_mcpfirst0001',
  category: 'negation',
  quote: 'sais pas',
  question: 'Que manque-t-il à cette négation ?',
  explanation: 'À l’écrit, une négation a deux parties.',
};

async function personalToken(): Promise<string> {
  return CreatedApiToken.parse((await ada.post('/api/tokens').send({ name: 'Test' })).body).token;
}

describe('serveur MCP en HTTP, avec un jeton personnel', () => {
  it('se présente avec ses consignes et ses cinq outils', async () => {
    const client = await connect(await personalToken());
    expect(client.getInstructions()).toContain('ne réécris jamais son texte');
    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name).sort()).toEqual(
      ['add_hint', 'get_carnet', 'get_outline', 'get_section', 'list_essays'].sort(),
    );
    await client.close();
  });

  it('liste les essais, donne le plan, lit une section et ajoute un indice', async () => {
    const client = await connect(await personalToken());
    const essays = JSON.parse((await call(client, 'list_essays')).text) as { essayId: string }[];
    expect(essays.map((e) => e.essayId)).toEqual([essay.id]);

    const outline = await data(client, 'get_outline', { essayId: essay.id });
    const sections = outline.sections as { sectionId: string; title: string }[];
    expect(sections.map((s) => s.title)).toEqual(['Constat', 'Pistes']);

    const section = await data(client, 'get_section', {
      essayId: essay.id,
      sectionId: sections[0]!.sectionId,
    });
    expect(section.paragraphs).toEqual([
      [{ sentenceId: 'st_mcpfirst0001', text: 'Je sais pas quoi faire.' }],
    ]);

    expect(await call(client, 'add_hint', { essayId: essay.id, ...hint })).toEqual({
      text: 'Indice enregistré.',
      isError: false,
    });
    const hints = HintView.array().parse(
      (await ada.get(`/api/hints?essayId=${essay.id}`).expect(200)).body,
    );
    expect(hints).toHaveLength(1);

    // L'indice déjà donné apparaît dans existingHints
    const again = await data(client, 'get_section', {
      essayId: essay.id,
      sectionId: sections[0]!.sectionId,
    });
    expect(JSON.stringify(again)).toContain('existingHints');
    await client.close();
  });

  it('refuse un indice qui donne la correction, ou sans essai', async () => {
    const client = await connect(await personalToken());
    const refused = await call(client, 'add_hint', {
      essayId: essay.id,
      ...hint,
      explanation: 'Il faut écrire « je ne sais pas ».',
    });
    expect(refused.isError).toBe(true);
    expect(refused.text).toMatch(/^Indice refusé/);

    const missing = await call(client, 'get_outline', {});
    expect(missing).toEqual({ text: 'essayId est requis (voir list_essays).', isError: true });
    await client.close();
  });

  it('ne voit pas les essais d’un autre compte', async () => {
    const bea = await t.login('Béa');
    const theirToken = CreatedApiToken.parse(
      (await bea.agent.post('/api/tokens').send({ name: 'Béa' })).body,
    ).token;
    const client = await connect(theirToken);
    expect(JSON.parse((await call(client, 'list_essays')).text)).toEqual([]);
    const outline = await call(client, 'get_outline', { essayId: essay.id });
    expect(outline.isError).toBe(true);
    await client.close();
  });

  it('refuse la connexion sans jeton valide', async () => {
    await expect(connect('plume_inventé123456')).rejects.toThrow();
  });
});

describe('serveur MCP avec le jeton d’une relecture (bouton « Relire »)', () => {
  it('limité à l’essai et à la section relus ; essai et section par défaut', async () => {
    const token = t.app
      .get(ReviewTokens)
      .issue({ userId: adaId, essayId: essay.id, sectionId: essay.sections[0]!.id }, 60_000);
    const client = await connect(token);

    const section = await data(client, 'get_section');
    expect(section.sectionTitle).toBe('Constat');
    const outline = await data(client, 'get_outline');
    expect((outline.sections as unknown[]).length).toBe(1);

    const other = await call(client, 'get_section', { sectionId: 'sc_mcpsecond001' });
    expect(other.isError).toBe(true);
    const outside = await call(client, 'add_hint', {
      ...hint,
      sentenceId: 'st_mcpsecond001',
      quote: 'verra',
    });
    expect(outside).toEqual({
      text: "Indice refusé : la phrase st_mcpsecond001 n'est pas dans la section relue.",
      isError: true,
    });
    expect((await call(client, 'add_hint', hint)).isError).toBe(false);
    await client.close();
  });
});
