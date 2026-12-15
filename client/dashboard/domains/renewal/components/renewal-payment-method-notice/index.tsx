import { __experimentalText as Text } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { useLocale } from '../../../../app/locale';
import { billingPurchasePaymentMethodChangeRoute } from '../../../../app-dotcom/routes/me/billing/purchases/purchase/payment-method/change/route';
import { billingPurchaseRoute } from '../../../../app-dotcom/routes/me/billing/purchases/purchase/route';
import Notice, {
	NoticeActionLinkButton,
	RouterNoticeActionLinkButton,
} from '../../../../components/notice';
import { formatDate } from '../../../../utils/datetime';
import { isRegisteredDomain, isTldInMaintenance } from '../../../../utils/domain';
import {
	creditCardHasAlreadyExpired,
	getRenewalUrlFromPurchase,
	isCloseToExpiration,
	isExpiring,
} from '../../../../utils/purchase';
import type { Domain, Purchase } from '@automattic/api-core';

type RenewalProblem =
	| 'expired-card'
	| 'no-payment-method'
	| 'auto-renew-off'
	| 'auto-renew-off-no-payment-method'
	| 'expiring-soon'
	| 'past-expiry';

/**
 * Why the domain will lapse unless its owner acts: auto-renew is on but the
 * subscription cannot be charged (no payment method, or a card that has
 * already expired), or auto-renew is off. With auto-renew off, a domain close
 * to its expiry date that can be renewed now is `expiring-soon`, or
 * `past-expiry` once its purchase has passed that date. Otherwise,
 * auto-renew can only be turned back on once the subscription has a payment
 * method that can be charged, so one without it is
 * `auto-renew-off-no-payment-method`.
 *
 * Whether auto-renew is on comes from the purchase: `domain.auto_renewing` is
 * also false for domains that aren't registrations, and once the next renewal
 * attempt is due.
 */
function getRenewalProblem( domain: Domain, purchase?: Purchase ): RenewalProblem | null {
	if ( ! purchase || ! domain.current_user_is_owner || domain.expired ) {
		return null;
	}

	if ( purchase.is_auto_renew_enabled ) {
		if ( creditCardHasAlreadyExpired( purchase ) ) {
			return 'expired-card';
		}

		return isExpiring( purchase ) ? 'no-payment-method' : null;
	}

	if ( ! isRegisteredDomain( domain ) ) {
		return null;
	}

	// Matches the condition for the "Renew now" button in the page header.
	const canRenewNow =
		( purchase.can_explicit_renew || purchase.is_renewable ) && ! isTldInMaintenance( domain );
	// The purchase can pass its expiry date before the domain is flagged as expired.
	const isPastExpiry = !! purchase.expiry_date && new Date( purchase.expiry_date ) < new Date();

	if ( canRenewNow && isPastExpiry ) {
		return 'past-expiry';
	}

	if ( canRenewNow && isCloseToExpiration( purchase ) ) {
		return 'expiring-soon';
	}

	return ! purchase.is_rechargeable && ! purchase.is_iap_purchase
		? 'auto-renew-off-no-payment-method'
		: 'auto-renew-off';
}

export default function RenewalPaymentMethodNotice( {
	domain,
	purchase,
}: {
	domain: Domain;
	purchase?: Purchase;
} ) {
	const locale = useLocale();
	const problem = getRenewalProblem( domain, purchase );

	if ( ! purchase || ! problem ) {
		return null;
	}

	const date = domain.expiry
		? formatDate( new Date( domain.expiry ), locale, { dateStyle: 'long' } )
		: '';

	const getTitle = () => {
		switch ( problem ) {
			case 'expired-card':
				return __( 'Your payment method has expired' );
			case 'no-payment-method':
				return __( 'Add a payment method' );
			case 'auto-renew-off':
			case 'auto-renew-off-no-payment-method':
				return __( 'Auto-renew is off' );
			case 'expiring-soon':
				return __( 'This domain expires soon' );
			case 'past-expiry':
				return __( 'This domain has expired' );
		}
	};

	const getMessage = () => {
		if ( problem === 'auto-renew-off' ) {
			return date
				? sprintf(
						// translators: %(date)s is the date the domain expires.
						__( 'This domain won’t renew automatically. It expires on %(date)s.' ),
						{ date }
					)
				: __( 'This domain won’t renew automatically.' );
		}

		if ( problem === 'auto-renew-off-no-payment-method' ) {
			return date
				? sprintf(
						// translators: %(date)s is the date the domain expires.
						__(
							'This domain has no payment method, so it won’t renew automatically. It expires on %(date)s.'
						),
						{ date }
					)
				: __( 'This domain has no payment method, so it won’t renew automatically.' );
		}

		if ( problem === 'past-expiry' ) {
			return sprintf(
				// translators: %(date)s is the date the domain expired.
				__(
					'Auto-renew is off, so this domain didn’t renew automatically. It expired on %(date)s.'
				),
				{ date: formatDate( new Date( purchase.expiry_date ), locale, { dateStyle: 'long' } ) }
			);
		}

		if ( problem === 'expiring-soon' ) {
			return date
				? sprintf(
						// translators: %(date)s is the date the domain expires.
						__(
							'Auto-renew is off, so this domain won’t renew automatically. It expires on %(date)s.'
						),
						{ date }
					)
				: __( 'Auto-renew is off, so this domain won’t renew automatically.' );
		}

		if ( problem === 'expired-card' ) {
			const cardDetails = {
				// `creditCardHasAlreadyExpired` only matches stored cards, so one of these is always set.
				cardType: purchase.payment_card_display_brand || purchase.payment_card_type || '',
				cardNumber: purchase.payment_details ?? '',
				date,
			};

			return date
				? sprintf(
						// translators: %(cardType)s is a credit card brand, %(cardNumber)s the last 4 digits of its number, %(date)s the date the domain expires.
						__(
							'Your %(cardType)s ending in %(cardNumber)s has expired, so we can’t renew this domain automatically. It expires on %(date)s.'
						),
						cardDetails
					)
				: sprintf(
						// translators: %(cardType)s is a credit card brand, %(cardNumber)s the last 4 digits of its number.
						__(
							'Your %(cardType)s ending in %(cardNumber)s has expired, so we can’t renew this domain automatically.'
						),
						cardDetails
					);
		}

		return date
			? sprintf(
					// translators: %(date)s is the date the domain expires.
					__(
						'Auto-renew is on, but there is no payment method we can charge, so we can’t renew this domain automatically. It expires on %(date)s.'
					),
					{ date }
				)
			: __(
					'Auto-renew is on, but there is no payment method we can charge, so we can’t renew this domain automatically.'
				);
	};

	const getAction = () => {
		if ( problem === 'expiring-soon' || problem === 'past-expiry' ) {
			return (
				<NoticeActionLinkButton href={ getRenewalUrlFromPurchase( purchase ) } variant="solid">
					{ __( 'Renew domain' ) }
				</NoticeActionLinkButton>
			);
		}

		if ( problem === 'auto-renew-off' ) {
			// The purchase settings disable the auto-renew toggle on the same condition.
			if ( ! purchase.can_reenable_auto_renewal ) {
				return undefined;
			}

			return (
				<RouterNoticeActionLinkButton
					to={ billingPurchaseRoute.fullPath }
					params={ { purchaseId: purchase.ID } }
					variant="solid"
				>
					{ __( 'Turn on auto-renew' ) }
				</RouterNoticeActionLinkButton>
			);
		}

		return (
			<RouterNoticeActionLinkButton
				to={ billingPurchasePaymentMethodChangeRoute.fullPath }
				params={ { purchaseId: purchase.ID } }
				variant="solid"
			>
				{ problem === 'expired-card' ? __( 'Update payment method' ) : __( 'Add payment method' ) }
			</RouterNoticeActionLinkButton>
		);
	};

	return (
		<Notice
			variant={ problem === 'expiring-soon' || problem === 'past-expiry' ? 'error' : 'warning' }
			title={ getTitle() }
			actions={ getAction() }
		>
			<Text as="p">{ getMessage() }</Text>
		</Notice>
	);
}
