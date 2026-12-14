/**
 * @vitest-environment jsdom
 */
import { canUseAutomaticGoBack } from '..';

describe( 'canUseAutomaticGoBack', () => {
	const originalDocument = document;

	beforeEach( () => {
		Object.defineProperty( document, 'referrer', {
			value: 'https://example.com',
			writable: true,
			configurable: true,
		} );
	} );

	afterEach( () => {
		Object.defineProperty( document, 'referrer', {
			value: originalDocument,
		} );
	} );

	it( 'returns true when the referrer is the same domain', () => {
		expect( canUseAutomaticGoBack() ).toBe( true );
	} );

	it( 'returns false when the referrer is not the same domain', () => {
		( window.document as any ).referrer = 'https://another-domain.com';

		expect( canUseAutomaticGoBack() ).toBe( false );
	} );
} );
