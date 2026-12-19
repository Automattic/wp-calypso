import {
	getLicenseDisplayStatus,
	getLicenseProductName,
	getLicenseRenewalDate,
	getLicenseStatus,
	getLicenseTags,
	getRenewalBadges,
	isAutoRenewDisabled,
	isBundleParent,
	isChildLicense,
	isJetpackCrmLicense,
	isLicenseStatus,
	isPartnerLicense,
	isPressableAddonLicense,
	isPressableLicense,
	isRecentlyTransferred,
	isWpcomHostingLicense,
	withWooCommerceSites,
} from '../utils/license-status';
import type { JetpackLicense, WooCommerceLicenseSites } from '@automattic/api-core';

const planChoice = vi.hoisted( () => ( { enabled: false } ) );

vi.mock( '@automattic/calypso-config', () => ( {
	isEnabled: ( flag: string ) => flag === 'a4a/wpcom-plan-choice' && planChoice.enabled,
} ) );

const baseLicense: JetpackLicense = {
	license_id: 1,
	license_key: 'jetpack-backup-t1_abc',
	product_id: 1,
	product: 'Jetpack VaultPress Backup',
	user_id: null,
	username: null,
	blog_id: null,
	siteurl: null,
	has_downloads: false,
	issued_at: '2026-01-01 00:00:00',
	attached_at: null,
	revoked_at: null,
	owner_type: 'jetpack_partner_key',
	quantity: null,
	parent_license_id: null,
	meta: null,
	referral: null,
};

const license = ( overrides: Partial< JetpackLicense > = {} ): JetpackLicense => ( {
	...baseLicense,
	...overrides,
} );

describe( 'getLicenseStatus', () => {
	test( 'is unassigned when the license has no site', () => {
		expect( getLicenseStatus( license() ) ).toBe( 'unassigned' );
	} );

	test( 'is assigned when the license is attached to a site', () => {
		expect( getLicenseStatus( license( { attached_at: '2026-01-02 00:00:00' } ) ) ).toBe(
			'assigned'
		);
	} );

	test( 'is revoked even when the license was previously attached', () => {
		expect(
			getLicenseStatus(
				license( { attached_at: '2026-01-02 00:00:00', revoked_at: '2026-01-03 00:00:00' } )
			)
		).toBe( 'revoked' );
	} );
} );

describe( 'getLicenseDisplayStatus', () => {
	test( 'shows no assignment status for Pressable add-ons and bundle parents', () => {
		const addon = license( { license_key: 'pressable-addon-storage_x' } );
		const bundle = license( { quantity: 5 } );
		expect( getLicenseDisplayStatus( addon ) ).toBeNull();
		expect( getLicenseDisplayStatus( bundle ) ).toBeNull();
	} );

	test( 'still shows revoked for them', () => {
		const revoked = { revoked_at: '2026-01-03 00:00:00' };
		expect(
			getLicenseDisplayStatus( license( { license_key: 'pressable-addon-storage_x', ...revoked } ) )
		).toBe( 'revoked' );
		expect( getLicenseDisplayStatus( license( { quantity: 5, ...revoked } ) ) ).toBe( 'revoked' );
	} );

	test( 'matches the real status for every other license', () => {
		expect( getLicenseDisplayStatus( license() ) ).toBe( 'unassigned' );
		expect( getLicenseDisplayStatus( license( { license_key: 'pressable-wp-1_x' } ) ) ).toBe(
			'unassigned'
		);
		expect( getLicenseDisplayStatus( license( { attached_at: '2026-01-02 00:00:00' } ) ) ).toBe(
			'assigned'
		);
	} );
} );

describe( 'isLicenseStatus', () => {
	test( 'accepts only the known statuses', () => {
		expect( isLicenseStatus( 'revoked' ) ).toBe( true );
		expect( isLicenseStatus( 'constructor' ) ).toBe( false );
		expect( isLicenseStatus( 'active' ) ).toBe( false );
		expect( isLicenseStatus( undefined ) ).toBe( false );
		expect( isLicenseStatus( [ 'revoked' ] ) ).toBe( false );
	} );
} );

describe( 'license key helpers', () => {
	test( 'detects bundle parents by quantity', () => {
		expect( isBundleParent( license( { quantity: 5 } ) ) ).toBe( true );
		expect( isBundleParent( license( { quantity: 1 } ) ) ).toBe( true );
		expect( isBundleParent( license( { quantity: 0 } ) ) ).toBe( false );
		expect( isBundleParent( license() ) ).toBe( false );
	} );

	test( 'treats a Titan quantity as inboxes, not a bundle', () => {
		expect(
			isBundleParent( license( { license_key: 'pressable-addon-titan-inbox_abc', quantity: 5 } ) )
		).toBe( false );
	} );

	test( 'treats user-owned licenses as standard rather than partner licenses', () => {
		expect( isPartnerLicense( license() ) ).toBe( true );
		expect( isPartnerLicense( license( { owner_type: null } ) ) ).toBe( true );
		expect( isPartnerLicense( license( { owner_type: 'user' } ) ) ).toBe( false );
	} );

	test( 'detects WordPress.com hosting licenses', () => {
		expect( isWpcomHostingLicense( license( { license_key: 'wpcom-hosting-business_x' } ) ) ).toBe(
			true
		);
		expect( isWpcomHostingLicense( license() ) ).toBe( false );
	} );

	test( 'detects Pressable licenses and add-ons', () => {
		expect( isPressableLicense( license( { license_key: 'pressable-wp-1_x' } ) ) ).toBe( true );
		expect( isPressableLicense( license( { license_key: 'jetpack-pressable_x' } ) ) ).toBe( true );
		expect( isPressableLicense( license( { license_key: 'pressable-addon-storage_x' } ) ) ).toBe(
			true
		);
		expect( isPressableLicense( license() ) ).toBe( false );

		expect(
			isPressableAddonLicense( license( { license_key: 'pressable-addon-storage_x' } ) )
		).toBe( true );
		expect( isPressableAddonLicense( license( { license_key: 'pressable-wp-1_x' } ) ) ).toBe(
			false
		);
	} );
} );

describe( 'getLicenseProductName', () => {
	test( 'lists every WordPress.com plan under one name, like the classic list', () => {
		expect(
			getLicenseProductName(
				license( { license_key: 'wpcom-hosting-business_x', product: 'WordPress.com Business' } )
			)
		).toBe( 'WordPress.com Site' );
		expect(
			getLicenseProductName(
				license( { license_key: 'wpcom-hosting-commerce_x', product: 'WordPress.com Commerce' } )
			)
		).toBe( 'WordPress.com Site' );
	} );

	test( 'leaves other products alone', () => {
		expect( getLicenseProductName( license() ) ).toBe( 'Jetpack VaultPress Backup' );
	} );

	describe( 'with the plan choice on', () => {
		beforeEach( () => {
			planChoice.enabled = true;
		} );

		afterEach( () => {
			planChoice.enabled = false;
		} );

		test( 'names each plan from its license key, whatever the store calls it', () => {
			expect(
				getLicenseProductName(
					license( { license_key: 'wpcom-hosting-personal_x', product: 'WordPress.com Site' } )
				)
			).toBe( 'WordPress.com Personal' );
			expect(
				getLicenseProductName(
					license( { license_key: 'wpcom-hosting-premium_x', product: 'WordPress.com Site' } )
				)
			).toBe( 'WordPress.com Premium' );
			expect(
				getLicenseProductName(
					license( { license_key: 'wpcom-hosting-business_x', product: 'WordPress.com Site' } )
				)
			).toBe( 'WordPress.com Business' );
		} );

		test( 'keeps one name for WordPress.com plans the Hosting page does not sell', () => {
			expect(
				getLicenseProductName(
					license( { license_key: 'wpcom-hosting-commerce_x', product: 'WordPress.com Commerce' } )
				)
			).toBe( 'WordPress.com Site' );
		} );

		test( 'leaves other products alone', () => {
			expect( getLicenseProductName( license() ) ).toBe( 'Jetpack VaultPress Backup' );
		} );
	} );
} );

describe( 'subscription and bundle helpers', () => {
	test( 'detects Jetpack CRM products, including Complete and Pro', () => {
		expect( isJetpackCrmLicense( license( { license_key: 'jetpack-crm_x' } ) ) ).toBe( true );
		expect( isJetpackCrmLicense( license( { license_key: 'jetpack-complete_x' } ) ) ).toBe( true );
		expect( isJetpackCrmLicense( license( { license_key: 'jetpack-pro_x' } ) ) ).toBe( true );
		expect( isJetpackCrmLicense( license( { license_key: 'jetpack-product_x' } ) ) ).toBe( false );
		expect( isJetpackCrmLicense( license() ) ).toBe( false );
	} );

	test( 'flags an active subscription with auto-renew turned off', () => {
		const subscription = {
			id: 'sub_1',
			product_name: 'Hosting',
			purchase_price: 10,
			purchase_currency: 'USD',
			billing_interval_unit: 'month',
			status: 'active',
			expiry: null,
			is_auto_renew_enabled: false,
			is_refundable: false,
		};
		expect( isAutoRenewDisabled( license( { subscription } ) ) ).toBe( true );
		expect(
			isAutoRenewDisabled(
				license( { subscription: { ...subscription, is_auto_renew_enabled: true } } )
			)
		).toBe( false );
		expect(
			isAutoRenewDisabled( license( { subscription: { ...subscription, status: 'cancelled' } } ) )
		).toBe( false );
		expect( isAutoRenewDisabled( license() ) ).toBe( false );
	} );

	test( 'detects child licenses of a bundle', () => {
		expect( isChildLicense( license( { parent_license_id: 7 } ) ) ).toBe( true );
		expect( isChildLicense( license() ) ).toBe( false );
	} );
} );

describe( 'renewal details', () => {
	const subscription = {
		id: 'sub_1',
		product_name: 'Jetpack Boost',
		purchase_price: 10,
		purchase_currency: 'USD',
		billing_interval_unit: 'month',
		status: 'active',
		expiry: '2026-10-21T00:00:00+00:00',
		is_auto_renew_enabled: true,
		is_refundable: false,
	};

	test( 'shows the expiry date of the subscription', () => {
		expect( getLicenseRenewalDate( license( { subscription } ) ) ).toBe( subscription.expiry );
	} );

	test( 'shows nothing without a subscription or once the license is revoked', () => {
		expect( getLicenseRenewalDate( license() ) ).toBeNull();
		expect( getRenewalBadges( license() ) ).toEqual( [] );

		const revoked = license( { subscription, revoked_at: '2026-01-03 00:00:00' } );
		expect( getLicenseRenewalDate( revoked ) ).toBeNull();
		expect( getRenewalBadges( revoked ) ).toEqual( [] );
	} );

	test( 'adds no badge to a subscription that renews normally', () => {
		expect( getRenewalBadges( license( { subscription } ) ) ).toEqual( [] );
	} );

	test( 'flags auto-renew off and refundable subscriptions', () => {
		expect(
			getRenewalBadges(
				license( {
					subscription: { ...subscription, is_auto_renew_enabled: false, is_refundable: true },
				} )
			)
		).toEqual( [ 'auto-renew-off', 'refundable' ] );
	} );

	test( 'only flags an inactive subscription as expired', () => {
		expect(
			getRenewalBadges(
				license( {
					subscription: {
						...subscription,
						status: 'inactive',
						is_auto_renew_enabled: false,
						is_refundable: true,
					},
				} )
			)
		).toEqual( [ 'expired' ] );
	} );
} );

describe( 'getLicenseTags', () => {
	test( 'returns no tags for a plain license', () => {
		expect( getLicenseTags( license() ) ).toEqual( [] );
	} );

	test( 'tags referral and development licenses', () => {
		expect(
			getLicenseTags(
				license( {
					referral: { id: 1 } as JetpackLicense[ 'referral' ],
					meta: { a4a_is_dev_site: '1' },
				} )
			)
		).toEqual( [ 'Referral', 'Development' ] );
	} );

	test( 'tags licenses purchased on Jetpack.com as standard licenses', () => {
		expect( getLicenseTags( license( { owner_type: 'user' } ) ) ).toEqual( [ 'Standard license' ] );
	} );
} );

describe( 'isRecentlyTransferred', () => {
	const daysAgo = ( days: number ) => {
		const date = new Date();
		date.setDate( date.getDate() - days );
		return date.toISOString();
	};

	test( 'is true for a while after the old subscription ended', () => {
		expect(
			isRecentlyTransferred(
				license( { meta: { a4a_transferred_subscription_expiration: daysAgo( 10 ) } } )
			)
		).toBe( true );
	} );

	test( 'is false once that window has passed, or when nothing was transferred', () => {
		expect(
			isRecentlyTransferred(
				license( { meta: { a4a_transferred_subscription_expiration: daysAgo( 100 ) } } )
			)
		).toBe( false );
		expect( isRecentlyTransferred( license() ) ).toBe( false );
	} );
} );

describe( 'withWooCommerceSites', () => {
	const wooLicense: JetpackLicense = {
		...baseLicense,
		license_id: 7,
		license_key: 'woocommerce-subscriptions_abc',
		siteurl: 'https://old-store.example',
		attached_at: '2026-01-02 00:00:00',
	};

	test( 'uses the store WooCommerce.com has the license on', () => {
		const [ license ] = withWooCommerceSites(
			[ wooLicense ],
			{ 7: { site_url: 'https://new-store.example' } },
			false
		);
		expect( license.siteurl ).toBe( 'https://new-store.example' );
	} );

	test( 'hides the site while the lookup is in flight', () => {
		const [ license ] = withWooCommerceSites( [ wooLicense ], undefined, true );
		expect( license.siteurl ).toBeNull();
	} );

	test( 'falls back to the license’s own site when WooCommerce.com can’t tell', () => {
		const unhelpfulAnswers: Array< WooCommerceLicenseSites | undefined > = [
			undefined,
			{},
			{ 7: { site_url: null } },
		];
		for ( const sites of unhelpfulAnswers ) {
			const [ license ] = withWooCommerceSites( [ wooLicense ], sites, false );
			expect( license.siteurl ).toBe( 'https://old-store.example' );
		}
	} );

	test( 'leaves other licenses, and detached or revoked Woo licenses, alone', () => {
		const others = [
			{ ...baseLicense, siteurl: 'https://jetpack.example', attached_at: '2026-01-02 00:00:00' },
			{ ...wooLicense, attached_at: null },
			{ ...wooLicense, revoked_at: '2026-01-03 00:00:00' },
		];
		expect( withWooCommerceSites( others, undefined, true ) ).toEqual( others );
	} );
} );
