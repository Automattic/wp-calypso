/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import CancellationMainContent from '..';
import { render } from '../../../../../test-utils';
import type { Purchase, Domain, AtomicTransfer } from '@automattic/api-core';

function makePurchase( overrides: Partial< Purchase > = {} ): Purchase {
	return {
		ID: 123,
		product_name: 'WordPress.com Business',
		product_slug: 'business-bundle',
		is_plan: true,
		is_domain_registration: false,
		is_jetpack_plan_or_product: false,
		is_wpcom_atomic: false,
		expiry_status: 'auto-renewing',
		expiry_date: '2027-04-16T00:00:00+00:00',
		meta: '',
		domain: 'example.com',
		product_type: '',
		blog_id: 1,
		...overrides,
	} as Purchase;
}

const noop = () => {};
const defaultProps = {
	displayVariant: 'cancel' as const,
	state: {
		cancelBundledDomain: false,
		confirmCancelBundledDomain: false,
		surveyShown: false,
		customerConfirmedUnderstanding: false,
		isLoading: false,
		domainConfirmationConfirmed: false,
		showDomainOptionsStep: false,
		questionOneOrder: [],
	},
	onCancelConfirmationStateChange: noop,
	onDomainConfirmationChange: noop,
	onCustomerConfirmedUnderstandingChange: noop,
	onKeepSubscriptionClick: noop,
};

describe( '<CancellationMainContent />', () => {
	beforeEach( () => {
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( '/rest/v1.1/sites/1' )
			.query( true )
			.reply( 200, { ID: 1, slug: 'example.com' } )
			.get( '/wpcom/v2/sites/1/rewind/policies' )
			.query( true )
			.reply( 200, { policies: null } )
			.get( '/wpcom/v2/sites/1/rewind/size' )
			.query( true )
			.reply( 200, { ok: true, error: '', size: 0, days_of_backups_saved: 0 } );
	} );

	test( 'a domain registration shows only the losses in its feature list', () => {
		render(
			<CancellationMainContent
				{ ...defaultProps }
				purchase={ makePurchase( { is_plan: false, is_domain_registration: true } ) }
				selectedDomain={ { is_gravatar_restricted_domain: true } as Domain }
				purchaseCancelFeatures={ {
					subscription_id: 123,
					product_id: 76,
					product_slug: 'dotblog_domain',
					is_change_to_monthly: false,
					features: [
						{
							feature_id: 'treatment-domain-privacy',
							title: 'Privacy protection on your contact info',
							description: '',
						},
						{
							feature_id: 'treatment-domain-ssl',
							title: 'Free SSL certificate',
							description: '',
						},
					],
				} }
			/>
		);

		expect( screen.getAllByRole( 'listitem' ).map( ( item ) => item.textContent ) ).toEqual( [
			'Privacy protection on your contact info',
			'Free SSL certificate',
		] );
	} );

	describe( 'Google Workspace access message', () => {
		const googleWorkspacePurchase = makePurchase( {
			product_name: 'Google Workspace Business Starter',
			product_slug: 'wp_google_workspace_business_starter_yearly',
			is_plan: false,
			meta: 'mydomain.com',
		} );
		const activeGoogleDomain = {
			google_apps_subscription: { status: 'active' },
		} as Domain;

		test.each( [ [ 'cancel' ], [ 'auto-renew' ] ] as const )(
			'grace period message appears on the %s variant',
			( displayVariant ) => {
				render(
					<CancellationMainContent
						{ ...defaultProps }
						displayVariant={ displayVariant }
						purchase={ googleWorkspacePurchase }
						selectedDomain={ activeGoogleDomain }
					/>
				);

				expect(
					screen.getByText( /If you cancel your subscription for mydomain\.com now/ )
				).toBeVisible();
				expect(
					screen.getByText(
						'you will lose access to all of your Google Workspace features 30 days after it expires'
					)
				).toBeVisible();
			}
		);

		test( 'grace period message does not appear on the remove variant', () => {
			render(
				<CancellationMainContent
					{ ...defaultProps }
					displayVariant="remove"
					purchase={ googleWorkspacePurchase }
					selectedDomain={ activeGoogleDomain }
				/>
			);

			expect(
				screen.queryByText( /If you cancel your subscription for mydomain\.com now/ )
			).not.toBeInTheDocument();
		} );

		test( 'suspended subscriptions keep the immediate-loss wording', () => {
			render(
				<CancellationMainContent
					{ ...defaultProps }
					purchase={ googleWorkspacePurchase }
					selectedDomain={
						{ google_apps_subscription: { status: 'suspended' } } as unknown as Domain
					}
				/>
			);

			expect(
				screen.getByText(
					/you will lose access to all of your Google Workspace features immediately/
				)
			).toBeVisible();
		} );
	} );

	test( 'features show their loss description but not their description', () => {
		render(
			<CancellationMainContent
				{ ...defaultProps }
				purchase={ makePurchase() }
				purchaseCancelFeatures={ {
					subscription_id: 123,
					product_id: 1008,
					product_slug: 'business-bundle',
					is_change_to_monthly: false,
					features: [
						{
							feature_id: 'treatment-business-domain',
							title: 'mycustomdomain.com as your primary domain',
							description: '',
							loss_description:
								'Your site address will change to example.wordpress.com, and visitors will be redirected.',
						},
						{
							feature_id: 'treatment-business-storage',
							title: '50 GB of storage',
							description: 'Room for all your media.',
						},
					],
				} }
			/>
		);

		expect(
			screen.getByText(
				'Your site address will change to example.wordpress.com, and visitors will be redirected.'
			)
		).toBeVisible();
		expect( screen.queryByText( 'Room for all your media.' ) ).not.toBeInTheDocument();
	} );

	test( 'a plan on an Atomic site lists the changes to the site', () => {
		render(
			<CancellationMainContent
				{ ...defaultProps }
				purchase={ makePurchase( { is_plan: true, domain: 'example.wordpress.com' } ) }
				atomicTransfer={ { created_at: '2024-01-01' } as AtomicTransfer }
			/>
		);

		expect( screen.getByText( 'We will also make these changes to your site:' ) ).toBeVisible();
		expect( screen.getByText( 'Set your site to private.' ) ).toBeVisible();
		expect(
			screen.getByText( /Remove your installed themes, plugins, and their data/ )
		).toBeVisible();
	} );
} );
