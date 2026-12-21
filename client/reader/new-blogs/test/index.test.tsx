/**
 * @vitest-environment jsdom
 */
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import DiscoverNewBlogs from '../index';
import type { NewBlogRec } from '../tracks';

// Mock the card: it hydrates through the Reader post store and needs
// redux / react-query / a real post.
vi.mock( '../card', () => ( {
	default: ( props: {
		rec: NewBlogRec;
		onDismiss: () => void;
		onOpen: () => void;
		onFollowToggle: ( isFollowing: boolean ) => void;
		onImpression: () => void;
	} ) => (
		<li data-testid="new-blog-card">
			<span>{ `Post ${ props.rec.postId }` }</span>
			<button onClick={ props.onDismiss }>dismiss</button>
			<button onClick={ props.onOpen }>open</button>
			<button onClick={ () => props.onFollowToggle( true ) }>follow</button>
			<button onClick={ props.onImpression }>impression</button>
		</li>
	),
} ) );
vi.mock( 'calypso/state', () => ( {
	useDispatch: () => vi.fn(),
} ) );
const mockRecordReaderTracksEvent = vi.fn();
vi.mock( 'calypso/state/reader/analytics/actions', () => ( {
	recordReaderTracksEvent: ( ...args: unknown[] ) => mockRecordReaderTracksEvent( ...args ),
} ) );
const mockRecordNewBlogInteract = vi.fn();
vi.mock( '../tracks', async () => ( {
	...( await vi.importActual< typeof import( '../tracks' ) >( '../tracks' ) ),
	recordNewBlogInteract: ( ...args: unknown[] ) => mockRecordNewBlogInteract( ...args ),
} ) );
vi.mock( 'i18n-calypso', () =>
	( ( m ) => ( { ...m, default: m } ) )( {
		useTranslate: () => ( str: string ) => str,
	} )
);
vi.mock( '@wordpress/components', () => ( {
	Button: ( props: { children: React.ReactNode; onClick: () => void } ) => (
		<button onClick={ props.onClick }>{ props.children }</button>
	),
} ) );

const makeRec = ( n: number ): NewBlogRec => ( {
	blogId: n,
	postId: n * 10,
	score: 1 / n,
	railcar: {
		railcar: `railcar-${ n }`,
		fetch_algo: 'cluster_rec_v0',
		fetch_position: n,
		rec_blog_id: n,
		rec_post_id: n * 10,
	},
} );

const renderModule = ( recs: NewBlogRec[], overrides = {} ) => {
	const props = {
		recs,
		dismissBlog: vi.fn(),
		hide: vi.fn(),
		markSeen: vi.fn(),
		markOpened: vi.fn(),
		markFollowToggled: vi.fn(),
		...overrides,
	};
	return { ...render( <DiscoverNewBlogs { ...props } /> ), props };
};

describe( 'DiscoverNewBlogs', () => {
	afterEach( () => vi.clearAllMocks() );

	it( 'renders nothing when there are no recs', () => {
		const { container } = renderModule( [] );
		expect( container ).toBeEmptyDOMElement();
	} );

	it( 'renders the labelled module with cards when recs exist', () => {
		renderModule( [ makeRec( 1 ), makeRec( 2 ) ] );
		expect( screen.getByRole( 'heading', { name: 'Discover new blogs' } ) ).toBeVisible();
		expect( screen.getByText( 'Post 10' ) ).toBeVisible();
		expect( screen.getByText( 'Post 20' ) ).toBeVisible();
	} );

	it( 'records the module render once, on the first card impression, not on mount', () => {
		renderModule( [ makeRec( 1 ), makeRec( 2 ) ] );
		const renders = () =>
			mockRecordReaderTracksEvent.mock.calls.filter(
				( [ name ] ) => name === 'calypso_reader_discover_new_blogs_render'
			);
		expect( renders() ).toHaveLength( 0 );
		const [ first, second ] = screen.getAllByRole( 'button', { name: 'impression' } );
		fireEvent.click( first );
		fireEvent.click( second );
		expect( renders() ).toHaveLength( 1 );
		expect( renders()[ 0 ][ 1 ] ).toEqual( { count: 2 } );
	} );

	it( 'shows a fixed maximum of 3 cards', () => {
		const many = Array.from( { length: 20 }, ( _, i ) => makeRec( i + 1 ) );
		renderModule( many );
		expect( screen.getAllByTestId( 'new-blog-card' ) ).toHaveLength( 3 );
	} );

	it( 'dismisses by blog when a card X is clicked, and logs the traintracks interact', () => {
		const { props } = renderModule( [ makeRec( 3 ) ] );
		screen.getByRole( 'button', { name: 'dismiss' } ).click();
		expect( props.dismissBlog ).toHaveBeenCalledWith( 3 );
		expect( mockRecordNewBlogInteract ).toHaveBeenCalledWith(
			expect.objectContaining( { blogId: 3 } ),
			'recommended_site_dismissed'
		);
	} );

	it( 'pages to the next 3 recs with "More like this", and hides the link at the end', () => {
		renderModule( [ 1, 2, 3, 4, 5 ].map( makeRec ) );
		expect( screen.getByText( 'Post 10' ) ).toBeVisible();
		fireEvent.click( screen.getByRole( 'button', { name: 'More like this' } ) );
		expect( screen.queryByText( 'Post 10' ) ).not.toBeInTheDocument();
		expect( screen.getByText( 'Post 40' ) ).toBeVisible();
		expect( screen.getAllByTestId( 'new-blog-card' ) ).toHaveLength( 2 );
		expect( screen.queryByRole( 'button', { name: 'More like this' } ) ).not.toBeInTheDocument();
	} );

	it( 'falls back to the previous page when the current page is dismissed away', async () => {
		const user = userEvent.setup();
		const recs = [ 1, 2, 3, 4 ].map( makeRec );
		const noopProps = {
			dismissBlog: vi.fn(),
			hide: vi.fn(),
			markSeen: vi.fn(),
			markOpened: vi.fn(),
			markFollowToggled: vi.fn(),
		};
		const { rerender } = render( <DiscoverNewBlogs recs={ recs } { ...noopProps } /> );
		await user.click( screen.getByRole( 'button', { name: 'More like this' } ) );
		expect( screen.getByText( 'Post 40' ) ).toBeVisible();

		// Blog 4 dismissed: page 2 is now empty, so page 1 should show again.
		rerender( <DiscoverNewBlogs recs={ recs.slice( 0, 3 ) } { ...noopProps } /> );
		expect( screen.getAllByTestId( 'new-blog-card' ) ).toHaveLength( 3 );
		expect( screen.getByText( 'Post 10' ) ).toBeVisible();
		expect( screen.queryByRole( 'button', { name: 'More like this' } ) ).not.toBeInTheDocument();
	} );

	it( 'hides the module when Hide is clicked, logging an interact per visible card', () => {
		const { props } = renderModule( [ 1, 2, 3, 4 ].map( makeRec ) );
		screen.getByRole( 'button', { name: 'Hide' } ).click();
		expect( props.hide ).toHaveBeenCalled();
		const hidden = mockRecordNewBlogInteract.mock.calls.filter(
			( [ , action ] ) => action === 'recommended_module_hidden'
		);
		expect( hidden ).toHaveLength( 3 );
	} );

	it( 'marks every impressed card as seen past the one-time module render guard', async () => {
		const user = userEvent.setup();
		const recs = [ makeRec( 1 ), makeRec( 2 ) ];
		const { props } = renderModule( recs );

		const impressions = screen.getAllByRole( 'button', { name: 'impression' } );
		await user.click( impressions[ 0 ] );
		await user.click( impressions[ 1 ] );

		expect( props.markSeen ).toHaveBeenNthCalledWith( 1, recs[ 0 ] );
		expect( props.markSeen ).toHaveBeenNthCalledWith( 2, recs[ 1 ] );
	} );

	it( 'marks a recommendation as opened when its card is opened', async () => {
		const user = userEvent.setup();
		const recs = [ makeRec( 1 ), makeRec( 2 ) ];
		const { props } = renderModule( recs );

		await user.click( screen.getAllByRole( 'button', { name: 'open' } )[ 0 ] );

		expect( props.markOpened ).toHaveBeenCalledWith( recs[ 0 ] );
	} );

	it( 'reports follow toggles by blog id', async () => {
		const user = userEvent.setup();
		const recs = [ makeRec( 1 ), makeRec( 2 ) ];
		const { props } = renderModule( recs );

		await user.click( screen.getAllByRole( 'button', { name: 'follow' } )[ 1 ] );

		expect( props.markFollowToggled ).toHaveBeenCalledWith( 2 );
	} );
} );
