/**
 * @vitest-environment jsdom
 */

import {
	getSiteSubscriptionsQueryKey,
	type SiteSubscriptionsInfiniteData,
} from '@automattic/api-queries';
import { Reader } from '@automattic/data-stores';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { createStore } from 'redux';
import { vi } from 'vitest';
import {
	SubscriptionManagerContextProvider,
	SubscriptionsPortal,
} from '../../subscription-manager-context';
import SiteSubscriptionRow from '../site-subscription-row';
import type { SiteSubscriptionItem } from '@automattic/api-core';
import type { ReactNode } from 'react';

const mockUnsubscribe = vi.fn();
const mockSiteSettingsPopover = vi.fn< ( props: Record< string, unknown > ) => null >( () => null );

vi.mock( '@automattic/components', () => ( {
	ExternalLink: ( { children, ...props }: { children: ReactNode } ) => (
		<a { ...props }>{ children }</a>
	),
	TimeSince: () => <span />,
} ) );

vi.mock( '@automattic/data-stores', async () => {
	const actual =
		await vi.importActual< typeof import( '@automattic/data-stores' ) >(
			'@automattic/data-stores'
		);
	return {
		...actual,
		SubscriptionManager: {
			...actual.SubscriptionManager,
			useIsLoggedIn: () => ( { isLoggedIn: true } ),
			useSiteDeliveryFrequencyMutation: () => ( { mutate: vi.fn(), isPending: false } ),
			useSiteEmailMeNewCommentsMutation: () => ( { mutate: vi.fn(), isPending: false } ),
			useSiteEmailMeNewPostsMutation: () => ( { mutate: vi.fn(), isPending: false } ),
			useSiteNotifyMeOfNewPostsMutation: () => ( { mutate: vi.fn(), isPending: false } ),
			useSiteSubscribeMutation: () => ( { mutate: vi.fn(), isPending: false } ),
			useSiteUnsubscribeMutation: () => ( { mutate: mockUnsubscribe, isPending: false } ),
		},
	};
} );

vi.mock( 'calypso/blocks/site-icon', () =>
	( ( m ) => ( { ...m, default: m } ) )( {
		SiteIcon: () => <span />,
	} )
);

vi.mock( 'calypso/data/reader/use-feed-recommendations-mutation', () => ( {
	useFeedRecommendationsMutation: () => ( { isRecommended: false, toggleRecommended: vi.fn() } ),
} ) );

vi.mock( 'calypso/landing/subscriptions/tracks', () => ( {
	SOURCE_SUBSCRIPTIONS_SITE_LIST: 'subscriptions-site-list',
	SOURCE_SUBSCRIPTIONS_UNSUBSCRIBED_NOTICE: 'subscriptions-unsubscribed-notice',
	useRecordCommentEmailsToggle: () => vi.fn(),
	useRecordNotificationsToggle: () => vi.fn(),
	useRecordPostEmailsSetFrequency: () => vi.fn(),
	useRecordPostEmailsToggle: () => vi.fn(),
	useRecordRecommendToggle: () => vi.fn(),
	useRecordSiteIconClicked: () => vi.fn(),
	useRecordSiteResubscribed: () => vi.fn(),
	useRecordSiteTitleClicked: () => vi.fn(),
	useRecordSiteUnsubscribed: () => vi.fn(),
	useRecordSiteUrlClicked: () => vi.fn(),
} ) );

vi.mock( 'calypso/state/current-user/selectors', () => ( {
	getCurrentUserName: vi.fn( () => 'test-user' ),
} ) );

vi.mock( 'calypso/state/notices/actions', () => ( {
	removeNotice: vi.fn( ( id ) => ( { type: 'REMOVE_NOTICE', id } ) ),
	successNotice: vi.fn( ( text, options ) => ( { type: 'SUCCESS_NOTICE', text, options } ) ),
} ) );

vi.mock( '../../settings', () => ( {
	SiteSettingsPopover: ( props: Record< string, unknown > ) => mockSiteSettingsPopover( props ),
} ) );

const makeQueryClient = () => new QueryClient( { defaultOptions: { queries: { retry: false } } } );

const makeFollow = ( overrides: Partial< SiteSubscriptionItem > = {} ): SiteSubscriptionItem => ( {
	ID: 1,
	URL: 'https://example.com',
	feed_URL: 'https://example.com/feed',
	blog_ID: 123,
	comp_id: undefined,
	date_subscribed: new Date( '2024-01-01T00:00:00Z' ),
	delivery_methods: {
		email: {
			post_delivery_frequency: Reader.EmailDeliveryFrequency.Instantly,
			send_posts: true,
		},
		notification: {
			send_posts: true,
		},
	},
	feed_ID: 456,
	is_comp: false,
	is_following: true,
	is_owner: false,
	is_paid_subscription: false,
	is_rss: false,
	is_wpforteams_site: false,
	isDeleted: false,
	last_updated: new Date( '2024-01-02T00:00:00Z' ),
	meta: {
		links: {
			feed: 'https://example.com/feed',
			site: 'https://example.com',
		},
	},
	name: 'Example Site',
	organization_id: 0,
	resubscribed: false,
	site_icon: '',
	unseen_count: 0,
	...overrides,
} );

const seedSiteSubscriptionsCache = (
	queryClient: QueryClient,
	subscriptions: SiteSubscriptionItem[]
) => {
	queryClient.setQueryData< SiteSubscriptionsInfiniteData >( getSiteSubscriptionsQueryKey(), {
		pageParams: [ 1 ],
		pages: [
			{
				subscriptions,
				totalCount: subscriptions.length,
				page: 1,
				number: 200,
			},
		],
	} );
};

const getCachedFollow = ( queryClient: QueryClient ) =>
	queryClient.getQueryData< SiteSubscriptionsInfiniteData >( getSiteSubscriptionsQueryKey() )
		?.pages[ 0 ]?.subscriptions[ 0 ];

const makeSiteSubscription = (
	overrides: Partial< SiteSubscriptionItem > = {}
): SiteSubscriptionItem => ( {
	ID: '1',
	URL: 'https://example.com',
	blog_ID: '123',
	comp_id: undefined,
	date_subscribed: new Date( '2024-01-01T00:00:00Z' ),
	delivery_methods: {
		email: {
			post_delivery_frequency: Reader.EmailDeliveryFrequency.Instantly,
			send_posts: true,
		},
		notification: {
			send_posts: true,
		},
	},
	feed_ID: '456',
	feed_URL: 'https://example.com/feed',
	isDeleted: false,
	is_comp: false,
	is_following: true,
	is_owner: false,
	is_paid_subscription: false,
	is_rss: false,
	is_wpforteams_site: false,
	last_updated: new Date( '2024-01-02T00:00:00Z' ),
	meta: {
		links: {
			feed: 'https://example.com/feed',
			site: 'https://example.com',
		},
	},
	name: 'Example Site',
	organization_id: 0,
	resubscribed: false,
	site_icon: '',
	unseen_count: 0,
	...overrides,
} );

const renderRow = (
	queryClient: QueryClient,
	overrides: Partial< SiteSubscriptionItem > = {},
	portal: SubscriptionsPortal = SubscriptionsPortal.Reader
) => {
	const store = createStore( ( state = {} ) => state );

	return render(
		<Provider store={ store }>
			<QueryClientProvider client={ queryClient }>
				<MemoryRouter>
					<SubscriptionManagerContextProvider portal={ portal }>
						<SiteSubscriptionRow { ...makeSiteSubscription( overrides ) } />
					</SubscriptionManagerContextProvider>
				</MemoryRouter>
			</QueryClientProvider>
		</Provider>
	);
};

describe( 'SiteSubscriptionRow', () => {
	beforeEach( () => {
		vi.clearAllMocks();
		mockUnsubscribe.mockImplementation( ( params ) => params.onSuccess?.() );
	} );

	it( 'updates the follows cache after unsubscribing', async () => {
		const user = userEvent.setup();
		const queryClient = makeQueryClient();
		seedSiteSubscriptionsCache( queryClient, [ makeFollow() ] );

		renderRow( queryClient );

		await user.click( screen.getByTitle( 'Unsubscribe' ) );

		expect( getCachedFollow( queryClient )?.is_following ).toBe( false );
	} );

	it( 'shows the delivery frequency in the email frequency column when email delivery is enabled', () => {
		const queryClient = makeQueryClient();

		renderRow( queryClient, {
			delivery_methods: {
				email: {
					post_delivery_frequency: Reader.EmailDeliveryFrequency.Instantly,
					send_posts: true,
				},
			},
		} );

		expect( screen.getByText( 'Instantly' ) ).toBeVisible();
	} );

	it( 'defaults the email frequency column to Instantly when enabled without a stored frequency', () => {
		const queryClient = makeQueryClient();

		renderRow( queryClient, {
			delivery_methods: {
				email: {
					send_posts: true,
				},
			},
		} );

		expect( screen.getByText( 'Instantly' ) ).toBeVisible();
	} );

	it( 'shows Paused in the email frequency column when email delivery is disabled', () => {
		const queryClient = makeQueryClient();

		renderRow( queryClient, {
			delivery_methods: {
				email: {
					post_delivery_frequency: Reader.EmailDeliveryFrequency.Instantly,
					send_posts: false,
				},
			},
		} );

		expect( screen.getByText( 'Paused' ) ).toBeVisible();
	} );

	it( 'passes the numeric blogId to SiteSettingsPopover for a connected site', () => {
		const queryClient = makeQueryClient();

		renderRow( queryClient, { blog_ID: '123' } );

		expect( mockSiteSettingsPopover ).toHaveBeenCalledWith(
			expect.objectContaining( { blogId: 123 } )
		);
	} );

	it.each( [
		[ 'an RSS feed with null blog_ID', { is_rss: true, blog_ID: null } ],
		[ 'a disconnected Jetpack site with blog_ID 0', { is_rss: false, blog_ID: 0 } ],
		[ 'a disconnected Jetpack site with string blog_ID "0"', { is_rss: false, blog_ID: '0' } ],
		[ 'a subscription with a negative blog_ID', { is_rss: false, blog_ID: -1 } ],
	] )( 'shows Unavailable and omits blogId for %s', ( _label, overrides ) => {
		const queryClient = makeQueryClient();

		renderRow( queryClient, {
			...overrides,
			delivery_methods: {},
		} );

		expect( screen.getByText( 'Unavailable' ) ).toBeVisible();
		expect( screen.queryByText( 'Paused' ) ).not.toBeInTheDocument();
		expect( mockSiteSettingsPopover ).toHaveBeenCalledWith(
			expect.objectContaining( { blogId: undefined } )
		);
	} );

	it( 'links feed-only rows in the Subscriptions portal to the Reader feed page', () => {
		const queryClient = makeQueryClient();

		renderRow(
			queryClient,
			{ is_rss: false, blog_ID: 0, feed_ID: '456', delivery_methods: {} },
			SubscriptionsPortal.Subscriptions
		);

		expect( screen.getByRole( 'link', { name: 'Example Site' } ) ).toHaveAttribute(
			'href',
			'/reader/feeds/456'
		);
	} );

	it( 'links paid unsubscribe confirmation modal to Memberships & donations', async () => {
		const user = userEvent.setup();
		const queryClient = makeQueryClient();

		renderRow( queryClient, { is_paid_subscription: true, is_comp: false } );

		await user.click( screen.getByTitle( 'Unsubscribe' ) );

		const manageLink = screen.getByRole( 'link', { name: 'manage your subscription' } );
		expect( manageLink ).toBeVisible();
		expect( manageLink ).toHaveAttribute(
			'href',
			expect.stringMatching(
				/^https?:\/\/my\.(localhost:\d+|wordpress\.com)\/me\/billing\/monetize-subscriptions$/
			)
		);
		expect( manageLink ).toHaveAttribute( 'target', '_blank' );
		expect( manageLink ).toHaveAttribute( 'rel', 'noopener noreferrer' );
	} );
} );
