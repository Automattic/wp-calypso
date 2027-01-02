/**
 * @vitest-environment jsdom
 */
import { browserLocation } from '@automattic/calypso-url';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import SolutionsCardsUpsellStep from '..';
import { setSessionLocale } from '../../../../../app/locale/session-locale';
import { render } from '../../../../../test-utils';
import { dashboardLink } from '../../../../../utils/link';
import { CANCEL_FLOW_TYPE } from '../../../../../utils/purchase';
import type { Purchase, User } from '@automattic/api-core';

const mockSetNewMessagingChat = vi.fn();
const mockSetNavigateToRoute = vi.fn();
const mockSetShowHelpCenter = vi.fn();
const mockSetOpenOdieWithContext = vi.fn();

vi.mock( '../../../../../app/help-center', () => ( {
	useHelpCenter: () => ( {
		setNewMessagingChat: mockSetNewMessagingChat,
		setNavigateToRoute: mockSetNavigateToRoute,
		setShowHelpCenter: mockSetShowHelpCenter,
		setOpenOdieWithContext: mockSetOpenOdieWithContext,
	} ),
} ) );

let mockCanConnectToZendesk = true;

vi.mock( '@automattic/zendesk-client', () => ( {
	useCanConnectToZendeskMessaging: () => ( { data: mockCanConnectToZendesk } ),
} ) );

const purchase = {
	ID: 123,
	blog_id: 456,
	site_slug: 'example.wordpress.com',
	product_slug: 'business-bundle',
	currency_code: 'USD',
	bill_period_days: 365,
} as Purchase;

const premiumAnnual = {
	...purchase,
	product_slug: 'value_bundle',
	is_plan: true,
	is_upgradable: true,
	is_plan_type_downgradable: true,
} as Purchase;

describe( '<SolutionsCardsUpsellStep />', () => {
	beforeEach( () => {
		vi.clearAllMocks();
		mockCanConnectToZendesk = true;
		setSessionLocale( null );
	} );

	test( 'speak-with-support calls setNewMessagingChat when Zendesk eligible', async () => {
		const user = userEvent.setup();
		const closeDialog = vi.fn();

		render(
			<SolutionsCardsUpsellStep
				cancellationReason="noLongerNeedSite"
				purchase={ purchase }
				closeDialog={ closeDialog }
				onDeclineUpsell={ vi.fn() }
			/>
		);

		const supportCard = await screen.findByRole( 'button', {
			name: /Speak with our support team/,
		} );
		await user.click( supportCard );

		expect( mockSetNewMessagingChat ).toHaveBeenCalledTimes( 1 );
		expect( mockSetNewMessagingChat ).toHaveBeenCalledWith(
			expect.objectContaining( {
				siteUrl: 'example.wordpress.com',
				siteId: '456',
			} )
		);
		expect( mockSetNavigateToRoute ).not.toHaveBeenCalledWith( '/odie' );
		expect( closeDialog ).not.toHaveBeenCalled();
	} );

	test.each( [
		[ 'noLongerNeedSite', 'business-bundle', 365, 'change-plan,speak-with-support' ],
		[
			'lackOfCustomization',
			'value_bundle',
			365,
			'change-plan,renew-now-pay-less,switch-to-monthly,speak-with-support',
		],
		[
			'lackOfCustomization',
			'business-bundle-monthly',
			30,
			'change-plan,renew-now-pay-less,speak-with-support',
		],
		[
			'coreFeaturesMissing',
			'personal-bundle',
			365,
			'change-plan,find-guides,ask-ai-assistant,speak-with-support',
		],
		[
			'complicatedDashboard',
			'business-bundle',
			365,
			'book-expert-session,built-by,ask-ai-assistant,speak-with-support',
		],
		[
			'justExploring',
			'personal-bundle-monthly',
			31,
			'change-plan,ask-ai-assistant,connect-ai-assistant,speak-with-support',
		],
	] )(
		'fires view event on mount with visible card IDs %s %s',
		( cancellationReason, productSlug, billPeriodDays, solutionIds ) => {
			const recordEvent = vi.fn();

			render(
				<SolutionsCardsUpsellStep
					cancellationReason={ cancellationReason }
					purchase={
						{ ...purchase, product_slug: productSlug, bill_period_days: billPeriodDays } as Purchase
					}
					closeDialog={ vi.fn() }
					onDeclineUpsell={ vi.fn() }
					recordEvent={ recordEvent }
				/>
			);

			expect( recordEvent ).toHaveBeenCalledWith( 'calypso_cancellation_solution_cards_view', {
				solution_ids: solutionIds,
				cancellation_reason: cancellationReason,
			} );
			expect( recordEvent ).toHaveBeenCalledTimes( 1 );
		}
	);

	test( 'fires click event when a solution card is clicked', async () => {
		const user = userEvent.setup();
		const recordEvent = vi.fn();

		render(
			<SolutionsCardsUpsellStep
				cancellationReason="noLongerNeedSite"
				purchase={ purchase }
				closeDialog={ vi.fn() }
				onDeclineUpsell={ vi.fn() }
				recordEvent={ recordEvent }
			/>
		);

		const supportCard = await screen.findByRole( 'button', {
			name: /Speak with our support team/,
		} );
		await user.click( supportCard );

		expect( recordEvent ).toHaveBeenCalledWith( 'calypso_cancellation_solution_card_click', {
			solution_id: 'speak-with-support',
			cancellation_reason: 'noLongerNeedSite',
		} );
	} );

	test( 'fires decline event with the visible card IDs on No, thanks', async () => {
		const user = userEvent.setup();
		const recordEvent = vi.fn();
		const onDeclineUpsell = vi.fn();

		render(
			<SolutionsCardsUpsellStep
				cancellationReason="noLongerNeedSite"
				purchase={ purchase }
				closeDialog={ vi.fn() }
				onDeclineUpsell={ onDeclineUpsell }
				recordEvent={ recordEvent }
			/>
		);

		await user.click( screen.getByRole( 'button', { name: 'No, thanks' } ) );

		expect( recordEvent ).toHaveBeenCalledWith( 'calypso_cancellation_solution_cards_decline', {
			solution_ids: 'change-plan,speak-with-support',
			cancellation_reason: 'noLongerNeedSite',
		} );
		expect( onDeclineUpsell ).toHaveBeenCalledTimes( 1 );
	} );

	test( 'does not throw when recordEvent is not provided', async () => {
		const user = userEvent.setup();

		render(
			<SolutionsCardsUpsellStep
				cancellationReason="noLongerNeedSite"
				purchase={ purchase }
				closeDialog={ vi.fn() }
				onDeclineUpsell={ vi.fn() }
			/>
		);

		const supportCard = await screen.findByRole( 'button', {
			name: /Speak with our support team/,
		} );
		await user.click( supportCard );

		// No error thrown — graceful degradation when recordEvent is omitted
		expect( mockSetNewMessagingChat ).toHaveBeenCalledTimes( 1 );
	} );

	test( 'speak-with-support opens Odie fallback when not Zendesk eligible', async () => {
		mockCanConnectToZendesk = false;
		const user = userEvent.setup();
		const closeDialog = vi.fn();

		render(
			<SolutionsCardsUpsellStep
				cancellationReason="noLongerNeedSite"
				purchase={ purchase }
				closeDialog={ closeDialog }
				onDeclineUpsell={ vi.fn() }
			/>
		);

		const supportCard = await screen.findByRole( 'button', {
			name: /Speak with our support team/,
		} );
		await user.click( supportCard );

		expect( mockSetOpenOdieWithContext ).toHaveBeenCalledTimes( 1 );
		expect( mockSetOpenOdieWithContext ).toHaveBeenCalledWith(
			expect.objectContaining( {
				initialMessage: expect.stringContaining( 'Cancellation reason' ),
				siteUrl: 'example.wordpress.com',
				siteId: '456',
			} )
		);
		expect( mockSetNewMessagingChat ).not.toHaveBeenCalled();
		expect( closeDialog ).not.toHaveBeenCalled();
	} );

	test( 'renew card shows the 25% discount and links to checkout with the coupon', async () => {
		render(
			<SolutionsCardsUpsellStep
				cancellationReason="tooExpensive"
				purchase={ purchase }
				closeDialog={ vi.fn() }
				onDeclineUpsell={ vi.fn() }
			/>
		);

		const renewCard = await screen.findByRole( 'link', { name: /Renew now and pay less/ } );
		expect(
			within( renewCard ).getByText(
				'Get an exclusive 25% discount automatically applied at checkout.'
			)
		).toBeVisible();
		expect( renewCard ).toHaveAttribute(
			'href',
			expect.stringContaining( 'coupon=CANRENEW25OFF' )
		);
	} );

	test.each( [
		{
			card: 'Switch to a different plan',
			solutionId: 'change-plan',
			ref: 'cancel-flow-change-plan',
			intervalType: 'yearly',
		},
		{
			card: 'Switch to monthly payments',
			solutionId: 'switch-to-monthly',
			ref: 'cancel-flow-switch-to-monthly',
			intervalType: 'monthly',
		},
	] )(
		'$card opens the plans page and records the click',
		async ( { card, solutionId, ref, intervalType } ) => {
			const user = userEvent.setup();
			const recordEvent = vi.fn();

			render(
				<SolutionsCardsUpsellStep
					cancellationReason="tooExpensive"
					purchase={ premiumAnnual }
					closeDialog={ vi.fn() }
					onDeclineUpsell={ vi.fn() }
					recordEvent={ recordEvent }
				/>
			);

			const link = await screen.findByRole( 'link', { name: new RegExp( card ) } );
			const href = link.getAttribute( 'href' ) as string;
			const { searchParams } = new URL( href );
			expect( searchParams.get( 'ref' ) ).toBe( ref );
			expect( searchParams.getAll( 'intervalType' ) ).toEqual( [ intervalType ] );

			vi.spyOn( browserLocation, 'assign' ).mockImplementation( () => {} );
			try {
				await user.click( link );

				expect( recordEvent ).toHaveBeenCalledWith( 'calypso_cancellation_solution_card_click', {
					solution_id: solutionId,
					cancellation_reason: 'tooExpensive',
				} );
				expect( browserLocation.assign ).toHaveBeenCalledWith( href );
			} finally {
				vi.restoreAllMocks();
			}
		}
	);

	test( 'Switch to a different plan still opens the plans page when the plan has no change link', async () => {
		const p2PlusMonthly = {
			...purchase,
			product_slug: 'wp_p2_plus_monthly',
			is_plan: true,
			is_upgradable: false,
			is_plan_type_downgradable: false,
			bill_period_days: 31,
		} as Purchase;

		render(
			<SolutionsCardsUpsellStep
				cancellationReason="tooExpensive"
				purchase={ p2PlusMonthly }
				closeDialog={ vi.fn() }
				onDeclineUpsell={ vi.fn() }
			/>
		);

		expect(
			await screen.findByRole( 'link', { name: /Switch to a different plan/ } )
		).toHaveAttribute( 'href', 'https://wordpress.com/plans/example.wordpress.com' );
	} );

	test( 'shows the 1:1 session card after the free month card', async () => {
		const recordEvent = vi.fn();

		render(
			<SolutionsCardsUpsellStep
				cancellationReason="tooMuchTimeToLearn"
				purchase={ { ...purchase, bill_period_days: 31 } as Purchase }
				closeDialog={ vi.fn() }
				onDeclineUpsell={ vi.fn() }
				recordEvent={ recordEvent }
				showFreeMonthOffer
			/>
		);

		const list = await screen.findByRole( 'list', {
			name: 'Before canceling, you can consider these options:',
		} );
		const items = within( list ).getAllByRole( 'listitem' );
		expect(
			within( items[ 1 ] ).getByRole( 'link', { name: /Book a 1:1 session/ } )
		).toBeVisible();
		expect( recordEvent ).toHaveBeenCalledWith( 'calypso_cancellation_solution_cards_view', {
			solution_ids:
				'free-month-offer,book-expert-session,built-by,ask-ai-assistant,speak-with-support',
			cancellation_reason: 'tooMuchTimeToLearn',
		} );
	} );

	test( 'opens the free month consent before adding the month', async () => {
		const user = userEvent.setup();
		const onClickFreeMonthOffer = vi.fn();

		render(
			<SolutionsCardsUpsellStep
				cancellationReason="tooMuchTimeToLearn"
				purchase={
					{
						...purchase,
						bill_period_days: 31,
						price_integer: 900,
						expiry_date: '2027-01-31T00:00:00+00:00',
					} as Purchase
				}
				onClickFreeMonthOffer={ onClickFreeMonthOffer }
				onDeclineUpsell={ vi.fn() }
				showFreeMonthOffer
				willReenableAutoRenew
			/>
		);

		const card = screen.getByRole( 'button', { name: /How about a free month\?/ } );
		await user.click( card );

		expect( onClickFreeMonthOffer ).not.toHaveBeenCalled();
		expect( card ).toHaveAttribute( 'aria-expanded', 'true' );
		const consent = screen.getByText( /^By clicking “Get a free month”/ );
		expect( consent ).toBeVisible();
		expect( consent ).toHaveTextContent(
			'authorize us to charge your payment method $9.00 per month, starting February 28, 2027, until you cancel.'
		);
		expect(
			document.getElementById( card.getAttribute( 'aria-controls' ) ?? '' )
		).toContainElement( consent );
		await user.click( screen.getByRole( 'button', { name: 'Get a free month' } ) );
		expect( onClickFreeMonthOffer ).toHaveBeenCalledTimes( 1 );
	} );

	test( 'the 1:1 session card opens the booking page in a new tab and records the click', async () => {
		const user = userEvent.setup();
		const recordEvent = vi.fn();
		const open = vi.spyOn( window, 'open' ).mockImplementation( () => null );

		try {
			render(
				<SolutionsCardsUpsellStep
					cancellationReason="inadequateOnboarding"
					purchase={ purchase }
					closeDialog={ vi.fn() }
					onDeclineUpsell={ vi.fn() }
					recordEvent={ recordEvent }
				/>
			);

			const link = await screen.findByRole( 'link', { name: /^Book a 1:1 session/ } );
			expect(
				within( link ).getByText( 'Get hands-on help from a WordPress.com expert.' )
			).toBeVisible();
			expect( link ).toHaveAttribute(
				'href',
				'https://savvycal.com/CustomerExperience/WordPress-Onboarding'
			);

			const documentClick = vi.fn( ( event: MouseEvent ) => event.defaultPrevented );
			document.addEventListener( 'click', documentClick, { once: true } );
			await user.click( link );

			expect( open ).toHaveBeenCalledWith(
				'https://savvycal.com/CustomerExperience/WordPress-Onboarding',
				'_blank'
			);
			// This tab stays on the cancel flow.
			expect( documentClick ).toHaveReturnedWith( true );
			expect( recordEvent ).toHaveBeenCalledWith( 'calypso_cancellation_solution_card_click', {
				solution_id: 'book-expert-session',
				cancellation_reason: 'inadequateOnboarding',
			} );
		} finally {
			open.mockRestore();
		}
	} );

	test( 'the AI tool card opens the site AI tools settings in a new tab and records the click', async () => {
		const user = userEvent.setup();
		const recordEvent = vi.fn();
		const open = vi.spyOn( window, 'open' ).mockImplementation( () => null );
		const aiToolsUrl = dashboardLink( '/sites/example.wordpress.com/settings/ai-tools' );

		try {
			render(
				<SolutionsCardsUpsellStep
					cancellationReason="justExploring"
					purchase={ purchase }
					closeDialog={ vi.fn() }
					onDeclineUpsell={ vi.fn() }
					recordEvent={ recordEvent }
				/>
			);

			const link = await screen.findByRole( 'link', {
				name: /^Connect your AI tool to this site/,
			} );
			expect( within( link ).getByText( 'Connect your AI tool to this site' ) ).toBeVisible();
			expect(
				within( link ).getByText(
					'Connect ChatGPT, Claude, or another AI tool with our MCP, then ask it to edit, design, and handle everyday site tasks.'
				)
			).toBeVisible();
			expect( link ).toHaveAttribute( 'href', aiToolsUrl );

			const documentClick = vi.fn( ( event: MouseEvent ) => event.defaultPrevented );
			document.addEventListener( 'click', documentClick, { once: true } );
			await user.click( link );

			expect( open ).toHaveBeenCalledWith( aiToolsUrl, '_blank' );
			// This tab stays on the cancel flow.
			expect( documentClick ).toHaveReturnedWith( true );
			expect( recordEvent ).toHaveBeenCalledWith( 'calypso_cancellation_solution_card_click', {
				solution_id: 'connect-ai-assistant',
				cancellation_reason: 'justExploring',
			} );
		} finally {
			open.mockRestore();
		}
	} );

	test.each( [
		{ label: 'English', language: 'en', shown: true },
		{ label: 'British English', language: 'en-gb', shown: true },
		{ label: 'Spanish', language: 'es', shown: false },
		// Catalan is marked incompletely translated in languages-meta.json, so
		// "Display interface in English" shows the Dashboard in English.
		{
			label: 'Catalan with "Display interface in English"',
			language: 'ca',
			fallback: true,
			shown: true,
		},
		{ label: 'Catalan', language: 'ca', shown: false },
		{
			label: 'English account, Spanish set in the language switcher',
			language: 'en',
			session: 'es',
			shown: false,
		},
		{
			label: 'Spanish account, English set in the language switcher',
			language: 'es',
			session: 'en',
			shown: true,
		},
	] )(
		'shows the 1:1 session card only in an English Dashboard: $label',
		( { language, fallback = false, session, shown } ) => {
			const recordEvent = vi.fn();
			if ( session ) {
				setSessionLocale( session );
			}

			render(
				<SolutionsCardsUpsellStep
					cancellationReason="difficultEditor"
					purchase={ purchase }
					closeDialog={ vi.fn() }
					onDeclineUpsell={ vi.fn() }
					recordEvent={ recordEvent }
				/>,
				{
					user: {
						ID: 1,
						username: 'testuser',
						language,
						use_fallback_for_incomplete_languages: fallback,
					} as User,
				}
			);

			const otherCards = 'built-by,ask-ai-assistant,speak-with-support';
			expect( recordEvent ).toHaveBeenCalledWith( 'calypso_cancellation_solution_cards_view', {
				solution_ids: shown ? `book-expert-session,${ otherCards }` : otherCards,
				cancellation_reason: 'difficultEditor',
			} );
			expect( screen.getByRole( 'link', { name: /Let us build for you/ } ) ).toBeVisible();
			expect( screen.queryAllByRole( 'link', { name: /Book a 1:1 session/ } ) ).toHaveLength(
				shown ? 1 : 0
			);
		}
	);

	test.each( [
		{
			intent: 'remove',
			flowType: CANCEL_FLOW_TYPE.CANCEL_AUTORENEW,
			reason: 'slowOrUnhelpful',
			heading: 'Before you remove your plan, here are a few ways to keep building:',
		},
		{
			intent: undefined,
			flowType: CANCEL_FLOW_TYPE.REMOVE,
			reason: 'wrongSite',
			heading: 'Before you remove your plan, here’s an idea:',
		},
		{
			intent: 'cancel',
			flowType: CANCEL_FLOW_TYPE.REMOVE,
			reason: 'slowOrUnhelpful',
			heading: 'Not ready to let your plan go? A few options:',
		},
		{
			intent: 'auto-renew',
			flowType: CANCEL_FLOW_TYPE.REMOVE,
			reason: 'wrongSite',
			heading: 'Not ready to let your plan go? Here’s an idea:',
		},
		{
			intent: undefined,
			flowType: CANCEL_FLOW_TYPE.CANCEL_AUTORENEW,
			reason: 'wrongSite',
			heading: "Before you cancel, here's an idea:",
		},
	] )(
		'shows "$heading" for intent $intent, flow type $flowType and reason $reason',
		( { intent, flowType, reason, heading } ) => {
			render(
				<SolutionsCardsUpsellStep
					cancellationReason={ reason }
					flowType={ flowType }
					intent={ intent }
					purchase={ purchase }
					onDeclineUpsell={ vi.fn() }
				/>
			);

			expect( screen.getByRole( 'list', { name: heading } ) ).toBeVisible();
		}
	);
} );
