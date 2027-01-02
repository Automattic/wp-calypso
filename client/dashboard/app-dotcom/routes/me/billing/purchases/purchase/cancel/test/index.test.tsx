/**
 * @vitest-environment jsdom
 */

import {
	domainQuery,
	hasPurchaseBeenExtendedQuery,
	plansQuery,
	productsQuery,
	purchaseCancelFeaturesQuery,
	purchaseQuery,
	rawUserPreferencesQuery,
} from '@automattic/api-queries';
import { disable, enable } from '@automattic/calypso-config';
import { QueryClient } from '@tanstack/react-query';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { dispatch, select } from '@wordpress/data';
import { store as noticesStore } from '@wordpress/notices';
import nock from 'nock';
import { vi } from 'vitest';
import Snackbars from '../../../../../../../../app/snackbars';
import KeepSubscriptionButton from '../../../../../../../../billing/purchase-cancellation/components/keep-subscription-button';
import { render } from '../../../../../../../../test-utils';
import BillingPurchaseCancelScreen from '../index';
import type { Domain, PlanProduct, Purchase } from '@automattic/api-core';

vi.mock( '../../../../../../domains/domain/route', () => ( {
	domainRoute: { fullPath: '/domains/$domainName' },
} ) );

vi.mock( '../route', () => ( {
	billingPurchaseCancelRoute: { fullPath: '__root__', useParams: () => ( { purchaseId: '123' } ) },
} ) );

vi.mock( '../../route', () => ( {
	billingPurchaseRoute: { fullPath: '/me/billing/purchases/$purchaseId' },
} ) );

vi.mock( '../../../route', () => ( {
	billingPurchasesRoute: { to: '/me/billing/purchases' },
} ) );

const purchase = {
	ID: 123,
	blog_id: 456,
	site_slug: 'example.wordpress.com',
	product_name: 'WordPress.com Premium',
	product_slug: 'value_bundle',
	bill_period_days: 365,
	is_plan: true,
	is_cancelable: true,
	is_removable: true,
	can_disable_auto_renew: true,
	is_auto_renew_enabled: false,
	subscription_status: 'active',
	currency_code: 'USD',
	expiry_date: '2027-04-06T00:00:00+00:00',
	ownership_id: 4567,
	is_refundable: false,
} as Purchase;

function mockSiteRequests( sitePurchases: object[] = [] ) {
	nock( 'https://public-api.wordpress.com' )
		.persist()
		.get( '/rest/v1.2/upgrades' )
		.query( { site: purchase.blog_id } )
		.reply( 200, sitePurchases )
		.get( `/rest/v1.1/sites/${ purchase.blog_id }/features` )
		.query( true )
		.reply( 200, { active: [], available: {} } )
		.get( `/rest/v1.1/sites/${ purchase.blog_id }` )
		.query( true )
		.reply( 200, { ID: purchase.blog_id, slug: purchase.site_slug } )
		.get( `/wpcom/v2/sites/${ purchase.blog_id }/atomic/transfers/latest` )
		.query( true )
		.reply( 200, {} )
		.get( `/rest/v1.2/sites/${ purchase.blog_id }/domains` )
		.query( true )
		.reply( 200, { domains: [] } )
		.get( `/wpcom/v2/sites/${ purchase.blog_id }/rewind/policies` )
		.query( true )
		.reply( 200, { policies: null } )
		.get( `/wpcom/v2/sites/${ purchase.blog_id }/rewind/size` )
		.query( true )
		.reply( 200, { ok: true, error: '', size: 0, days_of_backups_saved: 0 } )
		.get( '/wpcom/v2/cancellation-offers' )
		.query( true )
		.reply( 200, [] )
		.post( '/rest/v1.1/me/preferences' )
		.reply( 200, {} );
}

function mockHasExtended( status: number, body: object ) {
	return nock( 'https://public-api.wordpress.com' )
		.get( `/wpcom/v2/upgrades/${ purchase.ID }/has-extended` )
		.reply( status, body );
}

function renderRemoveFlow( {
	purchase: testPurchase = purchase,
	plans = [],
	seedHasExtended = true,
	sitePurchases = [],
	withSnackbars = false,
}: {
	purchase?: Purchase;
	plans?: PlanProduct[];
	seedHasExtended?: boolean;
	sitePurchases?: object[];
	withSnackbars?: boolean;
} = {} ) {
	const queryClient = new QueryClient( {
		defaultOptions: { queries: { retry: false, staleTime: Infinity } },
	} );
	queryClient.setQueryData( purchaseQuery( purchase.ID ).queryKey, testPurchase );
	queryClient.setQueryData( plansQuery().queryKey, plans );
	queryClient.setQueryData( purchaseCancelFeaturesQuery( purchase.ID ).queryKey, [] );
	queryClient.setQueryData( productsQuery().queryKey, {} );
	queryClient.setQueryData( rawUserPreferencesQuery().queryKey, {} );
	if ( testPurchase.meta ) {
		queryClient.setQueryData( domainQuery( testPurchase.meta ).queryKey, {
			domain: testPurchase.meta,
		} as Domain );
	}
	if ( seedHasExtended ) {
		queryClient.setQueryData( hasPurchaseBeenExtendedQuery( purchase.ID ).queryKey, false );
	}
	mockSiteRequests( sitePurchases );

	return render(
		<>
			<BillingPurchaseCancelScreen />
			{ withSnackbars && <Snackbars /> }
		</>,
		{ queryClient }
	);
}

// The offer is decided when the reason is chosen, so let the check finish first.
async function waitForCheck( check: nock.Scope, queryClient: QueryClient ) {
	await waitFor( () => {
		expect( check.isDone() ).toBe( true );
		expect( queryClient.isFetching() ).toBe( 0 );
	} );
}

async function startSurvey(
	user: ReturnType< typeof userEvent.setup >,
	buttonName = 'Continue removal'
) {
	await user.click( await screen.findByRole( 'checkbox' ) );
	await user.click( screen.getByRole( 'button', { name: buttonName } ) );
}

async function pickReason(
	user: ReturnType< typeof userEvent.setup >,
	name: string,
	continueButton = 'Continue removal'
) {
	await user.click( await screen.findByRole( 'radio', { name: 'Too expensive' } ) );
	await user.click( screen.getByRole( 'radio', { name } ) );
	await user.click( screen.getByRole( 'button', { name: continueButton } ) );
}

async function pickFoundBetterValue(
	user: ReturnType< typeof userEvent.setup >,
	confirmButton = 'Continue removal',
	continueButton = 'Continue removal'
) {
	await startSurvey( user, confirmButton );
	await pickReason( user, 'I found a competitor with better pricing/value', continueButton );
}

const lackOfCustomization = 'Lack of customization features (e.g., colors, fonts, themes)';

const experimentName = 'calypso_cancel_options_cards_202611_v1';

// Store a live control assignment so ExPlat returns it from localStorage.
function assignControl() {
	window.localStorage.setItem(
		`explat-experiment--${ experimentName }`,
		JSON.stringify( {
			experimentName,
			variationName: 'control',
			retrievedTimestamp: Date.now(),
			ttl: 3600,
		} )
	);
}

// Drop the stored assignment so ExPlat asks for a new one.
function mockAssignmentRequest() {
	window.localStorage.clear();
	return nock( 'https://public-api.wordpress.com' )
		.get( '/wpcom/v2/experiments/0.1.0/assignments/calypso' )
		.query( true );
}

// Hold the request for a new assignment until the test answers it.
function holdAssignment() {
	let answer!: ( variationName: string ) => void;
	const variation = new Promise< string >( ( resolve ) => {
		answer = resolve;
	} );
	const request = mockAssignmentRequest().reply( 200, () =>
		variation.then( ( variationName ) => ( {
			variations: { [ experimentName ]: variationName },
			ttl: 3600,
		} ) )
	);
	return { request, answer };
}

async function pickPlanTooExpensive( user: ReturnType< typeof userEvent.setup > ) {
	await startSurvey( user );
	await user.click( await screen.findByRole( 'radio', { name: 'Too expensive' } ) );
	await user.click(
		screen.getByRole( 'radio', { name: 'The plan is too expensive for the features offered.' } )
	);
	await user.click( screen.getByRole( 'button', { name: 'Continue removal' } ) );
}

const optionsListName = 'Before you remove your plan, here are a few ways to keep building:';

const EXPOSURE = 'calypso_purchases_cancel_options_eligible';

const exposureCalls = (
	recordTracksEvent: ( name: string, properties?: Record< string, unknown > ) => void
) => vi.mocked( recordTracksEvent ).mock.calls.filter( ( [ name ] ) => name === EXPOSURE );

describe( '<BillingPurchaseCancelScreen>', () => {
	beforeEach( () => {
		window.history.replaceState( {}, '', '/?intent=remove' );
		window.localStorage.clear();
		assignControl();
		// A Tracks anonymous id lets ExPlat ask for an assignment straight away, skipping its 5 second wait.
		document.cookie = 'tk_ai=test-anon-id; path=/';
	} );

	afterEach( () => {
		document.cookie = 'tk_ai=; path=/; max-age=-1';
	} );

	beforeEach( () => {
		dispatch( noticesStore ).removeAllNotices( 'snackbar' );
	} );

	describe( 'with the cards flag on', () => {
		beforeAll( () => {
			enable( 'purchases/cancel-options-cards' );
		} );

		afterAll( () => {
			disable( 'purchases/cancel-options-cards' );
		} );

		test( 'shows no options for "Another reason" with text typed', async () => {
			const user = userEvent.setup();
			const { recordTracksEvent } = renderRemoveFlow();
			await startSurvey( user );

			await user.click( await screen.findByRole( 'radio', { name: 'Another reason…' } ) );
			await user.type(
				screen.getByRole( 'textbox', { name: 'Can you please specify?' } ),
				'test reason'
			);
			await user.click( screen.getByRole( 'button', { name: 'Continue removal' } ) );

			expect(
				await screen.findByRole( 'radiogroup', {
					name: 'Where is your next adventure taking you?',
				} )
			).toBeVisible();
			expect( screen.queryByRole( 'list', { name: optionsListName } ) ).not.toBeInTheDocument();
			expect( recordTracksEvent ).not.toHaveBeenCalledWith(
				'calypso_cancellation_solution_cards_view',
				expect.anything()
			);
			expect( exposureCalls( recordTracksEvent ) ).toHaveLength( 0 );
		} );

		test( 'records the exposure with the purchase details for a reason with options', async () => {
			nock( 'https://wpcom.zendesk.com' ).get( '/embeddable/config' ).reply( 200, {} );
			const user = userEvent.setup();
			const { recordTracksEvent } = renderRemoveFlow();

			await pickFoundBetterValue( user );

			expect( await screen.findByRole( 'list', { name: optionsListName } ) ).toBeVisible();
			expect( exposureCalls( recordTracksEvent ) ).toEqual( [
				[
					EXPOSURE,
					expect.objectContaining( {
						cancellation_reason: 'foundBetterValue',
						variation_shown: 'new_flow',
						cancellation_flow: 'remove',
						product_slug: 'value_bundle',
						purchase_id: 123,
						ownership_id: 4567,
						blog_id: 456,
						is_refundable: false,
					} ),
				],
			] );
		} );

		test( 'records no exposure when the downgrade offer has no plan', async () => {
			const user = userEvent.setup();
			const { recordTracksEvent } = renderRemoveFlow();

			await pickPlanTooExpensive( user );

			expect(
				await screen.findByRole( 'radiogroup', {
					name: 'Where is your next adventure taking you?',
				} )
			).toBeVisible();
			expect( exposureCalls( recordTracksEvent ) ).toHaveLength( 0 );
		} );

		test( 'records the exposure when the downgrade offer has a plan', async () => {
			nock( 'https://wpcom.zendesk.com' ).get( '/embeddable/config' ).reply( 200, {} );
			const user = userEvent.setup();
			const { recordTracksEvent } = renderRemoveFlow( {
				purchase: { ...purchase, product_id: 1003 } as Purchase,
				plans: [
					{
						product_id: 1003,
						product_slug: 'value_bundle',
						bill_period: 365,
						downgrade_paths: [
							{ product_id: 1009, product_slug: 'personal-bundle', bill_period: 365 },
						],
					},
					{
						product_id: 1009,
						product_name: 'Personal',
						product_slug: 'personal-bundle',
						bill_period: 365,
						downgrade_paths: [],
					},
				] as unknown as PlanProduct[],
			} );

			await pickPlanTooExpensive( user );

			expect( await screen.findByRole( 'list', { name: optionsListName } ) ).toBeVisible();
			expect( exposureCalls( recordTracksEvent ) ).toEqual( [
				[ EXPOSURE, expect.objectContaining( { cancellation_reason: 'tooExpensive' } ) ],
			] );
		} );

		test( 'records no exposure for a removed purchase', async () => {
			const user = userEvent.setup();
			const { recordTracksEvent } = renderRemoveFlow( {
				purchase: { ...purchase, subscription_status: 'inactive' } as Purchase,
			} );

			await pickFoundBetterValue( user );

			expect(
				await screen.findByRole( 'radiogroup', {
					name: 'Where is your next adventure taking you?',
				} )
			).toBeVisible();
			expect( exposureCalls( recordTracksEvent ) ).toHaveLength( 0 );
		} );
	} );

	test( 'tells the customer when the survey can’t be sent', async () => {
		nock( 'https://public-api.wordpress.com' )
			.post( '/rest/v1.1/marketing/survey' )
			.reply( 500, { error: 'unexpected', message: 'The survey could not be sent.' } );
		const removal = nock( 'https://public-api.wordpress.com' )
			.post( `/wpcom/v2/upgrades/${ purchase.ID }/delete` )
			.reply( 200, { success: true } );
		const user = userEvent.setup();
		renderRemoveFlow( { withSnackbars: true } );
		await startSurvey( user );

		await user.click( await screen.findByRole( 'radio', { name: 'Another reason…' } ) );
		await user.type(
			screen.getByRole( 'textbox', { name: 'Can you please specify?' } ),
			'test reason'
		);
		await user.click( screen.getByRole( 'button', { name: 'Continue removal' } ) );
		await user.click(
			await screen.findByRole( 'radio', { name: "I'm staying here and using the free plan." } )
		);
		await user.click( screen.getByRole( 'button', { name: 'Complete removal' } ) );

		const snackbar = await screen.findByRole( 'button', { name: 'Dismiss this notice' } );
		expect( snackbar ).toHaveTextContent( 'The survey could not be sent.' );
		expect( snackbar ).toHaveClass( 'is-error' );

		// The removal goes on after a delay and navigates, so let it finish before the next test.
		await waitFor( () => expect( removal.isDone() ).toBe( true ), { timeout: 5000 } );
	} );

	describe( 'cancel options experiment', () => {
		test( 'asks for the assignment at the survey and holds the reasons until it arrives', async () => {
			const { request, answer } = holdAssignment();
			nock( 'https://wpcom.zendesk.com' ).get( '/embeddable/config' ).reply( 200, {} );
			const user = userEvent.setup();
			const { recordTracksEvent } = renderRemoveFlow();

			await user.click( await screen.findByRole( 'checkbox' ) );
			expect( request.isDone() ).toBe( false );
			await user.click( screen.getByRole( 'button', { name: 'Continue removal' } ) );

			await waitFor( () => expect( request.isDone() ).toBe( true ) );
			expect( await screen.findByRole( 'heading', { level: 1 } ) ).toBeVisible();
			expect( screen.queryByRole( 'radio', { name: 'Too expensive' } ) ).not.toBeInTheDocument();

			answer( 'new_flow' );
			await pickReason( user, lackOfCustomization );

			expect( await screen.findByRole( 'list', { name: optionsListName } ) ).toBeVisible();
			expect( exposureCalls( recordTracksEvent ) ).toEqual( [
				[ EXPOSURE, expect.objectContaining( { variation_shown: 'new_flow' } ) ],
			] );
		} );

		test( 'shows the control survey when the assignment request fails', async () => {
			const request = mockAssignmentRequest().reply( 500, {} );
			nock( 'https://public-api.wordpress.com' ).post( '/rest/v1.1/js-error' ).reply( 200, {} );
			const user = userEvent.setup();
			const { recordTracksEvent } = renderRemoveFlow();
			await startSurvey( user );
			await waitFor( () => expect( request.isDone() ).toBe( true ) );

			await pickReason( user, lackOfCustomization );

			expect(
				await screen.findByRole( 'heading', { name: 'Let us build your site for you' } )
			).toBeVisible();
			expect( screen.queryByRole( 'list', { name: optionsListName } ) ).not.toBeInTheDocument();
			expect( exposureCalls( recordTracksEvent ) ).toEqual( [
				[ EXPOSURE, expect.objectContaining( { variation_shown: 'control' } ) ],
			] );
		} );

		test( 'asks for the assignment only after auto-renew is turned off', async () => {
			window.history.replaceState( {}, '', '/?intent=auto-renew' );
			const { request, answer } = holdAssignment();
			let finishAutoRenew!: () => void;
			const autoRenewDone = new Promise< void >( ( resolve ) => {
				finishAutoRenew = resolve;
			} );
			const autoRenew = nock( 'https://public-api.wordpress.com' )
				.post( `/rest/v1.1/upgrades/${ purchase.ID }/disable-auto-renew` )
				.reply( 200, () =>
					autoRenewDone.then( () => ( {
						success: true,
						upgrade: { ...purchase, is_auto_renew_enabled: false },
					} ) )
				);
			const user = userEvent.setup();
			renderRemoveFlow( { purchase: { ...purchase, is_auto_renew_enabled: true } } );

			await user.click( await screen.findByRole( 'checkbox' ) );
			await user.click( screen.getByRole( 'button', { name: 'Turn off auto-renew' } ) );
			await waitFor( () => expect( autoRenew.isDone() ).toBe( true ) );
			expect( request.isDone() ).toBe( false );

			finishAutoRenew();

			await waitFor( () => expect( request.isDone() ).toBe( true ) );
			expect( await screen.findByRole( 'heading', { level: 1 } ) ).toBeVisible();
			expect( screen.queryByRole( 'radio', { name: 'Too expensive' } ) ).not.toBeInTheDocument();
			answer( 'control' );
			expect( await screen.findByRole( 'radio', { name: 'Too expensive' } ) ).toBeVisible();
		} );

		test( 'holds the reasons for a removed plan until the assignment arrives', async () => {
			window.history.replaceState( {}, '', '/' );
			const { request, answer } = holdAssignment();
			const user = userEvent.setup();
			renderRemoveFlow( { purchase: { ...purchase, subscription_status: 'inactive' } } );

			await waitFor( () => expect( request.isDone() ).toBe( true ) );
			expect( await screen.findByRole( 'heading', { level: 1 } ) ).toBeVisible();
			expect( screen.queryByRole( 'radio', { name: 'Too expensive' } ) ).not.toBeInTheDocument();

			answer( 'control' );
			const reason = await screen.findByRole( 'radio', { name: 'Too expensive' } );
			await user.click( reason );

			expect( reason ).toBeChecked();
		} );

		test( 'asks for the assignment only after the domain options step', async () => {
			const { request, answer } = holdAssignment();
			const user = userEvent.setup();
			renderRemoveFlow( {
				purchase: { ...purchase, is_refundable: true, included_domain: 'example.com' },
				sitePurchases: [
					{
						ID: 789,
						blog_id: purchase.blog_id,
						product_slug: 'domain_reg',
						meta: 'example.com',
						is_domain: true,
						is_domain_registration: true,
						cost_to_unbundle_display: '$20',
						is_within_initial_refund_window: true,
					},
				],
			} );

			await user.click( await screen.findByRole( 'checkbox' ) );
			await user.click( screen.getByRole( 'button', { name: 'Continue with cancellation' } ) );
			await user.click(
				await screen.findByRole( 'radio', { name: /Cancel the plan, but keep "example.com"/ } )
			);
			expect( request.isDone() ).toBe( false );
			await user.click( screen.getByRole( 'button', { name: 'Continue with cancellation' } ) );

			await waitFor( () => expect( request.isDone() ).toBe( true ) );
			expect( await screen.findByRole( 'heading', { level: 1 } ) ).toBeVisible();
			expect( screen.queryByRole( 'radio', { name: 'Too expensive' } ) ).not.toBeInTheDocument();
			answer( 'control' );
			expect( await screen.findByRole( 'radio', { name: 'Too expensive' } ) ).toBeVisible();
		} );
	} );

	describe( 'domain removal', () => {
		const domainPurchase = {
			...purchase,
			product_name: 'Domain Registration',
			product_slug: 'dotblog_domain',
			meta: 'example.blog',
			is_plan: false,
			is_domain: true,
			is_domain_registration: true,
			is_refundable: false,
		} as Purchase;

		test( 'returns to the domain when it was opened from the domain', async () => {
			window.history.replaceState( {}, '', '/?intent=remove&back_to=domain' );
			const user = userEvent.setup();
			const { router } = renderRemoveFlow( { purchase: domainPurchase } );

			await user.click( await screen.findByRole( 'button', { name: 'Cancel' } ) );

			await waitFor( () =>
				expect( router.state.location.pathname ).toBe( '/domains/example.blog' )
			);
		} );

		test( 'keeps where the domain was opened from when returning to it', async () => {
			window.history.replaceState(
				{},
				'',
				'/?intent=remove&back_to=domain&domain_back_to=site-domains'
			);
			const user = userEvent.setup();
			const { router } = renderRemoveFlow( { purchase: domainPurchase } );

			await user.click( await screen.findByRole( 'button', { name: 'Cancel' } ) );

			await waitFor( () =>
				expect( router.state.location.pathname ).toBe( '/domains/example.blog' )
			);
			expect( router.state.location.search ).toEqual( { back_to: 'site-domains' } );
		} );

		test( 'Keep subscription returns a domain connection to the domain', async () => {
			window.history.replaceState( {}, '', '/?intent=remove&back_to=domain' );
			const user = userEvent.setup();
			const { router } = render(
				<KeepSubscriptionButton
					purchase={ {
						...domainPurchase,
						product_slug: 'domain_map',
						product_type: 'domain_map',
						is_domain_registration: false,
					} }
					intent="remove"
					onKeepSubscriptionClick={ vi.fn() }
				/>
			);

			await user.click( await screen.findByRole( 'button', { name: 'Keep subscription' } ) );

			await waitFor( () =>
				expect( router.state.location.pathname ).toBe( '/domains/example.blog' )
			);
		} );

		test( 'returns to purchases when it was opened from billing', async () => {
			const user = userEvent.setup();
			const { router } = renderRemoveFlow( { purchase: domainPurchase } );

			await user.click( await screen.findByRole( 'button', { name: 'Cancel' } ) );

			await waitFor( () =>
				expect( router.state.location.pathname ).toBe( '/me/billing/purchases' )
			);
		} );
	} );

	describe( 'saving the cancel flow start', () => {
		const start = new Date( '2026-11-23T12:00:00.600Z' );
		const savedStart = {
			calypso_preferences: { 'cancel-flow-start-456': { time: 1795435200, purchase_id: 123 } },
		};

		beforeEach( () => {
			vi.useFakeTimers( { toFake: [ 'Date' ], now: start } );
		} );

		afterEach( () => {
			vi.useRealTimers();
		} );

		function captureSaves() {
			const saves: nock.Body[] = [];
			nock( 'https://public-api.wordpress.com' )
				.persist()
				.post( '/rest/v1.1/me/preferences' )
				.reply( 200, async ( request: Request ) => {
					const body = await request.json();
					saves.push( body );
					return body;
				} );
			return saves;
		}

		test( 'saves the start once when the flow starts', async () => {
			const user = userEvent.setup();
			const saves = captureSaves();
			const { queryClient } = renderRemoveFlow();

			await startSurvey( user );

			expect( await screen.findByRole( 'radio', { name: 'Too expensive' } ) ).toBeVisible();
			await waitFor( () => expect( queryClient.isMutating() ).toBe( 0 ) );
			expect( saves ).toEqual( [ savedStart ] );
		} );

		test( 'saves the start once, after the included domain question', async () => {
			const user = userEvent.setup();
			const saves = captureSaves();
			const { queryClient } = renderRemoveFlow( {
				purchase: {
					...purchase,
					included_domain: 'example.blog',
					is_refundable: true,
					refund_amount: 96,
				} as Purchase,
				sitePurchases: [
					{
						ID: 124,
						blog_id: 456,
						meta: 'example.blog',
						product_slug: 'dotblog_domain',
						is_domain: true,
						is_domain_registration: true,
						is_within_initial_refund_window: true,
						cost_to_unbundle_display: '$22',
					} as Purchase,
				],
			} );

			await startSurvey( user, 'Continue with cancellation' );
			expect(
				await screen.findByRole( 'radio', { name: 'Cancel the plan, but keep "example.blog"' } )
			).toBeVisible();
			expect( queryClient.isMutating() ).toBe( 0 );
			expect( saves ).toEqual( [] );
			await user.click( screen.getByRole( 'button', { name: 'Continue with cancellation' } ) );

			expect( await screen.findByRole( 'radio', { name: 'Too expensive' } ) ).toBeVisible();
			await waitFor( () => expect( queryClient.isMutating() ).toBe( 0 ) );
			expect( saves ).toEqual( [ savedStart ] );
		} );

		test.each( [
			[ 'a Jetpack plan', { is_jetpack_plan_or_product: true } ],
			[ 'a plan on a holding site', { is_attached_to_holding_site: true } ],
		] )( 'saves nothing for %s', async ( _name, overrides ) => {
			const user = userEvent.setup();
			const saves = captureSaves();
			const { queryClient, recordTracksEvent } = renderRemoveFlow( {
				purchase: { ...purchase, ...overrides } as Purchase,
			} );

			await startSurvey( user );

			expect( recordTracksEvent ).toHaveBeenCalledWith(
				'calypso_purchases_cancel_form_start',
				expect.anything()
			);
			expect( queryClient.isMutating() ).toBe( 0 );
			expect( saves ).toEqual( [] );
		} );

		test( 'keeps showing the survey when the save fails', async () => {
			const user = userEvent.setup();
			let failSave = () => {};
			const savePending = new Promise< void >( ( resolve ) => {
				failSave = resolve;
			} );
			nock( 'https://public-api.wordpress.com' )
				.post( '/rest/v1.1/me/preferences' )
				.reply( async () => {
					await savePending;
					return [ 500, { error: 'internal_error', message: 'Save failed' } ];
				} );
			const { queryClient } = renderRemoveFlow( { withSnackbars: true } );

			await startSurvey( user );

			expect( await screen.findByRole( 'radio', { name: 'Too expensive' } ) ).toBeVisible();
			expect( queryClient.isMutating() ).toBe( 1 );
			failSave();
			await waitFor( () => expect( queryClient.isMutating() ).toBe( 0 ) );
			expect( screen.getByRole( 'radio', { name: 'Too expensive' } ) ).toBeVisible();
			expect(
				screen.queryByRole( 'button', { name: 'Dismiss this notice' } )
			).not.toBeInTheDocument();
		} );
	} );

	describe( 'free month offer', () => {
		const monthlyPurchase = { ...purchase, bill_period_days: 31 } as Purchase;
		const autoRenewingPurchase = {
			...monthlyPurchase,
			is_auto_renew_enabled: true,
			price_integer: 900,
		} as Purchase;

		function mockDisableAutoRenew() {
			return nock( 'https://public-api.wordpress.com' )
				.post( `/rest/v1.1/upgrades/${ purchase.ID }/disable-auto-renew` )
				.reply( 200, {
					success: true,
					upgrade: { ...autoRenewingPurchase, is_auto_renew_enabled: false },
				} );
		}

		function mockExtend() {
			return nock( 'https://public-api.wordpress.com' )
				.post( `/wpcom/v2/upgrades/${ purchase.ID }/extend` )
				.reply( 200, { status: 'completed' } );
		}

		test( 'offers a free month when the site never had one', async () => {
			const user = userEvent.setup();
			const check = mockHasExtended( 200, { has_extended: false } );
			const { queryClient } = renderRemoveFlow( {
				purchase: monthlyPurchase,
				seedHasExtended: false,
			} );
			await waitForCheck( check, queryClient );

			await pickFoundBetterValue( user );

			expect( await screen.findByRole( 'button', { name: 'Get a free month' } ) ).toBeVisible();
		} );

		test( 'offers Built By when the site already had a free month', async () => {
			const user = userEvent.setup();
			const check = mockHasExtended( 200, { has_extended: true } );
			const { queryClient, recordTracksEvent } = renderRemoveFlow( {
				purchase: monthlyPurchase,
				seedHasExtended: false,
			} );
			await waitForCheck( check, queryClient );

			await pickFoundBetterValue( user );

			expect(
				await screen.findByRole( 'heading', { name: 'Let us build your site for you' } )
			).toBeVisible();
			expect(
				screen.queryByRole( 'button', { name: 'Get a free month' } )
			).not.toBeInTheDocument();
			expect( exposureCalls( recordTracksEvent ) ).toEqual( [
				[
					EXPOSURE,
					expect.objectContaining( {
						cancellation_reason: 'foundBetterValue',
						variation_shown: 'control',
					} ),
				],
			] );
		} );

		test( 'offers Built By when the free month check fails', async () => {
			const user = userEvent.setup();
			const check = mockHasExtended( 500, {
				code: 'writes-disabled',
				message: 'Purchase management is not available. Please check back shortly.',
				data: { status: 500 },
			} );
			const { queryClient } = renderRemoveFlow( {
				purchase: monthlyPurchase,
				seedHasExtended: false,
			} );
			await waitForCheck( check, queryClient );

			await pickFoundBetterValue( user );

			expect(
				await screen.findByRole( 'heading', { name: 'Let us build your site for you' } )
			).toBeVisible();
			expect(
				screen.queryByRole( 'button', { name: 'Get a free month' } )
			).not.toBeInTheDocument();
		} );

		test( 'lets the customer retry a failed free month', async () => {
			const user = userEvent.setup();
			const check = mockHasExtended( 200, { has_extended: false } );
			const extend = nock( 'https://public-api.wordpress.com' )
				.post( `/wpcom/v2/upgrades/${ purchase.ID }/extend` )
				.times( 2 )
				.reply( 500, {
					code: 'writes-disabled',
					message: 'Purchase management is not available. Please check back shortly.',
					data: { status: 500 },
				} );
			const { queryClient, router } = renderRemoveFlow( {
				purchase: monthlyPurchase,
				seedHasExtended: false,
			} );
			await waitForCheck( check, queryClient );

			await pickFoundBetterValue( user );
			const button = await screen.findByRole( 'button', { name: 'Get a free month' } );
			await user.click( button );
			// Continue removal re-enables once the failure clears the busy state, so the retry click goes through.
			await waitFor( () =>
				expect( screen.getByRole( 'button', { name: 'Continue removal' } ) ).toBeEnabled()
			);
			expect( router.state.location.pathname ).toBe( '/' );
			await user.click( button );

			await waitFor( () => expect( extend.isDone() ).toBe( true ) );
		} );

		test( 'takes the customer to the purchase page after a free month', async () => {
			const user = userEvent.setup();
			const check = mockHasExtended( 200, { has_extended: false } );
			nock( 'https://public-api.wordpress.com' )
				.post( `/wpcom/v2/upgrades/${ purchase.ID }/extend` )
				.reply( 200, { status: 'completed' } );
			const { queryClient, router } = renderRemoveFlow( {
				purchase: monthlyPurchase,
				seedHasExtended: false,
			} );
			await waitForCheck( check, queryClient );

			await pickFoundBetterValue( user );
			await user.click( await screen.findByRole( 'button', { name: 'Get a free month' } ) );

			await waitFor( () =>
				expect( router.state.location.pathname ).toBe( `/me/billing/purchases/${ purchase.ID }` )
			);
			expect( router.state.location.search ).toEqual( { free_month: true } );
		} );

		test( 'shows the consent and turns auto-renew back on after the free month is added', async () => {
			window.history.replaceState( {}, '', '/?intent=cancel' );
			const user = userEvent.setup();
			const check = mockHasExtended( 200, { has_extended: false } );
			mockDisableAutoRenew();
			const extend = mockExtend();
			let extendDoneFirst = false;
			let respond = () => {};
			const responded = new Promise< void >( ( resolve ) => {
				respond = resolve;
			} );
			const enable = nock( 'https://public-api.wordpress.com' )
				.post( `/rest/v1.1/upgrades/${ purchase.ID }/enable-auto-renew` )
				.reply( async () => {
					extendDoneFirst = extend.isDone();
					await responded;
					return [ 200, { success: true, upgrade: autoRenewingPurchase } ];
				} );
			const { queryClient, router } = renderRemoveFlow( {
				purchase: autoRenewingPurchase,
				seedHasExtended: false,
			} );
			await waitForCheck( check, queryClient );

			await pickFoundBetterValue( user, 'Cancel subscription', 'Continue' );
			expect( await screen.findByText( /^By clicking “Get a free month”/ ) ).toBeVisible();
			await user.click( screen.getByRole( 'button', { name: 'Get a free month' } ) );

			await waitFor( () => expect( enable.isDone() ).toBe( true ) );
			expect( extendDoneFirst ).toBe( true );
			// The purchase page opens only once auto-renew is back on.
			expect( router.state.location.pathname ).toBe( '/' );
			respond();
			await waitFor( () =>
				expect( router.state.location.pathname ).toBe( `/me/billing/purchases/${ purchase.ID }` )
			);
		} );

		test.each( [
			{
				reply: 'says it failed',
				status: 200,
				body: { success: false, upgrade: autoRenewingPurchase },
			},
			{
				reply: 'is a server error',
				status: 500,
				body: { error: 'internal_error', message: 'Auto-renew could not be turned on.' },
			},
		] )(
			'tells the customer and opens the purchase page when the auto-renew reply $reply',
			async ( { status, body } ) => {
				window.history.replaceState( {}, '', '/?intent=cancel' );
				const user = userEvent.setup();
				const check = mockHasExtended( 200, { has_extended: false } );
				mockDisableAutoRenew();
				mockExtend();
				nock( 'https://public-api.wordpress.com' )
					.post( `/rest/v1.1/upgrades/${ purchase.ID }/enable-auto-renew` )
					.reply( status, body );
				const { queryClient, router } = renderRemoveFlow( {
					purchase: autoRenewingPurchase,
					seedHasExtended: false,
					withSnackbars: true,
				} );
				await waitForCheck( check, queryClient );

				await pickFoundBetterValue( user, 'Cancel subscription', 'Continue' );
				await user.click( await screen.findByRole( 'button', { name: 'Get a free month' } ) );

				await waitFor( () =>
					expect( router.state.location.pathname ).toBe( `/me/billing/purchases/${ purchase.ID }` )
				);
				expect( select( noticesStore ).getNotices() ).toEqual( [
					expect.objectContaining( {
						status: 'error',
						type: 'snackbar',
						content:
							'Your free month was added, but we couldn’t turn auto-renew back on. You can turn it on from your plan settings.',
					} ),
				] );
			}
		);

		test( 'turns auto-renew back on when the customer leaves before the free month is added', async () => {
			window.history.replaceState( {}, '', '/?intent=cancel' );
			const user = userEvent.setup();
			const check = mockHasExtended( 200, { has_extended: false } );
			mockDisableAutoRenew();
			let respond = () => {};
			const left = new Promise< void >( ( resolve ) => {
				respond = resolve;
			} );
			nock( 'https://public-api.wordpress.com' )
				.post( `/wpcom/v2/upgrades/${ purchase.ID }/extend` )
				.reply( async () => {
					await left;
					return [ 200, { status: 'completed' } ];
				} );
			const enable = nock( 'https://public-api.wordpress.com' )
				.post( `/rest/v1.1/upgrades/${ purchase.ID }/enable-auto-renew` )
				.reply( 200, { success: true, upgrade: autoRenewingPurchase } );
			const { queryClient, unmount } = renderRemoveFlow( {
				purchase: autoRenewingPurchase,
				seedHasExtended: false,
			} );
			await waitForCheck( check, queryClient );

			await pickFoundBetterValue( user, 'Cancel subscription', 'Continue' );
			await user.click( await screen.findByRole( 'button', { name: 'Get a free month' } ) );
			unmount();
			respond();

			await waitFor( () => expect( enable.isDone() ).toBe( true ) );
		} );

		test( 'adds the free month in one click and leaves auto-renew alone on the legacy cancel link', async () => {
			window.history.replaceState( {}, '', '/' );
			const user = userEvent.setup();
			const check = mockHasExtended( 200, { has_extended: false } );
			mockExtend();
			const enable = nock( 'https://public-api.wordpress.com' )
				.post( `/rest/v1.1/upgrades/${ purchase.ID }/enable-auto-renew` )
				.reply( 200, { success: true, upgrade: autoRenewingPurchase } );
			const { queryClient, router } = renderRemoveFlow( {
				purchase: autoRenewingPurchase,
				seedHasExtended: false,
			} );
			await waitForCheck( check, queryClient );

			await pickFoundBetterValue( user, 'Cancel subscription', 'Continue' );
			const offer = await screen.findByRole( 'button', { name: 'Get a free month' } );
			expect( screen.queryByText( /^By clicking/ ) ).not.toBeInTheDocument();
			await user.click( offer );

			await waitFor( () =>
				expect( router.state.location.pathname ).toBe( `/me/billing/purchases/${ purchase.ID }` )
			);
			expect( enable.isDone() ).toBe( false );
		} );
	} );
} );
