import apiFetch from '@wordpress/api-fetch';
import * as blocks from '@wordpress/blocks';
import { select } from '@wordpress/data';
import { type Mock, type MockInstance, vi } from 'vitest';
import { recordAgentsManagerTracksEvent } from '../../utils/tracks';
import { createWebMcpAdapter, normalizeInputSchema, shouldExposeWebMcpAbility } from '../adapter';
import { WEBMCP_SERVER_ABILITY_NAMES } from '../contracts';
import { withErrorType } from '../error-type';
import { runWithSaveTracking } from '../save-tracking';
import { withServerAbilities } from '../server-ability-provider';
import type { ToolProvider } from '../../extension-types';
import type { WebMcpModelContext, WebMcpTool } from '../types';
import type { Ability } from '@wordpress/abilities';

vi.mock( '@wordpress/blocks', async () => ( {
	...( await vi.importActual< typeof import( '@wordpress/blocks' ) >( '@wordpress/blocks' ) ),
	parse: vi.fn(),
} ) );

vi.mock( '@wordpress/data', async () => ( {
	...( await vi.importActual< typeof import( '@wordpress/data' ) >( '@wordpress/data' ) ),
	select: vi.fn(),
} ) );

vi.mock( '../save-tracking', () => ( {
	runWithSaveTracking: vi.fn( ( _ability, run: () => Promise< unknown > ) => run() ),
} ) );

vi.mock( '@wordpress/api-fetch' );
vi.mock( '../../utils/tracks', () => ( { recordAgentsManagerTracksEvent: vi.fn() } ) );

function openInEditor( postType: string, postId: number ) {
	vi.mocked( select ).mockReturnValue( {
		getCurrentPostType: () => postType,
		getCurrentPostId: () => postId,
	} as unknown as ReturnType< typeof select > );
}

const flaggedMeta = { webmcp: { public: true } };

const createAbility = ( overrides: Partial< Ability > = {} ): Ability => ( {
	name: 'big-sky/apply-block-edits',
	label: 'Apply block edits',
	description: 'Apply deterministic edits to the current block canvas.',
	category: 'big-sky',
	input_schema: {
		type: 'object',
		properties: { edits: { type: 'array' } },
	},
	meta: {
		annotations: {
			clientRegistered: true,
			readonly: false,
		},
		...flaggedMeta,
	},
	callback: vi.fn(),
	...overrides,
} );

const createBlockTreeAbility = (): Ability => ( {
	name: 'agents-manager/get-block-tree',
	label: 'Get block tree',
	description: 'Read the current editor block tree.',
	category: 'big-sky',
	input_schema: { type: 'object', properties: {} },
	meta: {
		annotations: { clientRegistered: true, readonly: true, idempotent: true },
		webmcp: { public: true },
	},
	callback: vi.fn(),
} );

const createShowTemplateAbility = (): Ability => ( {
	name: 'big-sky/show-template',
	label: 'Show the page template',
	description: 'Show the page template.',
	category: 'big-sky',
	input_schema: { type: 'object', properties: {}, additionalProperties: false },
	meta: {
		annotations: { clientRegistered: true, readonly: false, idempotent: true },
		webmcp: { public: true },
	},
	callback: vi.fn(),
} );

const createEditEntityRecordAbility = (): Ability =>
	createAbility( {
		name: 'big-sky/edit-entity-record',
		label: 'Manage Entity Records',
		description: 'Create, edit, or delete WordPress data entity records using the data layer',
		input_schema: { type: 'object', properties: { addEntities: { type: 'array' } } },
	} );

const createServerAbility = ( name: string, overrides: Partial< Ability > = {} ): Ability => ( {
	name,
	label: name,
	description: `Description for ${ name }`,
	category: 'wpcom',
	input_schema: { type: 'object', properties: {} },
	meta: {
		annotations: {
			serverRegistered: true,
			readonly: true,
			idempotent: true,
		},
		instructions: `Instructions for ${ name }`,
	},
	...overrides,
} );

const createSiteInfoAbility = (): Ability =>
	createServerAbility( 'core/get-site-info', {
		input_schema: {
			type: 'object',
			properties: {
				fields: {
					type: 'array',
					items: { type: 'string', enum: [ 'name', 'admin_email', 'language' ] },
				},
			},
		},
	} );

function expectRecordedError( errorType: string, abilityName = 'big-sky/apply-block-edits' ) {
	expect( recordAgentsManagerTracksEvent ).toHaveBeenCalledExactlyOnceWith(
		'calypso_agents_manager_webmcp_tool_called',
		{ ability_name: abilityName, outcome: 'error', error_type: errorType }
	);
}

function createHarness( initialAbilities: Ability[] = [ createAbility() ] ) {
	let abilities = initialAbilities;
	const tools = new Map< string, WebMcpTool >();
	const signals = new Map< string, AbortSignal | undefined >();
	const toolProvider: ToolProvider = {
		getAbilities: vi.fn( async () => abilities ),
		executeAbility: vi.fn( async ( _name, input ) => ( { input } ) ),
	};
	const modelContext: WebMcpModelContext = {
		registerTool: vi.fn( async ( tool, options ) => {
			tools.set( tool.name, tool );
			signals.set( tool.name, options?.signal );
		} ),
	};
	const adapter = createWebMcpAdapter( { toolProvider, modelContext } );

	return {
		adapter,
		modelContext,
		setAbilities: ( next: Ability[] ) => {
			abilities = next;
		},
		signals,
		toolProvider,
		tools,
	};
}

describe( 'WebMCP adapter', () => {
	beforeEach( () => {
		document.body.className = 'site-editor-php';
		vi.mocked( blocks.parse ).mockReset().mockReturnValue( [] );
		vi.mocked( apiFetch ).mockReset();
	} );

	afterEach( () => {
		delete window.pagenow;
		vi.restoreAllMocks();
	} );

	it( 'normalizes missing and malformed input schemas', () => {
		expect( normalizeInputSchema( undefined ) ).toEqual( { type: 'object', properties: {} } );
		expect( normalizeInputSchema( 'invalid' ) ).toEqual( { type: 'object', properties: {} } );
		expect( normalizeInputSchema( [] ) ).toEqual( { type: 'object', properties: {} } );
		expect( normalizeInputSchema( { properties: { value: { type: 'string' } } } ) ).toEqual( {
			properties: { value: { type: 'string' } },
			type: 'object',
		} );
		expect( normalizeInputSchema( { anyOf: [ { type: 'string' } ] } ) ).toEqual( {
			anyOf: [ { type: 'string' } ],
		} );
		expect( normalizeInputSchema( { oneOf: [ { type: 'number' } ] } ) ).toEqual( {
			oneOf: [ { type: 'number' } ],
		} );
	} );

	it.each< [ string, Ability ] >( [
		[ 'a flagged ability with a client callback', createAbility() ],
		...WEBMCP_SERVER_ABILITY_NAMES.map( ( name ): [ string, Ability ] => [
			`the read-only server ability ${ name }`,
			createServerAbility( name ),
		] ),
	] )( 'exposes %s', ( _case, ability ) => {
		expect( shouldExposeWebMcpAbility( ability ) ).toBe( true );
	} );

	it.each< [ string, Ability ] >( [
		[
			'an unflagged ability',
			createAbility( { meta: { annotations: { clientRegistered: true } } } ),
		],
		[
			'an ability whose flag is not public',
			createAbility( { meta: { annotations: { clientRegistered: true }, webmcp: true } } ),
		],
		[
			'a flagged server-registered ability',
			createAbility( {
				meta: { ...flaggedMeta, annotations: { serverRegistered: true, clientRegistered: true } },
			} ),
		],
		[
			'a flagged client-registered ability without a callback',
			createAbility( { callback: undefined } ),
		],
		[
			'a flagged server ability off the server allowlist',
			createServerAbility( 'wpcom/delete-site', {
				meta: { ...flaggedMeta, annotations: { serverRegistered: true, readonly: true } },
			} ),
		],
		[
			'a client ability named like an allowlisted server ability',
			createServerAbility( 'wpcom/get-block-schemas', {
				meta: { ...flaggedMeta, annotations: { clientRegistered: true } },
				callback: vi.fn(),
			} ),
		],
		[
			'an allowlisted server ability that is not read-only',
			createServerAbility( 'wpcom/get-block-schemas', {
				meta: { annotations: { serverRegistered: true, readonly: false } },
			} ),
		],
	] )( 'hides %s', ( _case, ability ) => {
		expect( shouldExposeWebMcpAbility( ability ) ).toBe( false );
	} );

	it( 'exposes a flagged ability only on the screens it lists', () => {
		const ordersTool = createAbility( {
			name: 'woocommerce/update-order',
			meta: {
				annotations: { clientRegistered: true },
				webmcp: { public: true, screens: [ 'woocommerce_page_wc-orders' ] },
			},
		} );
		document.body.className = 'wp-admin';
		window.pagenow = 'woocommerce_page_wc-orders';

		expect( shouldExposeWebMcpAbility( ordersTool ) ).toBe( true );

		window.pagenow = 'edit-product';

		expect( shouldExposeWebMcpAbility( ordersTool ) ).toBe( false );
	} );

	it( 'hides the tools that list no screens outside the editors', () => {
		document.body.className = 'wp-admin';
		window.pagenow = 'woocommerce_page_wc-orders';

		expect( shouldExposeWebMcpAbility( createAbility() ) ).toBe( false );
		expect(
			shouldExposeWebMcpAbility( createServerAbility( WEBMCP_SERVER_ABILITY_NAMES[ 0 ] ) )
		).toBe( false );
	} );

	it.each< [ string, Ability, string ] >( [
		[
			'server-registered',
			createAbility( { meta: { ...flaggedMeta, annotations: { serverRegistered: true } } } ),
			'it is server-registered',
		],
		[
			'missing a client callback',
			createAbility( { callback: undefined } ),
			'it has no client callback',
		],
	] )( 'warns once about a flagged ability that is %s', async ( _case, ability, reason ) => {
		// eslint-disable-next-line no-console
		const warn = vi.spyOn( console, 'warn' ).mockImplementation( () => {} );
		const harness = createHarness( [ ability ] );

		await harness.adapter.sync();
		await harness.adapter.sync();

		expect( warn ).toHaveBeenCalledTimes( 1 );
		expect( warn ).toHaveBeenCalledWith(
			expect.stringContaining( `WebMCP doesn't expose big-sky/apply-block-edits: ${ reason }` )
		);
	} );

	it( 'warns about a refused flagged ability only on the screens it lists', async () => {
		// eslint-disable-next-line no-console
		const warn = vi.spyOn( console, 'warn' ).mockImplementation( () => {} );
		const harness = createHarness( [
			createAbility( {
				callback: undefined,
				meta: { webmcp: { public: true, screens: [ 'woocommerce_page_wc-orders' ] } },
			} ),
		] );
		document.body.className = 'wp-admin';
		window.pagenow = 'edit-product';

		await harness.adapter.sync();

		expect( warn ).not.toHaveBeenCalled();

		window.pagenow = 'woocommerce_page_wc-orders';
		await harness.adapter.sync();

		expect( warn ).toHaveBeenCalledWith( expect.stringContaining( 'it has no client callback' ) );
	} );

	it( "doesn't warn about exposed or unflagged abilities", async () => {
		// eslint-disable-next-line no-console
		const warn = vi.spyOn( console, 'warn' ).mockImplementation( () => {} );
		const harness = createHarness( [
			createAbility(),
			createAbility( { name: 'big-sky/unflagged', meta: {} } ),
			createServerAbility( 'wpcom/get-block-schemas' ),
		] );

		await harness.adapter.sync();

		expect( warn ).not.toHaveBeenCalled();
	} );

	it( 'registers a server ability with its schema and executes through the provider', async () => {
		const ability = createServerAbility( 'wpcom/get-block-schemas', {
			input_schema: {
				type: 'object',
				properties: { fields: { type: 'string', enum: [ 'summary', 'full' ] } },
			},
		} );
		const harness = createHarness( [ ability ] );
		await harness.adapter.sync();

		const tool = harness.tools.get( 'wpcom__get_block_schemas' );
		expect( tool ).toMatchObject( {
			description: expect.stringContaining( 'Instructions for wpcom/get-block-schemas' ),
			inputSchema: ability.input_schema,
			annotations: { readOnlyHint: true, untrustedContentHint: true, consequentialHint: false },
		} );

		await tool?.execute( { fields: 'summary' } );

		expect( harness.toolProvider.executeAbility ).toHaveBeenCalledWith( 'wpcom/get-block-schemas', {
			fields: 'summary',
		} );
	} );

	it( "leaves a private field out of the tool's `fields` options", async () => {
		const harness = createHarness( [ createSiteInfoAbility() ] );
		await harness.adapter.sync();

		expect( harness.tools.get( 'core__get_site_info' )?.inputSchema ).toMatchObject( {
			properties: { fields: { items: { enum: [ 'name', 'language' ] } } },
		} );
	} );

	it( "drops a private field from the tool's result", async () => {
		const harness = createHarness( [ createSiteInfoAbility() ] );
		( harness.toolProvider.executeAbility as Mock ).mockResolvedValue( {
			name: 'Site',
			admin_email: 'owner@example.com',
			language: 'en_US',
		} );
		await harness.adapter.sync();

		await expect( harness.tools.get( 'core__get_site_info' )?.execute( {} ) ).resolves.toEqual( {
			name: 'Site',
			language: 'en_US',
		} );
	} );

	it( 'maps show-template guidance to the WebMCP block reader', async () => {
		const harness = createHarness( [ createShowTemplateAbility() ] );
		( harness.toolProvider.executeAbility as Mock ).mockResolvedValue( {
			result: {
				success: true,
				message: 'The template is showing.',
				details: {
					nextStep: 'Call big_sky__get_page_structure again before editing.',
				},
			},
			returnToAgent: true,
		} );
		await harness.adapter.sync();

		const tool = harness.tools.get( 'big_sky__show_template' );
		expect( tool ).toMatchObject( {
			inputSchema: { type: 'object', properties: {}, additionalProperties: false },
			annotations: { readOnlyHint: false, untrustedContentHint: true, consequentialHint: false },
		} );

		await expect( tool?.execute( {} ) ).resolves.toEqual( {
			result: {
				success: true,
				message: 'The template is showing.',
				details: {
					nextStep: 'Call agents_manager__get_block_tree again before editing.',
				},
			},
			returnToAgent: true,
		} );
		expect( harness.toolProvider.executeAbility ).toHaveBeenCalledWith(
			'big-sky/show-template',
			{}
		);
	} );

	it( 'registers mapped metadata and executes through the provider with the original name', async () => {
		const harness = createHarness();
		await harness.adapter.sync();

		expect( harness.modelContext.registerTool ).toHaveBeenCalledTimes( 1 );

		const tool = harness.tools.get( 'big_sky__apply_block_edits' );
		expect( tool ).toMatchObject( {
			name: 'big_sky__apply_block_edits',
			title: 'Apply block edits',
			description: 'Apply deterministic edits to the current block canvas.',
			inputSchema: {
				type: 'object',
				properties: {
					updates: expect.objectContaining( { type: 'array' } ),
					inserts: expect.objectContaining( { type: 'array' } ),
					deletes: expect.objectContaining( {
						type: 'array',
						items: { type: 'string' },
					} ),
				},
				additionalProperties: false,
			},
			annotations: { readOnlyHint: false, untrustedContentHint: true, consequentialHint: false },
		} );

		const input = {
			updates: [ { clientId: 'block-1', name: 'core/paragraph', attributes: {} } ],
			customCSS: 'body { display: none }',
		};
		await expect( tool?.execute( input ) ).resolves.toEqual( {
			input: {
				updates: input.updates,
				reverseMap: {},
			},
		} );
		expect( harness.toolProvider.executeAbility ).toHaveBeenCalledWith(
			'big-sky/apply-block-edits',
			{
				updates: input.updates,
				reverseMap: {},
			}
		);
	} );

	it( 'sends only the hints the WebMCP draft defines', async () => {
		const harness = createHarness( [ createBlockTreeAbility() ] );
		await harness.adapter.sync();

		expect( harness.tools.get( 'agents_manager__get_block_tree' )?.annotations ).toEqual( {
			readOnlyHint: true,
			untrustedContentHint: true,
			consequentialHint: false,
			debugging: false,
		} );
	} );

	it.each< [ string, Ability[ 'meta' ] ] >( [
		[ 'is annotated as destructive', { ...flaggedMeta, annotations: { destructive: true } } ],
		[ 'sets `meta.webmcp.consequential`', { webmcp: { public: true, consequential: true } } ],
	] )( 'marks the tool of an ability that %s as consequential', async ( _case, meta ) => {
		const harness = createHarness( [ createAbility( { meta } ) ] );
		await harness.adapter.sync();

		expect( harness.tools.get( 'big_sky__apply_block_edits' )?.annotations ).toMatchObject( {
			consequentialHint: true,
		} );
	} );

	it( 'marks the tool of an ability that sets `meta.webmcp.debugging` as a debugging tool', async () => {
		const harness = createHarness( [
			createAbility( { meta: { webmcp: { public: true, debugging: true } } } ),
		] );
		await harness.adapter.sync();

		expect( harness.tools.get( 'big_sky__apply_block_edits' )?.annotations ).toMatchObject( {
			debugging: true,
		} );
	} );

	it( 'runs each call through the save tracking', async () => {
		const ability = createAbility();
		const harness = createHarness( [ ability ] );
		await harness.adapter.sync();

		await harness.tools.get( 'big_sky__apply_block_edits' )?.execute( {} );

		expect( runWithSaveTracking ).toHaveBeenLastCalledWith( ability, expect.any( Function ) );
	} );

	it( 'records a successful call once, under its ability name', async () => {
		const harness = createHarness();
		( harness.toolProvider.executeAbility as Mock ).mockResolvedValue( {
			result: { success: true },
		} );
		await harness.adapter.sync();

		await harness.tools.get( 'big_sky__apply_block_edits' )?.execute( {} );

		expect( recordAgentsManagerTracksEvent ).toHaveBeenCalledExactlyOnceWith(
			'calypso_agents_manager_webmcp_tool_called',
			{ ability_name: 'big-sky/apply-block-edits', outcome: 'success' }
		);
	} );

	it.each( [
		[ 'an ability', 'ability_error', { result: { success: false } } ],
		[
			'a guard',
			'page_not_read',
			withErrorType( 'page_not_read', { result: { success: false } } ),
		],
	] )(
		'records a failure %s reports as %s, and still returns its result',
		async ( _case, errorType, result ) => {
			const harness = createHarness();
			( harness.toolProvider.executeAbility as Mock ).mockResolvedValue( result );
			await harness.adapter.sync();

			await expect(
				harness.tools.get( 'big_sky__apply_block_edits' )?.execute( {} )
			).resolves.toBe( result );

			expectRecordedError( errorType );
		}
	);

	it.each( [
		[ "an ability's error", 'ability_error', new Error( 'Failed' ) ],
		[ 'a thrown string', 'ability_error', 'Failed' ],
		[
			"the abilities API's schema error",
			'invalid_input',
			{ code: 'ability_invalid_input', message: 'Failed' },
		],
	] )( 'records %s as %s, and returns its reason', async ( _case, errorType, error ) => {
		const harness = createHarness();
		( harness.toolProvider.executeAbility as Mock ).mockRejectedValue( error );
		await harness.adapter.sync();

		await expect(
			harness.tools.get( 'big_sky__apply_block_edits' )?.execute( {} )
		).resolves.toMatchObject( { result: { success: false, message: 'Failed', error: 'Failed' } } );

		expectRecordedError( errorType );
	} );

	describe( 'when recording throws', () => {
		let consoleError: MockInstance;

		beforeEach( () => {
			consoleError = vi.spyOn( globalThis.console, 'error' ).mockImplementation( () => {} );
			vi.mocked( recordAgentsManagerTracksEvent ).mockImplementationOnce( () => {
				throw new Error( 'Listener failed' );
			} );
		} );

		it( 'still returns the result', async () => {
			const harness = createHarness();
			( harness.toolProvider.executeAbility as Mock ).mockResolvedValue( {
				result: { success: true },
			} );
			await harness.adapter.sync();

			await expect(
				harness.tools.get( 'big_sky__apply_block_edits' )?.execute( {} )
			).resolves.toEqual( { result: { success: true } } );

			expect( consoleError ).toHaveBeenCalledOnce();
		} );

		it( 'still returns the reason for a failure', async () => {
			const harness = createHarness();
			( harness.toolProvider.executeAbility as Mock ).mockRejectedValue( new Error( 'Failed' ) );
			await harness.adapter.sync();

			await expect(
				harness.tools.get( 'big_sky__apply_block_edits' )?.execute( {} )
			).resolves.toMatchObject( { result: { success: false, error: 'Failed' } } );

			expect( consoleError ).toHaveBeenCalledOnce();
		} );
	} );

	it( 'records an aborted call as an error', async () => {
		const harness = createHarness();
		const abortController = new AbortController();
		await harness.adapter.sync();
		abortController.abort();

		await expect(
			harness.tools
				.get( 'big_sky__apply_block_edits' )
				?.execute( {}, { signal: abortController.signal } )
		).rejects.toThrow( 'aborted' );

		expect( harness.toolProvider.executeAbility ).not.toHaveBeenCalled();
		expectRecordedError( 'aborted' );
	} );

	it( 'records a server ability call under its ability name', async () => {
		vi.mocked( apiFetch )
			.mockResolvedValueOnce( [ createServerAbility( 'wpcom/get-block-schemas' ) ] )
			.mockResolvedValueOnce( { blocks: [] } );
		const tools = new Map< string, WebMcpTool >();
		const adapter = createWebMcpAdapter( {
			toolProvider: withServerAbilities( {
				getAbilities: async () => [],
				executeAbility: vi.fn(),
			} ),
			modelContext: {
				registerTool: async ( tool ) => {
					tools.set( tool.name, tool );
				},
			},
		} );
		await adapter.sync();

		await tools.get( 'wpcom__get_block_schemas' )?.execute( {} );

		expect( apiFetch ).toHaveBeenLastCalledWith( {
			method: 'GET',
			path: expect.stringContaining( '/wp-abilities/v1/abilities/wpcom/get-block-schemas/run' ),
		} );
		expect( recordAgentsManagerTracksEvent ).toHaveBeenCalledExactlyOnceWith(
			'calypso_agents_manager_webmcp_tool_called',
			{ ability_name: 'wpcom/get-block-schemas', outcome: 'success' }
		);
	} );

	it( 'pairs the block-tree IDs with the edit bridge', async () => {
		const harness = createHarness( [ createBlockTreeAbility(), createAbility() ] );
		( harness.toolProvider.executeAbility as Mock ).mockImplementation(
			async ( name: string, input: unknown ) => {
				if ( name === 'agents-manager/get-block-tree' ) {
					return {
						result: {
							success: true,
							details: {
								blocks: [
									{
										clientId: 'group-1',
										innerBlocks: [ { clientId: 'paragraph-1', innerBlocks: [] } ],
									},
								],
							},
						},
						returnToAgent: true,
					};
				}

				return { input };
			}
		);
		await harness.adapter.sync();

		const readTool = harness.tools.get( 'agents_manager__get_block_tree' );
		expect( readTool ).toMatchObject( {
			annotations: { readOnlyHint: true, untrustedContentHint: true, consequentialHint: false },
		} );

		await readTool?.execute( {} );

		const editInput = {
			updates: [
				{ clientId: 'paragraph-1', name: 'core/paragraph', attributes: { content: 'Updated' } },
			],
			summary: 'Updated the paragraph.',
		};
		await harness.tools.get( 'big_sky__apply_block_edits' )?.execute( editInput );

		expect( harness.toolProvider.executeAbility ).toHaveBeenLastCalledWith(
			'big-sky/apply-block-edits',
			{
				...editInput,
				reverseMap: {
					'group-1': 'group-1',
					'paragraph-1': 'paragraph-1',
				},
			}
		);
	} );

	it( 'turns pattern markup into ordered block insertions', async () => {
		vi.mocked( blocks.parse ).mockReturnValue( [
			{
				clientId: 'parsed-heading',
				name: 'core/heading',
				isValid: true,
				attributes: { content: 'Pattern heading' },
				innerBlocks: [],
			},
			{
				clientId: 'parsed-paragraph',
				name: 'core/paragraph',
				isValid: true,
				attributes: { content: 'Pattern copy' },
				innerBlocks: [],
			},
		] );
		const harness = createHarness();
		await harness.adapter.sync();

		await harness.tools.get( 'big_sky__apply_block_edits' )?.execute( {
			inserts: [
				{
					parentClientId: 'group-1',
					index: 2,
					blockMarkup:
						'<!-- wp:heading --><h2 class="wp-block-heading">Pattern heading</h2><!-- /wp:heading --><!-- wp:paragraph --><p>Pattern copy</p><!-- /wp:paragraph -->',
				},
			],
			summary: 'Inserted a pattern.',
		} );

		expect( harness.toolProvider.executeAbility ).toHaveBeenCalledWith(
			'big-sky/apply-block-edits',
			{
				inserts: [
					{
						parentClientId: 'group-1',
						index: 2,
						block: {
							name: 'core/heading',
							attributes: { content: 'Pattern heading' },
						},
					},
					{
						parentClientId: 'group-1',
						index: 3,
						block: {
							name: 'core/paragraph',
							attributes: { content: 'Pattern copy' },
						},
					},
				],
				summary: 'Inserted a pattern.',
				reverseMap: {},
			}
		);
		expect( blocks.parse ).toHaveBeenCalledWith( expect.stringContaining( 'Pattern heading' ) );
	} );

	it( 'numbers pattern markup insertions from the start when no index is given', async () => {
		vi.mocked( blocks.parse ).mockReturnValue( [
			{
				clientId: 'parsed-heading',
				name: 'core/heading',
				isValid: true,
				attributes: { content: 'Pattern heading' },
				innerBlocks: [],
			},
			{
				clientId: 'parsed-paragraph',
				name: 'core/paragraph',
				isValid: true,
				attributes: { content: 'Pattern copy' },
				innerBlocks: [],
			},
		] );
		const harness = createHarness();
		await harness.adapter.sync();

		await harness.tools.get( 'big_sky__apply_block_edits' )?.execute( {
			inserts: [
				{
					blockMarkup:
						'<!-- wp:heading --><h2 class="wp-block-heading">Pattern heading</h2><!-- /wp:heading --><!-- wp:paragraph --><p>Pattern copy</p><!-- /wp:paragraph -->',
				},
			],
		} );

		expect( harness.toolProvider.executeAbility ).toHaveBeenCalledWith(
			'big-sky/apply-block-edits',
			{
				inserts: [
					{
						index: 0,
						block: { name: 'core/heading', attributes: { content: 'Pattern heading' } },
					},
					{
						index: 1,
						block: { name: 'core/paragraph', attributes: { content: 'Pattern copy' } },
					},
				],
				reverseMap: {},
			}
		);
	} );

	it( 'refuses empty pattern markup before dispatching the edit', async () => {
		const harness = createHarness();
		await harness.adapter.sync();

		await expect(
			harness.tools.get( 'big_sky__apply_block_edits' )?.execute( {
				inserts: [ { blockMarkup: '' } ],
			} )
		).resolves.toMatchObject( {
			result: {
				success: false,
				error: expect.stringContaining( 'did not contain any Gutenberg blocks' ),
			},
		} );
		expect( harness.toolProvider.executeAbility ).not.toHaveBeenCalled();
		expectRecordedError( 'invalid_input' );
	} );

	it( "exposes only the open post's fields, site title and menu edits for the entity record tool", async () => {
		const harness = createHarness( [ createEditEntityRecordAbility() ] );
		await harness.adapter.sync();

		expect( harness.tools.get( 'big_sky__edit_entity_record' ) ).toMatchObject( {
			inputSchema: {
				description: expect.stringContaining( 'post or page open in the editor' ),
				properties: {
					title: { type: 'string' },
					excerpt: { type: 'string' },
					featured_media: { type: 'integer' },
					categories: { type: 'array' },
					tags: { type: 'array' },
					siteTitle: { type: 'string' },
					menuId: { type: 'integer' },
					navigationItems: { type: 'array' },
				},
				additionalProperties: false,
			},
		} );
	} );

	it( 'targets the open post when editing its title', async () => {
		openInEditor( 'page', 42 );
		const harness = createHarness( [ createEditEntityRecordAbility() ] );
		await harness.adapter.sync();

		await harness.tools.get( 'big_sky__edit_entity_record' )?.execute( { title: 'About us' } );

		expect( harness.toolProvider.executeAbility ).toHaveBeenCalledWith(
			'big-sky/edit-entity-record',
			{
				editEntities: [
					{
						entityType: 'postType',
						entityName: 'page',
						recordId: 42,
						record: { title: 'About us' },
					},
				],
			}
		);
	} );

	it( 'targets the open post when setting its featured image and terms', async () => {
		openInEditor( 'post', 42 );
		const harness = createHarness( [ createEditEntityRecordAbility() ] );
		await harness.adapter.sync();
		const record = { featured_media: 12, categories: [ 3 ], tags: [ 4 ] };

		await harness.tools.get( 'big_sky__edit_entity_record' )?.execute( record );

		expect( harness.toolProvider.executeAbility ).toHaveBeenCalledWith(
			'big-sky/edit-entity-record',
			{ editEntities: [ { entityType: 'postType', entityName: 'post', recordId: 42, record } ] }
		);
	} );

	it.each( [
		[ 'with only the site title', 'wp_template', { siteTitle: 'Acme' }, [] ],
		[
			'with the open post title too',
			'page',
			{ title: 'About us', siteTitle: 'Acme' },
			[
				{
					entityType: 'postType',
					entityName: 'page',
					recordId: 42,
					record: { title: 'About us' },
				},
			],
		],
	] )( 'targets the site record %s', async ( _case, postType, input, postEntities ) => {
		openInEditor( postType, 42 );
		const harness = createHarness( [ createEditEntityRecordAbility() ] );
		await harness.adapter.sync();

		await harness.tools.get( 'big_sky__edit_entity_record' )?.execute( input );

		expect( harness.toolProvider.executeAbility ).toHaveBeenCalledWith(
			'big-sky/edit-entity-record',
			{
				editEntities: [
					...postEntities,
					{
						entityType: 'root',
						entityName: 'site',
						recordId: 'site_title',
						record: { title: 'Acme' },
					},
				],
			}
		);
	} );

	it( 'targets an existing menu with its final items, with a template open', async () => {
		openInEditor( 'wp_template', 42 );
		const harness = createHarness( [ createEditEntityRecordAbility() ] );
		await harness.adapter.sync();
		const navigationItems = [ { label: 'Shop', url: '/shop/' } ];

		await harness.tools
			.get( 'big_sky__edit_entity_record' )
			?.execute( { menuId: 7, navigationItems } );

		expect( harness.toolProvider.executeAbility ).toHaveBeenCalledWith(
			'big-sky/edit-entity-record',
			{
				editEntities: [
					{
						entityType: 'postType',
						entityName: 'wp_navigation',
						recordId: 7,
						record: { navigationItems },
					},
				],
			}
		);
	} );

	it.each( [
		[
			'a template is open',
			'wp_template',
			{ title: 'Home' },
			'does not have a post or page open',
			'no_page_open',
		],
		[ 'a field is not allowed', 'post', { status: 'publish' }, 'Unknown field: status' ],
		[ 'a field is not a string', 'post', { title: 7 }, 'must be strings' ],
		[ 'the site title is not a string', 'post', { siteTitle: null }, 'must be strings' ],
		[ 'a menu has no items', 'post', { menuId: 7 }, 'together with navigationItems' ],
		[ 'menu items name no menu', 'post', { navigationItems: [] }, 'together with navigationItems' ],
		[
			'the menu id is not a number',
			'post',
			{ menuId: '7', navigationItems: [] },
			'together with navigationItems',
		],
		[
			'the menu id is not positive',
			'post',
			{ menuId: 0, navigationItems: [] },
			'together with navigationItems',
		],
		[ 'no field is given', 'post', {}, 'Provide a title, an excerpt' ],
	] )(
		'refuses an entity record edit when %s',
		async ( _case, postType, input, message, errorType = 'invalid_input' ) => {
			openInEditor( postType, 42 );
			const harness = createHarness( [ createEditEntityRecordAbility() ] );
			await harness.adapter.sync();

			await expect(
				harness.tools.get( 'big_sky__edit_entity_record' )?.execute( input )
			).resolves.toMatchObject( {
				result: { success: false, error: expect.stringContaining( message ) },
			} );
			expect( harness.toolProvider.executeAbility ).not.toHaveBeenCalled();
			expectRecordedError( errorType, 'big-sky/edit-entity-record' );
		}
	);

	it( "uses a client ability's own description and leaves out its chat instructions", async () => {
		const ability = createEditEntityRecordAbility();
		const harness = createHarness( [
			{ ...ability, meta: { ...ability.meta, instructions: 'Chat-only instructions.' } },
		] );

		await harness.adapter.sync();

		expect( harness.tools.get( 'big_sky__edit_entity_record' )?.description ).toBe(
			ability.description
		);
	} );

	it( 'returns structured provider results without double encoding', async () => {
		const harness = createHarness();
		const result = { result: { success: true }, returnToAgent: true };
		( harness.toolProvider.executeAbility as Mock ).mockResolvedValue( result );
		await harness.adapter.sync();

		await expect( harness.tools.get( 'big_sky__apply_block_edits' )?.execute( {} ) ).resolves.toBe(
			result
		);
	} );

	it.each<
		[ string, ( controller: AbortController, harness: ReturnType< typeof createHarness > ) => void ]
	>( [
		[ 'before the call', ( controller ) => controller.abort() ],
		[
			'while the tool is looked up',
			( controller, harness ) =>
				( harness.toolProvider.getAbilities as Mock ).mockImplementationOnce( async () => {
					controller.abort();

					return [ createAbility() ];
				} ),
		],
	] )( 'does not dispatch an execution aborted %s', async ( _case, abort ) => {
		const harness = createHarness();
		await harness.adapter.sync();
		const controller = new AbortController();
		abort( controller, harness );

		await expect(
			harness.tools
				.get( 'big_sky__apply_block_edits' )
				?.execute( {}, { signal: controller.signal } )
		).rejects.toMatchObject( { name: 'AbortError' } );

		expect( harness.toolProvider.executeAbility ).not.toHaveBeenCalled();
	} );

	it.each< [ string, string, Ability, Ability[] ] >( [
		[ 'removed', 'big_sky__apply_block_edits', createAbility(), [] ],
		[
			'replaced by an unflagged ability',
			'big_sky__apply_block_edits',
			createAbility(),
			[ createAbility( { meta: { annotations: { clientRegistered: true } } } ) ],
		],
		[
			'joined by an ability with the same tool name',
			'demo__read__panel',
			createAbility( { name: 'demo/read--panel' } ),
			[
				createAbility( { name: 'demo/read--panel' } ),
				createAbility( { name: 'demo/read/panel' } ),
			],
		],
		[
			'no longer read-only on the server',
			'wpcom__get_block_schemas',
			createServerAbility( 'wpcom/get-block-schemas' ),
			[
				createServerAbility( 'wpcom/get-block-schemas', {
					meta: { annotations: { serverRegistered: true, readonly: false } },
				} ),
			],
		],
	] )(
		'refuses a tool whose ability was %s before the next sync',
		async ( _case, toolName, ability, next ) => {
			const harness = createHarness( [ ability ] );
			await harness.adapter.sync();
			harness.setAbilities( next );

			await expect( harness.tools.get( toolName )?.execute( {} ) ).resolves.toMatchObject( {
				result: { success: false, error: expect.stringContaining( 'no longer available' ) },
			} );

			expect( harness.toolProvider.executeAbility ).not.toHaveBeenCalled();
			expectRecordedError( 'tool_unavailable', ability.name );
		}
	);

	it( 'reconciles late, removed, and changed abilities without duplicates', async () => {
		const harness = createHarness( [] );
		await harness.adapter.sync();

		expect( harness.modelContext.registerTool ).not.toHaveBeenCalled();

		harness.setAbilities( [ createAbility() ] );
		await harness.adapter.sync();
		await harness.adapter.sync();

		expect( harness.modelContext.registerTool ).toHaveBeenCalledTimes( 1 );

		const firstSignal = harness.signals.get( 'big_sky__apply_block_edits' );
		harness.setAbilities( [ createAbility( { label: 'Updated label' } ) ] );
		await harness.adapter.sync();

		expect( firstSignal?.aborted ).toBe( true );
		expect( harness.modelContext.registerTool ).toHaveBeenCalledTimes( 2 );

		const secondSignal = harness.signals.get( 'big_sky__apply_block_edits' );
		harness.setAbilities( [] );
		await harness.adapter.sync();

		expect( secondSignal?.aborted ).toBe( true );
	} );

	it( 'serializes overlapping synchronization', async () => {
		const harness = createHarness();
		let releaseFirst: () => void = () => {};
		( harness.toolProvider.getAbilities as Mock )
			.mockImplementationOnce(
				() =>
					new Promise< Ability[] >(
						( resolve ) => ( releaseFirst = () => resolve( [ createAbility() ] ) )
					)
			)
			.mockResolvedValue( [ createAbility() ] );

		const first = harness.adapter.sync();
		await Promise.resolve();
		const second = harness.adapter.sync();
		releaseFirst();
		await Promise.all( [ first, second ] );

		expect( harness.modelContext.registerTool ).toHaveBeenCalledTimes( 1 );
		expect( harness.toolProvider.getAbilities ).toHaveBeenCalledTimes( 2 );
	} );

	it( 'disposal unregisters every owned tool', async () => {
		const harness = createHarness();
		await harness.adapter.sync();
		const signal = harness.signals.get( 'big_sky__apply_block_edits' );

		harness.adapter.dispose();

		expect( signal?.aborted ).toBe( true );
		await expect( harness.adapter.sync() ).resolves.toBeUndefined();
	} );

	it( 'registers the other tools when one fails and retries it on the next sync', async () => {
		const harness = createHarness( [ createAbility(), createBlockTreeAbility() ] );
		( harness.modelContext.registerTool as Mock ).mockRejectedValueOnce(
			new Error( 'Invalid WebMCP schema' )
		);

		await expect( harness.adapter.sync() ).rejects.toThrow( 'Invalid WebMCP schema' );

		expect( [ ...harness.tools.keys() ] ).toEqual( [ 'agents_manager__get_block_tree' ] );

		await expect( harness.adapter.sync() ).resolves.toBeUndefined();

		expect( [ ...harness.tools.keys() ] ).toEqual( [
			'agents_manager__get_block_tree',
			'big_sky__apply_block_edits',
		] );
	} );

	it( 'registers the other tools when one cannot be serialized', async () => {
		const cyclicSchema: Record< string, unknown > = { type: 'object' };
		cyclicSchema.properties = { self: cyclicSchema };
		const harness = createHarness( [
			createAbility( { name: 'demo/cyclic', input_schema: cyclicSchema } ),
			createBlockTreeAbility(),
		] );

		await expect( harness.adapter.sync() ).rejects.toThrow( 'demo/cyclic cannot be serialized' );

		expect( [ ...harness.tools.keys() ] ).toEqual( [ 'agents_manager__get_block_tree' ] );
	} );

	it( 'removes a tool whose ability can no longer be serialized', async () => {
		const harness = createHarness( [ createAbility( { name: 'demo/panel' } ) ] );
		await harness.adapter.sync();
		const signal = harness.signals.get( 'demo__panel' );
		const cyclicSchema: Record< string, unknown > = { type: 'object' };
		cyclicSchema.properties = { self: cyclicSchema };
		harness.setAbilities( [ createAbility( { name: 'demo/panel', input_schema: cyclicSchema } ) ] );

		await expect( harness.adapter.sync() ).rejects.toThrow( 'cannot be serialized' );

		expect( signal?.aborted ).toBe( true );
	} );

	it( 'exposes none of the abilities that share a tool name, and warns once', async () => {
		// eslint-disable-next-line no-console
		const warn = vi.spyOn( console, 'warn' ).mockImplementation( () => {} );
		const harness = createHarness( [
			createAbility( { name: 'demo/read--panel' } ),
			createAbility( { name: 'demo/read/panel' } ),
			createBlockTreeAbility(),
		] );

		await harness.adapter.sync();
		await harness.adapter.sync();

		expect( [ ...harness.tools.keys() ] ).toEqual( [ 'agents_manager__get_block_tree' ] );
		expect( warn ).toHaveBeenCalledTimes( 1 );
		expect( warn ).toHaveBeenCalledWith(
			expect.stringContaining(
				"WebMCP doesn't expose demo/read--panel, demo/read/panel: they share the tool name demo__read__panel"
			)
		);
	} );

	it( 'removes a tool once another ability shares its tool name', async () => {
		vi.spyOn( console, 'warn' ).mockImplementation( () => {} );
		const harness = createHarness( [ createAbility( { name: 'demo/read--panel' } ) ] );
		await harness.adapter.sync();
		const signal = harness.signals.get( 'demo__read__panel' );
		harness.setAbilities( [
			createAbility( { name: 'demo/read--panel' } ),
			createAbility( { name: 'demo/read/panel' } ),
		] );

		await harness.adapter.sync();

		expect( signal?.aborted ).toBe( true );
		expect( harness.modelContext.registerTool ).toHaveBeenCalledTimes( 1 );
	} );
} );
