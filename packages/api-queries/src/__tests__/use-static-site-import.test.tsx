import { QueryClient, QueryClientProvider, focusManager } from '@tanstack/react-query';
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
	connectable_domain: 'busybearscleaning.com',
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
		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/wow-funnel/pending' )
			.query( true )
			.delay( 100 )
			.reply( 200, {
				pending: false,
				preview_sites: [
					{ blog_id: SITE_ID, site_slug: 'busybears.wordpress.com', share_url: shareUrl },
				],
			} );
		const queryClient = new QueryClient( {
			defaultOptions: { queries: { retry: false } },
		} );
		queryClient.setQueryData( [ 'wow-funnel', 'pending' ], { pending: false } );

		const { result } = renderStaticSiteImport( queryClient );

		await waitFor( () => expect( result.current?.status ).toBe( 'finished' ) );
		expect( result.current ).toMatchObject( { isPreview: false, isLookingUpPreview: true } );
		await waitFor( () =>
			expect( result.current ).toMatchObject( {
				isPreview: true,
				previewUrl: shareUrl,
				isLookingUpPreview: false,
			} )
		);
	} );

	it( 'stays off the lookup when the list refetches as the tab comes back into view', async () => {
		nock( 'https://public-api.wordpress.com' )
			.get( `/wpcom/v2/static-site-import-session/${ SESSION_ID }` )
			.query( true )
			.reply( 200, session( 'finished', { site_url: 'https://busybears.wordpress.com' } ) );
		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/wow-funnel/pending' )
			.query( true )
			.reply( 200, { pending: false, preview_sites: [] } );
		const queryClient = new QueryClient( {
			defaultOptions: { queries: { retry: false } },
		} );

		const { result } = renderStaticSiteImport( queryClient );

		await waitFor( () =>
			expect( result.current ).toMatchObject( {
				status: 'finished',
				isPreview: false,
				isLookingUpPreview: false,
			} )
		);

		const refetch = nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/wow-funnel/pending' )
			.query( true )
			.delay( 100 )
			.reply( 200, { pending: false, preview_sites: [] } );
		focusManager.setFocused( false );
		focusManager.setFocused( true );

		await waitFor( () =>
			expect( queryClient.isFetching( { queryKey: [ 'wow-funnel' ] } ) ).toBe( 1 )
		);
		expect( result.current ).toMatchObject( { isLookingUpPreview: false } );
		await waitFor( () => expect( refetch.isDone() ).toBe( true ) );
		focusManager.setFocused( undefined );
	} );
} );
