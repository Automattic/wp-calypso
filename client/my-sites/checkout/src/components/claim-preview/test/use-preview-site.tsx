/**
 * @vitest-environment jsdom
 */
import { fetchClaimablePreviewSite } from '@automattic/api-core';
import config from '@automattic/calypso-config';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import { getSamplePreview } from '../sample-previews';
import { usePreviewSite } from '../use-preview-site';
import type { ReactNode } from 'react';

vi.mock( '@automattic/api-core', async ( importOriginal ) => ( {
	...( await importOriginal< typeof import( '@automattic/api-core' ) >() ),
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

describe( 'usePreviewSite', () => {
	beforeEach( () => {
		vi.mocked( fetchClaimablePreviewSite ).mockReset();
		config.enable( 'checkout/claim-preview-samples' );
	} );

	it( 'returns the preview to claim', async () => {
		vi.mocked( fetchClaimablePreviewSite ).mockResolvedValue( {
			ID: 123,
			name: 'Rise & Shine',
			URL: 'https://rise.wpcomstaging.com',
			launch_status: 'unlaunched',
		} );
		const { result } = render( 123, undefined );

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
		const { result } = render( 123, undefined );

		await waitFor( () => expect( result.current.isLoading ).toBe( false ) );
		expect( result.current.previewSite ).toBeUndefined();
	} );

	it( 'does not offer a launched site, which is no preview', async () => {
		vi.mocked( fetchClaimablePreviewSite ).mockResolvedValue( {
			ID: 123,
			name: 'Someone else’s site',
			URL: 'https://example.com',
			launch_status: 'launched',
		} );
		const { result } = render( 123, undefined );

		await waitFor( () => expect( result.current.isLoading ).toBe( false ) );
		expect( result.current.previewSite ).toBeUndefined();
	} );

	it( 'asks for nothing without a preview, or with a sample', () => {
		expect( render( undefined, undefined ).result.current.isLoading ).toBe( false );
		expect( render( 1, getSamplePreview( 1 ) ).result.current.previewSite?.title ).toBe(
			'Jean-Luc Pâtisserie'
		);
		expect( fetchClaimablePreviewSite ).not.toHaveBeenCalled();
	} );

	it( 'has no samples, whose payment is pretend, without their flag', () => {
		config.disable( 'checkout/claim-preview-samples' );
		expect( getSamplePreview( 1 ) ).toBeUndefined();
	} );

	it( 'has no sample for a real preview', () => {
		expect( getSamplePreview( 123456789 ) ).toBeUndefined();
	} );
} );
