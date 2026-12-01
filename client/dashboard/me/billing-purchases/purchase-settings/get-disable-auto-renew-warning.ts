import { __, sprintf } from '@wordpress/i18n';
import { formatDate } from '../../../utils/datetime';
import {
	getScheduledChangeTargetName,
	isScheduledTermChange,
} from '../../../utils/downgrade-target-name';
import type { Purchase } from '@automattic/api-core';

/**
 * The warning to confirm before turning off auto-renew, or null when turning
 * it off needs no confirmation.
 *
 * A scheduled downgrade is carried out by the next auto-renewal, so turning
 * auto-renew off cancels it on the server without saying so.
 */
export function getDisableAutoRenewWarning(
	purchase: Purchase,
	locale: string,
	hasEnTranslation: ( single: string ) => boolean
): string | null {
	if ( ! purchase.is_auto_renew_enabled || ! purchase.is_delayed_downgrade_pending ) {
		return null;
	}

	const targetName = getScheduledChangeTargetName( purchase, hasEnTranslation );
	const isTermChange = isScheduledTermChange( purchase );

	const cancelSentence = ( () => {
		if ( isTermChange && targetName ) {
			return sprintf(
				// translators: %s is the name of the plan with its billing term, e.g. "Premium (monthly)"
				__( 'Turning off auto-renew will cancel your scheduled change to %s.' ),
				targetName
			);
		}
		if ( isTermChange ) {
			return __( 'Turning off auto-renew will cancel your scheduled plan change.' );
		}
		if ( targetName ) {
			return sprintf(
				// translators: %s is the name of the plan, e.g. "Personal"
				__( 'Turning off auto-renew will cancel your scheduled downgrade to %s.' ),
				targetName
			);
		}
		return __( 'Turning off auto-renew will cancel your scheduled downgrade.' );
	} )();

	if ( ! purchase.expiry_date ) {
		return cancelSentence;
	}

	const expiryDate = formatDate( new Date( purchase.expiry_date ), locale, {
		dateStyle: 'long',
	} );
	const expirySentence = sprintf(
		// translators: %s is a date, e.g. "January 1, 2026"
		__( 'Your current plan will expire on %s instead.' ),
		expiryDate
	);
	return `${ cancelSentence } ${ expirySentence }`;
}
