/**
 * @vitest-environment jsdom
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ComponentProps } from 'react';
import { vi } from 'vitest';
import MoreMenuActions from '../index';

const mockMarkAllAsSeen = vi.fn();
let mockSeenPostsUiEnabled = true;
vi.mock( 'calypso/reader/data/seen-posts', () => ( {
	useMarkAllAsSeenMutation: () => ( { mutate: mockMarkAllAsSeen } ),
	useSeenPostsPreferenceEnabled: () => mockSeenPostsUiEnabled,
} ) );

const mockRecordReaderTracksEvent = vi.fn();
vi.mock( 'calypso/state/reader/analytics/useRecordReaderTracksEvent', () => ( {
	useRecordReaderTracksEvent: () => mockRecordReaderTracksEvent,
} ) );

const mockUnsubscribeWithUndo = vi.fn();
vi.mock( 'calypso/reader/data/site-subscriptions/use-unsubscribe-with-undo', () => ( {
	useUnsubscribeWithUndo: () => mockUnsubscribeWithUndo,
} ) );

const defaultProps: ComponentProps< typeof MoreMenuActions > = {
	identifier: 'following',
	isSingleFeed: false,
	feedIds: [ 1, 2 ],
	feedUrls: [ 'https://example.com/feed', 'https://another.example.com/feed' ],
	unseenCount: 3,
	source: 'testing',
};

const singleFeedProps: ComponentProps< typeof MoreMenuActions > = {
	identifier: 'feed:1',
	isSingleFeed: true,
	feedIds: [ 1 ],
	feedUrls: [ 'https://example.com/feed' ],
	siteName: 'Example Blog',
	source: 'testing',
	unseenCount: 0,
};

function renderMoreMenuActions( props = {} ) {
	const queryClient = new QueryClient( {
		defaultOptions: {
			queries: { retry: false },
		},
	} );

	return render(
		<QueryClientProvider client={ queryClient }>
			<MoreMenuActions { ...defaultProps } { ...props } />
		</QueryClientProvider>
	);
}

async function openMoreActionsMenu( user: ReturnType< typeof userEvent.setup > ) {
	await user.click( screen.getByRole( 'button', { name: 'More actions' } ) );
}

describe( 'MoreMenuActions', () => {
	beforeEach( () => {
		vi.clearAllMocks();
		mockSeenPostsUiEnabled = true;
	} );

	test( 'renders the mark all as read action', async () => {
		const user = userEvent.setup();
		renderMoreMenuActions();

		expect( screen.getByRole( 'button', { name: 'More actions' } ) ).toBeVisible();

		await openMoreActionsMenu( user );

		expect( screen.getByRole( 'menuitem', { name: 'Mark all as read' } ) ).toBeEnabled();
	} );

	test( 'hides mark as read when seen posts UI is disabled', async () => {
		const user = userEvent.setup();
		mockSeenPostsUiEnabled = false;
		renderMoreMenuActions( singleFeedProps );

		await openMoreActionsMenu( user );

		expect( screen.queryByRole( 'menuitem', { name: 'Mark as read' } ) ).not.toBeInTheDocument();
		expect( screen.getByRole( 'menuitem', { name: 'Unsubscribe' } ) ).toBeEnabled();
	} );

	test( 'marks all posts as seen and records the tracks event', async () => {
		const user = userEvent.setup();
		renderMoreMenuActions();

		await openMoreActionsMenu( user );
		await user.click( screen.getByRole( 'menuitem', { name: 'Mark all as read' } ) );

		expect( mockRecordReaderTracksEvent ).toHaveBeenCalledWith(
			'calypso_reader_mark_all_as_seen_clicked',
			{ source: defaultProps.source }
		);
		expect( mockMarkAllAsSeen ).toHaveBeenCalledWith( {
			identifier: defaultProps.identifier,
			feedIds: defaultProps.feedIds,
			feedUrls: defaultProps.feedUrls,
		} );
	} );

	test( 'disables the action when there are no unseen posts', async () => {
		const user = userEvent.setup();
		renderMoreMenuActions( { unseenCount: 0 } );

		await openMoreActionsMenu( user );

		const markAllAsSeenButton = screen.getByRole( 'menuitem', { name: 'Mark all as read' } );
		expect( markAllAsSeenButton ).toHaveAttribute( 'aria-disabled', 'true' );

		await user.click( markAllAsSeenButton );

		expect( mockRecordReaderTracksEvent ).not.toHaveBeenCalled();
		expect( mockMarkAllAsSeen ).not.toHaveBeenCalled();
	} );

	describe( 'action title', () => {
		test( 'uses the plural title when isSingleFeed is false', async () => {
			const user = userEvent.setup();
			renderMoreMenuActions( { isSingleFeed: false } );

			await openMoreActionsMenu( user );

			expect( screen.getByRole( 'menuitem', { name: 'Mark all as read' } ) ).toBeInTheDocument();
			expect( screen.queryByRole( 'menuitem', { name: 'Mark as read' } ) ).not.toBeInTheDocument();
		} );

		test( 'uses the singular title when isSingleFeed is true', async () => {
			const user = userEvent.setup();
			renderMoreMenuActions( { isSingleFeed: true } );

			await openMoreActionsMenu( user );

			expect( screen.getByRole( 'menuitem', { name: 'Mark as read' } ) ).toBeInTheDocument();
			expect(
				screen.queryByRole( 'menuitem', { name: 'Mark all as read' } )
			).not.toBeInTheDocument();
		} );

		test( 'defaults to the singular title when isSingleFeed is not provided', async () => {
			const user = userEvent.setup();
			renderMoreMenuActions( { isSingleFeed: undefined } );

			await openMoreActionsMenu( user );

			expect( screen.getByRole( 'menuitem', { name: 'Mark as read' } ) ).toBeInTheDocument();
			expect(
				screen.queryByRole( 'menuitem', { name: 'Mark all as read' } )
			).not.toBeInTheDocument();
		} );
	} );

	describe( 'unsubscribe', () => {
		test( 'renders the action for a single feed', async () => {
			const user = userEvent.setup();
			renderMoreMenuActions( singleFeedProps );

			await openMoreActionsMenu( user );

			expect( screen.getByRole( 'menuitem', { name: 'Unsubscribe' } ) ).toBeEnabled();
		} );

		test( 'is hidden on a section header', async () => {
			const user = userEvent.setup();
			renderMoreMenuActions( { ...singleFeedProps, isSingleFeed: false } );

			await openMoreActionsMenu( user );

			expect( screen.queryByRole( 'menuitem', { name: 'Unsubscribe' } ) ).not.toBeInTheDocument();
		} );

		test( 'is hidden when there is no feed URL', async () => {
			const user = userEvent.setup();
			renderMoreMenuActions( { ...singleFeedProps, feedUrls: [] } );

			await openMoreActionsMenu( user );

			expect( screen.queryByRole( 'menuitem', { name: 'Unsubscribe' } ) ).not.toBeInTheDocument();
		} );

		test( 'unsubscribes the feed and notifies the host', async () => {
			const user = userEvent.setup();
			const onUnsubscribed = vi.fn();
			renderMoreMenuActions( { ...singleFeedProps, onUnsubscribed } );

			await openMoreActionsMenu( user );
			await user.click( screen.getByRole( 'menuitem', { name: 'Unsubscribe' } ) );

			expect( mockUnsubscribeWithUndo ).toHaveBeenCalledWith( {
				feedUrl: singleFeedProps.feedUrls[ 0 ],
				siteName: singleFeedProps.siteName,
				source: singleFeedProps.source,
			} );
			expect( onUnsubscribed ).toHaveBeenCalled();
		} );
	} );

	describe( 'sorting', () => {
		test( 'renders sort choices and notifies on selection with tracks event', async () => {
			const user = userEvent.setup();
			const onSortChange = vi.fn();
			renderMoreMenuActions( { sortOrder: 'recent', onSortChange } );

			await openMoreActionsMenu( user );

			expect( screen.getByRole( 'menuitemradio', { name: 'Recent' } ) ).toHaveAttribute(
				'aria-checked',
				'true'
			);
			const alphabeticalItem = screen.getByRole( 'menuitemradio', { name: 'Alphabetical' } );
			expect( alphabeticalItem ).toHaveAttribute( 'aria-checked', 'false' );

			await user.click( alphabeticalItem );

			expect( onSortChange ).toHaveBeenCalledWith( 'alphabetical' );
			expect( mockRecordReaderTracksEvent ).toHaveBeenCalledWith(
				'calypso_reader_sidebar_sort_changed',
				{ source: defaultProps.source, sort: 'alphabetical' }
			);
		} );

		test( 'still renders sort choices on a section header when seen posts UI is disabled', async () => {
			const user = userEvent.setup();
			mockSeenPostsUiEnabled = false;
			renderMoreMenuActions( { sortOrder: 'recent', onSortChange: vi.fn() } );

			await openMoreActionsMenu( user );

			expect(
				screen.queryByRole( 'menuitem', { name: 'Mark all as read' } )
			).not.toBeInTheDocument();
			expect( screen.getByRole( 'menuitemradio', { name: 'Recent' } ) ).toBeEnabled();
			expect( screen.getByRole( 'menuitemradio', { name: 'Alphabetical' } ) ).toBeEnabled();
		} );

		test( 'omits sort choices when sort props are not provided', async () => {
			const user = userEvent.setup();
			renderMoreMenuActions();

			await openMoreActionsMenu( user );

			expect(
				screen.queryByRole( 'menuitemradio', { name: 'Alphabetical' } )
			).not.toBeInTheDocument();
		} );
	} );
} );
