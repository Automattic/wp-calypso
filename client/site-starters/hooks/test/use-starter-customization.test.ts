import { addCustomizationToUrl, getPreviewFrameUrl } from '../use-starter-customization';

describe( 'getPreviewFrameUrl', () => {
	it( 'adds the flags that hide the admin bar, banners, cookie notice and plan badge', () => {
		const url = new URL( getPreviewFrameUrl( 'https://example.wpcomstaging.com/?share=abc' ) );

		expect( url.searchParams.get( 'share' ) ).toBe( 'abc' );
		[ 'iframe', 'preview', 'hide_banners', 'theme_preview', 'hide_claim' ].forEach( ( flag ) =>
			expect( url.searchParams.get( flag ) ).toBe( 'true' )
		);
	} );
} );

describe( 'addCustomizationToUrl', () => {
	it( 'adds what the visitor set, with a prefix, and leaves out what they left empty', () => {
		const url = new URL(
			addCustomizationToUrl(
				'https://wordpress.com/start?starter=bakery',
				{ siteTitle: ' Crumb ', heading: '', palette: 'paper' },
				'starter_'
			)
		);

		expect( url.searchParams.get( 'starter' ) ).toBe( 'bakery' );
		expect( url.searchParams.get( 'starter_site_title' ) ).toBe( 'Crumb' );
		expect( url.searchParams.get( 'starter_colors' ) ).toBe( 'paper' );
		expect( url.searchParams.has( 'starter_heading' ) ).toBe( false );
	} );

	it( 'never puts the free-form details in the address', () => {
		const url = addCustomizationToUrl( 'https://wordpress.com/start', {
			details: 'We bake for allergies',
		} );

		expect( url ).not.toContain( 'allergies' );
	} );
} );
