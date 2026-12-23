/**
 * @vitest-environment jsdom
 *
 * Tests for the pure helper functions exported from reader-chat.jsx.
 *
 * The file is an entry point with heavy side-effecting top-level code
 * (DOM mounting, global mutation). We mock all heavy imports and the
 * DOM entry point so only the three pure helpers are exercised.
 */

// Mock the side-effecting imports before any module load.
import { vi } from 'vitest';
vi.mock( '../config', () => ( {} ) );
vi.mock( '@automattic/agents-manager', () => ( {
	default: () => null,
	AGENTS_MANAGER_STORE: 'automattic/agents-manager',
} ) );
vi.mock( '@automattic/agents-manager/src/auth/calypso-auth-provider', () => ( {
	createCalypsoAuthProvider: vi.fn( ( siteId ) => async () => ( {
		'Content-Type': 'application/json',
		Authorization: `Bearer test-token-${ siteId }`,
	} ) ),
} ) );
vi.mock( '@automattic/agenttic-ui', () => ( {
	hasAgentticTranslations: vi.fn( ( locale ) =>
		[ 'nl', 'fr', 'zh-cn', 'zh-tw' ].includes( locale )
	),
	loadAgentticTranslations: vi.fn(),
} ) );
vi.mock( '@tanstack/react-query', () => ( {
	QueryClient: vi.fn( function () {
		return {};
	} ),
	QueryClientProvider: ( { children } ) => children,
} ) );
vi.mock( '@wordpress/element', async () => {
	const element = await vi.importActual( '@wordpress/element' );
	return {
		...element,
		useState: ( await vi.importActual( 'react' ) ).useState,
		useEffect: ( await vi.importActual( 'react' ) ).useEffect,
	};
} );
vi.mock( 'react-dom/client', () => ( { createRoot: vi.fn( () => ( { render: vi.fn() } ) ) } ) );

// Provide a minimal JetpackReaderChatConfig so the module-level readerConfig
// is safe to read (no currentPost by default — exercises the no-post branch).
let getElementByIdSpy;
const getElementById = document.getElementById.bind( document );

beforeAll( () => {
	globalThis.window.JetpackReaderChatConfig = {};
	// Suppress the top-level DOM mount — the container lookup returns null so
	// the `if ( container )` branch is skipped entirely.
	getElementByIdSpy = vi.spyOn( document, 'getElementById' ).mockReturnValue( null );
} );

// Import after mocks are registered.
const { createCalypsoAuthProvider } =
	await import( '@automattic/agents-manager/src/auth/calypso-auth-provider' );
const { loadAgentticTranslations } = await import( '@automattic/agenttic-ui' );
const { createReduxStore, dispatch, register } = await import( '@wordpress/data' );
const { resetLocaleData } = await import( '@wordpress/i18n' );
const {
	ReaderChatApp,
	parseAgentSseResponse,
	slugify,
	getFallbackSuggestions,
	isCollapsedLauncherTarget,
	normalizeReaderSiteId,
	decodeHtmlEntities,
	getReaderEmptyViewHeading,
	getReaderClientContext,
	normalizeSuggestions,
	parseSuggestionsResponse,
	getSuggestionsFetchHeaders,
	injectScopedReset,
	setupTracksEvents,
	watchFirstChatOpen,
	normalizeReaderLocale,
	resolveReaderLocale,
	getLanguageFileUrl,
	loadReaderTranslations,
	fetchAiSuggestions,
	fetchFollowupSuggestions,
} = await import( '../reader-chat' );

// ---------------------------------------------------------------------------
// injectScopedReset
// ---------------------------------------------------------------------------

describe( 'injectScopedReset', () => {
	beforeEach( () => {
		document.head.querySelector( '#jetpack-reader-chat-reset' )?.remove();
		getElementByIdSpy.mockImplementation( getElementById );
	} );

	afterEach( () => {
		getElementByIdSpy.mockReturnValue( null );
	} );

	it( 'pins widget typography and resets leaked theme button styles', () => {
		injectScopedReset();

		const css = document.head.querySelector( '#jetpack-reader-chat-reset' ).textContent;

		expect( css ).toContain( 'font-size: 16px !important;' );
		expect( css ).toContain( '--base-font-size: 16px !important;' );
		expect( css ).toContain(
			'.agents-manager-chat .components-button.has-icon:not(.components-dropdown-menu__menu-item)'
		);
		expect( css ).toContain(
			'.agents-manager-chat .agents-manager-chat-header .components-button.has-icon:not(.components-dropdown-menu__menu-item)'
		);
		expect( css ).toContain(
			'.agents-manager-chat .agents-manager-copy-action-button.components-button.has-icon'
		);
		expect( css ).toContain( 'text-transform: none !important;' );
		expect( css ).toContain( 'letter-spacing: inherit !important;' );
		expect( css ).toContain( '.agents-manager-chat textarea::placeholder' );
		expect( css ).toContain( 'background: transparent !important;' );
		expect( css ).toContain( 'color: var( --color-foreground, #1e1e1e ) !important;' );
		expect( css ).toContain(
			'background: var( --color-muted, rgba( 0, 0, 0, 0.06 ) ) !important;'
		);
		expect( css ).toContain( ':not([aria-disabled="true"])' );
		expect( css ).toContain( '.agents-manager-chat-header__menu-popover' );
		expect( css ).toContain(
			'.agents-manager-chat .agents-manager-chat-header .components-dropdown-menu__menu .components-dropdown-menu__menu-item'
		);
		expect( css ).toContain( 'white-space: nowrap !important;' );
		expect( css ).toContain(
			'.agents-manager-chat-header__menu-popover .components-dropdown-menu__menu-item[aria-disabled="true"]'
		);
		expect( css ).toContain( 'cursor: default !important;' );
		expect( css ).toContain( 'color: #949494 !important;' );
	} );

	it( 'does not inject duplicate reset styles', () => {
		injectScopedReset();
		injectScopedReset();

		expect( document.head.querySelectorAll( '#jetpack-reader-chat-reset' ) ).toHaveLength( 1 );
	} );
} );

// ---------------------------------------------------------------------------
// ReaderChatApp
// ---------------------------------------------------------------------------

describe( 'ReaderChatApp', () => {
	afterEach( () => {
		window.JetpackReaderChatConfig = {};
	} );

	it.each( [ true, false, undefined ] )( 'passes isA11n %s to the Agents Manager', ( isA11n ) => {
		window.JetpackReaderChatConfig = { isA11n };

		const agentsManager = ReaderChatApp().props.children;

		expect( agentsManager.props.isA11n ).toBe( isA11n );
	} );
} );

// ---------------------------------------------------------------------------
// setupTracksEvents
// ---------------------------------------------------------------------------

describe( 'setupTracksEvents', () => {
	afterEach( () => {
		window.dispatchEvent( new Event( 'pagehide' ) );
		window.JetpackReaderChatConfig = {};
		delete window._tkq;
		document.body.innerHTML = '';
	} );

	it.each( [
		[ true, true ],
		[ false, false ],
		[ undefined, 'none' ],
	] )( 'records isA11n %s as is_a11n %s', ( isA11n, expected ) => {
		window.JetpackReaderChatConfig = { siteId: 123, isA11n };
		document.body.innerHTML = '<div data-slot="suggestions"><button>Hi</button></div>';
		setupTracksEvents();

		document.querySelector( 'button' ).click();

		expect( window._tkq ).toEqual( [
			[
				'recordEvent',
				'jetpack_reader_chat_suggestion_click',
				{ is_a11n: expected, blog_id: 123, suggestion: 'Hi' },
			],
		] );
	} );

	describe( 'opened', () => {
		const STORE = 'automattic/agents-manager';
		const STORAGE_KEY = 'jetpack-reader-chat-open-reader-chat';
		const setIsOpen = ( isOpen ) => dispatch( STORE ).setIsOpen( isOpen );
		const getOpenedCount = () =>
			( window._tkq ?? [] ).filter( ( [ , name ] ) => name === 'jetpack_reader_chat_opened' )
				.length;

		beforeAll( () => {
			register(
				createReduxStore( STORE, {
					reducer: ( state = { isOpen: false, changes: 0 }, action ) =>
						action.type === 'SET_IS_OPEN'
							? { isOpen: action.isOpen, changes: state.changes + 1 }
							: state,
					actions: { setIsOpen: ( isOpen ) => ( { type: 'SET_IS_OPEN', isOpen } ) },
					selectors: { getAgentsManagerState: ( state ) => state },
				} )
			);
		} );

		beforeEach( () => {
			setIsOpen( false );
		} );

		afterEach( () => {
			window.sessionStorage.clear();
		} );

		it( 'records each time the reader opens the chat', () => {
			setupTracksEvents();

			setIsOpen( true );
			setIsOpen( false );
			setIsOpen( true );

			expect( getOpenedCount() ).toBe( 2 );
		} );

		it( 'skips a chat left open that reopens by itself, but not the next open', () => {
			window.sessionStorage.setItem( STORAGE_KEY, '1' );
			setupTracksEvents();

			// Other store changes land before the chat mounts and reopens.
			setIsOpen( false );
			setIsOpen( true );

			expect( getOpenedCount() ).toBe( 0 );

			setIsOpen( false );
			setIsOpen( true );

			expect( getOpenedCount() ).toBe( 1 );
		} );
	} );

	describe( 'message_sent with Enter', () => {
		const SEND = '<button aria-label="Send message"></button>';

		it.each( [
			[ 'records it when the message can be sent', SEND, {}, 1 ],
			[
				'skips it while a reply is running',
				'<button aria-label="Stop processing"></button>',
				{},
				0,
			],
			[
				'skips it when the send button is disabled',
				'<button aria-label="Send message" disabled></button>',
				{},
				0,
			],
			[ 'skips Shift+Enter', SEND, { shiftKey: true }, 0 ],
			[ 'skips the Enter that ends an IME composition', SEND, { isComposing: true }, 0 ],
			[ 'skips the Enter that ends an IME composition in Safari', SEND, { keyCode: 229 }, 0 ],
		] )( '%s', ( _, button, eventInit, expectedCount ) => {
			document.body.innerHTML = `<div data-slot="chat-input"><textarea>Hi</textarea>${ button }</div>`;
			setupTracksEvents();

			document
				.querySelector( 'textarea' )
				.dispatchEvent(
					new window.KeyboardEvent( 'keydown', { key: 'Enter', bubbles: true, ...eventInit } )
				);

			expect( window._tkq ?? [] ).toEqual(
				Array( expectedCount ).fill( [
					'recordEvent',
					'jetpack_reader_chat_message_sent',
					{ is_a11n: 'none', trigger: 'enter' },
				] )
			);
		} );
	} );
} );

// ---------------------------------------------------------------------------
// parseAgentSseResponse
// ---------------------------------------------------------------------------

describe( 'parseAgentSseResponse', () => {
	function makeEvent( text ) {
		const payload = {
			jsonrpc: '2.0',
			result: {
				status: {
					message: {
						parts: [ { type: 'text', text } ],
					},
				},
			},
		};
		return `data: ${ JSON.stringify( payload ) }\n`;
	}

	it( 'extracts text from a valid JSON-RPC SSE event', () => {
		const raw = makeEvent( 'Hello, reader!' );
		expect( parseAgentSseResponse( raw ) ).toBe( 'Hello, reader!' );
	} );

	it( 'returns `null` for malformed JSON in the data line', () => {
		expect( parseAgentSseResponse( 'data: not-valid-json\n' ) ).toBeNull();
	} );

	it( 'skips non-data lines and still finds the text part', () => {
		const raw = `event: message\nid: 1\n${ makeEvent( 'Found it' ) }`;
		expect( parseAgentSseResponse( raw ) ).toBe( 'Found it' );
	} );

	it( 'returns `null` when input has no data lines', () => {
		expect( parseAgentSseResponse( 'event: ping\n' ) ).toBeNull();
	} );

	it( "skips the '[DONE]' sentinel line and falls through to null", () => {
		expect( parseAgentSseResponse( 'data: [DONE]\n' ) ).toBeNull();
	} );

	it( 'returns text from the first matching data line when multiple are present', () => {
		const raw = `${ makeEvent( 'First' ) }${ makeEvent( 'Second' ) }`;
		expect( parseAgentSseResponse( raw ) ).toBe( 'First' );
	} );

	it( 'returns `null` when `parts` array is empty', () => {
		const payload = { result: { status: { message: { parts: [] } } } };
		expect( parseAgentSseResponse( `data: ${ JSON.stringify( payload ) }\n` ) ).toBeNull();
	} );

	it( 'returns `null` when `parts` contains only non-text entries', () => {
		const payload = {
			result: { status: { message: { parts: [ { type: 'data', data: {} } ] } } },
		};
		expect( parseAgentSseResponse( `data: ${ JSON.stringify( payload ) }\n` ) ).toBeNull();
	} );

	it( 'handles CRLF line endings', () => {
		const raw = makeEvent( 'CRLF text' ).replace( /\n/g, '\r\n' );
		expect( parseAgentSseResponse( raw ) ).toBe( 'CRLF text' );
	} );
} );

// ---------------------------------------------------------------------------
// slugify
// ---------------------------------------------------------------------------

describe( 'slugify', () => {
	it( 'lowercases the label', () => {
		expect( slugify( 'Hello World' ) ).toBe( 'hello-world' );
	} );

	it( 'replaces spaces with dashes', () => {
		expect( slugify( 'foo bar baz' ) ).toBe( 'foo-bar-baz' );
	} );

	it( 'strips non-alphanumeric characters', () => {
		expect( slugify( 'What is this?!' ) ).toBe( 'what-is-this' );
	} );

	it( 'collapses multiple non-alphanumeric chars into a single dash', () => {
		expect( slugify( 'hello---world' ) ).toBe( 'hello-world' );
	} );

	it( 'strips leading and trailing dashes', () => {
		expect( slugify( '  trim me  ' ) ).toBe( 'trim-me' );
	} );

	it( 'truncates to 40 characters', () => {
		const label = 'a'.repeat( 50 );
		expect( slugify( label ) ).toHaveLength( 40 );
	} );

	it( 'handles an empty string', () => {
		expect( slugify( '' ) ).toBe( '' );
	} );

	it( 'handles null / undefined gracefully', () => {
		expect( slugify( null ) ).toBe( '' );
		expect( slugify( undefined ) ).toBe( '' );
	} );
} );

// ---------------------------------------------------------------------------
// normalizeReaderSiteId
// ---------------------------------------------------------------------------

describe( 'normalizeReaderSiteId', () => {
	it( 'accepts numeric site IDs', () => {
		expect( normalizeReaderSiteId( 247750866 ) ).toBe( 247750866 );
	} );

	it( 'coerces localized string site IDs to numbers', () => {
		expect( normalizeReaderSiteId( '247750866' ) ).toBe( 247750866 );
	} );

	it( 'rejects missing or invalid site IDs', () => {
		expect( normalizeReaderSiteId( undefined ) ).toBeUndefined();
		expect( normalizeReaderSiteId( 'site-id' ) ).toBeUndefined();
		expect( normalizeReaderSiteId( 0 ) ).toBeUndefined();
	} );
} );

// ---------------------------------------------------------------------------
// decodeHtmlEntities
// ---------------------------------------------------------------------------

describe( 'decodeHtmlEntities', () => {
	it( 'decodes encoded punctuation and non-breaking spaces from post titles', () => {
		expect( decodeHtmlEntities( 'The Fisherman Who Won&#8217;t Take&nbsp;Tips' ) ).toBe(
			'The Fisherman Who Won’t Take Tips'
		);
	} );
} );

// ---------------------------------------------------------------------------
// getReaderEmptyViewHeading
// ---------------------------------------------------------------------------

describe( 'getReaderEmptyViewHeading', () => {
	it( 'uses post-specific copy on singular posts', () => {
		expect( getReaderEmptyViewHeading( { currentPost: { id: 1 } } ) ).toBe(
			'Ask me anything about this post.'
		);
	} );

	it( 'uses blog copy when no post is selected', () => {
		expect( getReaderEmptyViewHeading( {} ) ).toBe( 'Ask me anything about this blog.' );
	} );

	it( 'uses blog copy when the current post is the static front page', () => {
		expect(
			getReaderEmptyViewHeading( {
				siteUrl: 'https://example.com/',
				currentPost: { id: 1, title: 'Home', url: 'https://example.com/' },
			} )
		).toBe( 'Ask me anything about this blog.' );
	} );

	it( 'uses the site-provided override when present, regardless of post context', () => {
		expect(
			getReaderEmptyViewHeading( {
				display: { emptyViewHeading: 'Ask me anything about this site.' },
				currentPost: { id: 1 },
			} )
		).toBe( 'Ask me anything about this site.' );
	} );
} );

// ---------------------------------------------------------------------------
// getReaderClientContext
// ---------------------------------------------------------------------------

describe( 'getReaderClientContext', () => {
	it( 'sends selected site and current post context for server-side resolution', () => {
		const currentPost = {
			id: 123,
			title: 'Reader post',
			url: 'https://example.com/reader-post/',
		};

		expect( getReaderClientContext( currentPost, 247750866 ) ).toEqual( {
			selectedSiteId: 247750866,
			currentPost,
		} );
	} );

	it( 'omits currentPost on blog-level views', () => {
		expect( getReaderClientContext( null, 247750866 ) ).toEqual( {
			selectedSiteId: 247750866,
		} );
	} );
} );

// ---------------------------------------------------------------------------
// getSuggestionsFetchHeaders
// ---------------------------------------------------------------------------

describe( 'getSuggestionsFetchHeaders', () => {
	it( 'uses the Calypso auth provider with the selected site ID', async () => {
		await expect( getSuggestionsFetchHeaders( 247750866 ) ).resolves.toEqual( {
			'Content-Type': 'application/json',
			Authorization: 'Bearer test-token-247750866',
		} );

		expect( createCalypsoAuthProvider ).toHaveBeenCalledWith( 247750866, {
			logWpcomJwtFailure: false,
		} );
	} );
} );

describe( 'suggestion prompts', () => {
	const sentText = () =>
		JSON.parse( fetch.mock.calls[ 0 ][ 1 ].body ).params.message.parts[ 0 ].text;

	beforeEach( () => {
		globalThis.fetch = vi.fn( async () => ( { ok: false } ) );
	} );

	afterEach( () => {
		delete globalThis.fetch;
	} );

	it.each( [
		[ 'the blog', null ],
		[ 'a post', { url: 'https://example.com/hallo/', title: 'Hallo' } ],
	] )( 'ask for the blog’s language on %s', async ( view, post ) => {
		await fetchAiSuggestions( undefined, 'nl', post );

		expect( sentText() ).toMatch( /blog's language, whose locale is "nl"\.$/ );
	} );

	it( 'ask for the reader’s language on follow-ups', async () => {
		await fetchFollowupSuggestions( '¿Qué es esto?', 'Un blog.' );

		expect( sentText() ).toMatch( /in the language the reader asked in\.$/ );
	} );
} );

// ---------------------------------------------------------------------------
// parseSuggestionsResponse
// ---------------------------------------------------------------------------

describe( 'parseSuggestionsResponse', () => {
	it( 'parses JSON arrays from plain text', () => {
		expect( parseSuggestionsResponse( '[{"label":"A","prompt":"B"}]' ) ).toEqual( [
			{ label: 'A', prompt: 'B' },
		] );
	} );

	it( 'parses JSON arrays from fenced code blocks', () => {
		expect( parseSuggestionsResponse( '```json\n[{"label":"A","prompt":"B"}]\n```' ) ).toEqual( [
			{ label: 'A', prompt: 'B' },
		] );
	} );
} );

// ---------------------------------------------------------------------------
// normalizeSuggestions
// ---------------------------------------------------------------------------

describe( 'normalizeSuggestions', () => {
	it( 'keeps a concise label separate from the submitted prompt', () => {
		expect(
			normalizeSuggestions(
				[
					{
						label: 'Trip planning',
						prompt: 'What criteria do you use to select the places you visit?',
					},
				],
				'ai-suggestion'
			)
		).toEqual( [
			{
				id: 'ai-suggestion-0-what-criteria-do-you-use-to-select-the-p',
				label: 'Trip planning',
				prompt: 'What criteria do you use to select the places you visit?',
			},
		] );
	} );

	it( 'keeps concise question labels so post-specific chips can be shown', () => {
		expect(
			normalizeSuggestions(
				[
					{
						label: 'Why refuse tips?',
						prompt: 'Why does the fisherman refuse tips in this post?',
					},
				],
				'ai-suggestion'
			)
		).toEqual( [
			{
				id: 'ai-suggestion-0-why-does-the-fisherman-refuse-tips-in-th',
				label: 'Why refuse tips?',
				prompt: 'Why does the fisherman refuse tips in this post?',
			},
		] );
	} );

	it( 'falls back to a short chip label when the returned label is empty', () => {
		expect(
			normalizeSuggestions( [ { label: ' ', prompt: 'Can you summarize this post?' } ], 'ai' )
		).toEqual( [
			{
				id: 'ai-0-can-you-summarize-this-post',
				label: 'Explore recent posts',
				prompt: 'Can you summarize this post?',
			},
		] );
	} );

	it( 'replaces overly long labels with short fallback labels', () => {
		expect(
			normalizeSuggestions(
				[
					{
						label:
							'What led you to embrace a more spontaneous and less structured style of travel?',
						prompt: 'What does this post say about spontaneous travel?',
					},
				],
				'ai'
			)
		).toEqual( [
			{
				id: 'ai-0-what-does-this-post-say-about-spontaneou',
				label: 'Explore recent posts',
				prompt: 'What does this post say about spontaneous travel?',
			},
		] );
	} );
} );

// ---------------------------------------------------------------------------
// isCollapsedLauncherTarget
// ---------------------------------------------------------------------------

describe( 'isCollapsedLauncherTarget', () => {
	it( 'matches clicks inside the collapsed launcher', () => {
		const container = document.createElement( 'div' );
		const collapsedView = document.createElement( 'div' );
		const button = document.createElement( 'button' );

		collapsedView.dataset.slot = 'collapsed-view';
		collapsedView.appendChild( button );
		container.appendChild( collapsedView );

		expect( isCollapsedLauncherTarget( button, container ) ).toBe( true );
	} );

	it( 'does not match targets outside the reader-chat container', () => {
		const container = document.createElement( 'div' );
		const collapsedView = document.createElement( 'div' );
		const button = document.createElement( 'button' );

		collapsedView.dataset.slot = 'collapsed-view';
		collapsedView.appendChild( button );

		expect( isCollapsedLauncherTarget( button, container ) ).toBe( false );
	} );

	it( 'does not match non-element targets', () => {
		const container = document.createElement( 'div' );
		const textNode = document.createTextNode( 'Open chat' );

		expect( isCollapsedLauncherTarget( textNode, container ) ).toBe( false );
	} );
} );

// ---------------------------------------------------------------------------
// getFallbackSuggestions
// ---------------------------------------------------------------------------

describe( 'getFallbackSuggestions', () => {
	it( 'returns 3 generic suggestions when no currentPost is set', () => {
		// readerConfig is captured at module-load time with JetpackReaderChatConfig = {}
		// (no currentPost), so getFallbackSuggestions returns the no-post branch.
		const suggestions = getFallbackSuggestions();
		expect( suggestions ).toHaveLength( 3 );
		expect( suggestions.map( ( s ) => s.id ) ).toEqual( [ 'recent', 'about', 'recommend' ] );
	} );

	it( 'each generic suggestion has `id`, `label`, and `prompt` strings', () => {
		const suggestions = getFallbackSuggestions();
		for ( const s of suggestions ) {
			expect( typeof s.id ).toBe( 'string' );
			expect( typeof s.label ).toBe( 'string' );
			expect( typeof s.prompt ).toBe( 'string' );
			expect( s.label.length ).toBeLessThan( s.prompt.length );
		}
	} );
} );

// ---------------------------------------------------------------------------
// watchFirstChatOpen
// ---------------------------------------------------------------------------

describe( 'watchFirstChatOpen', () => {
	// Minimal fake of the @wordpress/data store accessors: tests control
	// isOpen and trigger store-change notifications explicitly.
	const makeStore = ( initialOpen = false ) => {
		let isOpen = initialOpen;
		const listeners = new Set();
		return {
			deps: {
				select: () => ( {
					getAgentsManagerState: () => ( { isOpen } ),
				} ),
				subscribe: ( fn ) => {
					listeners.add( fn );
					return () => listeners.delete( fn );
				},
			},
			setOpen( value ) {
				isOpen = value;
				for ( const fn of [ ...listeners ] ) {
					fn();
				}
			},
			get listenerCount() {
				return listeners.size;
			},
		};
	};

	it( 'fires immediately when the chat is already open', () => {
		const store = makeStore( true );
		const onFirstOpen = vi.fn();
		watchFirstChatOpen( onFirstOpen, store.deps );
		expect( onFirstOpen ).toHaveBeenCalledTimes( 1 );
		expect( store.listenerCount ).toBe( 0 );
	} );

	it( 'does not fire while the chat stays closed', () => {
		const store = makeStore( false );
		const onFirstOpen = vi.fn();
		watchFirstChatOpen( onFirstOpen, store.deps );
		store.setOpen( false );
		expect( onFirstOpen ).not.toHaveBeenCalled();
	} );

	it( 'fires once on the first open and unsubscribes', () => {
		const store = makeStore( false );
		const onFirstOpen = vi.fn();
		watchFirstChatOpen( onFirstOpen, store.deps );

		store.setOpen( true );
		expect( onFirstOpen ).toHaveBeenCalledTimes( 1 );
		expect( store.listenerCount ).toBe( 0 );

		// Close + reopen must not re-fire.
		store.setOpen( false );
		store.setOpen( true );
		expect( onFirstOpen ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'survives a store that is not registered yet', () => {
		const onFirstOpen = vi.fn();
		const deps = {
			select: () => ( {} ), // no getAgentsManagerState selector
			subscribe: () => () => {},
		};
		expect( () => watchFirstChatOpen( onFirstOpen, deps ) ).not.toThrow();
		expect( onFirstOpen ).not.toHaveBeenCalled();
	} );

	it( 'treats a select() that throws as chat-closed instead of crashing', () => {
		const onFirstOpen = vi.fn();
		const listeners = new Set();
		const deps = {
			select: () => {
				throw new Error( 'store not registered' );
			},
			subscribe: ( fn ) => {
				listeners.add( fn );
				return () => listeners.delete( fn );
			},
		};
		expect( () => watchFirstChatOpen( onFirstOpen, deps ) ).not.toThrow();
		expect( () => listeners.forEach( ( fn ) => fn() ) ).not.toThrow();
		expect( onFirstOpen ).not.toHaveBeenCalled();
	} );

	it( 'handles a subscribe implementation that fires synchronously during registration', () => {
		const onFirstOpen = vi.fn();
		const unsubscribeSpy = vi.fn();
		let isOpen = false;
		const deps = {
			select: () => ( { getAgentsManagerState: () => ( { isOpen } ) } ),
			subscribe: ( fn ) => {
				isOpen = true;
				fn();
				return unsubscribeSpy;
			},
		};
		watchFirstChatOpen( onFirstOpen, deps );
		expect( onFirstOpen ).toHaveBeenCalledTimes( 1 );
		expect( unsubscribeSpy ).toHaveBeenCalledTimes( 1 );
	} );
} );

// ---------------------------------------------------------------------------
// Locale and translations
// ---------------------------------------------------------------------------

describe( 'normalizeReaderLocale', () => {
	it.each( [
		[ 'nl-NL', 'nl' ],
		[ 'nl_NL', 'nl' ],
		[ 'pt-BR', 'pt-br' ],
		[ 'pt_BR', 'pt-br' ],
		[ 'zh-TW', 'zh-tw' ],
		[ 'zh_HK', 'zh-hk' ],
		[ 'fr-CA', 'fr-ca' ],
		[ 'de-CH-informal', 'de-ch' ],
		[ 'de_CH_informal', 'de-ch' ],
		[ 'pt-PT', 'pt' ],
		[ 'pt_PT_ao90', 'pt' ],
		[ 'de', 'de' ],
		[ '', 'en' ],
		[ undefined, 'en' ],
		[ '../evil', 'en' ],
	] )( 'normalizes %j to %j', ( locale, expected ) => {
		expect( normalizeReaderLocale( locale ) ).toBe( expected );
	} );
} );

describe( 'resolveReaderLocale', () => {
	const doc = ( lang ) => ( { documentElement: { lang } } );

	it.each( [
		[ 'the config locale over the page language', { locale: 'nl' }, doc( 'de-DE' ), 'nl' ],
		[ 'the page language when the config has no locale', {}, doc( 'de-DE' ), 'de' ],
		[ 'English when neither is set', {}, doc( '' ), 'en' ],
	] )( 'uses %s', ( _, config, document, expected ) => {
		expect( resolveReaderLocale( config, document ) ).toBe( expected );
	} );
} );

describe( 'getLanguageFileUrl', () => {
	it( 'points next to the bundle and keeps its cache-busting version', () => {
		expect(
			getLanguageFileUrl( 'nl', 'https://widgets.wp.com/agents-manager/reader-chat.min.js?ver=abc' )
		).toBe( 'https://widgets.wp.com/agents-manager/languages/nl-v1.1.json?ver=abc' );
	} );
} );

describe( 'loadReaderTranslations', () => {
	const respondWith = ( response ) => {
		globalThis.fetch = vi.fn( () => response );
	};
	const languageFile = ( data ) => Promise.resolve( { ok: true, json: async () => data } );

	afterEach( () => {
		resetLocaleData( {}, 'default' );
		loadAgentticTranslations.mockClear();
		vi.useRealTimers();
		delete globalThis.fetch;
	} );

	it( 'loads nothing for English', async () => {
		respondWith( languageFile( {} ) );
		await loadReaderTranslations( 'en' );

		expect( loadAgentticTranslations ).not.toHaveBeenCalled();
		expect( fetch ).not.toHaveBeenCalled();
	} );

	it( 'translates the starter questions with the fetched language file', async () => {
		respondWith( languageFile( { 'Explore recent posts': [ 'Recente berichten' ] } ) );
		await loadReaderTranslations( 'nl' );

		expect( fetch.mock.calls[ 0 ][ 0 ] ).toContain( '/languages/nl-v1.1.json' );
		expect( loadAgentticTranslations ).toHaveBeenCalledWith( 'nl', { domain: 'a8c-agenttic' } );
		expect( getFallbackSuggestions()[ 0 ] ).toMatchObject( {
			id: 'recent',
			label: 'Recente berichten',
		} );
	} );

	it( 'leaves the page’s own wp.i18n untouched', async () => {
		const pageI18n = { setLocaleData: vi.fn() };
		window.wp = { i18n: pageI18n };
		respondWith( languageFile( { Hello: [ 'Hallo' ] } ) );
		await loadReaderTranslations( 'nl' );

		expect( window.wp.i18n ).toBe( pageI18n );
		expect( pageI18n.setLocaleData ).not.toHaveBeenCalled();
		delete window.wp;
	} );

	it( 'uses Agenttic’s language translations for a regional locale', async () => {
		respondWith( languageFile( {} ) );
		await loadReaderTranslations( 'fr-ca' );

		expect( fetch.mock.calls[ 0 ][ 0 ] ).toContain( '/languages/fr-ca-v1.1.json' );
		expect( loadAgentticTranslations ).toHaveBeenCalledWith( 'fr', { domain: 'a8c-agenttic' } );
	} );

	it.each( [
		[ 'zh-sg', 'zh-cn' ],
		[ 'zh-hk', 'zh-tw' ],
	] )( 'uses the Agenttic Chinese that shares a %s page’s script', async ( locale, agenttic ) => {
		respondWith( languageFile( {} ) );
		await loadReaderTranslations( locale );

		expect( fetch.mock.calls[ 0 ][ 0 ] ).toContain( `/languages/${ locale }-v1.1.json` );
		expect( loadAgentticTranslations ).toHaveBeenCalledWith( agenttic, { domain: 'a8c-agenttic' } );
	} );

	it( 'stays in English, without a warning, when the locale has no translations', async () => {
		const warn = vi.spyOn( console, 'warn' ).mockImplementation( () => {} );
		// A body on the error response, so skipping the status check would apply it.
		respondWith(
			Promise.resolve( {
				ok: false,
				json: async () => ( { 'Explore recent posts': [ 'Not for this locale' ] } ),
			} )
		);
		await loadReaderTranslations( 'xx' );

		expect( loadAgentticTranslations ).not.toHaveBeenCalled();
		expect( getFallbackSuggestions()[ 0 ].label ).toBe( 'Explore recent posts' );
		expect( warn ).not.toHaveBeenCalled();
		warn.mockRestore();
	} );

	it( 'gives up on a slow language file and never applies it', async () => {
		vi.useFakeTimers();
		globalThis.fetch = vi.fn(
			( url, { signal } ) =>
				new Promise( ( resolve, reject ) => {
					signal.addEventListener( 'abort', () => reject( new Error( 'aborted' ) ) );
				} )
		);
		const loaded = loadReaderTranslations( 'nl' );
		await vi.advanceTimersByTimeAsync( 3000 );
		await loaded;

		expect( fetch.mock.calls[ 0 ][ 1 ].signal.aborted ).toBe( true );
		expect( getFallbackSuggestions()[ 0 ].label ).toBe( 'Explore recent posts' );
	} );
} );
