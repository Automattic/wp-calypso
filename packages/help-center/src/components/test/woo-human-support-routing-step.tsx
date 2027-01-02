import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import apiFetch from '@wordpress/api-fetch';
import { MemoryRouter, useNavigate } from 'react-router-dom';
import { vi } from 'vitest';
import { HelpCenterRequiredContextProvider } from '../../contexts/HelpCenterContext';
import { WooHumanSupportRoutingStep } from '../woo-human-support-routing-step';
import type { WooHandoff } from '../../data/use-woo-handoff';
import type { WooHandoffData } from '../../human-routing/woo-handoff';
import type { HumanSupportRequest, SupportInteractionEvent } from '@automattic/odie-client';
import type { NavigateFunction } from 'react-router-dom';

let mockHandoff: { data?: WooHandoff; isPending: boolean };
let mockMessagingAvailability: { data?: { is_available: boolean } };
let mockIsChatLoaded = true;
const mockRecordTracksEvent = vi.fn();

vi.mock( '../../data/use-woo-handoff', () => ( {
	useWooHandoff: () => mockHandoff,
} ) );

const loaded = ( data: WooHandoffData | null, isSupportBlocked = false ) => ( {
	data: { merchant: data, isSupportBlocked },
	isPending: false,
} );

// Whether a Woo HE is online, from WordPress.com's chat availability check.
vi.mock( '@automattic/zendesk-client', async ( importOriginal ) => ( {
	...( await importOriginal< object >() ),
	useZendeskMessagingAvailability: () => mockMessagingAvailability,
} ) );

vi.mock( '../../hooks/use-help-center-tracks-event', () => ( {
	useHelpCenterTracksEvent: () => mockRecordTracksEvent,
} ) );

vi.mock( '@automattic/odie-client', () => ( {
	useOdieAssistantContext: () => ( {
		chat: {
			odieId: 7873852,
			messages: [ { role: 'user', type: 'message', content: 'I need help with my store' } ],
		},
		isChatLoaded: mockIsChatLoaded,
	} ),
} ) );

// WooCommerce.com's support form endpoints, which file the ticket, and the Help Center's endpoints,
// which WooCommerce.com sends to WordPress.com since it can't reach its APIs directly.
vi.mock( '@wordpress/api-fetch', () => ( { default: vi.fn() } ) );
vi.mock( 'wpcom-proxy-request', () => ( { canAccessWpcomApis: () => false } ) );

const ticketRequests = () =>
	vi
		.mocked( apiFetch )
		.mock.calls.filter( ( [ options ] ) => options.path === '/wccom/support-form/create-ticket' )
		.map( ( [ options ] ) => options.data );

const store = ( domain: string ) => ( { url: `https://${ domain }`, domain } );

const merchant = ( overrides: Partial< WooHandoffData > = {} ): WooHandoffData => ( {
	supportTier: 'tier_2',
	isPaying: true,
	isWooEnterpriseCustomer: false,
	connectedStores: [ store( 'one.example' ), store( 'two.example' ) ],
	supportedProducts: [
		{
			slug: 'woocommerce-subscriptions',
			name: 'WooCommerce Subscriptions',
			supportType: 'woo',
			isRevShare: false,
			zendeskSlug: 'woocommerce_subscriptions',
		},
		{
			slug: 'stripe-tax',
			name: 'Stripe Tax',
			supportType: 'external',
			isRevShare: false,
			externalSupportUrl: 'https://example.com/support',
		},
		{ slug: 'wc-core', name: 'WooCommerce', supportType: 'woo', isRevShare: false },
	],
	isVendor: false,
	...overrides,
} );

const request: HumanSupportRequest = {
	createdFrom: 'automatic_escalation',
	flags: { isEmergency: false, emergencyType: null, routeToEmail: false, isUnknownCharge: false },
};

const startChat = vi.fn();
const dismiss = vi.fn();
const setInputHint = vi.fn();

let navigateInTest: NavigateFunction;
const CaptureNavigate = () => {
	navigateInTest = useNavigate();
	return null;
};

/**
 * The chat's support interaction, which the Help Center opens with its ID in the route, and the
 * product of the page the Help Center was opened from.
 */
const renderStep = (
	humanSupportRequest = request,
	interactionId: string | null = null,
	pageProductSlug?: string
) => {
	const queryClient = new QueryClient( { defaultOptions: { mutations: { retry: false } } } );

	return render(
		<WooHumanSupportRoutingStep
			request={ humanSupportRequest }
			startChat={ startChat }
			dismiss={ dismiss }
			setInputHint={ setInputHint }
		/>,
		{
			wrapper: ( { children } ) => (
				<QueryClientProvider client={ queryClient }>
					<HelpCenterRequiredContextProvider
						value={ {
							currentUser: { ID: 1 } as never,
							sectionName: 'help-center',
							productSlug: pageProductSlug,
						} }
					>
						<MemoryRouter
							initialEntries={ [ interactionId ? `/odie?id=${ interactionId }` : '/odie' ] }
						>
							<CaptureNavigate />
							{ children }
						</MemoryRouter>
					</HelpCenterRequiredContextProvider>
				</QueryClientProvider>
			),
		}
	);
};

const INTERACTION_ID = '3f1c9a52-woo-chat';

/** Answers the support form's endpoints as before, and the chat's interaction with these events. */
const mockInteraction = ( events: SupportInteractionEvent[] ) =>
	vi.mocked( apiFetch ).mockImplementation( ( async ( { path }: { path?: string } ) =>
		path?.startsWith( `/help-center/support-interactions/${ INTERACTION_ID }` )
			? {
					uuid: INTERACTION_ID,
					status: 'open',
					environment: 'production',
					users: [],
					events: [ { event_source: 'odie', event_external_id: '7873852' }, ...events ],
				}
			: { success: true, data: 'Sent' } ) as never );

const interactionEventRequests = () =>
	vi
		.mocked( apiFetch )
		.mock.calls.filter( ( [ options ] ) =>
			options.path?.startsWith( `/help-center/support-interactions/${ INTERACTION_ID }/events` )
		)
		.map( ( [ options ] ) => options.data );

const question = () => screen.getByLabelText( 'What do you need help with?' );
const continueButton = () => screen.getByRole( 'button', { name: 'Continue' } );

const lastDecision = () =>
	mockRecordTracksEvent.mock.calls.find(
		( [ name ] ) => name === 'calypso_helpcenter_human_support_routing_decided'
	)?.[ 1 ];

beforeEach( () => {
	vi.clearAllMocks();
	// jsdom doesn't scroll, and the chat's waiting line scrolls itself into view.
	Element.prototype.scrollIntoView = vi.fn();
	mockHandoff = loaded( merchant() );
	mockMessagingAvailability = { data: { is_available: true } };
	mockIsChatLoaded = true;
	vi.mocked( apiFetch ).mockResolvedValue( { success: true, data: 'Sent' } );
} );

describe( 'WooHumanSupportRoutingStep', () => {
	it( "waits for the merchant's details", () => {
		mockHandoff = { isPending: true };
		renderStep();

		expect( screen.queryByLabelText( 'What do you need help with?' ) ).not.toBeInTheDocument();
		expect( continueButton() ).toHaveAttribute( 'aria-disabled', 'true' );
	} );

	it( 'turns away a merchant the support form blocks', async () => {
		mockHandoff = loaded( null, true );
		renderStep();

		expect(
			screen.getByText( /You no longer have access to our direct support channels/ )
		).toBeInTheDocument();
		expect( screen.queryByRole( 'button', { name: 'Continue' } ) ).not.toBeInTheDocument();
		expect( screen.queryByRole( 'button', { name: 'Done' } ) ).not.toBeInTheDocument();
		expect( dismiss ).not.toHaveBeenCalled();
		expect( startChat ).not.toHaveBeenCalled();
	} );

	it( 'waits for the type of question', async () => {
		renderStep();

		expect( continueButton() ).toHaveAttribute( 'aria-disabled', 'true' );

		await userEvent.selectOptions( question(), 'account' );

		expect( continueButton() ).not.toHaveAttribute( 'aria-disabled', 'true' );
		expect( screen.queryByLabelText( 'Product' ) ).not.toBeInTheDocument();
		expect( screen.queryByLabelText( 'Store' ) ).not.toBeInTheDocument();
	} );

	/**
	 * The support form takes only account requests until the merchant confirms their email address.
	 * Merchants found out only after picking another question, and some never got a ticket.
	 */
	it( 'with an unverified email, says why and continues with an account request', async () => {
		mockHandoff = loaded( merchant( { isEmailVerified: false } ) );
		renderStep();

		await userEvent.click( continueButton() );

		expect( screen.getByText( 'Please confirm your email address.' ) ).toBeInTheDocument();
		expect( lastDecision() ).toMatchObject( { route: 'chat', row_id: 12, question: 'account' } );
		expect( startChat ).toHaveBeenCalled();
	} );

	/** A failed availability check must not turn every chat into a ticket. */
	it.each( [
		[ 'an HE is online', { is_available: true }, true ],
		[ "the availability check doesn't answer", undefined, null ],
	] )(
		'routes the request with the table and starts the chat when %s',
		async ( _name, availability, isHeOnline ) => {
			mockMessagingAvailability = { data: availability };
			renderStep();

			await userEvent.selectOptions( question(), 'account' );
			await userEvent.click( continueButton() );

			expect( lastDecision() ).toMatchObject( {
				route: 'chat',
				row_id: 12,
				question: 'account',
				has_merchant_data: true,
				is_he_online: isHeOnline,
				created_from: 'automatic_escalation',
			} );
			expect( startChat ).toHaveBeenCalled();
			expect( ticketRequests() ).toEqual( [] );
		}
	);

	/** With nobody online, a chat waits in an empty queue, so it becomes a ticket (WOOPUBR-2430). */
	it( 'files a ticket instead of a chat when no HE is online', async () => {
		mockMessagingAvailability = { data: { is_available: false } };
		renderStep();

		// A paying Tier 2 merchant with an account question gets a chat (row 12).
		await userEvent.selectOptions( question(), 'account' );
		await userEvent.click( continueButton() );

		expect( await screen.findByText( 'Request sent' ) ).toBeInTheDocument();
		expect( ticketRequests() ).toEqual( [
			expect.objectContaining( { tags: [ 'woo_support_flow_help_center', 'woo_no_he_online' ] } ),
		] );
		expect( startChat ).not.toHaveBeenCalled();
		expect( lastDecision()?.is_he_online ).toBe( false );
	} );

	/** While Woo has chat switched off for a closure, nobody should land in a chat no one answers. */
	it.each( [
		[
			'a chat row',
			{},
			async () => {
				await userEvent.selectOptions( question(), 'account' );
			},
		],
		[
			'an externally supported product without a support link',
			{
				supportedProducts: [
					{
						slug: 'stripe-tax',
						name: 'Stripe Tax',
						supportType: 'external' as const,
						isRevShare: false,
					},
				],
			},
			async () => {
				await userEvent.selectOptions( question(), 'technical-support' );
				await userEvent.selectOptions( screen.getByLabelText( 'Product' ), 'stripe-tax' );
			},
		],
	] )(
		'files a ticket instead of a chat for %s when chat is off',
		async ( _name, overrides, answer ) => {
			mockHandoff = loaded( merchant( { ...overrides, isChatOff: true } ) );
			renderStep();

			await answer();
			await userEvent.click( continueButton() );

			expect( await screen.findByText( 'Request sent' ) ).toBeInTheDocument();
			expect( ticketRequests() ).toEqual( [
				expect.objectContaining( { tags: [ 'woo_support_flow_help_center', 'woo_chat_off' ] } ),
			] );
			expect( startChat ).not.toHaveBeenCalled();
			expect( lastDecision()?.is_chat_off ).toBe( true );
		}
	);

	/** The tag counts the chats a closure turned into tickets, so non-emergency tickets stay untagged. */
	it( "doesn't tag a request that would have been a ticket anyway while chat is off", async () => {
		mockHandoff = loaded( merchant( { isChatOff: true } ) );
		renderStep();

		// A paying Tier 2 merchant starting or scaling a store gets a ticket (row 13).
		await userEvent.selectOptions( question(), 'start-scale-store' );
		await userEvent.click( continueButton() );

		expect( await screen.findByText( 'Request sent' ) ).toBeInTheDocument();
		expect( ticketRequests() ).toEqual( [
			expect.objectContaining( { tags: [ 'woo_support_flow_help_center' ] } ),
		] );
	} );

	it.each( [
		[ 'chat is off', { isChatOff: true }, true, [ 'woo_chat_off' ] ],
		[ 'chat is on', {}, true, [] ],
		[ 'only no HE is online', {}, false, [] ],
	] )(
		"tags a non-paying merchant's emergency ticket when %s",
		async ( _name, overrides, isHeOnline, fallbackTags ) => {
			mockHandoff = loaded( merchant( { ...overrides, isPaying: false } ) );
			mockMessagingAvailability = { data: { is_available: isHeOnline } };
			renderStep( {
				...request,
				flags: { ...request.flags, isEmergency: true, emergencyType: 'site_down' },
			} );

			await userEvent.selectOptions( question(), 'account' );
			await userEvent.click( continueButton() );

			expect( await screen.findByText( 'Request sent' ) ).toBeInTheDocument();
			expect( lastDecision() ).toMatchObject( { route: 'ticket', row_id: 4 } );
			expect( ticketRequests() ).toEqual( [
				expect.objectContaining( {
					tags: [
						'woo_support_flow_help_center',
						'woo_emergency',
						'woo_emergency_site_down',
						...fallbackTags,
					],
				} ),
			] );
		}
	);

	it( 'starts only one chat on a double click', async () => {
		renderStep();

		await userEvent.selectOptions( question(), 'account' );
		await userEvent.dblClick( continueButton() );

		expect( startChat ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'asks for the product and store for technical support', async () => {
		renderStep();

		await userEvent.selectOptions( question(), 'technical-support' );
		expect( continueButton() ).toHaveAttribute( 'aria-disabled', 'true' );

		await userEvent.selectOptions(
			screen.getByLabelText( 'Product' ),
			'woocommerce-subscriptions'
		);
		expect( continueButton() ).toHaveAttribute( 'aria-disabled', 'true' );

		await userEvent.selectOptions( screen.getByLabelText( 'Store' ), 'https://two.example' );
		await userEvent.click( continueButton() );

		expect( lastDecision() ).toMatchObject( {
			route: 'chat',
			row_id: 12,
			product: 'woocommerce-subscriptions',
			has_store: true,
		} );
		// The store and product go to Zendesk with the chat.
		expect( startChat ).toHaveBeenCalledWith( {
			siteUrl: 'https://two.example',
			ticketFields: { 25254766: 'woocommerce_subscriptions' },
		} );
	} );

	/** Opened from a product page, the merchant doesn't have to pick the product again (WCCOM-3353). */
	it( 'starts with Technical support and the product of the page it was opened from', async () => {
		renderStep( request, null, 'woocommerce-subscriptions' );

		await userEvent.selectOptions( screen.getByLabelText( 'Store' ), 'https://two.example' );
		await userEvent.click( continueButton() );

		expect( lastDecision() ).toMatchObject( {
			route: 'chat',
			row_id: 12,
			question: 'technical-support',
			product: 'woocommerce-subscriptions',
		} );
	} );

	/** A merchant who doesn't have the page's product may have a presales question, so nothing is picked. */
	it( "asks as before when the merchant doesn't have the page's product", () => {
		renderStep( request, null, 'woocommerce-bookings' );

		expect( question() ).toHaveValue( '' );
	} );

	/**
	 * Merchants whose product wasn't in the list couldn't continue, and some never got a ticket. One who
	 * doesn't pay, such as after a failed license renewal, was sent to the forums.
	 */
	it( "routes a product that isn't listed like Presales, and files it under Core", async () => {
		mockHandoff = loaded( merchant( { isPaying: false } ) );
		renderStep();

		await userEvent.selectOptions( question(), 'technical-support' );
		await userEvent.selectOptions( screen.getByLabelText( 'Product' ), 'Another product' );
		await userEvent.selectOptions( screen.getByLabelText( 'Store' ), 'https://two.example' );
		await userEvent.click( continueButton() );

		// A merchant who doesn't pay gets a ticket for Presales (row 15), not the forums (row 16).
		expect( await screen.findByText( 'Request sent' ) ).toBeInTheDocument();
		expect( lastDecision() ).toMatchObject( {
			route: 'ticket',
			row_id: 15,
			question: 'technical-support',
			product: 'another-product',
		} );
		expect( ticketRequests() ).toEqual( [
			expect.objectContaining( { helpCategory: 'broken', productSlug: 'wc-core' } ),
		] );
	} );

	it( 'sends a typed store address with https://', async () => {
		renderStep();

		await userEvent.selectOptions( question(), 'technical-support' );
		await userEvent.selectOptions(
			screen.getByLabelText( 'Product' ),
			'woocommerce-subscriptions'
		);
		await userEvent.selectOptions( screen.getByLabelText( 'Store' ), 'another-site' );
		await userEvent.type( screen.getByLabelText( 'Store address' ), 'other.example' );
		await userEvent.click( continueButton() );

		expect( startChat ).toHaveBeenCalledWith(
			expect.objectContaining( { siteUrl: 'https://other.example' } )
		);
	} );

	it( 'asks for the address of another site', async () => {
		renderStep();

		await userEvent.selectOptions( question(), 'technical-support' );
		await userEvent.selectOptions(
			screen.getByLabelText( 'Product' ),
			'woocommerce-subscriptions'
		);
		await userEvent.selectOptions( screen.getByLabelText( 'Store' ), 'another-site' );
		expect( continueButton() ).toHaveAttribute( 'aria-disabled', 'true' );

		await userEvent.type( screen.getByLabelText( 'Store address' ), 'https://other.example' );

		expect( continueButton() ).not.toHaveAttribute( 'aria-disabled', 'true' );
	} );

	it( "doesn't ask for the store when there is only one", async () => {
		mockHandoff = loaded( merchant( { connectedStores: [ store( 'one.example' ) ] } ) );
		renderStep();

		await userEvent.selectOptions( question(), 'technical-support' );
		await userEvent.selectOptions(
			screen.getByLabelText( 'Product' ),
			'woocommerce-subscriptions'
		);

		expect( screen.queryByLabelText( 'Store' ) ).not.toBeInTheDocument();
		await userEvent.click( continueButton() );
		expect( lastDecision() ).toMatchObject( { has_store: true } );
	} );

	it( 'asks for the store address when no store is connected', async () => {
		mockHandoff = loaded( merchant( { connectedStores: [] } ) );
		renderStep();

		await userEvent.selectOptions( question(), 'technical-support' );
		await userEvent.selectOptions(
			screen.getByLabelText( 'Product' ),
			'woocommerce-subscriptions'
		);

		expect( screen.queryByLabelText( 'Store' ) ).not.toBeInTheDocument();
		expect( screen.getByLabelText( 'Store address' ) ).toBeInTheDocument();
	} );

	it( "doesn't ask for the store for an externally supported product", async () => {
		renderStep();

		await userEvent.selectOptions( question(), 'technical-support' );
		await userEvent.selectOptions( screen.getByLabelText( 'Product' ), 'stripe-tax' );

		expect( screen.queryByLabelText( 'Store' ) ).not.toBeInTheDocument();
		expect( continueButton() ).not.toHaveAttribute( 'aria-disabled', 'true' );
	} );

	it( 'asks only for the store for presales, and lets the merchant skip it', async () => {
		renderStep();

		await userEvent.selectOptions( question(), 'pre-sales' );

		expect( screen.queryByLabelText( 'Product' ) ).not.toBeInTheDocument();
		expect( screen.getByLabelText( 'Store' ) ).toBeInTheDocument();
		await userEvent.click( continueButton() );
		expect( lastDecision() ).toMatchObject( {
			route: 'ticket',
			row_id: 13,
			question: 'pre-sales',
			product: null,
			has_store: false,
		} );
	} );

	it( 'offers vendor questions to vendors only', () => {
		const { unmount } = renderStep();
		expect(
			screen.queryByRole( 'option', { name: 'Marketplace Vendors' } )
		).not.toBeInTheDocument();
		unmount();

		mockHandoff = loaded( merchant( { isVendor: true } ) );
		renderStep();
		expect( screen.getByRole( 'option', { name: 'Marketplace Vendors' } ) ).toBeInTheDocument();
	} );

	it( 'sends the request to a ticket without merchant data', async () => {
		mockHandoff = loaded( null );
		renderStep();

		await userEvent.selectOptions( question(), 'technical-support' );
		// No product list to pick from, and no stores, so only the store address is asked.
		expect( screen.queryByLabelText( 'Product' ) ).not.toBeInTheDocument();
		await userEvent.type( screen.getByLabelText( 'Store address' ), 'https://other.example' );
		await userEvent.click( continueButton() );

		expect( lastDecision() ).toMatchObject( {
			route: 'ticket',
			row_id: 5,
			has_merchant_data: false,
		} );
	} );

	it( "uses the bot's emergency flag", async () => {
		mockHandoff = loaded( merchant( { isPaying: false } ) );
		renderStep( {
			...request,
			flags: {
				isEmergency: true,
				emergencyType: 'site_down',
				routeToEmail: false,
				isUnknownCharge: false,
			},
		} );

		await userEvent.selectOptions( question(), 'account' );
		await userEvent.click( continueButton() );

		expect( lastDecision() ).toMatchObject( { route: 'ticket', row_id: 4, is_emergency: true } );
	} );

	/** Without the tags, Zendesk's High priority trigger misses a paying merchant's emergency. */
	it( "tags a paying merchant's emergency chat", async () => {
		renderStep( {
			...request,
			flags: { ...request.flags, isEmergency: true, emergencyType: 'checkout_broken' },
		} );

		await userEvent.selectOptions( question(), 'account' );
		await userEvent.click( continueButton() );

		expect( lastDecision() ).toMatchObject( { route: 'chat', row_id: 3 } );
		expect( startChat ).toHaveBeenCalledWith( {
			tags: [ 'woo_emergency', 'woo_emergency_checkout_broken' ],
		} );
	} );

	/**
	 * The step decides on every render, so a second ticket would file the same charge twice. Zendesk
	 * tells these tickets apart by the tag.
	 */
	it( "files one tagged ticket for the bot's unknown charge without asking anything", async () => {
		const unknownCharge = { ...request, flags: { ...request.flags, isUnknownCharge: true } };
		const { rerender } = renderStep( unknownCharge );
		rerender(
			<WooHumanSupportRoutingStep
				request={ unknownCharge }
				startChat={ startChat }
				dismiss={ dismiss }
				setInputHint={ setInputHint }
			/>
		);

		expect( await screen.findByText( 'Request sent' ) ).toBeInTheDocument();
		expect( screen.queryByLabelText( 'What do you need help with?' ) ).not.toBeInTheDocument();
		expect( lastDecision() ).toMatchObject( {
			route: 'ticket',
			row_id: 2,
			question: null,
			product: null,
			has_store: false,
			is_unknown_charge: true,
		} );
		expect( ticketRequests() ).toHaveLength( 1 );
		expect( ticketRequests()[ 0 ] ).toMatchObject( {
			helpCategory: 'account',
			accountHelpTopic: 'I need help with an unrecognized charge.',
			tags: [ 'woo_support_flow_help_center', 'woo_unknown_charge' ],
		} );
		expect( startChat ).not.toHaveBeenCalled();
	} );

	it( "sends the bot's account recovery to the contact form without asking anything", () => {
		renderStep( { ...request, flags: { ...request.flags, routeToEmail: true } } );

		expect( screen.queryByLabelText( 'What do you need help with?' ) ).not.toBeInTheDocument();
		expect( lastDecision() ).toMatchObject( { route: 'email-form', row_id: 1 } );
		// Signed in, the support form replies to the account's address, which may be the lost one.
		expect( screen.getByRole( 'link', { name: 'Go to Contact us' } ) ).toHaveAttribute(
			'href',
			'https://woocommerce.com/contact-us/'
		);
		expect( startChat ).not.toHaveBeenCalled();
		expect( ticketRequests() ).toHaveLength( 0 );
	} );

	it( "waits for the merchant's details before going on without the questions", () => {
		mockHandoff = { isPending: true };
		const accountRecovery = { ...request, flags: { ...request.flags, routeToEmail: true } };
		const { rerender } = renderStep( accountRecovery );

		expect( startChat ).not.toHaveBeenCalled();
		expect( screen.queryByLabelText( 'What do you need help with?' ) ).not.toBeInTheDocument();

		mockHandoff = loaded( merchant() );
		rerender(
			<WooHumanSupportRoutingStep
				request={ accountRecovery }
				startChat={ startChat }
				dismiss={ dismiss }
				setInputHint={ setInputHint }
			/>
		);

		expect( lastDecision() ).toMatchObject( { route: 'email-form', row_id: 1 } );
		expect( screen.getByText( 'Contact us by email' ) ).toBeInTheDocument();
	} );

	it( 'turns away a blocked merchant even when the bot decides the route', () => {
		mockHandoff = loaded( null, true );
		renderStep( { ...request, flags: { ...request.flags, routeToEmail: true } } );

		expect(
			screen.getByText( /You no longer have access to our direct support channels/ )
		).toBeInTheDocument();
		expect( lastDecision() ).toBeUndefined();
		expect( startChat ).not.toHaveBeenCalled();
	} );

	it( 'drops the request on cancel', async () => {
		renderStep();

		await userEvent.click( screen.getByRole( 'button', { name: 'Cancel' } ) );

		expect( dismiss ).toHaveBeenCalled();
		expect( startChat ).not.toHaveBeenCalled();
	} );

	/** The message box points to what the step waits for. With an unverified email, that's Continue. */
	it.each( [
		[ 'its questions', true, 'Please answer the questions above so your request can be forwarded' ],
		[
			'Continue with an unverified email',
			false,
			'Please click Continue above so your request can be forwarded',
		],
	] )( 'points the message box to %s', ( _name, isEmailVerified, hint ) => {
		mockHandoff = loaded( merchant( { isEmailVerified } ) );
		renderStep();

		expect( setInputHint ).toHaveBeenLastCalledWith( hint );
	} );

	it( 'stops pointing the message box to the questions once they are answered', async () => {
		renderStep();

		await userEvent.selectOptions( question(), 'start-scale-store' );
		await userEvent.click( continueButton() );

		expect( await screen.findByText( 'Request sent' ) ).toBeInTheDocument();
		expect( setInputHint ).toHaveBeenLastCalledWith( null );
	} );

	/** Cancel or a message to the bot closes the step, which mustn't leave the hint behind. */
	it( 'stops pointing the message box to the questions when it closes', () => {
		const { unmount } = renderStep();

		unmount();

		expect( setInputHint ).toHaveBeenLastCalledWith( null );
	} );

	describe( 'files a ticket', () => {
		it( 'files the ticket and says it was sent', async () => {
			renderStep();

			// A paying Tier 2 merchant starting or scaling a store gets a ticket (row 13).
			await userEvent.selectOptions( question(), 'start-scale-store' );
			await userEvent.click( continueButton() );

			expect( await screen.findByText( 'Request sent' ) ).toBeInTheDocument();
			expect( ticketRequests() ).toEqual( [
				expect.objectContaining( {
					helpCategory: 'start-scale-store',
					subject: 'I need help with my store',
					tags: [ 'woo_support_flow_help_center' ],
					aiChatId: 7873852,
				} ),
			] );
			expect( mockRecordTracksEvent ).toHaveBeenCalledWith(
				'calypso_helpcenter_human_support_ticket_created',
				{ row_id: 13, help_category: 'start-scale-store', ssr_refreshed: null }
			);
			expect( startChat ).not.toHaveBeenCalled();
		} );

		/** Without the chat client, starting a chat would lose the request. */
		it( "files a ticket instead of a chat when the chat hasn't loaded", async () => {
			mockIsChatLoaded = false;
			renderStep();

			// A paying Tier 2 merchant's account question would start a chat (row 12).
			await userEvent.selectOptions( question(), 'account' );
			await userEvent.click( continueButton() );

			expect( await screen.findByText( 'Request sent' ) ).toBeInTheDocument();
			expect( ticketRequests() ).toEqual( [
				expect.objectContaining( { helpCategory: 'account' } ),
			] );
			expect( startChat ).not.toHaveBeenCalled();
		} );

		/** A failed ticket must say why and let the merchant send it again, or they're stuck. */
		it( 'shows why the ticket failed, and sends it again', async () => {
			vi.mocked( apiFetch ).mockRejectedValueOnce( {
				success: false,
				data: [ "Something went wrong and we couldn't submit your ticket! Please try again." ],
			} );
			renderStep();

			await userEvent.selectOptions( question(), 'start-scale-store' );
			await userEvent.click( continueButton() );

			expect( await screen.findByRole( 'alert' ) ).toHaveTextContent(
				/^Something went wrong and we couldn't submit your ticket! Please try again\.$/
			);

			await userEvent.click( screen.getByRole( 'button', { name: 'Try again' } ) );

			expect( await screen.findByText( 'Request sent' ) ).toBeInTheDocument();
			expect( ticketRequests() ).toHaveLength( 2 );
		} );

		/** A technical question about a product its vendor supports, which the vendor gets by email. */
		const continueToVendor = async () => {
			mockHandoff = loaded(
				merchant( {
					supportedProducts: [
						{
							slug: 'vendor-extension',
							name: 'Vendor Extension',
							supportType: 'third_party',
							isRevShare: false,
						},
					],
				} )
			);
			renderStep();

			await userEvent.selectOptions( question(), 'technical-support' );
			await userEvent.selectOptions( screen.getByLabelText( 'Product' ), 'vendor-extension' );
			await userEvent.selectOptions( screen.getByLabelText( 'Store' ), 'https://one.example' );
			await userEvent.click( continueButton() );
		};
		const pastedSsr = () => screen.getByLabelText( 'System Status Report' );
		const pasteSsr = async ( ssr: string ) => {
			await userEvent.click( pastedSsr() );
			await userEvent.paste( ssr );
		};
		const sendButton = () => screen.getByRole( 'button', { name: 'Send' } );

		/**
		 * The vendor gets the conversation and the store address by email, so the merchant agrees first.
		 * WooCommerce.com never pulls a store's report for a vendor, so the merchant pastes it (WOOPUBR-2466).
		 */
		it( "asks before sending the ticket and the store's report to a product's vendor", async () => {
			await continueToVendor();

			expect(
				screen.getByText( 'Send your request to the Vendor Extension team?' )
			).toBeInTheDocument();
			expect( ticketRequests() ).toHaveLength( 0 );

			await pasteSsr( '### WordPress Environment ###' );
			await userEvent.click( sendButton() );

			expect(
				await screen.findByText(
					'The Vendor Extension team will reply to you by email. To add more details, reply to that email.'
				)
			).toBeInTheDocument();
			expect( ticketRequests() ).toEqual( [
				expect.objectContaining( {
					helpCategory: 'broken',
					productSlug: 'vendor-extension',
					websiteOption: 'manual-site',
					SSR: '### WordPress Environment ###',
				} ),
			] );
			// With this flag, WooCommerce.com would drop a report it can't read instead of saying so.
			expect( ticketRequests()[ 0 ] ).not.toHaveProperty( 'isSsrUnavailable' );
		} );

		/** Without the report, the vendor has to email the merchant to ask for it. */
		it( "doesn't send the vendor a ticket without the store's report", async () => {
			await continueToVendor();

			await userEvent.click( sendButton() );

			expect( pastedSsr() ).toBeInTheDocument();
			expect( ticketRequests() ).toHaveLength( 0 );
		} );

		/** A merchant can't open the dashboard of a store that's down, so requiring the report would block them. */
		it( 'sends the vendor a ticket without a report when the store is offline', async () => {
			await continueToVendor();

			await userEvent.click(
				screen.getByLabelText( 'My production site is offline due to a critical issue' )
			);
			await userEvent.click( sendButton() );

			expect( await screen.findByText( 'Request sent' ) ).toBeInTheDocument();
			expect( ticketRequests() ).toEqual( [
				expect.objectContaining( { productSlug: 'vendor-extension', isSiteOffline: true } ),
			] );
			// WooCommerce.com tags the ticket site_offline or woo_ssr_unavailable, so only one is sent.
			expect( ticketRequests()[ 0 ] ).not.toHaveProperty( 'isSsrUnavailable' );
		} );

		/** WooCommerce.com rejects a report it can't read. Sending it again as it is would fail again. */
		it( 'keeps the pasted report and says why when the vendor ticket fails', async () => {
			vi.mocked( apiFetch ).mockRejectedValueOnce( {
				success: false,
				data: [ 'System Status Report is invalid or unsupported' ],
			} );
			await continueToVendor();

			await pasteSsr( 'not a report' );
			await userEvent.click( sendButton() );

			expect( await screen.findByRole( 'alert' ) ).toHaveTextContent(
				/^System Status Report is invalid or unsupported$/
			);
			expect( pastedSsr() ).toHaveValue( 'not a report' );
			expect( sendButton() ).toBeInTheDocument();
		} );
	} );

	describe( 'sends one ticket per AI chat', () => {
		/** Without the record, the chat's next request for a person files a second ticket. */
		it( "records the ticket on the chat's support interaction", async () => {
			mockInteraction( [] );
			renderStep( request, INTERACTION_ID );

			await userEvent.selectOptions( question(), 'start-scale-store' );
			await userEvent.click( continueButton() );

			await waitFor( () =>
				expect( interactionEventRequests() ).toEqual( [
					{
						event_source: 'help-center',
						event_external_id: '7873852',
						event_metadata: '{"type":"woo_ticket","vendor_name":null}',
					},
				] )
			);
		} );

		/** Support had to merge each extra ticket from the same chat by hand. */
		it( "shows the chat's earlier ticket instead of sending another", async () => {
			mockInteraction( [
				{
					event_source: 'help-center',
					event_external_id: '7873852',
					// wpcom returns the JSON string the event was added with.
					metadata: '{"type":"woo_ticket","vendor_name":null}',
				},
			] );
			// The bot's unknown charge goes to a ticket without asking anything.
			renderStep(
				{ ...request, flags: { ...request.flags, isUnknownCharge: true } },
				INTERACTION_ID
			);

			expect( await screen.findByText( 'Request sent' ) ).toBeInTheDocument();
			expect( ticketRequests() ).toHaveLength( 0 );
		} );

		/** A new chat drops the interaction before this step goes, and the step sent the ticket again. */
		it( 'sends no ticket when a new chat drops the interaction', async () => {
			mockInteraction( [
				{
					event_source: 'help-center',
					event_external_id: '7873852',
					metadata: '{"type":"woo_ticket","vendor_name":null}',
				},
			] );
			renderStep(
				{ ...request, flags: { ...request.flags, isUnknownCharge: true } },
				INTERACTION_ID
			);
			await screen.findByText( 'Request sent' );

			await act( async () => navigateInTest( '/odie' ) );

			expect( ticketRequests() ).toHaveLength( 0 );
		} );
	} );

	describe( 'routes the Help Center answers itself', () => {
		it( 'links to the support of an externally supported product', async () => {
			renderStep();

			await userEvent.selectOptions( question(), 'technical-support' );
			await userEvent.selectOptions( screen.getByLabelText( 'Product' ), 'stripe-tax' );
			await userEvent.click( continueButton() );

			expect( screen.getByText( 'Stripe Tax has its own support' ) ).toBeInTheDocument();
			expect( screen.getByRole( 'link', { name: 'Contact Stripe Tax Support' } ) ).toHaveAttribute(
				'href',
				'https://example.com/support'
			);
			expect( startChat ).not.toHaveBeenCalled();

			// The card is the answer: nothing on it hands the request back to the chat.
			expect( screen.queryByRole( 'button', { name: 'Done' } ) ).not.toBeInTheDocument();
			expect( dismiss ).not.toHaveBeenCalled();
		} );

		it( 'starts a chat for an externally supported product without a support link', async () => {
			mockHandoff = loaded(
				merchant( {
					supportedProducts: [
						{ slug: 'stripe-tax', name: 'Stripe Tax', supportType: 'external', isRevShare: false },
					],
				} )
			);
			renderStep();

			await userEvent.selectOptions( question(), 'technical-support' );
			await userEvent.selectOptions( screen.getByLabelText( 'Product' ), 'stripe-tax' );
			await userEvent.click( continueButton() );

			expect( startChat ).toHaveBeenCalled();
		} );

		it( "points to the forums for a Woo product when the merchant isn't paying", async () => {
			mockHandoff = loaded( merchant( { supportTier: 'tier_3', isPaying: false } ) );
			renderStep();

			await userEvent.selectOptions( question(), 'technical-support' );
			await userEvent.selectOptions(
				screen.getByLabelText( 'Product' ),
				'woocommerce-subscriptions'
			);
			await userEvent.selectOptions( screen.getByLabelText( 'Store' ), 'https://one.example' );
			await userEvent.click( continueButton() );

			expect( lastDecision() ).toMatchObject( { route: 'forums', row_id: 16 } );
			expect( screen.getByText( 'Ask the WooCommerce community' ) ).toBeInTheDocument();
			expect( screen.getByRole( 'link', { name: /community forums/ } ) ).toHaveAttribute(
				'href',
				'https://wordpress.org/support/plugin/woocommerce/'
			);
			expect( screen.queryByRole( 'button', { name: 'Done' } ) ).not.toBeInTheDocument();
			expect( dismiss ).not.toHaveBeenCalled();
			expect( startChat ).not.toHaveBeenCalled();
		} );

		it( 'points to the forums after the AI reply for Core', async () => {
			renderStep();

			await userEvent.selectOptions( question(), 'technical-support' );
			await userEvent.selectOptions( screen.getByLabelText( 'Product' ), 'wc-core' );
			await userEvent.selectOptions( screen.getByLabelText( 'Store' ), 'https://one.example' );
			await userEvent.click( continueButton() );

			expect( lastDecision() ).toMatchObject( { route: 'ai-reply-then-forums', row_id: 11 } );
			expect(
				screen.getByText( /If you still need help, ask in the forums\./ )
			).toBeInTheDocument();
			expect( startChat ).not.toHaveBeenCalled();
		} );
	} );
} );
