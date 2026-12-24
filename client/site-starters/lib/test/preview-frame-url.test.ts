import { getPreviewFrameUrl } from '../preview-frame-url';

describe( 'getPreviewFrameUrl', () => {
	it( 'adds the flags that hide the admin bar, banners, cookie notice and plan badge', () => {
		const url = new URL(
			getPreviewFrameUrl( 'https://example.wpcomstaging.com/?share=abc' ) ?? ''
		);

		expect( url.searchParams.get( 'share' ) ).toBe( 'abc' );
		[ 'iframe', 'preview', 'hide_banners', 'theme_preview', 'hide_claim' ].forEach( ( flag ) =>
			expect( url.searchParams.get( flag ) ).toBe( 'true' )
		);
	} );
} );

describe( 'getPreviewFrameUrl with an address it can’t frame', () => {
	it.each( [ '/relative', 'not a url', 'http://example.com/', 'javascript:alert(1)' ] )(
		'returns nothing for %s',
		( previewUrl ) => {
			expect( getPreviewFrameUrl( previewUrl ) ).toBeUndefined();
		}
	);
} );
