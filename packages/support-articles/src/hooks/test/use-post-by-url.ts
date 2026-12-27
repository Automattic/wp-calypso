import { recordTracksEvent } from '@automattic/calypso-analytics';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import React from 'react';
import { vi } from 'vitest';
import wpcomRequest from 'wpcom-proxy-request';
import { usePostByUrl } from '../use-post-by-url';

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

	return renderHook( () => usePostByUrl( url, 'dashboard' ), { wrapper } );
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

	it( 'loads a doc from WooCommerce.com there, telling apart docs with the same slug', async () => {
		jsdom.reconfigure( { url: 'https://woocommerce.com/my-account/' } );
		vi.stubGlobal(
			'fetch',
			vi.fn().mockResolvedValue( {
				ok: true,
				json: async () => [
					wooDoc( 'name-your-price/settings', 1 ),
					wooDoc( 'groups/settings', 2 ),
				],
			} )
		);
		const { result } = renderPostByUrl( 'https://woocommerce.com/document/groups/settings/#roles' );

		await waitFor( () => expect( result.current.data?.ID ).toBe( 2 ) );

		expect( mockedRequest ).not.toHaveBeenCalled();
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
