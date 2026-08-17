import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import { Effect } from 'effect'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { getCard, getFaction, listCards, listCategories, listFactions, metadata, parseFilters } from './api'
import { normalizeCategory } from './categories'
import { parseExpansionList } from './expansions'
import { createTi4McpServer } from './mcp'

const DEFAULT_PORT = 8787

function writeJson(res: ServerResponse, status: number, value: unknown): void {
  const body = JSON.stringify(value, null, 2)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'GET,POST,DELETE,OPTIONS',
    'access-control-allow-headers': 'content-type,mcp-session-id',
  })
  res.end(body)
}

function notFound(res: ServerResponse, message = 'Not found'): void {
  writeJson(res, 404, { error: message })
}

function methodNotAllowed(res: ServerResponse): void {
  writeJson(res, 405, { error: 'Method not allowed' })
}

async function handleMcp(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!['POST', 'GET', 'DELETE'].includes(req.method ?? '')) {
    methodNotAllowed(res)
    return
  }

  const server = createTi4McpServer()
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
  })

  try {
    await server.connect(transport)
    await transport.handleRequest(req, res)
  } catch (error) {
    if (!res.headersSent) {
      writeJson(res, 500, {
        jsonrpc: '2.0',
        error: {
          code: -32603,
          message: error instanceof Error ? error.message : 'Internal server error',
        },
        id: null,
      })
    }
  } finally {
    res.on('close', () => {
      void transport.close()
      void server.close()
    })
  }
}

async function handleRest(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (req.method === 'OPTIONS') {
    writeJson(res, 204, {})
    return
  }
  if (req.method !== 'GET') {
    methodNotAllowed(res)
    return
  }

  const url = new URL(req.url ?? '/', 'http://localhost')
  const path = url.pathname.replace(/\/+$/, '') || '/'
  const filters = parseFilters(url)

  if (path === '/health') {
    writeJson(res, 200, { ok: true })
    return
  }
  if (path === '/v1/meta') {
    writeJson(res, 200, await metadata(filters))
    return
  }
  if (path === '/v1/cards' || path === '/v1/search') {
    writeJson(res, 200, await listCards(filters))
    return
  }
  if (path === '/v1/categories') {
    writeJson(res, 200, await listCategories(filters))
    return
  }
  if (path === '/v1/factions') {
    writeJson(res, 200, await listFactions(filters))
    return
  }

  const categoryMatch = path.match(/^\/v1\/categories\/([^/]+)\/cards$/)
  if (categoryMatch) {
    const category = normalizeCategory(decodeURIComponent(categoryMatch[1]))
    if (!category) {
      notFound(res, `Unknown category: ${categoryMatch[1]}`)
      return
    }
    writeJson(res, 200, await listCards({ ...filters, category }))
    return
  }

  const factionMatch = path.match(/^\/v1\/factions\/([^/]+)$/)
  if (factionMatch) {
    const faction = await getFaction(decodeURIComponent(factionMatch[1]), filters)
    if (!faction) {
      notFound(res, `Unknown faction: ${factionMatch[1]}`)
      return
    }
    writeJson(res, 200, faction)
    return
  }

  const cardMatch = path.match(/^\/v1\/cards\/(.+)$/)
  if (cardMatch) {
    const card = await getCard(decodeURIComponent(cardMatch[1]), {
      expansions: parseExpansionList(url.searchParams.has('expansions') ? url.searchParams.get('expansions') : undefined),
      includeRetired: filters.includeRetired,
    })
    if (!card) {
      notFound(res, `Unknown card: ${cardMatch[1]}`)
      return
    }
    writeJson(res, 200, card)
    return
  }

  notFound(res)
}

export function startServer(port = Number.parseInt(process.env.PORT ?? '', 10) || DEFAULT_PORT): Effect.Effect<void, Error, never> {
  return Effect.async<void, Error>((resume) => {
    const server = createServer((req, res) => {
      try {
        const url = new URL(req.url ?? '/', 'http://localhost')
        const handler = url.pathname === '/mcp' ? handleMcp : handleRest
        handler(req, res).catch((error: unknown) => {
          writeJson(res, 500, { error: error instanceof Error ? error.message : 'Internal server error' })
        })
      } catch (error) {
        writeJson(res, 500, { error: error instanceof Error ? error.message : 'Internal server error' })
      }
    })

    let listening = false
    const handleStartupError = (error: Error) => {
      if (!listening) {
        resume(Effect.fail(error))
        return
      }
      console.error(error)
    }

    server.on('error', handleStartupError)
    server.listen(port, () => {
      listening = true
      console.log(`TI4 Lookup server listening on http://localhost:${port}`)
    })

    process.on('SIGINT', () => {
      server.close(() => resume(Effect.void))
    })
    process.on('SIGTERM', () => {
      server.close(() => resume(Effect.void))
    })
  })
}

if (process.argv[1]?.endsWith('effect.ts')) {
  Effect.runPromise(startServer())
}
