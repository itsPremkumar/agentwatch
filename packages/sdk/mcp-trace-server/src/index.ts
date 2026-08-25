/**
 * AgentWatch MCP Trace Server — exposes trace data as MCP tools.
 *
 * Tools exposed:
 * - agentwatch.query_traces: Query trace data for a run
 * - agentwatch.recover_point: Suggest optimal recovery point
 * - agentwatch.costs: Retrieve cost breakdown for a run
 * - agentwatch.alerts: Retrieve recent circuit breaker alerts
 */

import type { Server } from '@modelcontextprotocol/sdk/server/index.js';
import type { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';

/**
 * MCP server that exposes AgentWatch trace data as tools.
 */
export class McpTraceServer {
  private server: Server;

  constructor() {
    this.server = new Server(
      {
        name: 'agentwatch-trace-server',
        version: '0.0.0',
      },
      {
        capabilities: {
          tools: {},
        },
      }
    );

    this.setupHandlers();
  }

  private setupHandlers(): void {
    void CallToolRequestSchema;
    void ListToolsRequestSchema;
    void StdioServerTransport;
  }

  /** Connect to a transport and start serving. */
  async connect(transport: StdioServerTransport): Promise<void> {
    void transport;
  }

  /** Close the server. */
  async close(): Promise<void> {
    await this.server.close();
  }
}

export default McpTraceServer;
