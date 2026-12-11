/**
 * @vitest-environment jsdom
 */

import { render, screen } from '@testing-library/react';
import { SubscribersStepContent } from 'calypso/data/paid-newsletter/use-paid-newsletter-query';
import SubscriberSummary from '../subscribers';

type Meta = NonNullable< SubscribersStepContent[ 'meta' ] >;

function stepContent( meta: Partial< Meta > ): SubscribersStepContent {
	return {
		is_connected_stripe: false,
		meta: {
			email_count: '0',
			subscribed_count: '0',
			already_subscribed_count: '0',
			failed_subscribed_count: '0',
			paid_subscribed_count: '0',
			paid_already_subscribed_count: '0',
			paid_failed_subscribed_count: '0',
			comp_subscribed_count: '0',
			comp_already_subscribed_count: '0',
			comp_failed_subscribed_count: '0',
			...meta,
		} as Meta,
	} as SubscribersStepContent;
}

function statFor( label: string ) {
	const row = screen.getByText( label ).closest( '.summary__content-row' );
	return row?.querySelector( '.summary__content-stats-count' )?.textContent;
}

describe( '<SubscriberSummary>', () => {
	it( 'does not count comps the server could not grant as "Not imported"', () => {
		// They arrived as free subscribers, so counting them again here would exceed the total.
		render(
			<SubscriberSummary
				status="done"
				stepContent={ stepContent( {
					email_count: '8',
					subscribed_count: '8',
					comp_count: 2,
					comp_failed_subscribed_count: '2',
					comp_skip_reason: 'no_tier',
				} ) }
			/>
		);

		expect( statFor( 'Total Subscribers' ) ).toBe( '8' );
		expect( statFor( 'Free Subscribers' ) ).toBe( '8' );
		expect( screen.queryByText( 'Not imported' ) ).not.toBeInTheDocument();
		expect( screen.queryByText( 'Comped Subscribers' ) ).not.toBeInTheDocument();
		expect(
			screen.getByText(
				'2 comped subscribers were added as free subscribers. Set up a paid tier to give them complimentary access.'
			)
		).toBeVisible();
	} );

	it( 'reports a comp that failed on its own as imported but not comped', () => {
		// A per-email comp failure is not added to the imported list, so the free pass subscribes
		// that address anyway. Counting it as "Not imported" would contradict the total.
		render(
			<SubscriberSummary
				status="done"
				stepContent={ stepContent( {
					email_count: '8',
					subscribed_count: '7',
					comp_count: 2,
					comp_subscribed_count: '1',
					comp_failed_subscribed_count: '1',
				} ) }
			/>
		);

		expect( statFor( 'Total Subscribers' ) ).toBe( '8' );
		expect( statFor( 'Free Subscribers' ) ).toBe( '7' );
		expect( statFor( 'Comped Subscribers' ) ).toBe( '1' );
		expect( statFor( 'Not comped' ) ).toBe( '1' );
		expect( screen.queryByText( 'Not imported' ) ).not.toBeInTheDocument();
	} );

	it( 'keeps genuine free-subscriber failures under "Not imported"', () => {
		render(
			<SubscriberSummary
				status="done"
				stepContent={ stepContent( {
					email_count: '8',
					subscribed_count: '7',
					failed_subscribed_count: '1',
				} ) }
			/>
		);

		expect( statFor( 'Not imported' ) ).toBe( '1' );
		expect( screen.queryByText( 'Not comped' ) ).not.toBeInTheDocument();
		expect( screen.queryByText( 'Items that need your attention' ) ).not.toBeInTheDocument();
	} );

	it( 'leaves the explanation to speak for a whole batch that was skipped', () => {
		render(
			<SubscriberSummary
				status="done"
				stepContent={ stepContent( {
					email_count: '8',
					subscribed_count: '8',
					comp_count: 2,
					comp_failed_subscribed_count: '2',
					comp_skip_reason: 'no_tier',
				} ) }
			/>
		);

		expect( screen.queryByText( 'Not comped' ) ).not.toBeInTheDocument();
		expect( screen.queryByText( 'Not imported' ) ).not.toBeInTheDocument();
	} );

	it( 'counts comps that were already subscribed as duplicates', () => {
		render(
			<SubscriberSummary
				status="done"
				stepContent={ stepContent( {
					email_count: '8',
					subscribed_count: '6',
					comp_count: 2,
					comp_subscribed_count: '1',
					comp_already_subscribed_count: '1',
				} ) }
			/>
		);

		expect( statFor( 'Total Subscribers' ) ).toBe( '8' );
		expect( statFor( 'Free Subscribers' ) ).toBe( '6' );
		expect( statFor( 'Comped Subscribers' ) ).toBe( '1' );
		expect( statFor( 'Skipped (duplicate)' ) ).toBe( '1' );
		expect( screen.queryByText( 'Not imported' ) ).not.toBeInTheDocument();
	} );

	it( 'distinguishes a tier list we could not read from having no tier', () => {
		render(
			<SubscriberSummary
				status="done"
				stepContent={ stepContent( {
					email_count: '3',
					subscribed_count: '3',
					comp_count: 1,
					comp_failed_subscribed_count: '1',
					comp_skip_reason: 'tier_lookup_failed',
				} ) }
			/>
		);

		expect(
			screen.getByText(
				'1 comped subscriber was added as a free subscriber. We couldn’t read your site’s paid tiers this time. Run the import again to grant them complimentary access.'
			)
		).toBeVisible();
	} );

	it( 'still says what happened when the server sends an unfamiliar reason', () => {
		const { container } = render(
			<SubscriberSummary
				status="done"
				stepContent={ stepContent( {
					email_count: '3',
					subscribed_count: '3',
					comp_count: 1,
					comp_failed_subscribed_count: '1',
					comp_skip_reason: 'something_new' as Meta[ 'comp_skip_reason' ],
				} ) }
			/>
		);

		expect(
			screen.getByText( '1 comped subscriber was added as a free subscriber.' )
		).toBeVisible();
		expect( container.querySelector( '.summary__comp-skip-reason' ) ).not.toBeEmptyDOMElement();
	} );

	it( 'explains a comp tier that disappeared before the import ran', () => {
		render(
			<SubscriberSummary
				status="done"
				stepContent={ stepContent( {
					email_count: '3',
					subscribed_count: '3',
					comp_count: 1,
					comp_failed_subscribed_count: '1',
					comp_skip_reason: 'chosen_tier_gone',
				} ) }
			/>
		);

		expect(
			screen.getByText(
				'1 comped subscriber was added as a free subscriber. The paid tier you chose no longer exists.'
			)
		).toBeVisible();
	} );

	it( 'surfaces failed paid subscribers with friendly known reasons and decoded unknown reasons', () => {
		render(
			<SubscriberSummary
				status="done"
				stepContent={ stepContent( {
					email_count: '6',
					paid_subscribed_count: '3',
					paid_failed_subscribed_count: '3',
					paid_failed_emails: [
						{
							email: 'alice@example.com',
							error: 'No Stripe customer found with email: &quot;alice@example.com&quot;',
						},
						{
							email: 'bob@example.com',
							error:
								'The provided email &quot;bob@example.com&quot; does not match the subscription customer&#039;s email &quot;sub_123&quot;',
						},
						{
							email: 'carol@example.com',
							error: 'Custom Stripe error: &quot;card_declined&quot;',
						},
					],
				} ) }
			/>
		);

		expect( statFor( 'Not imported' ) ).toBe( '3' );
		expect(
			screen.getByRole( 'heading', { name: 'Items that need your attention' } )
		).toBeVisible();
		expect(
			screen.getByText(
				'3 paid subscribers couldn’t be imported. Review the details below and check their subscriptions in Stripe.'
			)
		).toBeVisible();
		expect( screen.getByRole( 'list', { name: 'Items that need your attention' } ) ).toBeVisible();
		expect( screen.getByText( 'alice@example.com' ) ).toBeVisible();
		expect(
			screen.getByText( 'No matching Stripe customer was found for this email address.' )
		).toBeVisible();
		expect( screen.getByText( 'bob@example.com' ) ).toBeVisible();
		expect(
			screen.getByText( 'The email address does not match the Stripe subscription customer.' )
		).toBeVisible();
		expect( screen.getByText( 'carol@example.com' ) ).toBeVisible();
		expect( screen.getByText( 'Custom Stripe error: "card_declined"' ) ).toBeVisible();
	} );

	it( 'lists failed paid subscriber emails when the server omits error reasons', () => {
		const { container } = render(
			<SubscriberSummary
				status="done"
				stepContent={ stepContent( {
					email_count: '2',
					paid_subscribed_count: '1',
					paid_failed_subscribed_count: '1',
					paid_failed_emails: [ { email: 'missing-reason@example.com' } ],
				} ) }
			/>
		);

		expect(
			screen.getByRole( 'heading', { name: 'Items that need your attention' } )
		).toBeVisible();
		expect( screen.getByText( 'missing-reason@example.com' ) ).toBeVisible();
		expect(
			container.querySelector( '.summary__paid-subscriber-errors-reason' )
		).not.toBeInTheDocument();
	} );

	it( 'caps displayed paid subscriber errors at 50 and reports how many remain', () => {
		const paidFailedEmails = Array.from( { length: 55 }, ( _, index ) => ( {
			email: `subscriber-${ index + 1 }@example.com`,
			error: index < 50 ? 'An error occurred while importing the subscription' : undefined,
		} ) );

		render(
			<SubscriberSummary
				status="done"
				stepContent={ stepContent( {
					email_count: '55',
					paid_failed_subscribed_count: '55',
					paid_failed_emails: paidFailedEmails,
				} ) }
			/>
		);

		expect( screen.getAllByRole( 'listitem' ) ).toHaveLength( 50 );
		expect( screen.getByText( 'subscriber-50@example.com' ) ).toBeVisible();
		expect( screen.queryByText( 'subscriber-51@example.com' ) ).not.toBeInTheDocument();
		expect( screen.getByText( 'And 5 more paid subscribers couldn’t be imported.' ) ).toBeVisible();
	} );

	it( 'shows a fallback message when paid failures have no email details', () => {
		render(
			<SubscriberSummary
				status="done"
				stepContent={ stepContent( {
					email_count: '3',
					paid_subscribed_count: '1',
					paid_failed_subscribed_count: '2',
					paid_failed_emails: [],
				} ) }
			/>
		);

		expect(
			screen.getByRole( 'heading', { name: 'Items that need your attention' } )
		).toBeVisible();
		expect(
			screen.getByText(
				'2 paid subscribers couldn’t be imported. Check their subscriptions in Stripe or contact support for help.'
			)
		).toBeVisible();
		expect( screen.queryByRole( 'list' ) ).not.toBeInTheDocument();
	} );
} );
