/**
 * @vitest-environment node
 */
import { safeImageUrl } from '../';

describe( 'safeImageUrl() in Node', () => {
	test( 'should make a blob url safe', () => {
		const originalUrl = 'blob:http://example.com/ddd1d6b0-f31b-4937-ae9e-97f1d660cf71';
		const expectedUrl = 'https://i0.wp.com/http//example.com/ddd1d6b0-f31b-4937-ae9e-97f1d660cf71';
		expect( safeImageUrl( originalUrl ) ).toEqual( expectedUrl );
	} );

	test( 'should ignore a relative url', () => {
		expect( safeImageUrl( '/foo' ) ).toEqual( '/foo' );
	} );

	test( 'should ignore a data url', () => {
		const dataImageUrl =
			'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
		expect( safeImageUrl( dataImageUrl ) ).toEqual( dataImageUrl );
	} );

	test( 'should make a non-wpcom protocol relative url safe', () => {
		expect( safeImageUrl( '//example.com/foo' ) ).toBe( 'https://i0.wp.com/example.com/foo?ssl=1' );
	} );
} );
