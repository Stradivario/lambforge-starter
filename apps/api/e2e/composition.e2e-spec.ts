import {
  type DefinitionNode,
  isTypeDefinitionNode,
  isTypeExtensionNode,
  parse,
  print,
} from 'graphql';

import { startApi } from './support/api-server';

/**
 * Will the gateway compose the subgraphs? There is no local gateway
 * (locally ONE process, apps/api), so this checks the two rules of Apollo
 * federation 1 that our subgraphs could break, on the SDL each app's OWN
 * bundle serves (`_service { sdl }`, what the gateway reads):
 *   - a type defined by several subgraphs (a value type) is identical in
 *     each - define it ONCE, in @starter/server;
 *   - a field of Query / Mutation belongs to ONE subgraph.
 * An approximation of the gateway (@apollo/federation 0.14.1 needs graphql
 * 14/15, the apps run 16): stricter on enums (it would merge values), and it
 * does not check entities / @key - we have none.
 */
const SUBGRAPHS = ['account', 'admin', 'todos', 'notifications'] as const;
const ROOTS = new Set(['Query', 'Mutation']);
/** What @gapi/core and federation add to every subgraph. */
const FRAMEWORK = new Set(['_Service', '_Any', '_Entity', 'StatusQueryType']);

/** A definition without its descriptions: federation ignores them. */
const shape = (node: DefinitionNode) =>
  print(
    JSON.parse(
      JSON.stringify(node, (key, value) =>
        key === 'description' || key === 'loc' ? undefined : value,
      ),
    ),
  );

describe('the subgraphs compose (federation 1 rules)', () => {
  let sdl: Record<string, string>;

  beforeAll(async () => {
    const served = await Promise.all(
      SUBGRAPHS.map(async (name) => {
        const api = await startApi(name);
        try {
          const result = await api.graphql<{ _service: { sdl: string } }>(
            '{ _service { sdl } }',
          );
          return [name, result.data!._service.sdl] as const;
        } finally {
          await api.stop();
        }
      }),
    );
    sdl = Object.fromEntries(served);
  }, 60_000);

  it('a type served by several subgraphs is the same in each', () => {
    const seen = new Map<string, { by: string; shape: string }>();
    const differs: string[] = [];
    let shared = 0;
    for (const [name, text] of Object.entries(sdl)) {
      for (const node of parse(text).definitions) {
        if (!isTypeDefinitionNode(node)) continue;
        const type = node.name.value;
        if (ROOTS.has(type) || FRAMEWORK.has(type)) continue;
        const first = seen.get(type);
        if (!first) {
          seen.set(type, { by: name, shape: shape(node) });
        } else if (first.shape !== shape(node)) {
          differs.push(`${type}: ${first.by} != ${name}`);
        } else {
          shared += 1;
        }
      }
    }
    expect(differs).toEqual([]);
    // (the starter's subgraphs share none yet; `shared` counts them)
    expect(shared).toBeGreaterThanOrEqual(0);
  });

  it('a field of Query / Mutation belongs to one subgraph', () => {
    const owner = new Map<string, string>();
    const twice: string[] = [];
    for (const [name, text] of Object.entries(sdl)) {
      for (const node of parse(text).definitions) {
        const root =
          (isTypeDefinitionNode(node) || isTypeExtensionNode(node)) &&
          ROOTS.has(node.name.value) &&
          'fields' in node
            ? node
            : null;
        for (const field of root?.fields ?? []) {
          const key = `${root!.name.value}.${field.name.value}`;
          // the runtime's health check, served by every app
          if (key === 'Query.status' || key === 'Query._service') continue;
          const first = owner.get(key);
          if (first && first !== name) twice.push(`${key}: ${first}, ${name}`);
          else owner.set(key, name);
        }
      }
    }
    expect(twice).toEqual([]);
  });
});
