/** @vitest-environment jsdom */

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { vi } from 'vitest';
import ReaderFeaturedVideo from '..';

vi.mock( '@automattic/api-core', () => ( {
	POCKETCAST_DEFAULT_HEIGHT: 400,
	POCKETCAST_DEFAULT_WIDTH: 400,
} ) );

vi.mock( '@automattic/api-queries', () => ( {
	readerThumbnailQuery: () => ( {
		queryKey: [ 'read', 'thumbnail' ],
		queryFn: () => 'https://example.com/thumbnail.jpg',
		initialData: 'https://example.com/thumbnail.jpg',
		staleTime: Infinity,
	} ),
} ) );

vi.mock( 'calypso/blocks/reader-featured-image', () => ( { default: () => null } ) );

const iframe = '<iframe src="https://example.com/embed/first" title="Video player"></iframe>';
const props = {
	iframe,
	autoplayIframe: iframe,
	videoEmbed: {
		iframe,
		src: 'https://youtu.be/sqqVQSeMO-M',
		width: 768,
		height: 426,
		aspectRatio: 1.8,
	},
	isExpanded: true,
};

function renderVideo() {
	const client = new QueryClient();
	return render( <ReaderFeaturedVideo { ...props } />, {
		wrapper: ( { children } ) => (
			<QueryClientProvider client={ client }>{ children }</QueryClientProvider>
		),
	} );
}

describe( 'ReaderFeaturedVideo', () => {
	it( 'preserves the player when unrelated props and embed metadata change', () => {
		const { rerender } = renderVideo();
		const player = screen.getByTitle( 'Video player' );

		rerender(
			<ReaderFeaturedVideo
				{ ...props }
				videoEmbed={ { ...props.videoEmbed } }
				className="progress-updated"
			/>
		);

		expect( screen.getByTitle( 'Video player' ) ).toBe( player );
	} );

	it( "drops the post's inline styles from the player", () => {
		const styled =
			'<iframe src="https://example.com/embed/first" title="Video player" style="margin-top:-600px;min-width:5000px"></iframe>';
		const { rerender } = renderVideo();

		rerender( <ReaderFeaturedVideo { ...props } iframe={ styled } autoplayIframe={ styled } /> );

		const player = screen.getByTitle( 'Video player' );
		expect( player.style.marginTop ).toBe( '' );
		expect( player.style.minWidth ).toBe( '' );
	} );

	it( 'keeps only the attributes the player needs', () => {
		// Embed scripts loaded for other posts scan the whole page for classes, ids and data attributes.
		const marked =
			'<iframe src="https://example.com/embed/first" title="Video player" class="issuuembed" id="player" data-configid="1/2" allow="autoplay" allowfullscreen="" sandbox="allow-scripts"></iframe>';
		const { rerender } = renderVideo();

		rerender( <ReaderFeaturedVideo { ...props } iframe={ marked } autoplayIframe={ marked } /> );

		// Spread into a test-realm array, which `toStrictEqual` compares by prototype.
		const names = [ ...screen.getByTitle( 'Video player' ).getAttributeNames() ]
			.filter( ( name ) => name !== 'style' )
			.sort();
		expect( names ).toStrictEqual( [ 'allow', 'allowfullscreen', 'sandbox', 'src', 'title' ] );
	} );

	it( 'replaces the player when the embed HTML changes', () => {
		const { rerender } = renderVideo();
		const player = screen.getByTitle( 'Video player' );

		rerender(
			<ReaderFeaturedVideo
				{ ...props }
				autoplayIframe='<iframe src="https://example.com/embed/second" title="Video player"></iframe>'
			/>
		);

		expect( screen.getByTitle( 'Video player' ) ).not.toBe( player );
		expect( screen.getByTitle( 'Video player' ) ).toHaveAttribute(
			'src',
			'https://example.com/embed/second'
		);
	} );
} );
