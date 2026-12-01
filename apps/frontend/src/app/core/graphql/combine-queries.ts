import {
  DefinitionNode,
  DocumentNode,
  FieldNode,
  FragmentDefinitionNode,
  OperationDefinitionNode,
  SelectionNode,
  VariableDefinitionNode,
  visit,
} from 'graphql';

/**
 * Several query documents as ONE request (from gql-fission's
 * query-bootstrap). Keep documents small - one per field / service method -
 * and let a page combine what it needs. Each
 * document's root fields get an alias `b<i>_<key>` and its variables a
 * `b<i>_` prefix, so the same field with different arguments (two
 * recommendPlans) and same-named variables never collide; fragments are
 * shared by name. `split` turns the combined answer back into one `data`
 * object per document - exactly what `writeQuery` of that document expects.
 */
export interface QueryPart {
  document: DocumentNode;
  variables?: Record<string, unknown>;
}

export interface CombinedQuery {
  document: DocumentNode;
  variables: Record<string, unknown>;
  /** per part: its data (keys as the part's own document names them), or
      null when a root field is missing from the answer (errored) */
  split(data: object | null | undefined): (Record<string, unknown> | null)[];
}

const operationOf = (doc: DocumentNode): OperationDefinitionNode => {
  const op = doc.definitions.find(
    (d: DefinitionNode): d is OperationDefinitionNode =>
      d.kind === 'OperationDefinition',
  );
  if (!op || op.operation !== 'query') {
    throw new Error('combineQueries: every part must be a query');
  }
  return op;
};

const responseKey = (f: FieldNode) => f.alias?.value ?? f.name.value;

/** JSON with sorted keys and no undefined - the identity of a variables set. */
export function stableStringify(value: unknown): string {
  if (value === undefined) return 'null';
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map(stableStringify).join(',')}]`;
  }
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries
    .map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`)
    .join(',')}}`;
}

/** `name`: the operation name the combined request shows (network tab, logs). */
export function combineQueries(
  parts: QueryPart[],
  name = 'combined',
): CombinedQuery {
  const selections: SelectionNode[] = [];
  const variableDefinitions: VariableDefinitionNode[] = [];
  const fragments = new Map<string, FragmentDefinitionNode>();
  const variables: Record<string, unknown> = {};
  /** per part: [combined alias, the part's own response key] */
  const keys: [string, string][][] = [];

  parts.forEach((part, i) => {
    const prefix = `b${i}_`;
    const op = visit(operationOf(part.document), {
      Variable: (node) => ({
        ...node,
        name: { ...node.name, value: prefix + node.name.value },
      }),
    }) as OperationDefinitionNode;
    variableDefinitions.push(...(op.variableDefinitions ?? []));
    const partKeys: [string, string][] = [];
    for (const selection of op.selectionSet.selections) {
      if (selection.kind !== 'Field') {
        throw new Error('combineQueries: root selections must be fields');
      }
      const key = responseKey(selection);
      const alias = `${prefix}${key}`;
      partKeys.push([alias, key]);
      selections.push({
        ...selection,
        alias: { kind: 'Name', value: alias },
      } as FieldNode);
    }
    keys.push(partKeys);
    for (const [name, value] of Object.entries(part.variables ?? {})) {
      variables[prefix + name] = value;
    }
    for (const def of part.document.definitions) {
      if (def.kind === 'FragmentDefinition' && !fragments.has(def.name.value)) {
        fragments.set(def.name.value, def);
      }
    }
  });

  const operation: OperationDefinitionNode = {
    kind: 'OperationDefinition',
    operation: 'query',
    name: { kind: 'Name', value: name },
    variableDefinitions,
    directives: [],
    selectionSet: { kind: 'SelectionSet', selections },
  } as OperationDefinitionNode;

  return {
    document: {
      kind: 'Document',
      definitions: [operation, ...fragments.values()],
    } as DocumentNode,
    variables,
    split: (data) =>
      keys.map((partKeys) => {
        if (!data) return null;
        const out: Record<string, unknown> = {};
        for (const [alias, key] of partKeys) {
          if (!(alias in data)) return null;
          out[key] = data[alias as keyof typeof data];
        }
        return out;
      }),
  };
}
