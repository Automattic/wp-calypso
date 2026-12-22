/** @vitest-environment jsdom */

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { screen } from '@testing-library/react';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import ConversionSummary from '../conversion-summary';

function renderSummary( customData = {} ) {
	const queryClient = new QueryClient();
	return renderWithProvider(
		<QueryClientProvider client={ queryClient }>
			<ConversionSummary
				siteId={ 123 }
				importerEngine="substack"
				fromSite="example.substack.com"
				importerStatus={ {
					importerId: 'import-1',
					customData: {
						postsNumber: 5,
						attachmentsNumber: 2,
						...customData,
					},
				} }
			/>
		</QueryClientProvider>
	);
}

describe( 'Newsletter ConversionSummary failed images guidance', () => {
	it.each( [
		[ 1, /We couldn't download 1 image from your original site\./, /upload it to your/ ],
		[ 1200, /We couldn't download 1,200 images from your original site\./, /upload them to your/ ],
	] )(
		'shows attention heading, guidance, and support links when failedImagesCount is %i',
		( failedImagesCount, expectedCountPattern, expectedPronounPattern ) => {
			renderSummary( { failedImagesCount } );

			expect(
				screen.getByRole( 'heading', { name: 'Items that need your attention' } )
			).toBeVisible();
			expect( screen.getByText( expectedCountPattern ) ).toBeVisible();
			expect( screen.getByText( expectedPronounPattern ) ).toBeVisible();
			expect( screen.getByRole( 'link', { name: 'media library' } ) ).toHaveAttribute(
				'href',
				'https://wordpress.com/support/media/'
			);
			expect( screen.getByRole( 'link', { name: 'Image block' } ) ).toHaveAttribute(
				'href',
				'https://wordpress.com/support/wordpress-editor/blocks/image-block/'
			);
		}
	);

	it( 'keeps the clean success state when failedImagesCount is 0', () => {
		renderSummary( { failedImagesCount: 0 } );

		expect(
			screen.queryByRole( 'heading', { name: 'Items that need your attention' } )
		).not.toBeInTheDocument();
		expect(
			screen.getByText( /We have successfully converted your content to WordPress\./ )
		).toBeVisible();
	} );

	it( 'renders failed image guidance alongside unsupported file types', () => {
		renderSummary( {
			failedImagesCount: 2,
			unsupportedFileTypes: { avif: 1 },
		} );

		expect( screen.getByText( /We couldn't download 2 images/ ) ).toBeVisible();
		expect( screen.getByText( /image file type that we do not support/ ) ).toBeVisible();
	} );
} );
