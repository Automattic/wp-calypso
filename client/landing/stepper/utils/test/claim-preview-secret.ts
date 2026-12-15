/**
 * @vitest-environment jsdom
 */
import {
	clearClaimSecret,
	getClaimBlogId,
	getClaimSecret,
	stashClaimSecretFromUrl,
} from '../claim-preview-secret';

describe( 'claim-preview-secret', () => {
	beforeEach( () => {
		window.sessionStorage.clear();
		window.history.replaceState( null, '', '/setup/claim-preview' );
	} );

	it( 'moves the secret from the fragment into session storage and out of the address', () => {
		window.history.replaceState( null, '', '/setup/claim-preview?site=123#claim=s3cr%2Bt' );

		stashClaimSecretFromUrl();

		expect( getClaimSecret( 123 ) ).toBe( 's3cr+t' );
		expect( window.location.hash ).toBe( '' );
		expect( window.location.search ).toBe( '?site=123' );
	} );

	it( 'keeps a stored secret when the page loads again without one', () => {
		window.history.replaceState( null, '', '/setup/claim-preview?site=123#claim=first' );
		stashClaimSecretFromUrl();

		window.history.replaceState( null, '', '/setup/claim-preview?site=123' );
		stashClaimSecretFromUrl();

		expect( getClaimSecret( 123 ) ).toBe( 'first' );
	} );

	it( 'keeps secrets apart by preview', () => {
		window.history.replaceState( null, '', '/setup/claim-preview?site=123#claim=one' );
		stashClaimSecretFromUrl();

		expect( getClaimSecret( 456 ) ).toBeNull();
	} );

	it( 'clears a secret', () => {
		window.history.replaceState( null, '', '/setup/claim-preview?site=123#claim=one' );
		stashClaimSecretFromUrl();

		clearClaimSecret( 123 );

		expect( getClaimSecret( 123 ) ).toBeNull();
	} );

	it( 'reads only a positive whole blog ID', () => {
		expect( getClaimBlogId( '?site=123' ) ).toBe( 123 );
		expect( getClaimBlogId( '?site=abc' ) ).toBeNull();
		expect( getClaimBlogId( '?site=-1' ) ).toBeNull();
		expect( getClaimBlogId( '' ) ).toBeNull();
	} );
} );
