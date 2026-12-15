import { vi } from 'vitest';
import { getWebMcpModelContext, isAbilityOnCurrentScreen } from '../eligibility';
import type { Ability } from '@wordpress/abilities';

describe( 'WebMCP eligibility', () => {
	it( 'prefers document.modelContext and falls back to navigator.modelContext', () => {
		const documentContext = { registerTool: vi.fn() };
		const navigatorContext = { registerTool: vi.fn() };

		expect(
			getWebMcpModelContext( { modelContext: documentContext }, { modelContext: navigatorContext } )
		).toBe( documentContext );
		expect(
			getWebMcpModelContext( { modelContext: undefined }, { modelContext: navigatorContext } )
		).toBe( navigatorContext );
		expect( getWebMcpModelContext( {}, {} ) ).toBeUndefined();
	} );
} );

describe( 'WebMCP ability screens', () => {
	const createAbility = ( webmcp: Record< string, unknown > ) =>
		( { name: 'example/tool', meta: { webmcp } } ) as unknown as Ability;

	beforeEach( () => {
		document.body.className = 'wp-admin';
		window.pagenow = 'woocommerce_page_wc-orders';
	} );

	afterEach( () => {
		delete window.pagenow;
	} );

	it( 'keeps an ability without screens to the editors', () => {
		const ability = createAbility( { public: true } );

		expect( isAbilityOnCurrentScreen( ability ) ).toBe( false );

		document.body.className = 'site-editor-php';
		expect( isAbilityOnCurrentScreen( ability ) ).toBe( true );
	} );

	it( 'shows an ability only on the screens it lists', () => {
		expect(
			isAbilityOnCurrentScreen(
				createAbility( { public: true, screens: [ 'woocommerce_page_wc-orders' ] } )
			)
		).toBe( true );
		expect(
			isAbilityOnCurrentScreen( createAbility( { public: true, screens: [ 'edit-product' ] } ) )
		).toBe( false );
	} );

	it( 'hides a listed ability outside wp-admin', () => {
		delete window.pagenow;

		expect(
			isAbilityOnCurrentScreen(
				createAbility( { public: true, screens: [ 'woocommerce_page_wc-orders' ] } )
			)
		).toBe( false );
	} );
} );
