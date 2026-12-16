import { renderHook, waitFor } from '@testing-library/react';
import {
	registerAbility,
	registerAbilityCategory,
	unregisterAbility,
	unregisterAbilityCategory,
} from '@wordpress/abilities';
import apiFetch from '@wordpress/api-fetch';
import { onTestFinished, vi } from 'vitest';
import { resolveCanvasKey } from '../../utils/canvas-binding';
import useWebMcpTools from '../use-webmcp-tools';
import type { ToolProvider } from '../../extension-types';
import type { WebMcpTool } from '../../webmcp/types';
import type { Ability } from '@wordpress/abilities';

const { stopRegistrySubscription } = vi.hoisted( () => ( { stopRegistrySubscription: vi.fn() } ) );
let mockIsWebMcpDisabled = false;

vi.mock( '@wordpress/api-fetch' );

vi.mock( '@wordpress/data', async ( importOriginal ) => ( {
	...( await importOriginal< typeof import( '@wordpress/data' ) >() ),
	useSelect: ( mapSelect: ( select: () => unknown ) => unknown ) =>
		mapSelect( () => ( {
			getAgentsManagerState: () => ( { isWebMcpDisabled: mockIsWebMcpDisabled } ),
		} ) ),
} ) );

vi.mock( '../../stores', () => ( { AGENTS_MANAGER_STORE: 'agents-manager' } ) );

vi.mock( '../../utils/canvas-binding', () => ( { resolveCanvasKey: vi.fn( () => 'page:1' ) } ) );

vi.mock( '../../webmcp/registry-ability-provider', async ( importOriginal ) => {
	const actual =
		await importOriginal< typeof import( '../../webmcp/registry-ability-provider' ) >();

	return {
		...actual,
		subscribeToRegistryAbilities: ( listener: () => void ) => {
			const unsubscribe = actual.subscribeToRegistryAbilities( listener );

			return () => {
				stopRegistrySubscription();
				unsubscribe();
			};
		},
	};
} );

const ability: Ability = {
	name: 'big-sky/apply-block-edits',
	label: 'Apply block edits',
	description: 'Apply edits to the current block canvas.',
	category: 'big-sky',
	input_schema: { type: 'object', properties: {} },
	meta: { annotations: { clientRegistered: true }, webmcp: { public: true } },
	callback: vi.fn(),
};

describe( 'useWebMcpTools', () => {
	// The hook loads the adapter lazily. Load it before the tests, so the first one doesn't wait
	// on its cold import.
	beforeAll( () => import( '../../webmcp/adapter' ) );

	beforeEach( () => {
		vi.mocked( apiFetch ).mockReset().mockResolvedValue( [] );
		document.body.className = 'site-editor-php';
		window.pagenow = 'site-editor';
		mockIsWebMcpDisabled = false;
		Object.defineProperty( navigator, 'modelContext', { configurable: true, value: undefined } );
	} );

	afterEach( () => {
		delete window.pagenow;
		Object.defineProperty( document, 'modelContext', { configurable: true, value: undefined } );
	} );

	it( 'registers on mount and clears stale scope registrations and subscriptions', async () => {
		const registrations: Array< { signal?: AbortSignal; tool: WebMcpTool } > = [];
		Object.defineProperty( document, 'modelContext', {
			configurable: true,
			value: {
				registerTool: vi.fn( async ( tool: WebMcpTool, options?: { signal?: AbortSignal } ) => {
					registrations.push( { signal: options?.signal, tool } );
				} ),
			},
		} );
		const toolProvider: ToolProvider = {
			getAbilities: vi.fn( async () => [ ability ] ),
			executeAbility: vi.fn(),
		};

		const { rerender, unmount } = renderHook(
			( { scope } ) => useWebMcpTools( { providers: { toolProvider }, scope } ),
			{ initialProps: { scope: 'site-1' } }
		);

		await waitFor( () => expect( registrations ).toHaveLength( 1 ) );
		expect( registrations[ 0 ].tool.name ).toBe( 'big_sky__apply_block_edits' );

		rerender( { scope: 'site-2' } );

		await waitFor( () => {
			expect( registrations[ 0 ].signal?.aborted ).toBe( true );
			expect( registrations ).toHaveLength( 2 );
		} );
		expect( stopRegistrySubscription ).toHaveBeenCalledTimes( 1 );

		unmount();

		expect( registrations[ 1 ].signal?.aborted ).toBe( true );
		expect( stopRegistrySubscription ).toHaveBeenCalledTimes( 2 );
	} );

	it( 'registers a flagged ability that reaches the registry after mount', async () => {
		const registerTool = vi.fn();
		Object.defineProperty( document, 'modelContext', {
			configurable: true,
			value: { registerTool },
		} );
		const toolProvider: ToolProvider = {
			getAbilities: vi.fn( async () => [] ),
			executeAbility: vi.fn(),
		};
		const { unmount } = renderHook( () =>
			useWebMcpTools( { providers: { toolProvider }, scope: 'site-1' } )
		);
		onTestFinished( () => {
			unmount();
			unregisterAbility( 'test/late' );
			unregisterAbilityCategory( 'webmcp-test' );
		} );
		await waitFor( () => expect( toolProvider.getAbilities ).toHaveBeenCalled() );

		registerAbilityCategory( 'webmcp-test', { label: 'Test', description: 'Test abilities' } );
		registerAbility( {
			name: 'test/late',
			label: 'Late',
			description: 'Registered after mount.',
			category: 'webmcp-test',
			callback: vi.fn(),
			meta: { webmcp: { public: true } },
		} );

		await waitFor( () =>
			expect( registerTool ).toHaveBeenCalledWith(
				expect.objectContaining( { name: 'test__late' } ),
				expect.anything()
			)
		);
	} );

	it( 'registers registry abilities once the providers load without a tool provider', async () => {
		const registerTool = vi.fn();
		Object.defineProperty( document, 'modelContext', {
			configurable: true,
			value: { registerTool },
		} );
		registerAbilityCategory( 'webmcp-test', { label: 'Test', description: 'Test abilities' } );
		registerAbility( {
			name: 'test/registry-only',
			label: 'Registry only',
			description: 'Registered by a plugin that is not a provider.',
			category: 'webmcp-test',
			callback: vi.fn(),
			meta: { webmcp: { public: true } },
		} );
		const { rerender, unmount } = renderHook(
			( { providers } ) => useWebMcpTools( { providers, scope: 'site-1' } ),
			{ initialProps: { providers: null as { toolProvider?: ToolProvider } | null } }
		);
		onTestFinished( () => {
			unmount();
			unregisterAbility( 'test/registry-only' );
			unregisterAbilityCategory( 'webmcp-test' );
		} );

		await import( '../../webmcp/adapter' );

		expect( registerTool ).not.toHaveBeenCalled();

		rerender( { providers: {} } );

		await waitFor( () =>
			expect( registerTool ).toHaveBeenCalledWith(
				expect.objectContaining( { name: 'test__registry_only' } ),
				expect.anything()
			)
		);
	} );

	it( 'registers only the tools listed for a screen outside the editors', async () => {
		const registerTool = vi.fn();
		Object.defineProperty( document, 'modelContext', {
			configurable: true,
			value: { registerTool },
		} );
		const ordersTool = {
			...ability,
			name: 'woocommerce/update-order',
			meta: { webmcp: { public: true, screens: [ 'woocommerce_page_wc-orders' ] } },
		};
		const toolProvider: ToolProvider = {
			getAbilities: vi.fn( async () => [ ability, ordersTool ] ),
			executeAbility: vi.fn(),
		};
		document.body.className = 'wp-admin';
		window.pagenow = 'woocommerce_page_wc-orders';

		const { unmount } = renderHook( () =>
			useWebMcpTools( { providers: { toolProvider }, scope: 'site-1' } )
		);
		onTestFinished( unmount );

		await waitFor( () => expect( registerTool ).toHaveBeenCalledTimes( 1 ) );
		expect( registerTool ).toHaveBeenCalledWith(
			expect.objectContaining( { name: 'woocommerce__update_order' } ),
			expect.anything()
		);
	} );

	it( 'runs provider tools as calls no chat made, over any id the agent sends', async () => {
		const tools: WebMcpTool[] = [];
		Object.defineProperty( document, 'modelContext', {
			configurable: true,
			value: { registerTool: vi.fn( async ( tool: WebMcpTool ) => tools.push( tool ) ) },
		} );
		const toolProvider: ToolProvider = {
			getAbilities: vi.fn().mockResolvedValue( [ { ...ability, name: 'big-sky/set-site-logo' } ] ),
			executeAbility: vi.fn(),
		};
		const { unmount } = renderHook( () =>
			useWebMcpTools( { providers: { toolProvider }, scope: 'site-1' } )
		);
		onTestFinished( unmount );
		await waitFor( () => expect( tools ).toHaveLength( 1 ) );

		await tools[ 0 ].execute( { fileObj: { attachment_id: '7' }, toolCallId: 'chat-call' } );

		expect( toolProvider.executeAbility ).toHaveBeenCalledWith( 'big-sky/set-site-logo', {
			fileObj: { attachment_id: '7' },
			toolCallId: null,
		} );
	} );

	it( 'refuses an edit on a page opened since the read, though the adapter was replaced', async () => {
		const tools = new Map< string, WebMcpTool >();
		const registerTool = vi.fn( async ( tool: WebMcpTool ) => tools.set( tool.name, tool ) );
		Object.defineProperty( document, 'modelContext', {
			configurable: true,
			value: { registerTool },
		} );
		const toolProvider: ToolProvider = {
			getAbilities: vi
				.fn()
				.mockResolvedValue( [ ability, { ...ability, name: 'agents-manager/get-block-tree' } ] ),
			executeAbility: vi
				.fn()
				.mockResolvedValue( { result: { success: true, details: { blocks: [] } } } ),
		};
		const { rerender, unmount } = renderHook(
			( { scope } ) => useWebMcpTools( { providers: { toolProvider }, scope } ),
			{ initialProps: { scope: 'site-1' } }
		);
		onTestFinished( unmount );
		await waitFor( () => expect( registerTool ).toHaveBeenCalledTimes( 2 ) );
		await tools.get( 'agents_manager__get_block_tree' )?.execute( {} );

		vi.mocked( resolveCanvasKey ).mockReturnValue( 'page:2' );
		onTestFinished( () => {
			vi.mocked( resolveCanvasKey ).mockReturnValue( 'page:1' );
		} );
		rerender( { scope: 'site-2' } );
		await waitFor( () => expect( registerTool ).toHaveBeenCalledTimes( 4 ) );

		expect( await tools.get( 'big_sky__apply_block_edits' )?.execute( {} ) ).toEqual(
			expect.objectContaining( { result: expect.objectContaining( { success: false } ) } )
		);
		expect( toolProvider.executeAbility ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'runs block edits through the server corrections', async () => {
		const tools: WebMcpTool[] = [];
		Object.defineProperty( document, 'modelContext', {
			configurable: true,
			value: { registerTool: vi.fn( async ( tool: WebMcpTool ) => tools.push( tool ) ) },
		} );
		const blockTreeAbility = { ...ability, name: 'agents-manager/get-block-tree' };
		const toolProvider: ToolProvider = {
			getAbilities: vi.fn().mockResolvedValue( [ ability, blockTreeAbility ] ),
			executeAbility: vi.fn().mockResolvedValue( { result: { details: { blocks: [] } } } ),
		};
		const { unmount } = renderHook( () =>
			useWebMcpTools( { providers: { toolProvider }, scope: 'site-1' } )
		);
		onTestFinished( unmount );
		await waitFor( () => expect( tools ).toHaveLength( 2 ) );
		vi.mocked( apiFetch ).mockResolvedValue( { edits: { deletes: [ 'block-1' ] } } );
		await tools[ 1 ].execute( {} );

		await tools[ 0 ].execute( { deletes: [ 'block-1' ] } );

		expect( apiFetch ).toHaveBeenCalledWith(
			expect.objectContaining( { path: expect.stringContaining( 'correct-block-edits' ) } )
		);
		expect( toolProvider.executeAbility ).toHaveBeenLastCalledWith(
			'big-sky/apply-block-edits',
			expect.objectContaining( { deletes: [ 'block-1' ], toolCallId: null } )
		);
	} );

	it.each< [ string, boolean, string | undefined, boolean ] >( [
		[ 'turned off', true, 'site-editor', true ],
		[ 'outside wp-admin', false, undefined, true ],
		[ 'in a browser without WebMCP', false, 'site-editor', false ],
	] )( 'does not load tools %s', async ( _case, isDisabled, pagenow, hasWebMcp ) => {
		mockIsWebMcpDisabled = isDisabled;
		window.pagenow = pagenow;
		const registerTool = vi.fn();
		Object.defineProperty( document, 'modelContext', {
			configurable: true,
			value: hasWebMcp ? { registerTool } : undefined,
		} );
		const toolProvider: ToolProvider = {
			getAbilities: vi.fn( async () => [ ability ] ),
			executeAbility: vi.fn(),
		};

		const { unmount } = renderHook( () =>
			useWebMcpTools( { providers: { toolProvider }, scope: 'site-1' } )
		);
		onTestFinished( unmount );

		await new Promise( ( resolve ) => setTimeout( resolve ) );

		expect( toolProvider.getAbilities ).not.toHaveBeenCalled();
		expect( registerTool ).not.toHaveBeenCalled();
	} );
} );
