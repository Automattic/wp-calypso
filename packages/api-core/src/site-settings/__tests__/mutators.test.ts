import { vi } from 'vitest';
import { wpcom } from '../../wpcom-fetcher';
import { uploadAndSetSiteIcon } from '../mutators';

vi.mock( '../../wpcom-fetcher', () => ( { wpcom: { req: { post: vi.fn() } } } ) );

describe( 'uploadAndSetSiteIcon', () => {
	const post = vi.mocked( wpcom.req.post );

	afterEach( () => post.mockReset() );

	it( 'uploads the file, then sets only the site icon to the new media ID', async () => {
		const file = new File( [ 'icon' ], 'icon.png', { type: 'image/png' } );
		post.mockResolvedValueOnce( { media: [ { ID: 55, URL: 'https://example.com/icon.png' } ] } );
		post.mockResolvedValueOnce( {} );

		await expect( uploadAndSetSiteIcon( 123, file ) ).resolves.toBe( 55 );

		expect( post ).toHaveBeenNthCalledWith(
			1,
			expect.objectContaining( {
				path: '/sites/123/media/new',
				formData: [ [ 'media[]', file ] ],
			} )
		);
		expect( post ).toHaveBeenNthCalledWith(
			2,
			expect.objectContaining( { path: '/sites/123/settings', apiNamespace: 'wp/v2' } ),
			{ site_icon: 55 }
		);
	} );

	it( 'does not change the site icon when the upload returns no media', async () => {
		post.mockResolvedValueOnce( { media: [] } );

		await expect( uploadAndSetSiteIcon( 123, new File( [ 'x' ], 'x.png' ) ) ).rejects.toThrow();
		expect( post ).toHaveBeenCalledTimes( 1 );
	} );
} );
