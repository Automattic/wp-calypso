/**
 * @vitest-environment jsdom
 */
import { Reader } from '@automattic/data-stores';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { Provider } from 'react-redux';
import configureStore from 'redux-mock-store';
import { vi } from 'vitest';
import { getSubscribedNewsletterCategoriesKey } from 'calypso/data/newsletter-categories/use-subscribed-newsletter-categories-query';
import {
	SubscriptionManagerContextProvider,
	SubscriptionsPortal,
} from 'calypso/landing/subscriptions/components/subscription-manager-context';
import ReaderSiteSubscription, {
	SiteSubscriptionContext,
	SiteSubscriptionContextProps,
} from '../index';

const queryClient = new QueryClient();
const mockStore = configureStore();

const mockSiteSubscriptionContext = (
	subscription: Partial< Reader.SiteSubscriptionDetails< string > > = {}
): SiteSubscriptionContextProps => {
	return {
		data: {
			ID: 123,
			blog_ID: 123,
			feed_ID: 987123654,
			name: 'Test Site',
			URL: 'https://example.com',
			site_icon: 'site_icon_url',
			date_subscribed: '2023-01-01',
			delivery_methods: {},
			subscriber_count: 100,
			payment_details: [],
			...subscription,
		},
		isLoading: false,
		error: null,
		navigate: vi.fn(),
	};
};

const renderReaderSiteSubscription = (
	siteSubscriptionContextValue: SiteSubscriptionContextProps,
	props: React.ComponentProps< typeof ReaderSiteSubscription > = {},
	storeValue = {
		ui: {
			selectedSiteId: 123,
		},
		sites: { items: [] },
		siteSettings: { items: [] },
	},
	client = queryClient
) => {
	const store = mockStore( storeValue );
	act( () => {
		render( <ReaderSiteSubscription { ...props } />, {
			wrapper: ( props ) => {
				return (
					<Provider store={ store }>
						<QueryClientProvider client={ client }>
							<SubscriptionManagerContextProvider portal={ SubscriptionsPortal.Reader }>
								<SiteSubscriptionContext.Provider value={ siteSubscriptionContextValue }>
									{ props.children }
								</SiteSubscriptionContext.Provider>
							</SubscriptionManagerContextProvider>
						</QueryClientProvider>
					</Provider>
				);
			},
		} );
	} );
};

describe( 'ReaderSiteSubscription', () => {
	it( 'renders separators only for visible subscription sections', async () => {
		const client = new QueryClient( {
			defaultOptions: { queries: { staleTime: Infinity, retry: false } },
		} );
		const queryKey = getSubscribedNewsletterCategoriesKey( 123 );
		const disabledCategories = { enabled: false, newsletterCategories: [] };
		client.setQueryData( queryKey, disabledCategories );

		renderReaderSiteSubscription(
			mockSiteSubscriptionContext( {
				delivery_methods: {
					email: {
						send_posts: true,
						post_delivery_frequency: Reader.EmailDeliveryFrequency.Instantly,
					},
				},
			} ),
			undefined,
			undefined,
			client
		);

		expect(
			screen.queryByRole( 'heading', { name: 'Newsletter categories' } )
		).not.toBeInTheDocument();
		expect( screen.getAllByRole( 'separator' ) ).toHaveLength( 1 );

		act( () => {
			client.setQueryData( queryKey, {
				enabled: true,
				newsletterCategories: [
					{
						id: 1,
						name: 'News',
						slug: 'news',
						description: '',
						parent: 0,
						subscribed: true,
					},
				],
			} );
		} );

		expect( await screen.findByRole( 'heading', { name: 'Newsletter categories' } ) ).toBeVisible();
		expect( screen.getByRole( 'checkbox', { name: 'News' } ) ).toBeChecked();
		expect( screen.getAllByRole( 'separator' ) ).toHaveLength( 2 );

		act( () => {
			client.setQueryData( queryKey, disabledCategories );
		} );

		await waitFor( () => {
			expect(
				screen.queryByRole( 'heading', { name: 'Newsletter categories' } )
			).not.toBeInTheDocument();
		} );
		expect( screen.getAllByRole( 'separator' ) ).toHaveLength( 1 );
	} );

	// Tests that the component renders with default props and no errors
	it( 'should render with default props and no errors', () => {
		const date = Intl.DateTimeFormat( 'en', { dateStyle: 'medium' } ).format(
			new Date( '2023-01-01' )
		);

		// Render the component
		renderReaderSiteSubscription( mockSiteSubscriptionContext() );

		// Assert that the back button is rendered
		expect( screen.getByRole( 'button', { name: 'Back' } ) ).toBeInTheDocument();

		// Assert that the site subscription details are rendered
		expect( screen.getAllByTitle( 'View feed' )[ 0 ] ).toBeInTheDocument();
		expect( screen.getByText( /100 subscribers/i ) ).toBeInTheDocument();
		expect( screen.getByText( date ) ).toBeInTheDocument();
		expect( screen.getByAltText( 'Test Site' ) ).toBeInTheDocument();
		const siteLink = screen.getByRole( 'link', { name: /example\.com/ } );
		expect( siteLink ).toHaveAttribute( 'href', 'https://example.com' );
		expect( siteLink ).toHaveAttribute( 'rel', 'noopener noreferrer' );
		expect( siteLink ).toHaveAttribute( 'target', '_blank' );
		expect( screen.getByRole( 'img', { name: '(opens in a new tab)' } ) ).toBeInTheDocument();
		expect( screen.getByRole( 'button', { name: 'Unsubscribe' } ) ).toBeEnabled();
	} );

	it( 'renders the site icon action the caller passes for the blog', () => {
		renderReaderSiteSubscription( mockSiteSubscriptionContext( { blog_ID: 456 } ), {
			renderSiteIconAction: ( blogId ) => <span>Icon action for { blogId }</span>,
		} );

		expect( screen.getByText( 'Icon action for 456' ) ).toBeVisible();
	} );

	it( 'The "View feed" button should navigate to the expected path', async () => {
		renderReaderSiteSubscription( mockSiteSubscriptionContext( { feed_ID: 123456789 } ) );

		expect( screen.getAllByTitle( 'View feed' )[ 0 ] ).toHaveAttribute(
			'href',
			'/reader/feeds/123456789'
		);
	} );

	it( 'shows One-time period for one-time donations with null or one-time renew_interval', () => {
		renderReaderSiteSubscription(
			mockSiteSubscriptionContext( {
				payment_details: [
					{
						ID: '1',
						site_id: '123',
						status: 'active',
						start_date: '2026-01-01',
						end_date: null,
						renew_interval: null,
						renewal_price: '25',
						currency: 'EUR',
						product_id: '10',
						title: 'Donation',
						is_comp: false,
					},
					{
						ID: '2',
						site_id: '123',
						status: 'active',
						start_date: '2026-01-02',
						end_date: null,
						renew_interval: 'one-time',
						renewal_price: '10',
						currency: 'USD',
						product_id: '11',
						title: 'Tip',
						is_comp: false,
					},
				],
			} )
		);

		expect( screen.getByText( '€25 /one time' ) ).toBeVisible();
		expect( screen.getByText( '$10 /one time' ) ).toBeVisible();
		const oneTimeLabels = screen.getAllByText( 'One-time' );
		expect( oneTimeLabels ).toHaveLength( 2 );
		oneTimeLabels.forEach( ( label ) => expect( label ).toBeVisible() );
		expect( screen.queryByText( 'Auto-renews' ) ).not.toBeInTheDocument();
	} );

	it( 'links Manage purchases to Memberships & donations on the dashboard', () => {
		renderReaderSiteSubscription(
			mockSiteSubscriptionContext( {
				payment_details: [
					{
						ID: '1',
						site_id: '123',
						status: 'active',
						start_date: '2026-01-01',
						end_date: null,
						renew_interval: null,
						renewal_price: '25',
						currency: 'EUR',
						product_id: '10',
						title: 'Donation',
						is_comp: false,
					},
				],
			} )
		);

		expect( screen.getByRole( 'link', { name: 'Manage purchases' } ) ).toHaveAttribute(
			'href',
			expect.stringMatching(
				/^https?:\/\/my\.(localhost:\d+|wordpress\.com)\/me\/billing\/monetize-subscriptions$/
			)
		);
	} );

	it( 'opens Memberships & donations when confirming cancellation of a paid subscription', async () => {
		const user = userEvent.setup();
		const openSpy = vi.spyOn( window, 'open' ).mockImplementation( () => null );

		try {
			renderReaderSiteSubscription(
				mockSiteSubscriptionContext( {
					payment_details: [
						{
							ID: '1',
							site_id: '123',
							status: 'active',
							start_date: '2026-01-01',
							end_date: null,
							renew_interval: null,
							renewal_price: '25',
							currency: 'EUR',
							product_id: '10',
							title: 'Donation',
							is_comp: false,
						},
					],
				} )
			);

			await user.click( screen.getByRole( 'button', { name: 'Unsubscribe' } ) );
			await user.click( screen.getByRole( 'button', { name: 'Manage purchases' } ) );

			expect( openSpy ).toHaveBeenCalledWith(
				expect.stringMatching(
					/^https?:\/\/my\.(localhost:\d+|wordpress\.com)\/me\/billing\/monetize-subscriptions$/
				),
				'_blank'
			);
		} finally {
			openSpy.mockRestore();
		}
	} );

	it( "shows Renews on date, Auto-renews, and Doesn't expire for non-one-time plans", () => {
		renderReaderSiteSubscription(
			mockSiteSubscriptionContext( {
				payment_details: [
					{
						ID: '1',
						site_id: '123',
						status: 'active',
						start_date: '2026-01-01',
						end_date: null,
						renew_interval: '1 month',
						renewal_price: '5',
						currency: 'USD',
						product_id: '20',
						title: 'Monthly',
						is_comp: false,
					},
					{
						ID: '2',
						site_id: '123',
						status: 'active',
						start_date: '2026-01-01',
						end_date: null,
						renew_interval: 'one-time',
						renewal_price: '0',
						currency: 'USD',
						product_id: '22',
						title: 'Gold',
						is_comp: true,
					},
					{
						ID: '3',
						site_id: '123',
						status: 'active',
						start_date: '2026-01-01',
						end_date: '2030-05-15T12:00:00Z',
						renew_interval: '1 year',
						renewal_price: '50',
						currency: 'USD',
						product_id: '23',
						title: 'Yearly',
						is_comp: false,
					},
				],
			} )
		);

		expect( screen.getByText( '$5 /per month' ) ).toBeVisible();
		expect( screen.getByText( '$50 /per year' ) ).toBeVisible();
		expect( screen.getByText( 'Complimentary: Gold' ) ).toBeVisible();
		expect( screen.getByText( 'Auto-renews' ) ).toBeVisible();
		expect( screen.getByText( "Doesn't expire" ) ).toBeVisible();
		expect( screen.getByText( 'Renews on May 15, 2030' ) ).toBeVisible();
		expect( screen.queryByText( 'One-time' ) ).not.toBeInTheDocument();
	} );
} );
