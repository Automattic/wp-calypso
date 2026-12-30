/**
 * @vitest-environment jsdom
 */
import { createPreviewSiteGuestLink, fetchClaimablePreviewSite } from '@automattic/api-core';
import config from '@automattic/calypso-config';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import { usePreviewSite } from '../use-preview-site';
import type { ReactNode } from 'react';

vi.mock( '@automattic/api-core', async ( importOriginal ) => ( {
	...( await importOriginal< typeof import( '@automattic/api-core' ) >() ),
	createPreviewSiteGuestLink: vi.fn(),
	fetchClaimablePreviewSite: vi.fn(),
} ) );

const render = ( ...args: Parameters< typeof usePreviewSite > ) => {
	const client = new QueryClient();
	return renderHook( () => usePreviewSite( ...args ), {
		wrapper: ( { children }: { children: ReactNode } ) => (
			<QueryClientProvider client={ client }>{ children }</QueryClientProvider>
		),
	} );
};

const UNLAUNCHED = {
	ID: 123,
	name: 'Rise & Shine',
	URL: 'https://rise.wpcomstaging.com',
	launch_status: 'unlaunched',
};

describe( 'usePreviewSite', () => {
	beforeEach( () => {
		vi.mocked( fetchClaimablePreviewSite ).mockReset();
		vi.mocked( createPreviewSiteGuestLink ).mockReset().mockResolvedValue( {
			guest_url: 'https://rise.wpcomstaging.com/?wpcom_preview_guest=1',
			expires_at: '',
		} );
		config.enable( 'checkout/claim-preview' );
	} );

	it( 'returns the preview to claim', async () => {
		vi.mocked( fetchClaimablePreviewSite ).mockResolvedValue( UNLAUNCHED );
		const { result } = render( 123 );

		expect( result.current.isLoading ).toBe( true );
		await waitFor( () =>
			expect( result.current.previewSite ).toEqual( {
				blogId: 123,
				title: 'Rise & Shine',
				address: 'rise.wpcomstaging.com',
				url: 'https://rise.wpcomstaging.com',
			} )
		);
	} );

	it( 'lets checkout go on without a preview it cannot read', async () => {
		vi.mocked( fetchClaimablePreviewSite ).mockRejectedValue( { error: 'unknown_blog' } );
		const { result } = render( 123 );

		await waitFor( () => expect( result.current.isLoading ).toBe( false ) );
		expect( result.current.previewSite ).toBeUndefined();
	} );

	it( 'does not show, or lead to, a site this browser cannot claim', async () => {
		vi.mocked( createPreviewSiteGuestLink ).mockRejectedValue( { code: 'preview_site_not_found' } );
		vi.mocked( fetchClaimablePreviewSite ).mockResolvedValue( UNLAUNCHED );
		const { result } = render( 123 );

		await waitFor( () => expect( result.current.isLoading ).toBe( false ) );
		expect( result.current.previewSite ).toBeUndefined();
	} );

	it.each( [ 'preview_site_not_ready', 'preview_site_rate_limited' ] )(
		'shows a preview it can claim when there is no guest link: %s',
		async ( code ) => {
			vi.mocked( createPreviewSiteGuestLink ).mockRejectedValue( { code } );
			vi.mocked( fetchClaimablePreviewSite ).mockResolvedValue( UNLAUNCHED );
			const { result } = render( 123 );

			await waitFor( () => expect( result.current.previewSite?.blogId ).toBe( 123 ) );
		}
	);

	it.each( [
		'https://example.com',
		'https://wpcomstaging.com.example.com',
		'https://notwpcomstaging.com',
		'http://rise.wpcomstaging.com',
	] )( 'does not show, or lead to, a preview at %s', async ( URL ) => {
		vi.mocked( fetchClaimablePreviewSite ).mockResolvedValue( { ...UNLAUNCHED, URL } );
		const { result } = render( 123 );

		await waitFor( () => expect( result.current.isLoading ).toBe( false ) );
		expect( result.current.previewSite ).toBeUndefined();
	} );

	it( 'shows a preview that is still at its wordpress.com address', async () => {
		vi.mocked( fetchClaimablePreviewSite ).mockResolvedValue( {
			...UNLAUNCHED,
			URL: 'https://rise.wordpress.com',
		} );
		const { result } = render( 123 );

		await waitFor( () =>
			expect( result.current.previewSite?.address ).toBe( 'rise.wordpress.com' )
		);
	} );

	it( 'does not offer a launched site, which is no preview', async () => {
		vi.mocked( fetchClaimablePreviewSite ).mockResolvedValue( {
			ID: 123,
			name: 'Someone else’s site',
			URL: 'https://example.com',
			launch_status: 'launched',
		} );
		const { result } = render( 123 );

		await waitFor( () => expect( result.current.isLoading ).toBe( false ) );
		expect( result.current.previewSite ).toBeUndefined();
	} );

	it( 'shows no preview without the flag, and does not look for it', () => {
		config.disable( 'checkout/claim-preview' );
		const { result } = render( 123 );

		expect( result.current ).toEqual( { previewSite: undefined, isLoading: false } );
		expect( fetchClaimablePreviewSite ).not.toHaveBeenCalled();
	} );

	it( 'asks for nothing without a preview', () => {
		expect( render( undefined ).result.current.isLoading ).toBe( false );
		expect( fetchClaimablePreviewSite ).not.toHaveBeenCalled();
	} );
} );
