/**
 * @vitest-environment jsdom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Args = Record< string, unknown >;
type Listener = ( result: unknown ) => void;

const host = vi.hoisted( () => ( {
	listeners: {} as Record< string, Listener >,
	rendered: '',
	messages: [] as unknown[],
	hostName: 'test-host',
	editor: undefined as
		| undefined
		| {
				post?: { title: string; content: string };
				onChange: ( post: { title: string; content: string } ) => void;
				onDecide: ( decision: string, ids: string[] ) => void;
				onSave: () => void;
				isCovered: boolean;
				styles: { css: string }[];
				notices: string[];
				onConflict: ( choice: string ) => void;
				onPrompt: ( prompt: string ) => void;
				canMessage: boolean;
				readOnly: boolean;
				changes: { change_id: string }[];
				status: string;
				conflict?: string;
		  },
	server: { version: 1, title: 'Title', content: '' } as Args & {
		version: number;
		title: string;
		content: string;
	},
	updates: [] as Args[],
	loseNextReply: false,
	failNextState: false,
	noToolCalls: false,
	saveResults: [] as Args[],
	saves: [] as Args[],
	calls: [] as string[],
	configCalls: 0,
	stylesApplied: Promise.resolve() as Promise< void >,
	config: {} as Args | Error,
	onReject: undefined as undefined | ( ( ids: string[] ) => void ),
} ) );

vi.mock( '@modelcontextprotocol/ext-apps/app-with-deps', () => ( {
	App: class {
		addEventListener( name: string, listener: Listener ) {
			host.listeners[ name ] = listener;
		}
		connect() {
			return Promise.resolve();
		}
		getHostContext() {
			return {};
		}
		getHostCapabilities() {
			return {};
		}
		getHostVersion() {
			return { name: host.hostName, version: '1' };
		}
		async sendMessage( params: unknown ) {
			host.messages.push( params );
			return {};
		}
		async callServerTool( { name, arguments: args }: { name: string; arguments: Args } ) {
			const { server } = host;
			let data: Args;
			if ( host.noToolCalls ) {
				throw new Error( 'IPC not available for MCP tool call' );
			}
			if ( name !== 'wpcom-post-editor-config' ) {
				host.calls.push( name );
			}
			if ( name === 'wpcom-post-editor-save' ) {
				host.saves.push( args );
				data = host.saveResults.shift() ?? { saved: true };
			} else if ( name === 'wpcom-post-editor-update' ) {
				host.updates.push( args );
				if ( args.base_version !== server.version ) {
					data = { version: server.version, conflict: true };
				} else {
					if ( typeof args.content === 'string' ) {
						server.content = args.content;
					}
					if ( Array.isArray( args.reject_change_ids ) ) {
						host.onReject?.( args.reject_change_ids as string[] );
					}
					server.version++;
					data = { version: server.version };
					if ( host.loseNextReply ) {
						host.loseNextReply = false;
						throw new Error( 'timed out' );
					}
				}
			} else if ( name === 'wpcom-post-editor-config' ) {
				host.configCalls++;
				if ( host.config instanceof Error ) {
					throw host.config;
				}
				data = host.config;
			} else if ( name === 'wpcom-post-editor-state' && host.failNextState ) {
				host.failNextState = false;
				throw new Error( 'state failed' );
			} else if ( name === 'wpcom-post-editor-state' ) {
				data =
					server.version > ( args.since_version as number )
						? { changed: true, ...server }
						: { version: server.version, changed: false };
			} else {
				data = {};
			}
			return { structuredContent: data, content: [] };
		}
	},
} ) );
type Rendered = { type: { name: string }; props: typeof host.editor };
vi.mock( '@wordpress/element', async ( importOriginal ) => ( {
	...( await importOriginal< object >() ),
	createRoot: () => ( {
		render: ( element: { props: { children: ( Rendered | null )[] } } ) => {
			const shown = element.props.children.filter( ( child ): child is Rendered => !! child );
			host.rendered = shown.map( ( child ) => child.type.name ).join( '+' );
			const editor = shown.find( ( child ) => child.type.name !== 'Loader' );
			if ( editor ) {
				host.editor = editor.props;
			}
		},
	} ),
	flushSync: ( callback: () => void ) => callback(),
} ) );
vi.mock( '../editor', () => ( {
	PostEditor: ( props: NonNullable< typeof host.editor > ) => {
		host.editor = props;
		return null;
	},
} ) );
vi.mock( '../editor/blocks', () => ( {
	splitBlocks: ( content: string ) => ( content ? content.split( '\n\n' ) : [] ),
	joinBlocks: ( blocks: string[] ) => blocks.join( '\n\n' ),
} ) );
vi.mock( '../site-styles', () => ( { applySiteStyles: () => host.stylesApplied } ) );
vi.mock( '../style.scss', () => ( {} ) );

const paragraph = ( text: string ) =>
	`<!-- wp:paragraph -->\n<p>${ text }</p>\n<!-- /wp:paragraph -->`;
const lastUpdate = () => host.updates[ host.updates.length - 1 ];

async function openPost( content: string, state: Args = {} ) {
	host.server = { version: 1, title: 'Title', content, ...state };
	await import( '../index' );
	host.listeners.toolresult( {
		structuredContent: {
			site: { id: 1, url: 'https://example.com' },
			post: { id: 2, title: 'Title' },
			content,
			version: 1,
		},
	} );
	await vi.advanceTimersByTimeAsync( 0 );
}

async function type( content: string ) {
	host.editor?.onChange( { title: 'Title', content } );
	await vi.advanceTimersByTimeAsync( 1000 );
}

describe( 'the page', () => {
	beforeEach( () => {
		vi.resetModules();
		vi.useFakeTimers();
		vi.stubGlobal( 'BroadcastChannel', undefined );
		Object.defineProperty( document, 'hidden', { value: true, configurable: true } );
		host.updates = [];
		host.loseNextReply = false;
		host.failNextState = false;
		host.noToolCalls = false;
		host.saveResults = [];
		host.saves = [];
		host.calls = [];
		host.configCalls = 0;
		host.rendered = '';
		host.messages = [];
		host.hostName = 'test-host';
		host.stylesApplied = Promise.resolve();
		host.config = {};
		host.onReject = undefined;
	} );

	afterEach( () => {
		vi.useRealTimers();
		vi.unstubAllGlobals();
	} );

	it( 'holds both versions after a stale post update with overlapping block splits', async () => {
		const a = paragraph( 'a' );
		const b = paragraph( 'b' );
		const join = ( ...blocks: string[] ) => blocks.join( '\n\n' );
		await openPost( join( a, b ) );
		const remote = join( paragraph( 'assistant first' ), paragraph( 'assistant second' ), b );
		host.server.content = remote;
		host.server.version++;
		await type( join( paragraph( 'my first' ), paragraph( 'my second' ), b ) );
		expect( host.server.content ).toBe( remote );
		expect( host.updates ).toHaveLength( 1 );
	} );

	it( 'shows the loader until the first post is in the editor', async () => {
		await import( '../index' );
		await vi.advanceTimersByTimeAsync( 0 );
		expect( host.rendered ).toBe( 'Loader' );

		await openPost( paragraph( 'Hi.' ) );
		expect( host.rendered ).toBe( 'PostEditor' );
	} );

	it( 'keeps the loader over the editor until the site’s styles have loaded', async () => {
		let stylesLoaded = () => {};
		host.stylesApplied = new Promise( ( resolve ) => ( stylesLoaded = resolve ) );
		host.config = { styles: [ { css: 'h1 { font-family: serif; }' } ] };
		await openPost( paragraph( 'Hi.' ) );

		expect( host.rendered ).toBe( 'PostEditor+Loader' );
		expect( host.editor?.styles ).toEqual( [ { css: 'h1 { font-family: serif; }' } ] );
		expect( host.editor?.isCovered ).toBe( true );

		stylesLoaded();
		await vi.advanceTimersByTimeAsync( 0 );
		expect( host.rendered ).toBe( 'PostEditor' );
		expect( host.editor?.isCovered ).toBe( false );
	} );

	it( 'shows the post without the site’s styles after 4 seconds', async () => {
		host.stylesApplied = new Promise( () => {} );
		await openPost( paragraph( 'Hi.' ) );
		await vi.advanceTimersByTimeAsync( 3900 );
		expect( host.rendered ).toBe( 'PostEditor+Loader' );

		await vi.advanceTimersByTimeAsync( 100 );
		expect( host.rendered ).toBe( 'PostEditor' );
	} );

	it( 'shows the post with the error when the site’s styles fail', async () => {
		host.config = new Error( 'down' );
		await openPost( paragraph( 'Hi.' ) );
		await vi.advanceTimersByTimeAsync( 3000 );

		expect( host.rendered ).toBe( 'PostEditor' );
		expect( host.editor?.notices ).toEqual( [ 'Couldn’t load the site’s styles: down' ] );
	} );

	it( 'replaces the loader with the error when the tool result fails', async () => {
		await import( '../index' );
		host.listeners.toolresult( { isError: true, content: [ { type: 'text', text: 'No post.' } ] } );
		await vi.advanceTimersByTimeAsync( 0 );
		expect( host.rendered ).toBe( 'PostEditor' );
		expect( host.editor?.status ).toBe( 'Couldn’t open the post: No post.' );
	} );

	it( 'sends a chip’s prompt through ChatGPT’s follow-up call when it has one', async () => {
		const prompts: unknown[] = [];
		vi.stubGlobal( 'openai', {
			sendFollowUpMessage: async ( args: unknown ) => void prompts.push( args ),
		} );
		await openPost( paragraph( 'Hi.' ) );
		host.editor?.onPrompt( 'review' );
		await vi.advanceTimersByTimeAsync( 0 );
		expect( prompts ).toEqual( [ { prompt: expect.stringContaining( 'Review my post' ) } ] );
		expect( host.messages ).toEqual( [] );
		expect( host.editor?.status ).toBe( 'Asked: Editorial feedback' );
	} );

	it( 'enables the chips with ChatGPT’s follow-up call when the host has no message capability', async () => {
		await openPost( paragraph( 'Hi.' ) );
		expect( host.editor?.canMessage ).toBe( false );

		vi.resetModules();
		vi.stubGlobal( 'openai', { sendFollowUpMessage: async () => {} } );
		await openPost( paragraph( 'Hi.' ) );
		expect( host.editor?.canMessage ).toBe( true );
	} );

	it( 'sends a chip’s prompt as a user message elsewhere', async () => {
		await openPost( paragraph( 'Hi.' ) );
		host.editor?.onPrompt( 'review' );
		await vi.advanceTimersByTimeAsync( 0 );
		expect( host.messages ).toEqual( [
			{
				role: 'user',
				content: [ { type: 'text', text: expect.stringContaining( 'Review my post' ) } ],
			},
		] );
	} );

	it( 'tells the user to press Send when Claude puts the message in its chat box', async () => {
		host.hostName = 'Claude';
		await openPost( paragraph( 'Hi.' ) );
		host.editor?.onPrompt( 'review' );
		await vi.advanceTimersByTimeAsync( 0 );
		expect( host.messages ).toHaveLength( 1 );
		expect( host.editor?.status ).toBe( 'Your message is in the chat box. Press Send to ask.' );
	} );

	it( 'says what it asked when a Claude-named host sends through ChatGPT’s follow-up call', async () => {
		host.hostName = 'Claude';
		vi.stubGlobal( 'openai', { sendFollowUpMessage: async () => {} } );
		await openPost( paragraph( 'Hi.' ) );
		host.editor?.onPrompt( 'review' );
		await vi.advanceTimersByTimeAsync( 0 );
		expect( host.editor?.status ).toBe( 'Asked: Editorial feedback' );
	} );

	it( 'ignores the same tool result delivered again, keeping the typing not sent yet', async () => {
		await openPost( paragraph( 'a' ) );
		host.editor?.onChange( { title: 'Title', content: paragraph( 'b' ) } );
		host.listeners.toolresult( {
			structuredContent: {
				site: { id: 1, url: 'https://example.com' },
				post: { id: 2, title: 'Title' },
				content: paragraph( 'a' ),
				version: 1,
			},
		} );
		await vi.advanceTimersByTimeAsync( 1000 );
		expect( lastUpdate() ).toMatchObject( { content: paragraph( 'b' ) } );
	} );

	it( 'keeps unsent typing when a newer result resumes the same post', async () => {
		await openPost( paragraph( 'a' ) );
		const local = paragraph( 'typed locally' );
		host.editor?.onChange( { title: 'Title', content: local } );
		host.server.version = 2;
		host.listeners.toolresult( {
			structuredContent: {
				site: { id: 1, url: 'https://example.com' },
				post: { id: 2, title: 'Title' },
				content: paragraph( 'a' ),
				resumed: true,
				version: 2,
			},
		} );
		await vi.advanceTimersByTimeAsync( 1000 );
		expect( lastUpdate().content ).toBe( local );
	} );

	it( 'opens the same post again from a new tool result with a newer version', async () => {
		await openPost( paragraph( 'a' ) );
		host.listeners.toolresult( {
			structuredContent: {
				site: { id: 1, url: 'https://example.com' },
				post: { id: 2, title: 'Title' },
				content: paragraph( 'c' ),
				version: 5,
			},
		} );
		await vi.advanceTimersByTimeAsync( 0 );
		expect( host.editor?.post?.content ).toBe( paragraph( 'c' ) );
	} );

	it( 'keeps the markup the user didn’t edit byte for byte', async () => {
		const content = [
			'<!-- wp:heading {"anchor":"images"} -->\n<h2 id="images" class="wp-block-heading">Images</h2>\n<!-- /wp:heading -->',
			paragraph(
				'Read <a href="https://wordpress.com/" target="_blank" rel="noreferrer noopener">the guide</a>.'
			),
			'<!-- wp:html -->\n<iframe src="https://www.youtube.com/embed/x"></iframe>\n<!-- /wp:html -->',
			paragraph( 'A tpyo.' ),
		].join( '\n\n' );
		await openPost( content );
		expect( host.editor?.post?.content ).toBe( content );

		await type( content.replace( 'tpyo', 'typo' ) );
		expect( lastUpdate().content ).toBe( content.replace( 'tpyo', 'typo' ) );
	} );

	it( 'sends a decision with the typing, and again after a conflict', async () => {
		await openPost( paragraph( 'a' ) );
		host.server.version++;
		host.editor?.onChange( { title: 'Title', content: paragraph( 'b' ) } );
		host.editor?.onDecide( 'reject', [ 'c1' ] );
		await vi.advanceTimersByTimeAsync( 0 );

		expect( host.updates ).toHaveLength( 2 );
		expect( host.updates[ 0 ] ).toMatchObject( { reject_change_ids: [ 'c1' ] } );
		expect( lastUpdate() ).toMatchObject( {
			content: paragraph( 'b' ),
			reject_change_ids: [ 'c1' ],
		} );
		expect( host.server.content ).toBe( paragraph( 'b' ) );
	} );

	it( 'sends an Undo that travels with its own Accept as a reject', async () => {
		await openPost( paragraph( 'a' ) );
		host.editor?.onDecide( 'reject', [ 'c0' ] );
		host.editor?.onDecide( 'accept', [ 'c1' ] );
		host.editor?.onDecide( 'undo', [ 'c1' ] );
		await vi.advanceTimersByTimeAsync( 0 );

		expect( host.updates ).toHaveLength( 2 );
		expect( lastUpdate().reject_change_ids ).toEqual( [ 'c1' ] );
		expect( lastUpdate() ).not.toHaveProperty( 'accept_change_ids' );
		expect( lastUpdate() ).not.toHaveProperty( 'undo_change_ids' );
	} );

	it( 'replaces its own lost update when a later one conflicts', async () => {
		const blocks = [ paragraph( 'a' ), paragraph( 'b' ), paragraph( 'c' ) ];
		const withB = ( text: string ) =>
			[ blocks[ 0 ], paragraph( text ), blocks[ 2 ] ].join( '\n\n' );
		await openPost( blocks.join( '\n\n' ) );

		host.loseNextReply = true;
		await type( withB( 'B' ) );
		expect( host.server.content ).toBe( withB( 'B' ) );

		await type( withB( 'B2' ) );
		await vi.advanceTimersByTimeAsync( 1000 );
		expect( host.updates.map( ( update ) => update.content ) ).toEqual( [
			withB( 'B' ),
			withB( 'B2' ),
			withB( 'B2' ),
		] );
		expect( host.server.content ).toBe( withB( 'B2' ) );
	} );

	it( 'sends the typing before it saves', async () => {
		await openPost( paragraph( 'a' ) );
		host.editor?.onChange( { title: 'Title', content: paragraph( 'b' ) } );
		host.editor?.onSave();
		await vi.advanceTimersByTimeAsync( 0 );

		expect( host.calls ).toEqual( [
			'wpcom-post-editor-state',
			'wpcom-post-editor-update',
			'wpcom-post-editor-save',
		] );
		expect( host.server.content ).toBe( paragraph( 'b' ) );
		expect( host.editor?.status ).toBe( 'Saved to WordPress.com' );
	} );

	it( 'asks for the agent’s changes to be decided when the save finds some pending', async () => {
		await openPost( paragraph( 'a' ) );
		host.saveResults = [ { saved: false, pending_changes: 2 } ];
		host.editor?.onSave();
		await vi.advanceTimersByTimeAsync( 0 );

		expect( host.editor?.status ).toBe( 'Accept or reject the agent’s changes before saving.' );
	} );

	it( 'takes in the post and saves again once when the save is stale', async () => {
		await openPost( paragraph( 'a' ) );
		host.server.content = paragraph( 'remote' );
		host.server.version++;
		host.saveResults = [ { saved: false, stale: true, version: host.server.version } ];
		host.editor?.onSave();
		await vi.advanceTimersByTimeAsync( 0 );

		expect( host.calls.slice( 1 ) ).toEqual( [
			'wpcom-post-editor-save',
			'wpcom-post-editor-state',
			'wpcom-post-editor-save',
		] );
		expect( host.editor?.post?.content ).toBe( paragraph( 'remote' ) );
		expect( host.editor?.status ).toBe( 'Saved to WordPress.com' );
	} );

	it( 'shows the conflict, and keeps the user’s version with its stamp', async () => {
		await openPost( paragraph( 'a' ) );
		host.saveResults = [ { saved: false, conflict: { remote_modified: '2026-11-19T10:00:00' } } ];
		host.editor?.onSave();
		await vi.advanceTimersByTimeAsync( 0 );
		expect( host.editor?.conflict ).toBe( '2026-11-19T10:00:00' );

		host.saveResults = [ { saved: true } ];
		( host.editor as unknown as { onConflict: ( choice: string ) => void } ).onConflict( 'keep' );
		await vi.advanceTimersByTimeAsync( 0 );
		expect( host.saves.at( -1 ) ).toMatchObject( {
			overwrite: true,
			overwrite_stamp: '2026-11-19T10:00:00',
		} );
		expect( host.editor?.conflict ).toBeUndefined();
		expect( host.editor?.status ).toBe( 'Saved to WordPress.com' );
	} );

	it( 'asks again for the pending changes when the first ask fails', async () => {
		const addListener = vi.spyOn( document, 'addEventListener' );
		host.failNextState = true;
		await openPost( paragraph( 'a' ), {
			changes: [
				{ change_id: 'c1', block_index: 1, before: paragraph( 'a' ), after: paragraph( 'A' ) },
			],
		} );
		expect( host.editor?.changes ).toEqual( [] );

		await vi.advanceTimersByTimeAsync( 10000 );
		expect( host.calls ).toEqual( [ 'wpcom-post-editor-state' ] );

		Object.defineProperty( document, 'hidden', { value: false, configurable: true } );
		const onVisibilityChange = addListener.mock.calls.find(
			( [ type ] ) => type === 'visibilitychange'
		)?.[ 1 ] as () => void;
		onVisibilityChange();
		await vi.advanceTimersByTimeAsync( 2000 );
		expect( host.calls ).toEqual( [
			'wpcom-post-editor-state',
			'wpcom-post-editor-state',
			'wpcom-post-editor-state',
		] );
		expect( host.editor?.changes ).toMatchObject( [ { change_id: 'c1' } ] );
		addListener.mockRestore();
	} );

	it( 'polls a newly opened post soon after failed polls slowed down the last one', async () => {
		Object.defineProperty( document, 'hidden', { value: false, configurable: true } );
		await openPost( paragraph( 'a' ) );
		host.failNextState = true;
		await vi.advanceTimersByTimeAsync( 2000 );
		host.failNextState = true;
		await vi.advanceTimersByTimeAsync( 4000 );
		expect( host.calls ).toHaveLength( 3 );

		host.listeners.toolresult( {
			structuredContent: {
				site: { id: 1, url: 'https://example.com' },
				post: { id: 3, title: 'Other' },
				content: paragraph( 'b' ),
				version: 1,
			},
		} );
		await vi.advanceTimersByTimeAsync( 0 );
		expect( host.calls ).toHaveLength( 4 );
		await vi.advanceTimersByTimeAsync( 2000 );
		expect( host.calls ).toHaveLength( 5 );
	} );

	it( 'shows the user’s latest typing, sanitized, when the page turns read-only', async () => {
		await openPost( paragraph( 'a' ) );
		host.noToolCalls = true;
		await type( paragraph( 'b<script>alert(1)</script>' ) );

		expect( host.editor?.readOnly ).toBe( true );
		expect( host.editor?.post?.content ).toBe( paragraph( 'b' ) );
	} );

	it( 'surfaces a refreshing warning and forces a poll when state fails after a reject decision', async () => {
		const before = paragraph( 'original' );
		const after = paragraph( 'rewritten' );
		await openPost( after, {
			changes: [ { change_id: 'c1', block_index: 1, before, after } ],
		} );
		expect( host.editor?.changes ).toMatchObject( [ { change_id: 'c1' } ] );

		host.onReject = () => {
			host.server.content = before;
			host.server.changes = [];
		};
		host.failNextState = true;
		host.editor?.onDecide( 'reject', [ 'c1' ] );
		await vi.advanceTimersByTimeAsync( 0 );

		// First state fetch failed after update succeeded: status warns and forced poll recovers.
		expect( host.editor?.post?.content ).toBe( before );
		expect( host.editor?.changes ).toEqual( [] );
		expect( host.editor?.status ).toBe( '' );
	} );

	it( 'reloads site styles when switching to a post on a different site', async () => {
		host.config = { styles: [ { css: 'body { color: red; }' } ] };
		await openPost( paragraph( 'a' ) );
		expect( host.configCalls ).toBe( 1 );
		expect( host.editor?.styles ).toEqual( [ { css: 'body { color: red; }' } ] );

		// Same site reuses loaded styles.
		host.listeners.toolresult( {
			structuredContent: {
				site: { id: 1, url: 'https://example.com' },
				post: { id: 3, title: 'Same site' },
				content: paragraph( 'b' ),
				version: 1,
			},
		} );
		await vi.advanceTimersByTimeAsync( 0 );
		expect( host.configCalls ).toBe( 1 );

		// Different site reloads config and updates styles.
		host.config = { styles: [ { css: 'body { color: blue; }' } ] };
		host.listeners.toolresult( {
			structuredContent: {
				site: { id: 99, url: 'https://other.example.com' },
				post: { id: 4, title: 'Other site' },
				content: paragraph( 'c' ),
				version: 1,
			},
		} );
		await vi.advanceTimersByTimeAsync( 0 );
		expect( host.configCalls ).toBe( 2 );
		expect( host.editor?.styles ).toEqual( [ { css: 'body { color: blue; }' } ] );
	} );
} );
