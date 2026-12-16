import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { isReferralCheckoutUrl } from '../../../agency/earn/referrals/lib/referral-checkout-url';
import { agencyRoute } from '../route';

// `/referrals` – referral commissions
export const earnReferralsRoute = createRoute( {
	staticData: { requiresAgencyCapability: 'a4a_read_referrals' },
	head: () => ( { meta: [ { title: __( 'Referrals' ) } ] } ),
	getParentRoute: () => agencyRoute,
	path: 'referrals',
	// The referral checkout returns here with the request it just sent, for the banner.
	validateSearch: (
		search: Record< string, unknown >
	): {
		new_referral_order_email?: string;
		new_referral_order_checkout_url?: string;
		flow_type?: 'send' | 'copy';
		link_copied?: boolean;
	} => ( {
		new_referral_order_email:
			typeof search.new_referral_order_email === 'string'
				? search.new_referral_order_email
				: undefined,
		new_referral_order_checkout_url:
			typeof search.new_referral_order_checkout_url === 'string' &&
			isReferralCheckoutUrl( search.new_referral_order_checkout_url )
				? search.new_referral_order_checkout_url
				: undefined,
		flow_type:
			search.flow_type === 'copy' || search.flow_type === 'send' ? search.flow_type : undefined,
		link_copied: typeof search.link_copied === 'boolean' ? search.link_copied : undefined,
	} ),
} ).lazy( () =>
	import( '../../../agency/earn/referrals' ).then( ( d ) =>
		createLazyRoute( 'earn-referrals' )( { component: d.default } )
	)
);
