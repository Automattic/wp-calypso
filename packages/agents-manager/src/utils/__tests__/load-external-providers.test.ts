import { type Mock, vi } from 'vitest';
import { amToolProvider } from '../../abilities';
import { applyBlockEditsAbility } from '../../abilities/apply-block-edits';
import { applyUpdateThemeAbility } from '../../abilities/apply-update-theme';
import { captureCanvasAbility } from '../../abilities/capture-canvas';
import { editEntityRecordAbility } from '../../abilities/edit-entity-record';
import { editorNavigateAbility } from '../../abilities/editor-navigate';
import { getBlockTreeAbility } from '../../abilities/get-block-tree';
import { getEditorStateAbility } from '../../abilities/get-editor-state';
import { getGlobalStylesAbility } from '../../abilities/get-global-styles';
import { openHelpCenterAbility } from '../../abilities/open-help-center';
import { openPageAbility } from '../../abilities/open-page';
import { restoreCheckpointAbility } from '../../abilities/restore-checkpoint';
import { saveChangesAbility } from '../../abilities/save-changes';
import { setSiteLogoAbility } from '../../abilities/set-site-logo';
import { showComponentAbility } from '../../abilities/show-component';
import { showTemplateAbility } from '../../abilities/show-template';
import { streamPageDesignAbility } from '../../abilities/stream-page-design';
import { setStreamHandler } from '../../abilities/stream-page-design/stream';
import { wpAdminNavigateAbility } from '../../abilities/wp-admin-navigate';
import { DEFAULT_ACCEPTED_UPLOAD_TYPES } from '../../constants';
import * as canvasBinding from '../canvas-binding';
import { getAvailableCheckpoints } from '../checkpoints';
import * as checkpointsModule from '../checkpoints';
import { getEditorPostContext } from '../editor-post-context';
import { waitForEditedGlobalStyles } from '../global-styles';
import {
	loadExternalProviders,
	mergeCapabilitiesInto,
	mergeUseSuggestionsHooks,
} from '../load-external-providers';
import { getLoadedProviderIds, setLoadedProviderIds } from '../loaded-provider-ids';
import { getPageContentMarkup } from '../page-content-markup';
import { getPageStructure } from '../page-structure';
import type {
	ProviderCapabilities,
	UseCheckpointReturn,
	UseSuggestionsHook,
} from '../load-external-providers';
import type { UIMessage } from '@automattic/agenttic-client';
import type { Ability } from '@wordpress/abilities';

const acceptedUploadTypes = DEFAULT_ACCEPTED_UPLOAD_TYPES;

vi.mock( '@automattic/agenttic-client', () => ( { getAgentManager: vi.fn() } ) );
vi.mock( '../canvas-binding', async () => ( {
	...( await vi.importActual< typeof import( '../canvas-binding' ) >( '../canvas-binding' ) ),
	bindToOpenCanvas: vi.fn(),
	getBlockingMove: vi.fn( () => null ),
} ) );
vi.mock( '../editor-post-context', () => ( { getEditorPostContext: vi.fn( () => ( {} ) ) } ) );
vi.mock( '../global-styles', async () => ( {
	...( await vi.importActual< typeof import( '../global-styles' ) >( '../global-styles' ) ),
	waitForEditedGlobalStyles: vi.fn( async () => undefined ),
} ) );
vi.mock( '../page-content-markup', () => ( { getPageContentMarkup: vi.fn( () => '' ) } ) );
vi.mock( '../page-structure', () => ( { getPageStructure: vi.fn( () => null ) } ) );
vi.mock( '../checkpoints', () => ( {
	RESTORE_CHECKPOINT_TOOL_ID: 'big_sky__restore_checkpoint',
	checkpointKeys: { COLOR: 'color', FONT: 'font', BUTTON: 'button' },
	canSwapCheckpoint: vi.fn(),
	clearCheckpoint: vi.fn(),
	getAvailableCheckpoints: vi.fn( () => [] ),
	getCheckpoints: vi.fn( () => [] ),
	hasCheckpoint: vi.fn(),
	restoreCheckpoint: vi.fn(),
	setCheckpoint: vi.fn(),
	swapCheckpoint: vi.fn(),
} ) );
// The temporary WooCommerce abilities would join every ability list below.
vi.mock( '../../abilities/woocommerce', () => ( {
	wooFallbackToolProvider: { getAbilities: () => Promise.resolve( [] ), executeAbility: vi.fn() },
} ) );
vi.mock( '../../hooks/use-block-suggestions', () => ( {
	useBlockSuggestions: () => ( {
		suggestions: [
			{ id: 'translate', label: 'Translate content', prompt: 'Translate this to:' },
			{ id: 'remove-image-background', label: 'Remove background', prompt: 'Remove it' },
		],
		replaceEmptyViewSuggestions: true,
	} ),
} ) );

// The abilities facade only loads the editor abilities on editor pages —
// open the gate and resolve the load, so the merged provider and the sync
// checkpoint context see AM's abilities.
beforeAll( async () => {
	document.body.classList.add( 'site-editor-php' );
	await amToolProvider.getAbilities();
} );

function setAgentsManagerData( data: Record< string, unknown > ) {
	( globalThis as typeof globalThis & { agentsManagerData?: unknown } ).agentsManagerData = data;
	( window as typeof window & { agentsManagerData?: unknown } ).agentsManagerData = data;
}

function createAbility( name: string ): Ability {
	return {
		name,
		label: name,
		description: `${ name } description`,
		category: 'test',
	};
}

/**
 * An ability list compared without pinning callback identity.
 *
 * The canvas guard wraps the callback of every ability it polices, which is
 * orthogonal to what these tests are about — merging, dedupe, ordering and
 * resilience. Everything else still compares deeply.
 * @param abilities The abilities to normalize.
 * @returns The abilities without their callbacks.
 */
function abilityShapes( abilities: Ability[] = [] ) {
	return abilities.map( ( { callback, ...rest } ) => rest );
}

function createCheckpointReturn(
	overrides: Partial< UseCheckpointReturn > = {}
): UseCheckpointReturn {
	return {
		getLastEditorState: vi.fn( () => null ),
		setCheckpoint: vi.fn(),
		addCheckpointKeys: vi.fn(),
		restoreCheckpoint: vi.fn( () => Promise.resolve() ),
		addNewPageToCheckpoint: vi.fn(),
		addPageRenameToCheckpoint: vi.fn(),
		addPageRemovalToCheckpoint: vi.fn(),
		getLatestUserMessageId: vi.fn( () => undefined ),
		clearCheckpoint: vi.fn(),
		hasCheckpoint: vi.fn( () => false ),
		...overrides,
	};
}

describe( 'mergeCapabilitiesInto', () => {
	it.each( [ undefined, null, 'oops', 42 ] )(
		'is a no-op for non-object capabilities: %o',
		( capabilities ) => {
			const merged: ProviderCapabilities = {};
			mergeCapabilitiesInto( merged, capabilities );
			expect( merged ).toEqual( {} );
		}
	);

	it.each( [ 'supportsSplitScreen', 'supportsRegenerateAction' ] as const )(
		'sets %s when the provider declares it',
		( flag ) => {
			const merged: ProviderCapabilities = {};
			mergeCapabilitiesInto( merged, { [ flag ]: true } );
			expect( merged[ flag ] ).toBe( true );
		}
	);

	it( 'leaves supportsSplitScreen unset when the provider declares false', () => {
		const merged: ProviderCapabilities = {};
		mergeCapabilitiesInto( merged, { supportsSplitScreen: false } );
		expect( merged.supportsSplitScreen ).toBeUndefined();
	} );

	it( 'rejects truthy non-boolean values (untyped runtime modules)', () => {
		const merged: ProviderCapabilities = {};
		// A misconfigured external module exporting a stringified flag must not
		// silently opt in via JavaScript truthiness.
		mergeCapabilitiesInto( merged, { supportsSplitScreen: 'false' } );
		mergeCapabilitiesInto( merged, { supportsSplitScreen: 'true' } );
		mergeCapabilitiesInto( merged, { supportsRegenerateAction: 'true' } );
		mergeCapabilitiesInto( merged, { supportsSplitScreen: 1 } );
		expect( merged.supportsSplitScreen ).toBeUndefined();
		expect( merged.supportsRegenerateAction ).toBeUndefined();
	} );

	it( 'OR-merges across providers — any true wins', () => {
		const merged: ProviderCapabilities = {};
		mergeCapabilitiesInto( merged, { supportsSplitScreen: false } );
		mergeCapabilitiesInto( merged, {} );
		mergeCapabilitiesInto( merged, { supportsSplitScreen: true } );
		mergeCapabilitiesInto( merged, { supportsSplitScreen: false } );
		expect( merged.supportsSplitScreen ).toBe( true );
	} );

	it( 'reads capabilities via property access (Proxy-safe)', () => {
		// Mirrors the lazy proxy shape used by jetpack-ai-sidebar.provider.mjs.
		// Object.entries() on this Proxy returns [], so the function must
		// probe each known key by direct access to hit the get trap.
		const lazyCapabilities = new Proxy(
			{},
			{
				get: ( _target, prop ) =>
					prop === 'supportsSplitScreen' || prop === 'supportsRegenerateAction' ? true : undefined,
			}
		);
		const merged: ProviderCapabilities = {};
		mergeCapabilitiesInto( merged, lazyCapabilities );
		expect( merged.supportsSplitScreen ).toBe( true );
		expect( merged.supportsRegenerateAction ).toBe( true );
	} );
} );

describe( 'acceptedUploadTypes', () => {
	afterEach( () => {
		delete ( globalThis as typeof globalThis & { agentsManagerData?: unknown } ).agentsManagerData;
		delete ( window as typeof window & { agentsManagerData?: unknown } ).agentsManagerData;
		setLoadedProviderIds( undefined );
	} );

	it( 'tells the agent which files the user can attach', async () => {
		setAgentsManagerData( {
			agentProviders: [ { contextProvider: { getClientContext: () => ( { url: 'https://x' } ) } } ],
		} );

		const providers = await loadExternalProviders();

		expect( providers.contextProvider?.getClientContext() ).toEqual( {
			url: 'https://x',
			acceptedUploadTypes: DEFAULT_ACCEPTED_UPLOAD_TYPES,
		} );
	} );
} );

describe( 'loadExternalProviders', () => {
	afterEach( () => {
		delete ( globalThis as typeof globalThis & { agentsManagerData?: unknown } ).agentsManagerData;
		delete ( window as typeof window & { agentsManagerData?: unknown } ).agentsManagerData;
		setLoadedProviderIds( undefined );
		vi.clearAllMocks();
		vi.mocked( checkpointsModule, true ).hasCheckpoint.mockReset();
		vi.mocked( checkpointsModule, true ).canSwapCheckpoint.mockReset();
	} );

	it( 'does not merge external editor providers into Reader Chat', async () => {
		const agentsManagerData = {
			agentId: 'reader-chat',
			agentProviders: [ 'https://widgets.wp.com/agents-manager/jetpack-ai-sidebar.provider.mjs' ],
		};
		setAgentsManagerData( agentsManagerData );

		const providers = await loadExternalProviders();

		expect( providers.toolProvider ).toBeUndefined();
		expect( providers.contextProvider ).toBeUndefined();
		expect( providers.useSuggestions ).toEqual( expect.any( Function ) );
		expect( providers.markdownExtensions ).toEqual( { gfm: { enabled: true } } );
	} );

	// With nothing configured, even `amToolProvider` stays absent — picker
	// surfaces always register at least one external provider.
	it.each( [
		[ 'undefined', undefined ],
		[ 'not an array', 'not-an-array' ],
		[ 'an empty array', [] ],
	] )( 'resolves to no providers when agentProviders is %s', async ( _case, agentProviders ) => {
		setAgentsManagerData( { agentProviders } );

		await expect( loadExternalProviders() ).resolves.toEqual( {
			markdownExtensions: { gfm: { enabled: true } },
		} );
		expect( getLoadedProviderIds() ).toEqual( [] );
	} );

	it( 'delegates marketplace recommendations to the original provider', async () => {
		window.history.replaceState( {}, '', '/plugins' );
		const executeAbility = vi.fn().mockResolvedValue( { rendered: true, count: 1 } );
		setAgentsManagerData( {
			agentProviders: [
				{
					toolProvider: {
						getAbilities: async () => [ { name: 'wpcom/render-plugin-recommendations' } ],
						executeAbility,
					},
				},
			],
		} );
		const providers = await loadExternalProviders();
		const args = { picks: [ { slug: 'woocommerce', why: 'Sell products.' } ] };
		await expect(
			providers.toolProvider!.executeAbility( 'wpcom/render-plugin-recommendations', args )
		).resolves.toEqual( { rendered: true, count: 1 } );
		expect( executeAbility ).toHaveBeenCalledWith( 'wpcom/render-plugin-recommendations', args );
	} );

	it( 'publishes the loaded provider ids for the Tracks wrappers', async () => {
		setAgentsManagerData( {
			agentProviders: [ { providerId: 'jetpack-ai' }, { providerId: 'woocommerce-ai' } ],
		} );

		await loadExternalProviders();

		expect( getLoadedProviderIds() ).toEqual( [ 'jetpack-ai', 'woocommerce-ai' ] );
	} );

	it( 'publishes an empty provider list for Reader Chat', async () => {
		setAgentsManagerData( {
			agentId: 'reader-chat',
			agentProviders: [ { providerId: 'jetpack-ai' } ],
		} );

		await loadExternalProviders();

		expect( getLoadedProviderIds() ).toEqual( [] );
	} );

	it( 'merges abilities from multiple tool providers and dispatches execution to the owner', async () => {
		const firstProvider = {
			getAbilities: vi.fn( () => Promise.resolve( [ createAbility( 'host/navigate' ) ] ) ),
			executeAbility: vi.fn( () => Promise.resolve( { handledBy: 'host' } ) ),
		};
		const secondProvider = {
			getAbilities: vi.fn( () =>
				Promise.resolve( [ createAbility( 'woocommerce/get-products' ) ] )
			),
			executeAbility: vi.fn( () => Promise.resolve( { handledBy: 'woo' } ) ),
		};
		setAgentsManagerData( {
			agentProviders: [ { toolProvider: firstProvider }, { toolProvider: secondProvider } ],
		} );

		const providers = await loadExternalProviders();

		expect( abilityShapes( await providers.toolProvider?.getAbilities() ) ).toEqual(
			abilityShapes( [
				wpAdminNavigateAbility,
				applyBlockEditsAbility,
				applyUpdateThemeAbility,
				captureCanvasAbility,
				editEntityRecordAbility,
				editorNavigateAbility,
				openHelpCenterAbility,
				openPageAbility,
				restoreCheckpointAbility,
				saveChangesAbility,
				setSiteLogoAbility,
				showComponentAbility,
				streamPageDesignAbility,
				getBlockTreeAbility,
				getEditorStateAbility,
				getGlobalStylesAbility,
				showTemplateAbility,
				createAbility( 'host/navigate' ),
				createAbility( 'woocommerce/get-products' ),
			] )
		);
		await expect(
			providers.toolProvider?.executeAbility( 'woocommerce__get_products', { limit: 5 } )
		).resolves.toEqual( { handledBy: 'woo' } );
		expect( firstProvider.executeAbility ).not.toHaveBeenCalled();
		expect( secondProvider.executeAbility ).toHaveBeenCalledWith( 'woocommerce__get_products', {
			limit: 5,
		} );
	} );

	it( 'keeps the earlier tool provider on duplicate ability names', async () => {
		const firstProvider = {
			getAbilities: vi.fn( () => Promise.resolve( [ createAbility( 'shared/action' ) ] ) ),
			executeAbility: vi.fn( () => Promise.resolve( { handledBy: 'first' } ) ),
		};
		const secondProvider = {
			getAbilities: vi.fn( () => Promise.resolve( [ createAbility( 'shared/action' ) ] ) ),
			executeAbility: vi.fn( () => Promise.resolve( { handledBy: 'second' } ) ),
		};
		setAgentsManagerData( {
			agentProviders: [ { toolProvider: firstProvider }, { toolProvider: secondProvider } ],
		} );

		const providers = await loadExternalProviders();

		expect( abilityShapes( await providers.toolProvider?.getAbilities() ) ).toEqual(
			abilityShapes( [
				wpAdminNavigateAbility,
				applyBlockEditsAbility,
				applyUpdateThemeAbility,
				captureCanvasAbility,
				editEntityRecordAbility,
				editorNavigateAbility,
				openHelpCenterAbility,
				openPageAbility,
				restoreCheckpointAbility,
				saveChangesAbility,
				setSiteLogoAbility,
				showComponentAbility,
				streamPageDesignAbility,
				getBlockTreeAbility,
				getEditorStateAbility,
				getGlobalStylesAbility,
				showTemplateAbility,
				createAbility( 'shared/action' ),
			] )
		);
		await expect( providers.toolProvider?.executeAbility( 'shared/action', {} ) ).resolves.toEqual(
			{
				handledBy: 'first',
			}
		);
		expect( firstProvider.executeAbility ).toHaveBeenCalled();
		expect( secondProvider.executeAbility ).not.toHaveBeenCalled();
	} );

	it( 'runs AM abilities ahead of a provider ability with the same name', async () => {
		const bigSkyProvider = {
			getAbilities: vi.fn( () => Promise.resolve( [ createAbility( 'big-sky/show-component' ) ] ) ),
			executeAbility: vi.fn( () => Promise.resolve( { handledBy: 'big-sky' } ) ),
		};
		setAgentsManagerData( { agentProviders: [ { toolProvider: bigSkyProvider } ] } );

		const providers = await loadExternalProviders();
		const result = ( await providers.toolProvider?.executeAbility( 'big_sky__show_component', {
			type: 'color-picker',
			props: { variations: [] },
		} ) ) as { result?: { success?: boolean } };

		expect( result?.result?.success ).toBe( true );
		expect( bigSkyProvider.executeAbility ).not.toHaveBeenCalled();
	} );

	it( 'keeps the remaining abilities when a provider fails to list its own', async () => {
		const consoleWarn = vi.spyOn( console, 'warn' ).mockImplementation( () => {} );
		const failingProvider = {
			getAbilities: vi.fn( () => Promise.reject( new Error( 'Provider is not ready.' ) ) ),
			executeAbility: vi.fn(),
		};
		const workingProvider = {
			getAbilities: vi.fn( () => Promise.resolve( [ createAbility( 'host/navigate' ) ] ) ),
			executeAbility: vi.fn( () => Promise.resolve( { handledBy: 'host' } ) ),
		};
		setAgentsManagerData( {
			agentProviders: [ { toolProvider: failingProvider }, { toolProvider: workingProvider } ],
		} );

		const providers = await loadExternalProviders();

		expect( abilityShapes( await providers.toolProvider?.getAbilities() ) ).toEqual(
			abilityShapes( [
				wpAdminNavigateAbility,
				applyBlockEditsAbility,
				applyUpdateThemeAbility,
				captureCanvasAbility,
				editEntityRecordAbility,
				editorNavigateAbility,
				openHelpCenterAbility,
				openPageAbility,
				restoreCheckpointAbility,
				saveChangesAbility,
				setSiteLogoAbility,
				showComponentAbility,
				streamPageDesignAbility,
				getBlockTreeAbility,
				getEditorStateAbility,
				getGlobalStylesAbility,
				showTemplateAbility,
				createAbility( 'host/navigate' ),
			] )
		);
		expect( consoleWarn ).toHaveBeenCalledWith(
			'[AgentsManager] Failed to load abilities from provider:',
			expect.any( Error )
		);
		consoleWarn.mockRestore();
	} );

	it( 'rejects execution when no provider handles the ability', async () => {
		const provider = {
			getAbilities: vi.fn( () => Promise.resolve( [ createAbility( 'host/navigate' ) ] ) ),
			executeAbility: vi.fn(),
		};
		setAgentsManagerData( { agentProviders: [ { toolProvider: provider } ] } );

		const providers = await loadExternalProviders();

		await expect(
			providers.toolProvider?.executeAbility( 'unknown__ability', {} )
		).rejects.toThrow( 'No provider handled ability: unknown__ability' );
		expect( provider.executeAbility ).not.toHaveBeenCalled();
	} );

	it( 'returns valid IDs for loaded providers and ignores missing, empty, and duplicate IDs', async () => {
		setAgentsManagerData( {
			agentProviders: [
				{ providerId: 'jetpack-ai-sidebar', getEmptyViewSuggestions: () => [] },
				{ providerId: '', getEmptyViewSuggestions: () => [] },
				{ providerId: 'woocommerce-ai', getEmptyViewSuggestions: () => [] },
				{ getEmptyViewSuggestions: () => [] },
				{ providerId: 'jetpack-ai-sidebar', getEmptyViewSuggestions: () => [] },
				{ providerId: 123, getEmptyViewSuggestions: () => [] },
			],
		} );

		const providers = await loadExternalProviders();

		expect( providers.providerIds ).toEqual( [ 'jetpack-ai-sidebar', 'woocommerce-ai' ] );
	} );

	it( 'merges context from multiple context providers', async () => {
		setAgentsManagerData( {
			agentProviders: [
				{
					contextProvider: {
						getClientContext: () => ( {
							url: 'https://example.com/wp-admin/site-editor.php',
							pathname: '/wp-admin/site-editor.php',
							search: '',
							environment: 'wp-admin',
							currentScreen: { url: 'https://example.com/wp-admin/site-editor.php' },
							contextEntries: [
								{ id: 'site-structure', type: 'site-structure', data: { pages: 3 } },
							],
							constructorArguments: { client: 'site-editor' },
						} ),
					},
				},
				{
					contextProvider: {
						getClientContext: () => ( {
							url: 'https://example.com/wp-admin/admin.php?page=wc-admin',
							pathname: '/wp-admin/admin.php?page=wc-admin',
							search: '?page=wc-admin',
							environment: 'woocommerce-ai',
							page: { type: 'dashboard' },
							store: { currency: 'USD' },
							contextEntries: [
								{ id: 'woocommerce-ai', type: 'woocommerce-ai', data: { enabled: true } },
							],
							constructorArguments: { model: 'gpt-5.2', client: 'woocommerce-ai' },
						} ),
					},
				},
			],
		} );

		const providers = await loadExternalProviders();

		expect( providers.contextProvider?.getClientContext() ).toEqual( {
			acceptedUploadTypes,
			url: 'https://example.com/wp-admin/site-editor.php',
			pathname: '/wp-admin/site-editor.php',
			search: '',
			environment: 'wp-admin',
			currentScreen: { url: 'https://example.com/wp-admin/site-editor.php' },
			page: { type: 'dashboard' },
			store: { currency: 'USD' },
			contextEntries: [
				{ id: 'site-structure', type: 'site-structure', data: { pages: 3 } },
				{ id: 'woocommerce-ai', type: 'woocommerce-ai', data: { enabled: true } },
			],
			constructorArguments: {
				client: 'site-editor',
				model: 'gpt-5.2',
			},
		} );
	} );

	it( 'skips failed context providers when merging context from multiple providers', async () => {
		const consoleWarn = vi.spyOn( console, 'warn' ).mockImplementation( () => {} );
		setAgentsManagerData( {
			agentProviders: [
				{
					contextProvider: {
						getClientContext: () => ( {
							url: 'https://example.com/wp-admin/site-editor.php',
							pathname: '/wp-admin/site-editor.php',
							search: '',
							environment: 'wp-admin',
							currentScreen: { url: 'https://example.com/wp-admin/site-editor.php' },
						} ),
					},
				},
				{
					contextProvider: {
						getClientContext: () => {
							throw new Error( 'Provider is not ready on this surface.' );
						},
					},
				},
				{
					contextProvider: {
						getClientContext: () => ( {
							url: 'https://example.com/wp-admin/admin.php?page=wc-admin',
							pathname: '/wp-admin/admin.php?page=wc-admin',
							search: '?page=wc-admin',
							environment: 'woocommerce-ai',
							store: { currency: 'USD' },
						} ),
					},
				},
			],
		} );

		const providers = await loadExternalProviders();

		expect( providers.contextProvider?.getClientContext() ).toEqual( {
			acceptedUploadTypes,
			url: 'https://example.com/wp-admin/site-editor.php',
			pathname: '/wp-admin/site-editor.php',
			search: '',
			environment: 'wp-admin',
			currentScreen: { url: 'https://example.com/wp-admin/site-editor.php' },
			store: { currency: 'USD' },
		} );
		expect( consoleWarn ).toHaveBeenCalledWith(
			'[AgentsManager] Failed to load context from provider:',
			expect.any( Error )
		);
		consoleWarn.mockRestore();
	} );

	it( 'returns a minimal browser context when every merged context provider fails', async () => {
		const consoleWarn = vi.spyOn( console, 'warn' ).mockImplementation( () => {} );
		setAgentsManagerData( {
			agentProviders: [
				{
					contextProvider: {
						getClientContext: () => {
							throw new Error( 'First provider failed.' );
						},
					},
				},
				{
					contextProvider: {
						getClientContext: () => {
							throw new Error( 'Second provider failed.' );
						},
					},
				},
			],
		} );

		const providers = await loadExternalProviders();

		expect( providers.contextProvider?.getClientContext() ).toEqual( {
			acceptedUploadTypes,
			url: window.location.href,
			pathname: window.location.pathname,
			search: window.location.search,
			environment: 'wp-admin',
		} );
		expect( consoleWarn ).toHaveBeenCalledTimes( 2 );
		consoleWarn.mockRestore();
	} );

	it( 'enables GFM when a provider has no markdown extensions', async () => {
		setAgentsManagerData( { agentProviders: [ {} ] } );

		const providers = await loadExternalProviders();

		expect( providers.markdownExtensions ).toEqual( { gfm: { enabled: true } } );
	} );

	it( 'preserves provider extensions alongside default GFM', async () => {
		setAgentsManagerData( {
			agentProviders: [ { markdownExtensions: { charts: { enabled: true } } } ],
		} );

		const providers = await loadExternalProviders();

		expect( providers.markdownExtensions ).toEqual( {
			gfm: { enabled: true },
			charts: { enabled: true },
		} );
	} );

	it( 'respects a provider disabling GFM', async () => {
		setAgentsManagerData( {
			agentProviders: [ { markdownExtensions: { gfm: { enabled: false } } } ],
		} );

		const providers = await loadExternalProviders();

		expect( providers.markdownExtensions ).toEqual( { gfm: { enabled: false } } );
	} );

	it( 'merges markdown components and extensions from multiple providers', async () => {
		const hostStrong = vi.fn( () => ( { type: 'strong', props: { provider: 'host' } } ) );
		const wooTable = vi.fn( () => ( { type: 'table', props: { provider: 'woo' } } ) );
		setAgentsManagerData( {
			agentProviders: [
				{
					markdownComponents: { strong: hostStrong },
					markdownExtensions: { gfm: { enabled: true } },
				},
				{
					markdownComponents: { table: wooTable },
					markdownExtensions: { charts: { enabled: true } },
				},
			],
		} );

		const providers = await loadExternalProviders();

		expect( providers.markdownComponents?.strong ).toBe( hostStrong );
		expect( providers.markdownComponents?.table ).toBe( wooTable );
		expect( providers.markdownExtensions ).toEqual( {
			gfm: { enabled: true },
			charts: { enabled: true },
		} );
	} );

	it( 'collects each provider’s interactive UI catalog in order', async () => {
		const jetpackAiCatalog = { catalog: { catalogId: 'urn:jetpack-ai:v1' } };
		const wooAiCatalog = { catalog: { catalogId: 'urn:woo-ai:v1' } };
		setAgentsManagerData( {
			agentProviders: [
				{ interactiveUi: jetpackAiCatalog },
				{ markdownComponents: {} },
				{ interactiveUi: wooAiCatalog },
			],
		} );

		const providers = await loadExternalProviders();

		expect( providers.interactiveUiCatalogs ).toEqual( [ jetpackAiCatalog, wooAiCatalog ] );
	} );

	it( 'chains markdown code renderers so later providers can handle structured blocks', async () => {
		const hostCode = vi.fn( ( props ) => ( {
			type: 'code',
			props: { ...props, provider: 'host-fallback' },
		} ) );
		const wooCode = vi.fn( ( props: { className?: string } ) =>
			props.className === 'language-product'
				? { type: 'ProductCard', props: { provider: 'woo' } }
				: { type: 'code', props: { ...props, provider: 'woo-fallback' } }
		);
		setAgentsManagerData( {
			agentProviders: [
				{ markdownComponents: { code: hostCode } },
				{ markdownComponents: { code: wooCode } },
			],
		} );

		const providers = await loadExternalProviders();
		const CodeComponent = providers.markdownComponents?.code as ( props: {
			className?: string;
			children?: string;
		} ) => unknown;

		expect( CodeComponent( { className: 'language-product', children: '{"id":1}' } ) ).toEqual( {
			type: 'ProductCard',
			props: { provider: 'woo' },
		} );
		expect( hostCode ).toHaveBeenCalled();
		expect( wooCode ).toHaveBeenCalled();
	} );

	it( 'resolves chat components through providers until one matches', async () => {
		const TitlePicker = () => null;
		const hostComponents = vi.fn( () => null );
		const wooComponents = vi.fn( ( type: string ) =>
			type === 'title-picker' ? TitlePicker : null
		);
		setAgentsManagerData( {
			agentProviders: [ { getChatComponent: hostComponents }, { getChatComponent: wooComponents } ],
		} );

		const providers = await loadExternalProviders();

		expect( providers.getChatComponent?.( 'title-picker' ) ).toBe( TitlePicker );
		expect( providers.getChatComponent?.( 'seo-title-picker' ) ).toBeNull();
	} );

	it( 'chains message transforms across providers', async () => {
		// Chained, not first-write-wins: one provider hiding its own prompts must
		// not stop another from presenting its messages.
		setAgentsManagerData( {
			agentProviders: [
				{
					transformMessages: ( messages: UIMessage[] ) =>
						messages.map( ( message ) => ( { ...message, id: `${ message.id }-a` } ) ),
				},
				{
					transformMessages: ( messages: UIMessage[] ) =>
						messages.map( ( message ) => ( { ...message, id: `${ message.id }-b` } ) ),
				},
			],
		} );

		const providers = await loadExternalProviders();

		expect( providers.transformMessages?.( [ { id: '1' } as UIMessage ] ) ).toEqual( [
			{ id: '1-a-b' },
		] );
	} );

	it( 'leaves the transcript alone when no provider transforms messages', async () => {
		setAgentsManagerData( { agentProviders: [ {} ] } );

		const providers = await loadExternalProviders();

		expect( providers.transformMessages ).toBeUndefined();
	} );

	describe( 'page-design stream', () => {
		const text = { kind: 'text', text: 'Designing…' };
		const stream = {
			kind: 'data',
			data: {
				toolId: 'big_sky__stream_page_design',
				toolCallId: 'call-1',
				arguments: { markup: '<!-- wp:paragraph /-->' },
			},
		};
		const update = { status: { message: { parts: [ text, stream ] } } };
		let renderer: Mock;

		beforeEach( () => {
			renderer = vi.fn();
			setStreamHandler( renderer );
		} );

		afterEach( () => {
			setStreamHandler( undefined );
			// The off-editor test closes the gate the suite opened.
			document.body.classList.add( 'site-editor-php' );
		} );

		it( 'paints the stream on the editor pages', async () => {
			setAgentsManagerData( { agentProviders: [ {} ] } );

			const providers = await loadExternalProviders();
			await providers.onTaskUpdate?.( update );

			expect( renderer ).toHaveBeenCalledWith( { toolCallId: 'call-1' } );
		} );

		it( 'leaves the stream alone off the editor pages', async () => {
			setAgentsManagerData( { agentProviders: [ {} ] } );
			document.body.classList.remove( 'site-editor-php' );

			const providers = await loadExternalProviders();

			expect( providers.onTaskUpdate ).toBeUndefined();
		} );
	} );

	describe( 'page context', () => {
		const providerContext = { url: 'https://x' };
		const pageStructure = {
			currentPageContent: [ { clientId: 'abcd', name: 'core/paragraph', innerBlocks: [] } ],
			selectedBlockClientId: 'abcd',
		};
		const providerStructure = {
			currentPageContent: [ { clientId: 'uuid' } ],
			selectedBlockClientId: 'uuid',
		};
		const amCheckpoint = {
			checkpointId: 'toolu_am',
			checkpointIndex: 0,
			checkpointKeys: [ 'color' ],
			createdAt: 1,
		};

		// Not a once-value: the sidebar case never reads it, and it would leak.
		afterEach( () => vi.mocked( getPageStructure ).mockReturnValue( null ) );

		it( 'adds the page body the editor holds to the client context', async () => {
			vi.mocked( getPageContentMarkup ).mockReturnValueOnce( '<!-- wp:paragraph /-->' );
			setAgentsManagerData( {
				agentProviders: [ { contextProvider: { getClientContext: () => providerContext } } ],
			} );

			const providers = await loadExternalProviders();

			expect( providers.contextProvider?.getClientContext() ).toEqual( {
				acceptedUploadTypes,
				...providerContext,
				currentPageContentMarkup: '<!-- wp:paragraph /-->',
			} );
		} );

		it.each( [
			{
				case: 'sends the checkpoints AM holds',
				amCheckpoints: [ amCheckpoint ],
				expected: { ...providerContext, availableCheckpoints: [ amCheckpoint ] },
			},
			{
				case: 'adds no checkpoints while AM holds none',
				amCheckpoints: [],
				expected: providerContext,
			},
		] )( '$case', async ( { amCheckpoints, expected } ) => {
			vi.mocked( getAvailableCheckpoints ).mockReturnValueOnce( amCheckpoints );
			setAgentsManagerData( {
				agentProviders: [ { contextProvider: { getClientContext: () => providerContext } } ],
			} );

			const providers = await loadExternalProviders();

			expect( providers.contextProvider?.getClientContext() ).toEqual( {
				...expected,
				acceptedUploadTypes,
			} );
		} );

		it( 'adds nothing where the view has no page body', async () => {
			setAgentsManagerData( {
				agentProviders: [ { contextProvider: { getClientContext: () => providerContext } } ],
			} );

			const providers = await loadExternalProviders();

			expect( providers.contextProvider?.getClientContext() ).toEqual( {
				...providerContext,
				acceptedUploadTypes,
			} );
		} );

		// The ids the agent sends back have to be the ones AM's abilities resolve.
		it.each( [
			{
				case: "sends its own structure, over a provider's",
				environment: 'wp-admin',
				expected: pageStructure,
			},
			{
				case: "leaves the Jetpack AI sidebar's structure, whose tools take clientIds as they are",
				environment: 'gutenberg',
				expected: providerStructure,
			},
		] )( '$case', async ( { environment, expected } ) => {
			vi.mocked( getPageStructure ).mockReturnValue( pageStructure );
			const context = { ...providerContext, environment, ...providerStructure };
			setAgentsManagerData( {
				agentProviders: [ { contextProvider: { getClientContext: () => context } } ],
			} );

			const providers = await loadExternalProviders();

			expect( providers.contextProvider?.getClientContext() ).toEqual( {
				acceptedUploadTypes,
				...context,
				...expected,
			} );
		} );
	} );

	describe( 'Big Sky page context', () => {
		const postContext = {
			current_page_id: 42,
			id: 'post',
			type: 'entity',
			entityType: 'post',
			entityId: '42',
		};

		const pageContext = () => ( {
			url: window.location.href,
			pathname: window.location.pathname,
			search: window.location.search,
			environment: 'wp-admin',
			...postContext,
		} );

		beforeEach( () => {
			vi.mocked( getEditorPostContext ).mockReturnValue( postContext );
			vi.mocked( waitForEditedGlobalStyles ).mockClear();
		} );

		afterEach( () => vi.mocked( getEditorPostContext ).mockReturnValue( {} ) );

		it( 'goes first where Big Sky is enabled', async () => {
			const sidebarContext = { environment: 'gutenberg', titleSuggestionCount: 3 };
			setAgentsManagerData( {
				bigSkyEnabled: true,
				agentProviders: [ { contextProvider: { getClientContext: () => sidebarContext } } ],
			} );

			const providers = await loadExternalProviders();

			expect( providers.contextProvider?.getClientContext() ).toEqual( {
				acceptedUploadTypes,
				...pageContext(),
				titleSuggestionCount: 3,
			} );
		} );

		it( 'is sent with no provider registered', async () => {
			setAgentsManagerData( { bigSkyEnabled: true, agentProviders: [] } );

			const providers = await loadExternalProviders();

			expect( providers.contextProvider?.getClientContext() ).toEqual( {
				...pageContext(),
				acceptedUploadTypes,
			} );
		} );

		// The post editor fetches them only when asked, and the first message needs them.
		it( 'starts loading the global styles where Big Sky is enabled', async () => {
			setAgentsManagerData( { bigSkyEnabled: true, agentProviders: [] } );

			await loadExternalProviders();

			// The editor chunk resolves in a later task — let it settle.
			await new Promise( ( resolve ) => setTimeout( resolve, 0 ) );

			expect( waitForEditedGlobalStyles ).toHaveBeenCalled();
		} );

		it( 'is not sent where Big Sky is off', async () => {
			const context = { url: 'https://example.com/woo' };
			setAgentsManagerData( {
				agentProviders: [ { contextProvider: { getClientContext: () => context } } ],
			} );

			const providers = await loadExternalProviders();

			expect( providers.contextProvider?.getClientContext() ).toEqual( {
				...context,
				acceptedUploadTypes,
			} );
			expect( waitForEditedGlobalStyles ).not.toHaveBeenCalled();
		} );
	} );

	describe( 'Big Sky editor suggestions', () => {
		it( 'go first where Big Sky is enabled and win the dedupe by id', async () => {
			setAgentsManagerData( {
				bigSkyEnabled: true,
				agentProviders: [
					{
						getEmptyViewSuggestions: () => [
							{ id: 'customize-colors', label: 'Provider colors', prompt: 'Provider colors' },
							{ id: 'provider-chip', label: 'Provider chip', prompt: 'Provider chip' },
						],
					},
				],
			} );

			const providers = await loadExternalProviders();
			const suggestions = providers.getEmptyViewSuggestions?.() ?? [];

			expect( suggestions[ 0 ] ).toMatchObject( {
				id: 'customize-colors',
				label: 'Customize colors',
			} );
		} );

		it( "go first among a provider's block chips", async () => {
			const providerChip = { id: 'provider-chip', label: 'Provider chip', prompt: 'Provider' };
			setAgentsManagerData( {
				bigSkyEnabled: true,
				agentProviders: [
					{
						useSuggestions: () => ( {
							suggestions: [ providerChip ],
							replaceEmptyViewSuggestions: true,
						} ),
					},
				],
			} );

			const providers = await loadExternalProviders();

			expect( providers.useSuggestions?.() ).toEqual( {
				suggestions: [
					expect.objectContaining( { id: 'translate' } ),
					expect.objectContaining( { id: 'remove-image-background' } ),
					providerChip,
				],
				replaceEmptyViewSuggestions: true,
			} );
		} );

		it( 'are not offered where Big Sky is off', async () => {
			setAgentsManagerData( {
				agentProviders: [ { contextProvider: { getClientContext: () => ( {} ) } } ],
			} );

			const providers = await loadExternalProviders();

			expect( providers.getEmptyViewSuggestions ).toBeUndefined();
			expect( providers.useSuggestions ).toBeUndefined();
		} );
	} );

	it( 'skips a provider whose empty view suggestions have not loaded yet', async () => {
		const ready = { id: 'ready', label: 'Ready', prompt: 'Ready prompt.' };
		setAgentsManagerData( {
			agentProviders: [
				{ getEmptyViewSuggestions: () => undefined },
				{ getEmptyViewSuggestions: () => [ ready ] },
			],
		} );

		const providers = await loadExternalProviders();

		expect( providers.getEmptyViewSuggestions?.() ).toEqual( [ ready ] );
	} );

	it( 'merges empty view suggestions from multiple providers and dedupes by id', async () => {
		setAgentsManagerData( {
			agentProviders: [
				{
					getEmptyViewSuggestions: () => [
						{ id: 'shared', label: 'First shared', prompt: 'First shared prompt.' },
						{ id: 'first-only', label: 'First only', prompt: 'First only prompt.' },
					],
				},
				{
					getEmptyViewSuggestions: () => [
						{ id: 'shared', label: 'Second shared', prompt: 'Second shared prompt.' },
						{ id: 'second-only', label: 'Second only', prompt: 'Second only prompt.' },
					],
				},
			],
		} );

		const providers = await loadExternalProviders();

		expect( providers.getEmptyViewSuggestions?.() ).toEqual( [
			{ id: 'shared', label: 'First shared', prompt: 'First shared prompt.' },
			{ id: 'first-only', label: 'First only', prompt: 'First only prompt.' },
			{ id: 'second-only', label: 'Second only', prompt: 'Second only prompt.' },
		] );
	} );

	it( 'resolves abilities registered after load time (queried live, not snapshotted)', async () => {
		// A provider may register its abilities from a React effect that runs
		// after `loadExternalProviders()` — the merged provider must query each
		// provider live, or those late registrations would never dispatch.
		let editorAbilityRegistered = false;
		const bigSkyProvider = {
			getAbilities: vi.fn( () =>
				Promise.resolve(
					editorAbilityRegistered ? [ createAbility( 'big-sky/compose-patterns' ) ] : []
				)
			),
			executeAbility: vi.fn( () => Promise.resolve( { handledBy: 'big-sky' } ) ),
		};
		const otherProvider = {
			getAbilities: vi.fn( () => Promise.resolve( [ createAbility( 'wpcom/manage-site' ) ] ) ),
			executeAbility: vi.fn( () => Promise.resolve( { handledBy: 'wpcom' } ) ),
		};
		setAgentsManagerData( {
			agentProviders: [ { toolProvider: bigSkyProvider }, { toolProvider: otherProvider } ],
		} );

		const providers = await loadExternalProviders();
		editorAbilityRegistered = true;

		expect( abilityShapes( await providers.toolProvider?.getAbilities() ) ).toEqual(
			abilityShapes( [
				wpAdminNavigateAbility,
				applyBlockEditsAbility,
				applyUpdateThemeAbility,
				captureCanvasAbility,
				editEntityRecordAbility,
				editorNavigateAbility,
				openHelpCenterAbility,
				openPageAbility,
				restoreCheckpointAbility,
				saveChangesAbility,
				setSiteLogoAbility,
				showComponentAbility,
				streamPageDesignAbility,
				getBlockTreeAbility,
				getEditorStateAbility,
				getGlobalStylesAbility,
				showTemplateAbility,
				createAbility( 'big-sky/compose-patterns' ),
				createAbility( 'wpcom/manage-site' ),
			] )
		);
		await expect(
			providers.toolProvider?.executeAbility( 'big_sky__compose_patterns', { updates: [] } )
		).resolves.toEqual( { handledBy: 'big-sky' } );
		expect( bigSkyProvider.executeAbility ).toHaveBeenCalledWith( 'big_sky__compose_patterns', {
			updates: [],
		} );
		expect( otherProvider.executeAbility ).not.toHaveBeenCalled();
	} );

	it( 'composes checkpoint hooks so id lookups search every provider store', async () => {
		const firstReturn = createCheckpointReturn( {
			getLastEditorState: vi.fn( () => 'first-editor-state' ),
			hasCheckpoint: vi.fn( ( id: string ) => id === 'first-cp' ),
		} );
		const secondReturn = createCheckpointReturn( {
			hasCheckpoint: vi.fn( ( id: string ) => id === 'second-cp' ),
			canSwapCheckpoint: vi.fn( ( id: string ) => id === 'second-cp' ),
			swapCheckpoint: vi.fn( () => Promise.resolve() ),
		} );
		const firstHook = vi.fn( () => firstReturn );
		const secondHook = vi.fn( () => secondReturn );
		setAgentsManagerData( {
			agentProviders: [ { useCheckpoint: firstHook }, { useCheckpoint: secondHook } ],
		} );

		const providers = await loadExternalProviders();
		const checkpoint = providers.useCheckpoint?.();

		expect( firstHook ).toHaveBeenCalled();
		expect( secondHook ).toHaveBeenCalled();
		expect( checkpoint?.hasCheckpoint( 'second-cp' ) ).toBe( true );
		await checkpoint?.restoreCheckpoint( 'second-cp' );
		expect( secondReturn.restoreCheckpoint ).toHaveBeenCalledWith( 'second-cp' );
		expect( firstReturn.restoreCheckpoint ).not.toHaveBeenCalled();
		expect( checkpoint?.canSwapCheckpoint?.( 'second-cp' ) ).toBe( true );
		await checkpoint?.swapCheckpoint?.( 'second-cp' );
		expect( secondReturn.swapCheckpoint ).toHaveBeenCalledWith( 'second-cp' );
		checkpoint?.clearCheckpoint( 'second-cp' );
		expect( secondReturn.clearCheckpoint ).toHaveBeenCalledWith( 'second-cp' );
		expect( firstReturn.clearCheckpoint ).not.toHaveBeenCalled();

		expect( checkpoint?.hasCheckpoint( 'missing-cp' ) ).toBe( false );
		await checkpoint?.restoreCheckpoint( 'missing-cp' );
		expect( firstReturn.restoreCheckpoint ).not.toHaveBeenCalled();
		expect( secondReturn.restoreCheckpoint ).toHaveBeenCalledTimes( 1 );

		expect( checkpoint?.getLastEditorState() ).toBe( 'first-editor-state' );
		checkpoint?.setCheckpoint( 'new-cp', [ 'title' ] );
		expect( firstReturn.setCheckpoint ).toHaveBeenCalledWith( 'new-cp', [ 'title' ] );
		expect( secondReturn.setCheckpoint ).not.toHaveBeenCalled();
	} );

	// The editor abilities write to AM's own store, which the chat's Undo has
	// to see; the provider's hook still answers for the ids it holds.
	const withBothStores = async () => {
		const amCheckpoints = vi.mocked( checkpointsModule, true );
		amCheckpoints.hasCheckpoint.mockImplementation( ( id: string ) => id === 'am-cp' );
		amCheckpoints.canSwapCheckpoint.mockReturnValue( true );
		const providerReturn = createCheckpointReturn( {
			hasCheckpoint: vi.fn( ( id: string ) => id === 'provider-cp' ),
			canSwapCheckpoint: vi.fn( () => false ),
		} );
		setAgentsManagerData( { agentProviders: [ { useCheckpoint: () => providerReturn } ] } );

		const checkpoint = ( await loadExternalProviders() ).useCheckpoint?.();

		return { amCheckpoints, providerReturn, checkpoint };
	};

	it( "routes an id AM holds to AM's store without asking the provider hook", async () => {
		const { amCheckpoints, providerReturn, checkpoint } = await withBothStores();

		expect( checkpoint?.hasCheckpoint( 'am-cp' ) ).toBe( true );
		await checkpoint?.restoreCheckpoint( 'am-cp' );
		expect( checkpoint?.canSwapCheckpoint?.( 'am-cp' ) ).toBe( true );
		await checkpoint?.swapCheckpoint?.( 'am-cp' );
		checkpoint?.clearCheckpoint( 'am-cp' );

		expect( amCheckpoints.restoreCheckpoint ).toHaveBeenCalledWith( 'am-cp' );
		expect( amCheckpoints.swapCheckpoint ).toHaveBeenCalledWith( 'am-cp' );
		expect( amCheckpoints.clearCheckpoint ).toHaveBeenCalledWith( 'am-cp' );
		expect( providerReturn.hasCheckpoint ).not.toHaveBeenCalled();
		expect( providerReturn.restoreCheckpoint ).not.toHaveBeenCalled();
		expect( providerReturn.canSwapCheckpoint ).not.toHaveBeenCalled();
	} );

	it( 'routes an id only the provider holds to its hook, which cannot swap it', async () => {
		const { amCheckpoints, providerReturn, checkpoint } = await withBothStores();

		expect( checkpoint?.hasCheckpoint( 'provider-cp' ) ).toBe( true );
		expect( checkpoint?.hasCheckpoint( 'missing-cp' ) ).toBe( false );

		await checkpoint?.restoreCheckpoint( 'provider-cp' );
		expect( checkpoint?.canSwapCheckpoint?.( 'provider-cp' ) ).toBe( false );
		await expect( checkpoint?.swapCheckpoint?.( 'provider-cp' ) ).rejects.toThrow(
			'does not support swapping'
		);

		expect( providerReturn.restoreCheckpoint ).toHaveBeenCalledWith( 'provider-cp' );
		expect( amCheckpoints.restoreCheckpoint ).not.toHaveBeenCalled();
		expect( checkpoint?.getLastEditorState() ).toBeNull();
	} );

	it( "serves AM's checkpoints with no provider hook at all", async () => {
		vi.mocked( checkpointsModule, true ).hasCheckpoint.mockReturnValue( true );
		setAgentsManagerData( { agentProviders: [ { getEmptyViewSuggestions: () => [] } ] } );

		const checkpoint = ( await loadExternalProviders() ).useCheckpoint?.();

		expect( checkpoint?.hasCheckpoint( 'am-cp' ) ).toBe( true );
		expect( checkpoint?.getLastEditorState ).toBeUndefined();
	} );
} );

describe( 'mergeUseSuggestionsHooks', () => {
	it( 'treats undefined provider hook results as no suggestions', () => {
		const undefinedHook = vi.fn( () => undefined ) as UseSuggestionsHook;
		const suggestionsHook = vi.fn( () => ( {
			suggestions: [ { id: 'reader-followup', label: 'Follow up', prompt: 'Follow up on this.' } ],
		} ) ) as UseSuggestionsHook;

		const merged = mergeUseSuggestionsHooks( [ undefinedHook, suggestionsHook ] );

		expect( merged?.() ).toEqual( {
			suggestions: [ { id: 'reader-followup', label: 'Follow up', prompt: 'Follow up on this.' } ],
		} );
	} );

	it( 'dedupes suggestions by id when multiple providers return suggestions', () => {
		const firstHook = vi.fn( () => ( {
			suggestions: [
				{ id: 'shared', label: 'First shared', prompt: 'First shared prompt.' },
				{ id: 'first-only', label: 'First only', prompt: 'First only prompt.' },
			],
		} ) ) as UseSuggestionsHook;
		const secondHook = vi.fn( () => ( {
			suggestions: [
				{ id: 'shared', label: 'Second shared', prompt: 'Second shared prompt.' },
				{ id: 'second-only', label: 'Second only', prompt: 'Second only prompt.' },
			],
		} ) ) as UseSuggestionsHook;

		const merged = mergeUseSuggestionsHooks( [ firstHook, secondHook ] );

		expect( merged?.() ).toEqual( {
			suggestions: [
				{ id: 'shared', label: 'First shared', prompt: 'First shared prompt.' },
				{ id: 'first-only', label: 'First only', prompt: 'First only prompt.' },
				{ id: 'second-only', label: 'Second only', prompt: 'Second only prompt.' },
			],
		} );
	} );

	it( 'forwards the suggestion limit to provider hooks', () => {
		const firstHook = vi.fn( () => ( { suggestions: [] } ) ) as UseSuggestionsHook;
		const secondHook = vi.fn( () => ( { suggestions: [] } ) ) as UseSuggestionsHook;
		const merged = mergeUseSuggestionsHooks( [ firstHook, secondHook ] );

		merged?.( 3 );

		expect( firstHook ).toHaveBeenCalledWith( 3 );
		expect( secondHook ).toHaveBeenCalledWith( 3 );
	} );

	it( 'uses only contextual suggestions when any provider replaces the empty view', () => {
		const firstHook = vi.fn( () => ( {
			suggestions: [ { id: 'first', label: 'First', prompt: 'First prompt.' } ],
		} ) ) as UseSuggestionsHook;
		const secondHook = vi.fn( () => ( {
			suggestions: [ { id: 'second', label: 'Second', prompt: 'Second prompt.' } ],
			replaceEmptyViewSuggestions: true,
		} ) ) as UseSuggestionsHook;
		const merged = mergeUseSuggestionsHooks( [ firstHook, secondHook ] );

		expect( merged?.() ).toEqual( {
			suggestions: [ { id: 'second', label: 'Second', prompt: 'Second prompt.' } ],
			replaceEmptyViewSuggestions: true,
		} );
	} );
} );

describe( 'canvas guard wiring', () => {
	// Drives the binding directly rather than through a mocked editor store: what
	// is under test here is that the wrappers are actually applied to the providers
	// `loadExternalProviders` hands back, not the state machine itself (covered in
	// `canvas-binding.test.ts`).
	const mockedBinding = vi.mocked( canvasBinding );

	beforeEach( () => {
		mockedBinding.getBlockingMove.mockReturnValue( null );
		mockedBinding.bindToOpenCanvas.mockClear();
	} );

	// Both provider counts, because the loader assigns the merged tool provider on
	// two separate paths and only one of them runs for a given surface. A guard
	// applied on the multi-provider path alone would be inert wherever a single
	// provider is registered — which is most editor surfaces.
	it.each( [ 1, 2 ] )( 'refuses a moved canvas write with %i tool provider(s)', async ( count ) => {
		mockedBinding.getBlockingMove.mockReturnValue( { from: 'About', to: 'Contact' } );
		const executeAbility = vi.fn();
		setAgentsManagerData( {
			agentProviders: Array.from( { length: count }, ( _unused, index ) => ( {
				toolProvider: {
					getAbilities: vi.fn( () =>
						Promise.resolve( [ createAbility( `big-sky/apply-block-edits-${ index }` ) ] )
					),
					executeAbility,
				},
			} ) ),
		} );

		const providers = await loadExternalProviders();
		const result = await providers.toolProvider?.executeAbility( 'big_sky__apply_block_edits', {} );

		expect( executeAbility ).not.toHaveBeenCalled();
		expect( result ).toMatchObject( {
			returnToAgent: true,
			result: { success: false, error: 'editor_canvas_moved' },
		} );
	} );

	it( 'binds to the open canvas when the client context is built', async () => {
		const providerContext = {
			url: 'https://x',
			pathname: '/x',
			search: '',
			environment: 'wp-admin',
		};
		setAgentsManagerData( {
			agentProviders: [ { contextProvider: { getClientContext: () => providerContext } } ],
		} );

		const providers = await loadExternalProviders();
		const context = providers.contextProvider?.getClientContext();

		expect( mockedBinding.bindToOpenCanvas ).toHaveBeenCalled();
		// The binding adds nothing to the wire: it reads the canvas from the editor
		// store, so what the server receives is exactly what the provider built.
		expect( context ).toEqual( { ...providerContext, acceptedUploadTypes } );
	} );
} );
