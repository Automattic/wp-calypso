/**
 * @vitest-environment node
 */
// eslint-disable-next-line import/no-nodejs-modules
import fs from 'fs';
import path from 'path';
import { SOURCE_DIRECTORY, toSourceRelativePath, walkValueImports } from './fixtures/value-imports';

// The app entry, so whatever it adds around the teaser dock is walked too.
const TEASER_ENTRY = path.join(
	SOURCE_DIRECTORY,
	'..',
	'..',
	'..',
	'apps',
	'agents-manager',
	'agents-manager-gutenberg-teaser.jsx'
);

// The chat's roots in this package; a path ending in `/` stands for its folder. The teaser
// ships to sites that cannot use the agent, so none of this may reach its bundle.
const CHAT_MODULES = [
	'components/agents-manager.tsx', // the chat
	'components/agent-dock/index.tsx', // its dock
	'components/orchestrator-chat/index.tsx', // the conversation
	'components/agent-chat/index.tsx', // the chat view
	'hooks/use-chat-composer.ts', // the composer
	'utils/create-agent-config.ts', // the agent's config and auth
	'utils/load-external-providers.ts', // the providers' tools and context
	'abilities/', // the agent's editor tools
	'utils/canvas-capture/', // its screenshot tool
	'webmcp/', // its tools for browser agents
	// The chat's own `fetch` calls, which the `api-fetch` entry below can't see.
	'hooks/use-credits.tsx', // site credits
	'hooks/use-feedback-action.ts', // reply feedback
	'utils/can-connect-to-zendesk.ts', // the support chat's reachability check
];

// Packages that carry the chat. This package's own name, unlike the `/src/` paths the walk
// follows, is its whole chat. `api-fetch` is the WordPress API client the chat's requests go
// through; no teaser file may import it (the store package does, for saved state it neither
// reads nor saves on a teaser host). Tracks and the video still load.
const CHAT_PACKAGES = [
	'@automattic/agents-manager',
	'@automattic/agenttic-client',
	'@automattic/ai-ui-renderer',
	'@automattic/zendesk-client',
	'@wordpress/api-fetch',
];

function isChatImport( specifier, resolved ) {
	if ( ! resolved ) {
		return CHAT_PACKAGES.some(
			( name ) => specifier === name || specifier.startsWith( `${ name }/` )
		);
	}
	const file = toSourceRelativePath( resolved );
	return CHAT_MODULES.some( ( module ) =>
		module.endsWith( '/' ) ? file.startsWith( module ) : file === module
	);
}

// A failure lists each import chain from the entry to the chat module. Share a smaller
// piece instead of importing the chat, or load it through `import()` from a chat-only file.
describe( 'teaser bundle', () => {
	it.each( CHAT_MODULES )( 'guards a chat module that exists: %s', ( module ) => {
		expect( fs.existsSync( path.join( SOURCE_DIRECTORY, module ) ) ).toBe( true );
	} );

	it( 'imports none of the chat’s modules or packages', () => {
		const leaks = [];

		walkValueImports( TEASER_ENTRY, ( specifier, chain, resolved ) => {
			if ( ! isChatImport( specifier, resolved ) ) {
				return false;
			}

			leaks.push(
				[ ...chain, resolved ? toSourceRelativePath( resolved ) : specifier ].join( ' → ' )
			);
			return true;
		} );

		expect( leaks ).toEqual( [] );
	} );
} );
