export interface McpConnections {
	/** The ChatGPT and Claude connections, as `chatgpt` or `claude`, most recently connected first. */
	connections: string[];
	/** The account's MCP access level, or null while neither tool is connected or for an account tuned per tool. */
	access_level: 'full' | 'read_only' | null;
	/** How many other AI tools are connected, without their names. */
	other_connections: number;
}
