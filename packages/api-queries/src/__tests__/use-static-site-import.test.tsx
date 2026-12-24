import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import nock from 'nock';
import { useStaticSiteImport } from '../use-static-site-import';

const SITE_ID = 42;
const SESSION_ID = 'abc123';

const session = ( state: string, extra = {} ) => ( {
	session_id: SESSION_ID,
	status: 'new',
	state,
	source_digest: 'digest',
	preview_summary: { pages: 12 },
	site_url: '',
	...extra,
} );

function renderStaticSiteImport(
	queryClient = new QueryClient( { defaultOptions: { queries: { retry: false } } } )
) {
	return renderHook( () => useStaticSiteImport( SITE_ID, SESSION_ID, { approve: false } ), {
		wrapper: ( { children }: { children: React.ReactNode } ) => (
			<QueryClientProvider client={ queryClient }>{ children }</QueryClientProvider>
		),
	} );
}

describe( 'useStaticSiteImport', () => {
	afterEach( () => nock.cleanAll() );

	it( 'leaves the destination alone when asked not to approve', async () => {
		const sessionRequest = nock( 'https://public-api.wordpress.com' )
			.get( `/wpcom/v2/static-site-import-session/${ SESSION_ID }` )
			.query( true )
			.reply( 200, session( 'capturing' ) );
		const approve = nock( 'https://public-api.wordpress.com' )
			.post( `/wpcom/v2/static-site-import-session/${ SESSION_ID }/approve` )
			.reply( 409, { code: 'static_site_import_session_not_ready', message: 'Not ready.' } );

		const { result } = renderStaticSiteImport();

		await waitFor( () => expect( result.current?.session?.state ).toBe( 'capturing' ) );
		expect( sessionRequest.isDone() ).toBe( true );
		expect( approve.isDone() ).toBe( false );
	} );

	it( 'keeps looking up the preview while a list read before the build refreshes', async () => {
		const shareUrl = 'https://busybears.wpcomstaging.com/?share=code';
		nock( 'https://public-api.wordpress.com' )
			.get( `/wpcom/v2/static-site-import-session/${ SESSION_ID }` )
			.query( true )
			.reply( 200, session( 'finished', { site_url: 'https://busybears.wordpress.com' } ) );
		// The refreshed list stays pending until the test has seen the lookup still running.
		const { promise: listReleased, resolve: releaseList } = Promise.withResolvers< void >();
		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/wow-funnel/pending' )
			.query( true )
			.reply( async () => {
				await listReleased;
				return [
					200,
					{
						pending: false,
						preview_sites: [
							{ blog_id: SITE_ID, site_slug: 'busybears.wordpress.com', share_url: shareUrl },
						],
					},
				];
			} );
		const queryClient = new QueryClient( {
			defaultOptions: { queries: { retry: false } },
		} );
		queryClient.setQueryData( [ 'wow-funnel', 'pending' ], { pending: false } );

		const { result } = renderStaticSiteImport( queryClient );

		await waitFor( () => expect( result.current?.status ).toBe( 'finished' ) );
		expect( result.current ).toMatchObject( { isLookingUpPreview: true } );
		releaseList();
		await waitFor( () =>
			expect( result.current ).toMatchObject( {
				previewUrl: shareUrl,
				isLookingUpPreview: false,
			} )
		);
	} );
} );
