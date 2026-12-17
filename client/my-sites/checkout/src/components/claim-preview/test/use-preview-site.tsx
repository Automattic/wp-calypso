/**
 * @vitest-environment jsdom
 */
import { fetchClaimablePreviewSite } from '@automattic/api-core';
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
	} );

	it( 'returns the preview this browser can claim', async () => {
		vi.mocked( fetchClaimablePreviewSite ).mockResolvedValue( {
			blog_id: 123,
			title: 'Rise & Shine',
			site_url: 'https://rise.wpcomstaging.com',
			status: 'ready',
			preview_url: 'https://rise.wpcomstaging.com/?share=abc',
		} );
		const { result } = render( 123, undefined );

		expect( result.current.isLoading ).toBe( true );
		await waitFor( () =>
			expect( result.current.previewSite ).toEqual( {
				title: 'Rise & Shine',
				address: 'rise.wpcomstaging.com',
				previewUrl: 'https://rise.wpcomstaging.com/?share=abc',
			} )
		);
	} );

	it( 'lets checkout go on without a preview it cannot read', async () => {
		vi.mocked( fetchClaimablePreviewSite ).mockRejectedValue( { code: 'rest_no_route' } );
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

	it( 'has no sample for a real preview', () => {
		expect( getSamplePreview( 123456789 ) ).toBeUndefined();
	} );
} );
