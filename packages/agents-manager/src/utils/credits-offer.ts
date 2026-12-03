import { __, sprintf } from '@wordpress/i18n';
import { formatCreditsShort, type CreditsStatus } from './credits';
import { CREDITS_TOP_UP_AMOUNT, type CreditsPurchaseKind } from './live-credits';

type CreditsUpgrade = CreditsStatus[ 'upgrade' ];

/**
 * One sentence for the purchases offered, joined by "or" so two read as a choice. Each plan and
 * combination has its own sentence, so translators never see a plan name or a clause put into one.
 */
export function getCreditsOffer( kinds: CreditsPurchaseKind[], status: CreditsStatus ): string {
	const pack = formatCreditsShort( CREDITS_TOP_UP_AMOUNT );
	if ( ! kinds.includes( 'upgrade' ) ) {
		return sprintf(
			/* translators: %s: the credits in one pack, in short form, e.g. "100k" */
			__( 'Add %s one-time credits.', __i18n_text_domain__ ),
			pack
		);
	}
	return kinds.includes( 'top_up' )
		? getUpgradeOrTopUpOffer( status.upgrade, pack )
		: getUpgradeOffer( status.upgrade );
}

function getUpgradeOrTopUpOffer( upgrade: CreditsUpgrade, pack: string ): string {
	switch ( upgrade?.planTier ) {
		case 'premium':
			return sprintf(
				/* translators: %1$s: the Premium plan's monthly credits, in short form, e.g. "30k"; %2$s: the credits in one pack, e.g. "100k" */
				__(
					'Upgrade to Premium plan with %1$s monthly credits included, or add %2$s one-time credits.',
					__i18n_text_domain__
				),
				formatCreditsShort( upgrade.monthlyCredits ),
				pack
			);
		case 'business':
			return sprintf(
				/* translators: %1$s: the Business plan's monthly credits, in short form, e.g. "100k"; %2$s: the credits in one pack, e.g. "100k" */
				__(
					'Upgrade to Business plan with %1$s monthly credits included, or add %2$s one-time credits.',
					__i18n_text_domain__
				),
				formatCreditsShort( upgrade.monthlyCredits ),
				pack
			);
	}
	return sprintf(
		/* translators: %s: the credits in one pack, in short form, e.g. "100k" */
		__(
			'Upgrade to a higher plan with more monthly credits included, or add %s one-time credits.',
			__i18n_text_domain__
		),
		pack
	);
}

function getUpgradeOffer( upgrade: CreditsUpgrade ): string {
	switch ( upgrade?.planTier ) {
		case 'premium':
			return sprintf(
				/* translators: %s: the Premium plan's monthly credits, in short form, e.g. "30k" */
				__( 'Upgrade to Premium plan with %s monthly credits included.', __i18n_text_domain__ ),
				formatCreditsShort( upgrade.monthlyCredits )
			);
		case 'business':
			return sprintf(
				/* translators: %s: the Business plan's monthly credits, in short form, e.g. "100k" */
				__( 'Upgrade to Business plan with %s monthly credits included.', __i18n_text_domain__ ),
				formatCreditsShort( upgrade.monthlyCredits )
			);
	}
	return __( 'Upgrade to a higher plan with more monthly credits included.', __i18n_text_domain__ );
}
