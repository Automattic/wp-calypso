import { __, sprintf } from '@wordpress/i18n';
import { CREDITS_TOP_UP_AMOUNT, type CreditsPurchaseKind } from './live-credits';
import type { CreditsStatus } from './credits';

/**
 * What a purchase gets, as one sentence with its lead-in wrapped in `<strong>` for
 * `createInterpolateElement()`. Each plan has its own, so translators never see a plan name put into one.
 */
export function getCreditsOffer( kind: CreditsPurchaseKind, status: CreditsStatus ): string {
	if ( kind === 'top_up' ) {
		return sprintf(
			/* translators: %s: the credits in one pack, e.g. "100,000" */
			__(
				'<strong>Add credits:</strong> %s extra credits, one time. They never expire.',
				__i18n_text_domain__
			),
			CREDITS_TOP_UP_AMOUNT.toLocaleString()
		);
	}

	const current = status.pools.find( ( pool ) => pool.id === 'plan' )?.total;
	if ( status.upgrade && current !== undefined ) {
		const monthly = status.upgrade.monthlyCredits.toLocaleString();
		const now = current.toLocaleString();
		switch ( status.upgrade.planTier ) {
			case 'premium':
				return sprintf(
					/* translators: %1$s: the Premium plan's monthly credits, e.g. "30,000"; %2$s: the site's monthly credits now, e.g. "10,000" */
					__(
						'<strong>Upgrade to Premium:</strong> %1$s credits every month instead of %2$s, plus all Premium features.',
						__i18n_text_domain__
					),
					monthly,
					now
				);
			case 'business':
				return sprintf(
					/* translators: %1$s: the Business plan's monthly credits, e.g. "100,000"; %2$s: the site's monthly credits now, e.g. "30,000" */
					__(
						'<strong>Upgrade to Business:</strong> %1$s credits every month instead of %2$s, plus all Business features.',
						__i18n_text_domain__
					),
					monthly,
					now
				);
		}
	}

	return __(
		'<strong>Upgrade your plan:</strong> more credits every month.',
		__i18n_text_domain__
	);
}
