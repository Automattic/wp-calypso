import { __, sprintf } from '@wordpress/i18n';
import { formatCreditsShort, type CreditsStatus } from './credits';
import { CREDITS_TOP_UP_AMOUNT, type CreditsPurchaseKind } from './live-credits';

type CreditsUpgrade = CreditsStatus[ 'upgrade' ];

/**
 * One sentence for the purchases offered, joined by "or" so two read as a choice. Each combination has its own
 * sentence, and the plan's name comes from the server in the user's language, so no plan name is written here.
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
	if ( upgrade?.planName ) {
		return sprintf(
			/* translators: %1$s: a plan's name, e.g. "Premium"; %2$s: its monthly credits, in short form, e.g. "30k"; %3$s: the credits in one pack, e.g. "100k" */
			__(
				'Upgrade to %1$s plan with %2$s monthly credits included, or add %3$s one-time credits.',
				__i18n_text_domain__
			),
			upgrade.planName,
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
	if ( upgrade?.planName ) {
		return sprintf(
			/* translators: %1$s: a plan's name, e.g. "Premium"; %2$s: its monthly credits, in short form, e.g. "30k" */
			__( 'Upgrade to %1$s plan with %2$s monthly credits included.', __i18n_text_domain__ ),
			upgrade.planName,
			formatCreditsShort( upgrade.monthlyCredits )
		);
	}
	return __( 'Upgrade to a higher plan with more monthly credits included.', __i18n_text_domain__ );
}
