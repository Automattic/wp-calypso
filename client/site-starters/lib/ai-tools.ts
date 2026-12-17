// The same logos as the AI tools on the MCP settings page.
const LOGO_BASE_URL = 'https://s2.wp.com/wp-content/themes/a8c/jetpack-2026/assets/home/agents/';

// ChatGPT sends a `q` message as soon as the page loads. Claude types it in for the user to send.
export type AiTool = ( typeof AI_TOOLS )[ number ];

export const AI_TOOLS = [
	{
		key: 'chatgpt',
		name: 'ChatGPT',
		logo: LOGO_BASE_URL + 'chatgpt.svg',
		// ChatGPT shows its own question cards without being asked to.
		namesQuestionTool: false,
		getUrl: ( prompt: string ) => `https://chatgpt.com/?q=${ encodeURIComponent( prompt ) }`,
	},
	{
		key: 'claude',
		name: 'Claude',
		logo: LOGO_BASE_URL + 'claude.svg',
		namesQuestionTool: true,
		getUrl: ( prompt: string ) => `https://claude.ai/new?q=${ encodeURIComponent( prompt ) }`,
	},
];

// Apps with no link that starts a chat: the visitor pastes the prompt in. Claude and ChatGPT have
// their own buttons, so they aren't repeated here.
export const OTHER_AI_TOOLS = [
	{ key: 'claude-code', name: 'Claude Code', logo: LOGO_BASE_URL + 'claude-code.svg' },
	{ key: 'cursor', name: 'Cursor', logo: LOGO_BASE_URL + 'cursor.svg' },
	{ key: 'codex', name: 'Codex', logo: LOGO_BASE_URL + 'openai.svg' },
	{ key: 'vscode', name: 'VS Code', logo: LOGO_BASE_URL + 'vscode.svg' },
	{ key: 'antigravity', name: 'Antigravity', logo: LOGO_BASE_URL + 'antigravity.svg' },
];

/**
 * WordPress Studio's web app starts a new site from the prompt.
 */
export function getStudioUrl( prompt: string ): string {
	return `https://app.wordpress.studio/?prompt=${ encodeURIComponent( prompt ) }`;
}
