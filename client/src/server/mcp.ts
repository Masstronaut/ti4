import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import * as z from 'zod/v4'
import { normalizeCategory } from './categories'
import { getCard, getFaction, listCards, listCategories, listFactions, metadata } from './api'
import { parseExpansionList } from './expansions'

const expansionInput = z.union([z.string(), z.array(z.string())]).optional()
const categoryInput = z.string().optional()

function toolFilters(input: { expansions?: string | string[]; includeRetired?: boolean }) {
  return {
    expansions: parseExpansionList(input.expansions),
    includeRetired: input.includeRetired,
  }
}

function jsonToolResult(value: unknown, title: string) {
  const text = JSON.stringify(value, null, 2)
  return {
    content: [{ type: 'text' as const, text: `${title}\n\n${text}` }],
    structuredContent: { result: value as Record<string, unknown> },
  }
}

export function createTi4McpServer(): McpServer {
  const server = new McpServer({
    name: 'ti4lookup',
    version: '1.0.0',
  })

  server.registerTool(
    'ti4_filter_metadata',
    {
      title: 'TI4 filter metadata',
      description: 'List supported TI4 lookup expansions, categories, defaults, and current category counts.',
      inputSchema: {
        expansions: expansionInput,
        includeRetired: z.boolean().optional(),
      },
    },
    async (input) => jsonToolResult(await metadata(toolFilters(input)), 'TI4 filter metadata')
  )

  server.registerTool(
    'ti4_search',
    {
      title: 'Search TI4 components',
      description: 'Fuzzy search TI4 components using the same name/searchText behavior as the web app.',
      inputSchema: {
        query: z.string(),
        category: categoryInput,
        factionId: z.string().optional(),
        expansions: expansionInput,
        includeRetired: z.boolean().optional(),
        limit: z.number().int().positive().max(500).optional(),
      },
    },
    async (input) => {
      const result = await listCards({
        ...toolFilters(input),
        query: input.query,
        category: normalizeCategory(input.category),
        factionId: input.factionId,
        limit: input.limit,
      })
      return jsonToolResult(result, `TI4 search: ${input.query}`)
    }
  )

  server.registerTool(
    'ti4_list_category',
    {
      title: 'List TI4 category',
      description: 'List or search all visible cards for a category such as technology, strategy, planet, relic, or unit.',
      inputSchema: {
        category: z.string(),
        query: z.string().optional(),
        expansions: expansionInput,
        includeRetired: z.boolean().optional(),
        grouped: z.boolean().optional(),
        limit: z.number().int().positive().max(500).optional(),
      },
    },
    async (input) => {
      const result = await listCards({
        ...toolFilters(input),
        query: input.query,
        category: normalizeCategory(input.category),
        grouped: input.grouped,
        limit: input.limit,
      })
      return jsonToolResult(result, `TI4 category: ${input.category}`)
    }
  )

  server.registerTool(
    'ti4_list_categories',
    {
      title: 'List TI4 categories',
      description: 'List non-empty categories under the selected expansion filters.',
      inputSchema: {
        expansions: expansionInput,
        includeRetired: z.boolean().optional(),
      },
    },
    async (input) => jsonToolResult(await listCategories(toolFilters(input)), 'TI4 categories')
  )

  server.registerTool(
    'ti4_list_factions',
    {
      title: 'List TI4 factions',
      description: 'List factions visible under the selected expansion filters.',
      inputSchema: {
        expansions: expansionInput,
        includeRetired: z.boolean().optional(),
      },
    },
    async (input) => jsonToolResult(await listFactions(toolFilters(input)), 'TI4 factions')
  )

  server.registerTool(
    'ti4_get_faction',
    {
      title: 'Get TI4 faction',
      description: 'Get faction setup metadata plus all visible faction-specific cards.',
      inputSchema: {
        factionId: z.string(),
        expansions: expansionInput,
        includeRetired: z.boolean().optional(),
      },
    },
    async (input) => {
      const result = await getFaction(input.factionId, toolFilters(input))
      return jsonToolResult(result ?? { error: 'Faction not found', factionId: input.factionId }, `TI4 faction: ${input.factionId}`)
    }
  )

  server.registerTool(
    'ti4_get_card',
    {
      title: 'Get TI4 card',
      description: 'Get a visible card/component by deterministic card id.',
      inputSchema: {
        id: z.string(),
        expansions: expansionInput,
        includeRetired: z.boolean().optional(),
      },
    },
    async (input) => {
      const result = await getCard(input.id, toolFilters(input))
      return jsonToolResult(result ?? { error: 'Card not found', id: input.id }, `TI4 card: ${input.id}`)
    }
  )

  return server
}

export async function runStdioMcpServer(): Promise<void> {
  const server = createTi4McpServer()
  await server.connect(new StdioServerTransport())
}

if (process.argv[1]?.endsWith('mcp.ts')) {
  await runStdioMcpServer()
}
