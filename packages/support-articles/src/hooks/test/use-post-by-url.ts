import { recordTracksEvent } from '@automattic/calypso-analytics';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import React from 'react';
import { vi } from 'vitest';
import wpcomRequest from 'wpcom-proxy-request';
import { useLoadedPost, usePostByUrl } from '../use-post-by-url';

vi.mock( 'wpcom-proxy-request', () => ( {
	default: vi.fn(),
	canAccessWpcomApis: () => true,
} ) );

vi.mock( '@automattic/calypso-analytics', () => ( {
	recordTracksEvent: vi.fn(),
} ) );

const mockedRequest = vi.mocked( wpcomRequest );
const mockedRecordTracksEvent = vi.mocked( recordTracksEvent );

function renderPostByUrl( url: string ) {
	const queryClient = new QueryClient( { defaultOptions: { queries: { retry: false } } } );
	const wrapper = ( { children }: { children: React.ReactNode } ) =>
		React.createElement( QueryClientProvider, { client: queryClient }, children );

	return renderHook(
		() => ( { ...usePostByUrl( url, 'dashboard' ), loadedPost: useLoadedPost( url ) } ),
		{ wrapper }
	);
}

const PAGE_URL = window.location.href;

const wooDoc = ( path: string, id: number ) => ( {
	id,
	slug: 'settings',
	link: `https://woocommerce.com/document/${ path }/`,
	title: { rendered: 'Settings' },
	content: { rendered: '<p>Doc</p>' },
} );

describe( 'usePostByUrl', () => {
	beforeEach( () => vi.clearAllMocks() );

	afterEach( () => {
		vi.unstubAllGlobals();
		jsdom.reconfigure( { url: PAGE_URL } );
	} );

	it.each( [
		[ 'the only doc with its slug', 'name-your-price/settings', 1, [ 'per_page=1&' ] ],
		[
			'a doc that shares its slug',
			'groups/settings',
			2,
			[ 'per_page=1&', 'per_page=100&_fields=id,link', '/2?' ],
		],
	] )( 'loads %s from WooCommerce.com there', async ( _, path, id, requests ) => {
		jsdom.reconfigure( { url: 'https://woocommerce.com/my-account/' } );
		const docs = [ wooDoc( 'name-your-price/settings', 1 ), wooDoc( 'groups/settings', 2 ) ];
		const fetchMock = vi.fn( async ( url: string ) => {
			const byId = url.match( /documentation\/(\d+)\?/ );
			const found = byId ? docs.find( ( doc ) => doc.id === Number( byId[ 1 ] ) ) : docs;
			return {
				ok: true,
				json: async () => ( url.includes( 'per_page=1&' ) ? [ docs[ 0 ] ] : found ),
			};
		} );
		vi.stubGlobal( 'fetch', fetchMock );
		const { result } = renderPostByUrl( `https://woocommerce.com/document/${ path }/#roles` );

		await waitFor( () => expect( result.current.data?.ID ).toBe( id ) );

		expect( mockedRequest ).not.toHaveBeenCalled();
		// One doc with its content, then the others without it, then the one at this address.
		expect( fetchMock.mock.calls.map( ( [ url ] ) => url ) ).toEqual(
			requests.map( ( part ) => expect.stringContaining( part ) )
		);
		expect( fetchMock.mock.calls[ 0 ][ 0 ] ).toContain( '?slug=settings&' );
		expect( result.current.loadedPost?.URL ).toBe( `https://woocommerce.com/document/${ path }/` );
	} );

	it( 'fails when WooCommerce.com has no doc at that address', async () => {
		jsdom.reconfigure( { url: 'https://woocommerce.com/my-account/' } );
		vi.stubGlobal(
			'fetch',
			vi.fn().mockResolvedValue( {
				ok: true,
				json: async () => [ wooDoc( 'name-your-price/settings', 1 ) ],
			} )
		);
		const { result } = renderPostByUrl( 'https://woocommerce.com/document/settings/' );

		await waitFor( () => expect( result.current.isError ).toBe( true ) );

		expect( result.current.error ).toMatchObject( { code: 'woo_doc_not_found', status: 404 } );
		expect( result.current.loadedPost ).toBeUndefined();
		expect( mockedRecordTracksEvent ).toHaveBeenCalledWith(
			'calypso_helpcenter_post_by_url_error',
			expect.objectContaining( { error_code: 'woo_doc_not_found', error_status: 404 } )
		);
	} );

	it( 'records the error once no matter how often the component re-renders', async () => {
		mockedRequest.mockRejectedValue( {
			code: 'invalid_post',
			message: 'Post not found',
			status: 404,
		} );
		const { result, rerender } = renderPostByUrl( 'https://wordpress.com/support/missing/' );

		await waitFor( () => expect( result.current.isError ).toBe( true ) );
		rerender();
		rerender();
		rerender();

		expect( mockedRecordTracksEvent ).toHaveBeenCalledTimes( 1 );
		expect( mockedRecordTracksEvent ).toHaveBeenCalledWith(
			'calypso_helpcenter_post_by_url_error',
			expect.objectContaining( {
				section: 'dashboard',
				post_url: 'https://wordpress.com/support/missing/',
				error_code: 'invalid_post',
				error_message: 'Post not found',
				error_status: 404,
			} )
		);
	} );

	it( 'does not record anything when the post loads', async () => {
		mockedRequest.mockResolvedValue( { ID: 1, content: '' } );
		const { result } = renderPostByUrl( 'https://wordpress.com/support/found/' );

		await waitFor( () => expect( result.current.isSuccess ).toBe( true ) );

		expect( mockedRecordTracksEvent ).not.toHaveBeenCalled();
	} );
} );
