import { vi } from 'vitest';
import wpcom from 'calypso/lib/wp';
import {
	AnonymousPreviewRequestError,
	createAnonymousPreview,
	toLocalClaimUrl,
} from '../anonymous-preview';

vi.mock( 'calypso/lib/wp', () => ( {
	default: { req: { post: vi.fn(), get: vi.fn() } },
} ) );

const REPLY = {
	blog_id: 123,
	site_url: 'https://example.wpcomstaging.com',
	status: 'setting_up',
	preview_url: 'https://example.wpcomstaging.com/?share=abc',
	expires_at: '2027-01-13T10:00:00Z',
	claim_secret: 'secret',
	claim_url: 'https://wordpress.com/setup/claim-preview?site=123#claim=secret',
};

const refuse = ( error: Record< string, unknown > ) =>
	vi.mocked( wpcom.req.post ).mockRejectedValueOnce( error );

const reasonFor = async () => {
	try {
		await createAnonymousPreview( 'A bakery' );
	} catch ( error ) {
		return error instanceof AnonymousPreviewRequestError ? error.reason : error;
	}
	return null;
};

describe( 'toLocalClaimUrl', () => {
	it( 'opens a wordpress.com claim link on this host', () => {
		expect( toLocalClaimUrl( REPLY.claim_url ) ).toBe(
			'/setup/claim-preview?site=123#claim=secret'
		);
	} );

	it( 'leaves any other link alone', () => {
		const url = 'https://wpcalypso.wordpress.com/setup/claim-preview?site=123#claim=secret';
		expect( toLocalClaimUrl( url ) ).toBe( url );
		expect( toLocalClaimUrl( '/setup/claim-preview?site=1#claim=x' ) ).toBe(
			'/setup/claim-preview?site=1#claim=x'
		);
	} );
} );

describe( 'createAnonymousPreview', () => {
	beforeEach( () => vi.clearAllMocks() );

	it( 'posts the prompt and reads the contract reply', async () => {
		vi.mocked( wpcom.req.post ).mockResolvedValueOnce( REPLY );

		await expect( createAnonymousPreview( 'A bakery' ) ).resolves.toEqual( {
			blogId: 123,
			siteUrl: REPLY.site_url,
			status: 'setting_up',
			previewUrl: REPLY.preview_url,
			expiresAt: REPLY.expires_at,
			claimUrl: '/setup/claim-preview?site=123#claim=secret',
		} );
		expect( wpcom.req.post ).toHaveBeenCalledWith(
			{ path: '/wow-funnel/preview-sites/anonymous', apiNamespace: 'wpcom/v2' },
			{ prompt: 'A bakery' }
		);
	} );

	it.each( [
		[ 'rate_limited', { statusCode: 429, error: 'preview_site_rate_limited' } ],
		[ 'unavailable', { statusCode: 404, error: 'rest_no_route' } ],
		[ 'unavailable', { statusCode: 503, error: 'preview_site_app_unavailable' } ],
		[ 'failed', { statusCode: 500, error: 'internal_server_error' } ],
	] )( 'explains a refusal as %s', async ( reason, error ) => {
		refuse( error );
		await expect( reasonFor() ).resolves.toBe( reason );
	} );

	it( 'takes a preview still setting up, before it has a share link', async () => {
		vi.mocked( wpcom.req.post ).mockResolvedValueOnce( {
			...REPLY,
			preview_url: null,
			expires_at: null,
		} );

		await expect( createAnonymousPreview( 'A bakery' ) ).resolves.toMatchObject( {
			status: 'setting_up',
			previewUrl: null,
			expiresAt: null,
		} );
	} );

	it( 'refuses a reply without a claim link', async () => {
		vi.mocked( wpcom.req.post ).mockResolvedValueOnce( { ...REPLY, claim_url: undefined } );
		await expect( reasonFor() ).resolves.toBe( 'failed' );
	} );
} );
