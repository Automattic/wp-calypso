import * as renderer from '@automattic/ai-ui-renderer';
import {
	BASIC_CATALOG_ID,
	CHARTS_CATALOG_ID,
	INFORMATION_CATALOG_ID,
} from '@automattic/ai-ui-renderer/capabilities';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import { ButtonPicker, ColorPicker, FontPicker } from '../../components/style-pickers';
import { openHelpCenterChat } from '../../utils/open-help-center-chat';
import * as tracks from '../../utils/tracks';
import {
	AGENTS_MANAGER_CATALOG_ID,
	createInteractiveUiCatalogs,
	filterInteractiveUiCatalogs,
	getInteractiveUiCapabilities,
} from '../catalogs';
import type { InteractiveUiCatalogDefinition } from '@automattic/ai-ui-renderer';

vi.mock( '../../components/style-pickers', () => ( {
	ButtonPicker: vi.fn( () => null ),
	ColorPicker: vi.fn( () => null ),
	FontPicker: vi.fn( () => null ),
} ) );
vi.mock( '../../utils/open-help-center-chat', () => ( { openHelpCenterChat: vi.fn() } ) );

const WOO_CATALOG_ID = 'urn:automattic:woocommerce-ai:interactive-ui:v1';

function createCatalog(
	catalogId: string,
	components: InteractiveUiCatalogDefinition[ 'components' ] = { WooAiProductCard: () => null }
): InteractiveUiCatalogDefinition {
	return {
		catalog: { catalogId, components: { WooAiProductCard: { type: 'object' } } },
		components,
	};
}

afterEach( () => vi.restoreAllMocks() );

afterAll( () => {
	// The real Tracks module was spied on; let later suites install their own mocks.
	vi.resetModules();
} );

it( 'builds the Basic catalog, the charts catalog, Agents Manager’s and each provider’s', () => {
	const catalogs = createInteractiveUiCatalogs( renderer, [ createCatalog( WOO_CATALOG_ID ) ] );

	expect( catalogs.map( ( { id } ) => id ) ).toEqual( [
		BASIC_CATALOG_ID,
		CHARTS_CATALOG_ID,
		INFORMATION_CATALOG_ID,
		AGENTS_MANAGER_CATALOG_ID,
		WOO_CATALOG_ID,
	] );
} );

it( 'records the shared response event when a provider’s component renders', async () => {
	const recordBigSkyTracksEvent = vi
		.spyOn( tracks, 'recordBigSkyTracksEvent' )
		.mockImplementation( () => undefined );
	const catalogs = createInteractiveUiCatalogs( renderer, [
		createCatalog( WOO_CATALOG_ID, { WooAiProductCard: () => <p>Product</p> } ),
	] );
	const runtime = renderer.createInteractiveUiRuntime( {
		catalogs,
		onAction: vi.fn(),
		onError: vi.fn(),
	} );

	runtime.processMessages(
		[
			{
				version: 'v1.0',
				createSurface: {
					surfaceId: 'product',
					catalogId: WOO_CATALOG_ID,
					components: [ { id: 'root', component: 'WooAiProductCard' } ],
				},
			},
		],
		'message'
	);

	render(
		<renderer.InteractiveUiSurface
			surface={ runtime.getSurface( 'product' )! }
			hostProps={ { isMessageStale: false } }
		/>
	);

	expect( await screen.findByText( 'Product' ) ).toBeVisible();
	expect( recordBigSkyTracksEvent ).toHaveBeenCalledWith(
		'jetpack_big_sky_chat_response_rendered',
		{
			component_type: 'WooAiProductCard',
			tool_id: 'wpcom__render_interactive_ui',
			tool_call_id: 'product',
		}
	);
} );

it( 'renders the style pickers with the props their abilities send', async () => {
	vi.spyOn( tracks, 'recordBigSkyTracksEvent' ).mockImplementation( () => undefined );
	const onError = vi.fn();
	const runtime = renderer.createInteractiveUiRuntime( {
		catalogs: createInteractiveUiCatalogs( renderer ),
		onAction: vi.fn(),
		onError,
	} );
	const variations = [ { title: 'Bold', settings: { color: { palette: { theme: [] } } } } ];

	runtime.processMessages(
		[
			{
				version: 'v1.0',
				createSurface: {
					surfaceId: 'pickers',
					catalogId: AGENTS_MANAGER_CATALOG_ID,
					components: [
						{ id: 'root', component: 'Column', children: [ 'colors', 'fonts', 'buttons' ] },
						{ id: 'colors', component: 'AgentsManagerColorPicker', variations },
						{
							id: 'fonts',
							component: 'AgentsManagerFontPicker',
							themeVariations: variations,
							dynamicVariations: variations,
						},
						{
							id: 'buttons',
							component: 'AgentsManagerButtonPicker',
							buttonVariations: variations,
							maxButtonsToShow: 6,
						},
					],
				},
			},
		],
		'message'
	);

	render( <renderer.InteractiveUiSurface surface={ runtime.getSurface( 'pickers' )! } /> );

	await waitFor( () => expect( ButtonPicker ).toHaveBeenCalled() );

	expect( vi.mocked( ColorPicker ).mock.calls[ 0 ][ 0 ] ).toMatchObject( {
		variations,
		surfaceId: 'pickers',
	} );
	expect( vi.mocked( FontPicker ).mock.calls[ 0 ][ 0 ] ).toMatchObject( {
		themeVariations: variations,
		dynamicVariations: variations,
	} );
	expect( vi.mocked( ButtonPicker ).mock.calls[ 0 ][ 0 ] ).toMatchObject( {
		buttonVariations: variations,
		maxButtonsToShow: 6,
	} );
	expect( onError ).not.toHaveBeenCalled();
} );

it( 'renders the Help Center button the support hand-off sends', async () => {
	vi.spyOn( tracks, 'recordBigSkyTracksEvent' ).mockImplementation( () => undefined );
	const onError = vi.fn();
	const runtime = renderer.createInteractiveUiRuntime( {
		catalogs: createInteractiveUiCatalogs( renderer ),
		onAction: vi.fn(),
		onError,
	} );

	runtime.processMessages(
		[
			{
				version: 'v1.0',
				createSurface: {
					surfaceId: 'help-center',
					catalogId: AGENTS_MANAGER_CATALOG_ID,
					components: [
						{
							id: 'root',
							component: 'AgentsManagerOpenHelpCenterButton',
							message: 'Summary for support.',
						},
					],
				},
			},
		],
		'message'
	);

	render( <renderer.InteractiveUiSurface surface={ runtime.getSurface( 'help-center' )! } /> );

	fireEvent.click( await screen.findByRole( 'button', { name: 'Get help' } ) );

	expect( openHelpCenterChat ).toHaveBeenCalledWith( 'Summary for support.' );
	expect( onError ).not.toHaveBeenCalled();
} );

it( 'renders the saved changes card wpcom sends after backend writes', async () => {
	const onError = vi.fn();
	const runtime = renderer.createInteractiveUiRuntime( {
		catalogs: createInteractiveUiCatalogs( renderer ),
		onAction: vi.fn(),
		onError,
	} );

	runtime.processMessages(
		[
			{
				version: 'v1.0',
				createSurface: {
					surfaceId: 'site-changes-1',
					catalogId: AGENTS_MANAGER_CATALOG_ID,
					components: [
						{
							id: 'root',
							component: 'AgentsManagerSavedChanges',
							changes: [
								{
									summary: 'Updated the post “Foo”',
									links: [ { label: 'Edit', url: '/wp-admin/post.php?post=5&action=edit' } ],
								},
							],
						},
					],
				},
			},
		],
		'message'
	);

	render( <renderer.InteractiveUiSurface surface={ runtime.getSurface( 'site-changes-1' )! } /> );

	expect( await screen.findByText( 'Updated the post “Foo”' ) ).toBeVisible();
	expect( screen.getByRole( 'link', { name: 'Edit' } ) ).toBeVisible();
	expect( onError ).not.toHaveBeenCalled();
} );

it( 'skips a catalog that fails to build, and keeps the others', () => {
	const consoleError = vi.spyOn( console, 'error' ).mockImplementation( () => {} );

	const catalogs = createInteractiveUiCatalogs( renderer, [
		createCatalog( 'urn:broken:v1', {} ),
		createCatalog( WOO_CATALOG_ID ),
	] );

	expect( catalogs.map( ( { id } ) => id ) ).toEqual( [
		BASIC_CATALOG_ID,
		CHARTS_CATALOG_ID,
		INFORMATION_CATALOG_ID,
		AGENTS_MANAGER_CATALOG_ID,
		WOO_CATALOG_ID,
	] );
	expect( consoleError ).toHaveBeenCalledWith(
		'[AgentsManager] Failed to build the interactive UI catalog urn:broken:v1:',
		expect.any( Error )
	);
} );

it( 'keeps only valid provider catalogs, the first with each ID', () => {
	const consoleError = vi.spyOn( console, 'error' ).mockImplementation( () => {} );
	const first = createCatalog( WOO_CATALOG_ID );

	const catalogs = filterInteractiveUiCatalogs( [
		first,
		createCatalog( WOO_CATALOG_ID ),
		createCatalog( AGENTS_MANAGER_CATALOG_ID ),
		createCatalog( BASIC_CATALOG_ID ),
		createCatalog( CHARTS_CATALOG_ID ),
		createCatalog( INFORMATION_CATALOG_ID ),
		createCatalog( 'urn:broken:v1', {} ),
		{} as InteractiveUiCatalogDefinition,
	] );

	expect( catalogs ).toEqual( [ first ] );
	expect( consoleError ).toHaveBeenCalledTimes( 7 );
	expect( consoleError ).toHaveBeenCalledWith(
		'[AgentsManager] Skipped an interactive UI catalog:',
		new Error( 'The interactive UI component WooAiProductCard has no implementation.' )
	);
} );

it( 'describes the catalogs the chat renders as A2UI renderer capabilities, listing an ability-only catalog by ID only', () => {
	const wooCatalog = {
		catalog: {
			catalogId: WOO_CATALOG_ID,
			components: {
				WooAiProductCard: {
					type: 'object',
					properties: { name: { type: 'string' } },
					required: [ 'name' ],
				},
				WooAiDivider: {},
				WooAiBadge: {
					type: 'object',
					properties: { component: { const: 'WooAiBadge' } },
					required: [ 'component' ],
				},
			},
			functions: {
				wooAiOpenProduct: { type: 'object', returnType: 'void', requiresUserActivation: undefined },
				wooAiFormatPrice: {
					type: 'object',
					returnType: 'string',
					requiresUserActivation: false,
				},
			},
		},
	};

	expect( getInteractiveUiCapabilities( [ wooCatalog ] ) ).toEqual( {
		'v1.0': {
			supportedCatalogIds: [
				BASIC_CATALOG_ID,
				CHARTS_CATALOG_ID,
				INFORMATION_CATALOG_ID,
				AGENTS_MANAGER_CATALOG_ID,
				WOO_CATALOG_ID,
			],
			inlineCatalogs: [
				expect.objectContaining( { catalogId: CHARTS_CATALOG_ID } ),
				{
					$id: WOO_CATALOG_ID,
					catalogId: WOO_CATALOG_ID,
					protocolVersion: '1.0',
					components: {
						WooAiProductCard: {
							type: 'object',
							properties: { name: { type: 'string' }, component: { const: 'WooAiProductCard' } },
							required: [ 'component', 'name' ],
						},
						WooAiDivider: {
							type: 'object',
							properties: { component: { const: 'WooAiDivider' } },
							required: [ 'component' ],
						},
						WooAiBadge: {
							type: 'object',
							properties: { component: { const: 'WooAiBadge' } },
							required: [ 'component' ],
						},
					},
					functions: {
						wooAiOpenProduct: {
							requiresUserActivation: true,
							type: 'object',
							returnType: 'void',
							properties: { '@call': { const: 'wooAiOpenProduct' } },
							required: [ '@call' ],
						},
						wooAiFormatPrice: {
							requiresUserActivation: false,
							type: 'object',
							returnType: 'string',
							properties: { '@call': { const: 'wooAiFormatPrice' } },
							required: [ '@call' ],
						},
					},
				},
			],
		},
	} );
} );
