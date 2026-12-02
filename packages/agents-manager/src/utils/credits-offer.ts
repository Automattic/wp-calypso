import { __, sprintf } from '@wordpress/i18n';
import { CREDITS_TOP_UP_AMOUNT, type CreditsPurchaseKind } from './live-credits';
import type { CreditsStatus } from './credits';

export interface CreditsOffer {
	/** A button label that names the plan, when the server named one. */
	label?: string;
	/** One sentence, its lead-in wrapped in `<strong>` for `createInterpolateElement()`. */
	description: string;
}

/**
 * Each plan has its own sentence, so translators never see a plan name put into one.
 */
export function getCreditsOffer( kind: CreditsPurchaseKind, status: CreditsStatus ): CreditsOffer {
	if ( kind === 'top_up' ) {
		return {
			description: sprintf(
				/* translators: %s: the credits in one pack, e.g. "100,000" */
				__(
					'<strong>Add credits:</strong> %s credits, one time. They never expire.',
					__i18n_text_domain__
				),
				CREDITS_TOP_UP_AMOUNT.toLocaleString()
			),
		};
	}

	const current = status.pools.find( ( pool ) => pool.id === 'plan' )?.total;
	if ( status.upgrade && current !== undefined ) {
		const monthly = status.upgrade.monthlyCredits.toLocaleString();
		const now = current.toLocaleString();
		switch ( status.upgrade.planTier ) {
			case 'premium':
				return {
					label: __( 'Upgrade to Premium', __i18n_text_domain__ ),
					description: sprintf(
						/* translators: %1$s: the Premium plan's monthly credits, e.g. "30,000"; %2$s: the site's monthly credits now, e.g. "10,000" */
						__(
							'<strong>Upgrade to Premium:</strong> all Premium features, plus %1$s credits every month, up from your %2$s.',
							__i18n_text_domain__
						),
						monthly,
						now
					),
				};
			case 'business':
				return {
					label: __( 'Upgrade to Business', __i18n_text_domain__ ),
					description: sprintf(
						/* translators: %1$s: the Business plan's monthly credits, e.g. "100,000"; %2$s: the site's monthly credits now, e.g. "30,000" */
						__(
							'<strong>Upgrade to Business:</strong> all Business features, plus %1$s credits every month, up from your %2$s.',
							__i18n_text_domain__
						),
						monthly,
						now
					),
				};
		}
	}

	return {
		description: __(
			'<strong>Upgrade your plan:</strong> more credits every month.',
			__i18n_text_domain__
		),
	};
}
