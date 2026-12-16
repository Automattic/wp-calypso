/**
 * @vitest-environment jsdom
 */
import {
	getAnonymousPreview,
	getAnonymousPreviewErrorReason,
	rememberAnonymousPreview,
	toAnonymousPreview,
	toLocalClaimUrl,
} from '../anonymous-preview';
import type { AnonymousPreviewSite } from '@automattic/api-core';

const REPLY: AnonymousPreviewSite = {
	blog_id: 123,
	site_url: 'https://example.wpcomstaging.com',
	status: 'setting_up',
	preview_url: 'https://example.wpcomstaging.com/?share=abc',
	expires_at: '2027-01-13T10:00:00Z',
	claim_url: 'https://wordpress.com/setup/claim-preview?site=123',
};

const wpError = ( statusCode: number, error: string ) =>
	Object.assign( new Error( error ), { status: statusCode, statusCode, error } );

describe( 'toLocalClaimUrl', () => {
	it( 'opens a wordpress.com claim link on this host', () => {
		expect( toLocalClaimUrl( REPLY.claim_url ) ).toBe( '/setup/claim-preview?site=123' );
	} );

	it( 'leaves any other link alone', () => {
		const url = 'https://wpcalypso.wordpress.com/setup/claim-preview?site=123#claim=secret';
		expect( toLocalClaimUrl( url ) ).toBe( url );
		expect( toLocalClaimUrl( '/setup/claim-preview?site=1#claim=x' ) ).toBe(
			'/setup/claim-preview?site=1#claim=x'
		);
	} );

	it( 'refuses a claim link that is not an https link or a path', () => {
		expect( toLocalClaimUrl( 'javascript:alert(1)' ) ).toBeNull();
		expect( toLocalClaimUrl( '//evil.example/setup' ) ).toBeNull();
		expect( toLocalClaimUrl( 'http://wordpress.com/setup/claim-preview' ) ).toBeNull();
	} );
} );

describe( 'toAnonymousPreview', () => {
	it( 'reads the contract reply', () => {
		expect( toAnonymousPreview( REPLY ) ).toEqual( {
			blogId: 123,
			siteUrl: REPLY.site_url,
			status: 'setting_up',
			previewUrl: REPLY.preview_url,
			expiresAt: REPLY.expires_at,
			claimUrl: '/setup/claim-preview?site=123',
		} );
	} );

	it( 'takes a preview still setting up, before it has a share link', () => {
		expect( toAnonymousPreview( { ...REPLY, preview_url: null, expires_at: null } ) ).toMatchObject(
			{ status: 'setting_up', previewUrl: null, expiresAt: null }
		);
	} );

	it( 'drops a share link that is not https', () => {
		expect( toAnonymousPreview( { ...REPLY, preview_url: 'javascript:alert(1)' } ) ).toMatchObject(
			{ previewUrl: null }
		);
	} );

	it( 'refuses a reply without a claim link to open', () => {
		expect( toAnonymousPreview( { ...REPLY, claim_url: '' } ) ).toBeNull();
		expect( toAnonymousPreview( { ...REPLY, claim_url: 'javascript:alert(1)' } ) ).toBeNull();
	} );
} );

describe( 'getAnonymousPreviewErrorReason', () => {
	it.each( [
		[ 'rate_limited', wpError( 429, 'preview_site_rate_limited' ) ],
		[ 'unavailable', wpError( 404, 'rest_no_route' ) ],
		[ 'unavailable', wpError( 503, 'preview_site_app_unavailable' ) ],
		[ 'failed', wpError( 500, 'internal_server_error' ) ],
		[ 'failed', new Error( 'offline' ) ],
	] )( 'explains a refusal as %s', ( reason, error ) => {
		expect( getAnonymousPreviewErrorReason( error ) ).toBe( reason );
	} );
} );

describe( 'rememberAnonymousPreview', () => {
	afterEach( () => rememberAnonymousPreview( null ) );

	it( 'keeps the preview for this tab, so a reload still finds it', () => {
		const preview = toAnonymousPreview( REPLY );
		expect( preview ).not.toBeNull();
		rememberAnonymousPreview( { preview: preview!, prompt: 'A bakery' } );

		expect( window.sessionStorage.getItem( 'anonymous-preview' ) ).not.toBeNull();
		expect( getAnonymousPreview() ).toEqual( { preview, prompt: 'A bakery' } );
	} );

	it( 'forgets it', () => {
		rememberAnonymousPreview( null );
		expect( getAnonymousPreview() ).toBeNull();
	} );
} );
