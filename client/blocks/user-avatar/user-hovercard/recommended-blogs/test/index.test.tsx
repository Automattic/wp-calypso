/**
 * @vitest-environment jsdom
 */
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ComponentProps } from 'react';
import { vi } from 'vitest';
import {
	FeedRecommendation,
	useFeedRecommendationsQuery,
} from 'calypso/data/reader/use-feed-recommendations-query';
import { ReaderSitesList } from 'calypso/reader/sites-list';
import { recordTracksEvent } from 'calypso/state/analytics/actions';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import RecommendedBlogs from '../index';

vi.mock( 'calypso/state/analytics/actions', async () => {
	const actual = await vi.importActual< typeof import( 'calypso/state/analytics/actions' ) >(
		'calypso/state/analytics/actions'
	);
	return {
		...actual,
		recordTracksEvent: vi.fn( actual.recordTracksEvent ),
	};
} );

vi.mock( 'calypso/data/reader/use-feed-recommendations-query', () => ( {
	useFeedRecommendationsQuery: vi.fn(),
} ) );

const mockUseFeedRecommendationsQuery = vi.mocked( useFeedRecommendationsQuery );

vi.mock( 'calypso/reader/sites-list', () => ( {
	ReaderSitesList: ( {
		sites,
		variant,
		siteIconSize,
		followSource,
	}: ComponentProps< typeof ReaderSitesList > ) => (
		<div
			data-testid="reader-sites-list"
			data-variant={ variant }
			data-site-icon-size={ siteIconSize }
			data-follow-source={ followSource }
		>
			{ sites.map( ( site ) => (
				<p key={ site.feedId }>{ site.name }</p>
			) ) }
		</div>
	),
} ) );

function createBlog( overrides: Partial< FeedRecommendation > = {} ): FeedRecommendation {
	const id = String( Math.random() );
	return {
		ID: id,
		name: `Blog ${ id }`,
		feedUrl: `https://example-${ id }.com/feed`,
		feedId: `feed-${ id }`,
		siteId: `site-${ id }`,
		...overrides,
	};
}

describe( 'RecommendedBlogs', () => {
	beforeEach( () => {
		vi.clearAllMocks();
	} );

	afterEach( () => {
		window.history.pushState( {}, '', '/' );
	} );

	test( 'renders spinner when loading', () => {
		mockUseFeedRecommendationsQuery.mockReturnValue( {
			isLoading: true,
			data: [],
			isFetched: false,
			isError: false,
			refetch: vi.fn(),
		} );

		renderWithProvider( <RecommendedBlogs userLogin="testuser" /> );

		expect( document.querySelector( '.wp-spinner-wrapper' ) ).toBeVisible();
		expect( screen.queryByTestId( 'reader-sites-list' ) ).not.toBeInTheDocument();
	} );

	test( 'renders ReaderSitesList when not loading', () => {
		mockUseFeedRecommendationsQuery.mockReturnValue( {
			isLoading: false,
			data: [ createBlog() ],
			isFetched: true,
			isError: false,
			refetch: vi.fn(),
		} );

		renderWithProvider( <RecommendedBlogs userLogin="testuser" /> );

		expect( screen.getByTestId( 'reader-sites-list' ) ).toBeVisible();
		expect( document.querySelector( '.wp-spinner-wrapper' ) ).not.toBeInTheDocument();
	} );

	test( 'offers a retry when the recommendations fail to load', async () => {
		const refetch = vi.fn();
		mockUseFeedRecommendationsQuery.mockReturnValue( {
			isLoading: false,
			data: [],
			isFetched: true,
			isError: true,
			refetch,
		} );
		const user = userEvent.setup();

		renderWithProvider( <RecommendedBlogs userLogin="testuser" /> );

		expect( screen.getByText( 'Couldn’t load recommendations.' ) ).toBeVisible();
		await user.click( screen.getByRole( 'button', { name: 'Retry' } ) );
		expect( refetch ).toHaveBeenCalled();
	} );

	test( 'passes compact variant and siteIconSize 30 to ReaderSitesList', () => {
		mockUseFeedRecommendationsQuery.mockReturnValue( {
			isLoading: false,
			data: [ createBlog() ],
			isFetched: true,
			isError: false,
			refetch: vi.fn(),
		} );

		renderWithProvider( <RecommendedBlogs userLogin="testuser" /> );

		const list = screen.getByTestId( 'reader-sites-list' );
		expect( list ).toHaveAttribute( 'data-variant', 'compact' );
		expect( list ).toHaveAttribute( 'data-site-icon-size', '30' );
		expect( list ).toHaveAttribute(
			'data-follow-source',
			'user-hovercard__recommended-sites-list'
		);
	} );

	test( 'limits displayed blogs to 3', () => {
		const blogs = Array.from( { length: 5 }, () => createBlog() );
		mockUseFeedRecommendationsQuery.mockReturnValue( {
			isLoading: false,
			data: blogs,
			isFetched: true,
			isError: false,
			refetch: vi.fn(),
		} );

		renderWithProvider( <RecommendedBlogs userLogin="testuser" /> );

		const items = screen.getByTestId( 'reader-sites-list' ).querySelectorAll( 'p' );
		expect( items ).toHaveLength( 3 );
	} );

	test( 'filters out blogs without feedUrl', () => {
		const blogs = [
			createBlog( { feedUrl: undefined } ),
			createBlog( { feedUrl: '' } ),
			createBlog( { name: 'Valid Blog' } ),
		];
		mockUseFeedRecommendationsQuery.mockReturnValue( {
			isLoading: false,
			data: blogs,
			isFetched: true,
			isError: false,
			refetch: vi.fn(),
		} );

		renderWithProvider( <RecommendedBlogs userLogin="testuser" /> );

		const items = screen.getByTestId( 'reader-sites-list' ).querySelectorAll( 'p' );
		expect( items ).toHaveLength( 1 );
		expect( screen.getByText( 'Valid Blog' ) ).toBeVisible();
	} );

	test( 'tracks profile click when clicking View all recommended blogs', async () => {
		window.history.pushState( {}, '', '/discover/freshly-pressed' );
		mockUseFeedRecommendationsQuery.mockReturnValue( {
			isLoading: false,
			data: [ createBlog() ],
			isFetched: true,
			isError: false,
			refetch: vi.fn(),
		} );
		const user = userEvent.setup();

		renderWithProvider( <RecommendedBlogs userLogin="testuser" /> );

		const viewAllLink = screen.getByRole( 'link', { name: 'View all' } );
		viewAllLink.addEventListener( 'click', ( event ) => event.preventDefault() );
		await user.click( viewAllLink );

		expect( recordTracksEvent ).toHaveBeenCalledWith(
			'calypso_reader_user_hovercard_profile_clicked',
			expect.objectContaining( {
				source: 'recommended_blogs',
				ui_algo: 'freshly-pressed',
			} )
		);
	} );
} );
