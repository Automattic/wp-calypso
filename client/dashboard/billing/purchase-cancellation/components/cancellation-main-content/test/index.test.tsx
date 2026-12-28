/**
 * @vitest-environment jsdom
 */

import config from '@automattic/calypso-config';
import { screen } from '@testing-library/react';
import nock from 'nock';
import { type MockedFunction, vi } from 'vitest';
import CancellationMainContent from '..';
import { render } from '../../../../../test-utils';
import type { Purchase, Domain, AtomicTransfer, Site } from '@automattic/api-core';

vi.mock( '@automattic/calypso-config', () => {
	const fn = vi.fn( () => '' );
	return {
		...Object.assign( fn, {
			__esModule: true,
			default: fn,
			isEnabled: vi.fn( () => false ),
		} ),
	};
} );

const mockHasEnTranslation = vi.fn< ( text: string ) => boolean >();
vi.mock( '@automattic/i18n-utils', async ( importOriginal ) => ( {
	...( await importOriginal< typeof import( '@automattic/i18n-utils' ) >() ),
	useHasEnTranslation: () => mockHasEnTranslation,
} ) );

const mockedIsEnabled = config.isEnabled as MockedFunction< typeof config.isEnabled >;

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

function makeSite( overrides: Partial< Site > = {} ): Site {
	return {
		ID: 1,
		slug: 'example.com',
		name: 'Test Site',
		URL: 'https://example.com',
		is_wpcom_atomic: false,
		options: {
			admin_url: 'https://example.com/wp-admin/',
			software_version: '6.5',
			unmapped_url: 'https://example.wordpress.com',
			wordads: false,
		},
		...overrides,
	} as Site;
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
		mockedIsEnabled.mockImplementation( () => false );
		mockHasEnTranslation.mockReturnValue( true );
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( '/rest/v1.1/sites/1' )
			.query( true )
			.reply( 200, makeSite() )
			.get( '/wpcom/v2/sites/1/rewind/policies' )
			.query( true )
			.reply( 200, { policies: null } )
			.get( '/wpcom/v2/sites/1/rewind/size' )
			.query( true )
			.reply( 200, { ok: true, error: '', size: 0, days_of_backups_saved: 0 } );
	} );

	test( 'non-primary domain bullets appear when site has custom primary domain and flag is on', () => {
		mockedIsEnabled.mockImplementation( ( flag ) => flag === 'purchases/split-cancel-remove' );

		render(
			<CancellationMainContent
				{ ...defaultProps }
				purchase={ makePurchase( { is_plan: true } ) }
				site={ makeSite( {
					URL: 'https://mycustomdomain.com',
					options: {
						admin_url: 'https://mycustomdomain.com/wp-admin/',
						software_version: '6.5',
						unmapped_url: 'https://example.wordpress.com',
					},
				} ) }
				wpcomDomain="example.wordpress.com"
			/>
		);

		expect(
			screen.getByText( /mycustomdomain\.com will start forwarding to example\.wordpress\.com/ )
		).toBeVisible();
		expect(
			screen.getByText(
				/example\.wordpress\.com will become the address people see when they visit your site/
			)
		).toBeVisible();
	} );

	test( 'non-primary domain bullets prefer wpcomDomain prop over site.options.unmapped_url (.home.blog fix)', () => {
		mockedIsEnabled.mockImplementation( ( flag ) => flag === 'purchases/split-cancel-remove' );

		// Server-side unmapped_url returns .wordpress.com even when the site's free
		// domain is .home.blog. The wpcomDomain prop, sourced from the loaded
		// domain list, is the source of truth.
		render(
			<CancellationMainContent
				{ ...defaultProps }
				purchase={ makePurchase( { is_plan: true } ) }
				site={ makeSite( {
					URL: 'https://mycustomdomain.com',
					options: {
						admin_url: 'https://mycustomdomain.com/wp-admin/',
						software_version: '6.5',
						unmapped_url: 'https://example.wordpress.com',
					},
				} ) }
				wpcomDomain="example.home.blog"
			/>
		);

		expect(
			screen.getByText( /mycustomdomain\.com will start forwarding to example\.home\.blog/ )
		).toBeVisible();
		expect(
			screen.queryByText( /example\.wordpress\.com will become the address/ )
		).not.toBeInTheDocument();
	} );

	test( 'WordAds bullet appears when site has wordads enabled and flag is on', () => {
		mockedIsEnabled.mockImplementation( ( flag ) => flag === 'purchases/split-cancel-remove' );

		render(
			<CancellationMainContent
				{ ...defaultProps }
				purchase={ makePurchase( { is_plan: true } ) }
				site={ makeSite( {
					options: {
						admin_url: 'https://example.com/wp-admin/',
						software_version: '6.5',
						unmapped_url: 'https://example.wordpress.com',
						wordads: true,
					},
				} ) }
			/>
		);

		expect(
			screen.getByText( 'You will become ineligible for the WordAds program.' )
		).toBeVisible();
	} );

	test( 'marketplace bullets appear when activeMarketplaceSubscriptions is non-empty', () => {
		mockedIsEnabled.mockImplementation( ( flag ) => flag === 'purchases/split-cancel-remove' );

		const marketplaceSub = makePurchase( {
			ID: 456,
			product_name: 'Yoast SEO Premium',
			product_slug: 'yoast-seo-premium',
			is_plan: false,
		} );

		render(
			<CancellationMainContent
				{ ...defaultProps }
				purchase={ makePurchase( { is_plan: true } ) }
				activeMarketplaceSubscriptions={ [ marketplaceSub ] }
			/>
		);

		expect( screen.getByText( 'Yoast SEO Premium will also be removed.' ) ).toBeVisible();
	} );

	test( 'domain deletion bullets appear when purchase is a domain registration', () => {
		mockedIsEnabled.mockImplementation( ( flag ) => flag === 'purchases/split-cancel-remove' );

		render(
			<CancellationMainContent
				{ ...defaultProps }
				purchase={ makePurchase( {
					is_plan: false,
					is_domain_registration: true,
					meta: 'mydomain.com',
				} ) }
			/>
		);

		expect(
			screen.getByText( /All services connected to mydomain\.com will become unreachable/ )
		).toBeVisible();
		expect(
			screen.getByText( /mydomain\.com will become available for someone else to register/ )
		).toBeVisible();
	} );

	test( 'Gravatar bullet appears when selectedDomain is a Gravatar domain', () => {
		mockedIsEnabled.mockImplementation( ( flag ) => flag === 'purchases/split-cancel-remove' );

		render(
			<CancellationMainContent
				{ ...defaultProps }
				purchase={ makePurchase( {
					is_plan: false,
					is_domain_registration: true,
					meta: 'mygravatar.com',
				} ) }
				selectedDomain={ { is_gravatar_restricted_domain: true } as Domain }
			/>
		);

		expect(
			screen.getByText( /This domain is provided at no cost for your Gravatar profile/ )
		).toBeVisible();
	} );

	test( 'no extra bullets appear when flag is off even with all conditions true', () => {
		mockedIsEnabled.mockImplementation( () => false );

		const marketplaceSub = makePurchase( {
			ID: 456,
			product_name: 'Yoast SEO Premium',
			product_slug: 'yoast-seo-premium',
			is_plan: false,
		} );

		render(
			<CancellationMainContent
				{ ...defaultProps }
				purchase={ makePurchase( { is_plan: true } ) }
				site={ makeSite( {
					URL: 'https://mycustomdomain.com',
					options: {
						admin_url: 'https://mycustomdomain.com/wp-admin/',
						software_version: '6.5',
						unmapped_url: 'https://example.wordpress.com',
						wordads: true,
					},
				} ) }
				activeMarketplaceSubscriptions={ [ marketplaceSub ] }
			/>
		);

		expect( screen.queryByText( /will start forwarding/ ) ).not.toBeInTheDocument();
		expect( screen.queryByText( /ineligible for the WordAds program/ ) ).not.toBeInTheDocument();
		expect( screen.queryByText( /will also be removed/ ) ).not.toBeInTheDocument();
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

		test( 'grace period message appears regardless of the split-cancel-remove flag', () => {
			mockedIsEnabled.mockImplementation( ( flag ) => flag === 'purchases/split-cancel-remove' );

			render(
				<CancellationMainContent
					{ ...defaultProps }
					purchase={ googleWorkspacePurchase }
					selectedDomain={ activeGoogleDomain }
				/>
			);

			expect(
				screen.getByText( /you will lose access to all of your Google Workspace features 30 days/ )
			).toBeVisible();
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

	test( 'Atomic items still render regardless of flag', () => {
		mockedIsEnabled.mockImplementation( () => false );

		render(
			<CancellationMainContent
				{ ...defaultProps }
				purchase={ makePurchase( { is_plan: true, domain: 'example.wordpress.com' } ) }
				atomicTransfer={ { created_at: '2024-01-01' } as AtomicTransfer }
			/>
		);

		expect( screen.getByText( 'Set your site to private.' ) ).toBeVisible();
		expect(
			screen.getByText( /Remove your installed themes, plugins, and their data/ )
		).toBeVisible();
	} );

	test( 'Atomic sites show the date they revert to', () => {
		render(
			<CancellationMainContent
				{ ...defaultProps }
				purchase={ makePurchase() }
				atomicTransfer={ { created_at: '2024-01-15T12:00:00Z' } as AtomicTransfer }
			/>
		);

		expect( screen.getByText( 'We will also make these changes to your site:' ) ).toBeVisible();
		expect( screen.getByText( /settings and theme your site had on Jan 15, 2024/ ) ).toBeVisible();
	} );

	test( 'the dated list item falls back to the undated one until it is translated', () => {
		mockHasEnTranslation.mockReturnValue( false );

		render(
			<CancellationMainContent
				{ ...defaultProps }
				purchase={ makePurchase() }
				atomicTransfer={ { created_at: '2024-01-15T12:00:00Z' } as AtomicTransfer }
			/>
		);

		expect(
			screen.getByText( 'Switch to the settings and theme you had before you upgraded.' )
		).toBeVisible();
		expect( screen.queryByText( /Jan 15, 2024/ ) ).not.toBeInTheDocument();
	} );

	test( 'Atomic sites with backups link to the Backups page', async () => {
		render(
			<CancellationMainContent
				{ ...defaultProps }
				purchase={ makePurchase() }
				atomicTransfer={ { created_at: '2024-01-15T12:00:00Z' } as AtomicTransfer }
				site={ makeSite( {
					is_wpcom_atomic: true,
					plan: { features: { active: [ 'backups-self-serve' ] } },
				} as Partial< Site > ) }
			/>
		);

		expect( await screen.findByRole( 'link', { name: 'download a backup' } ) ).toHaveAttribute(
			'href',
			'/sites/example.com/backups'
		);
	} );

	test( 'no backup link when the site has no backups', () => {
		render(
			<CancellationMainContent
				{ ...defaultProps }
				purchase={ makePurchase() }
				atomicTransfer={ { created_at: '2024-01-15T12:00:00Z' } as AtomicTransfer }
				site={ makeSite( { is_wpcom_atomic: true } ) }
			/>
		);

		expect( screen.queryByText( /download a backup/ ) ).not.toBeInTheDocument();
	} );
} );
