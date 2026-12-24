import { canHoldLicenses } from '../utils/cart-licenses';

const backup = { slug: 'jetpack-backup-t1', family_slug: 'jetpack-backup' };
const storageAddon = { slug: 'pressable-addon-storage-1gb', family_slug: 'pressable-addons' };
const memoryAddon = { slug: 'pressable-addon-php-memory-512mb', family_slug: 'pressable-addons' };
const pressablePlan = { slug: 'pressable-build', family_slug: 'pressable-hosting' };
const wpcomPlan = { slug: 'wpcom-hosting-business', family_slug: 'wpcom-hosting' };

const agencyPurchase = { isReferralMode: false, isLegacyBilling: false };
const referral = { isReferralMode: true, isLegacyBilling: false };

describe( 'canHoldLicenses', () => {
	test( 'holds a count for agencies on Billing Dragon, in a purchase or a referral', () => {
		expect( canHoldLicenses( backup, agencyPurchase ) ).toBe( true );
		expect( canHoldLicenses( backup, referral ) ).toBe( true );
	} );

	test( 'holds one of each on the previous billing system', () => {
		expect( canHoldLicenses( backup, { ...agencyPurchase, isLegacyBilling: true } ) ).toBe( false );
		expect( canHoldLicenses( backup, { ...referral, isLegacyBilling: true } ) ).toBe( false );
	} );

	test( 'holds a count of a Pressable add-on, but one PHP memory add-on or Pressable plan', () => {
		expect( canHoldLicenses( storageAddon, agencyPurchase ) ).toBe( true );
		expect( canHoldLicenses( memoryAddon, agencyPurchase ) ).toBe( false );
		expect( canHoldLicenses( pressablePlan, agencyPurchase ) ).toBe( false );
	} );

	test( 'holds one WordPress.com site in a referral', () => {
		expect( canHoldLicenses( wpcomPlan, agencyPurchase ) ).toBe( true );
		expect( canHoldLicenses( wpcomPlan, referral ) ).toBe( false );
	} );
} );
