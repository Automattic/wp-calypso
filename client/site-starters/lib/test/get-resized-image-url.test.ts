import { getResizedImageSrcSet, getResizedImageUrl } from '../get-resized-image-url';

describe( 'getResizedImageUrl', () => {
	it( 'sets the width on a WordPress.com attachment URL', () => {
		expect(
			getResizedImageUrl(
				'https://example.files.wordpress.com/2026/12/cover.png?w=1600&h=1000',
				800
			)
		).toBe( 'https://example.files.wordpress.com/2026/12/cover.png?w=800' );
	} );

	it( 'resizes an external image through Photon', () => {
		expect( getResizedImageUrl( 'https://example.org/cover.png', 400 ) ).toMatch(
			/^https:\/\/i[0-2]\.wp\.com\/example\.org\/cover\.png\?(ssl=1&)?w=400$/
		);
	} );

	it.each( [ '/cover.png', 'data:image/png;base64,AAAA' ] )(
		'returns null for %s, which has no host to resize on',
		( url ) => {
			expect( getResizedImageUrl( url, 400 ) ).toBeNull();
		}
	);

	it( 'returns null when the image cannot be made safe', () => {
		expect( getResizedImageUrl( 'https://example.org/cover.svg', 400 ) ).toBeNull();
	} );
} );

describe( 'getResizedImageSrcSet', () => {
	it( 'lists one candidate per width', () => {
		expect(
			getResizedImageSrcSet( 'https://example.files.wordpress.com/cover.png', [ 400, 800 ] )
		).toBe(
			'https://example.files.wordpress.com/cover.png?w=400 400w, https://example.files.wordpress.com/cover.png?w=800 800w'
		);
	} );

	it( 'returns undefined when the image cannot be resized', () => {
		expect( getResizedImageSrcSet( 'https://example.org/cover.svg', [ 400 ] ) ).toBeUndefined();
	} );
} );
