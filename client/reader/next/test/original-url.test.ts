/**
 * @vitest-environment jsdom
 * @vitest-environment-options { "url": "https://wordpress.com/reader/next" }
 */
import { getOriginalUrl, getSandbox } from '../original-url';

const FRAME_QUERY = '?iframe=true&theme_preview=true';

describe( 'getOriginalUrl', () => {
	afterEach( () => {
		Reflect.deleteProperty( HTMLIFrameElement.prototype, 'credentialless' );
	} );

	test( 'never frames a page on our own domain', () => {
		expect( getOriginalUrl( { URL: 'https://wordpress.com/blog/1' } ) ).toBeNull();
	} );

	test( 'frames a site that shares our cookies only where it can’t read them', () => {
		const post = { URL: 'https://blog.wordpress.com/1' };
		expect( getOriginalUrl( post ) ).toBeNull();

		Object.defineProperty( HTMLIFrameElement.prototype, 'credentialless', {
			value: false,
			configurable: true,
		} );
		expect( getOriginalUrl( post ) ).toBe( post.URL + FRAME_QUERY );
	} );

	test( 'frames a page on another domain', () => {
		const post = { URL: 'https://blog.example/1' };
		expect( getOriginalUrl( post ) ).toBe( post.URL + FRAME_QUERY );
	} );
} );

describe( 'getSandbox', () => {
	test( 'lets a page keep its domain only when that’s known not to be ours', () => {
		expect( getSandbox( true ) ).toContain( 'allow-same-origin' );
		expect( getSandbox( false ) ).not.toContain( 'allow-same-origin' );
	} );
} );
