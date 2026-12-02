/// <reference types="vitest/jsdom" />
import { vi } from 'vitest';
import { PRODUCT_PRESETS } from '../presets';

const untranslated = ( text: string ) => text;
const PAGE_URL = window.location.href;

describe( 'PRODUCT_PRESETS AI disclosure lines', () => {
	it.each( [
		[ 'wpcom', 'You’re chatting with AI from WordPress.com Support.' ],
		[ 'woo', 'You’re chatting with AI from Woo Support.' ],
	] as const )( 'gives %s its own line', ( product, line ) => {
		expect( PRODUCT_PRESETS[ product ].aiDisclosureLine?.( untranslated ) ).toBe( line );
	} );

	it( 'gives A4A no line, since its chat is off', () => {
		expect( PRODUCT_PRESETS.a4a.chat.enabled ).toBe( false );
		expect( PRODUCT_PRESETS.a4a.aiDisclosureLine ).toBeUndefined();
	} );
} );

describe( 'PRODUCT_PRESETS Woo human support routing', () => {
	afterEach( () => {
		jsdom.reconfigure( { url: PAGE_URL } );
	} );

	/** Merchants on WooCommerce.com keep today's chat until launch; staging and local copies test it. */
	it.each( [
		{ host: 'staging.woocommerce.com', routing: 'woo' },
		{ host: 'woocommerce.test', routing: 'woo' },
		{ host: 'woocommerce.com', routing: null },
	] )( 'sets routing to $routing on $host', async ( { host, routing } ) => {
		jsdom.reconfigure( { url: `https://${ host }/my-account/` } );
		vi.resetModules();

		const { PRODUCT_PRESETS: presets } = await import( '../presets' );

		expect( presets.woo.chat.humanSupportRouting ).toBe( routing );
	} );
} );
