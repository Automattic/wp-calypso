import './style.scss';

import { SubscriptionBillPeriod } from '@automattic/api-core';
import { useHasEnTranslation } from '@automattic/i18n-utils';
import { formatCurrency } from '@automattic/number-formatters';
import { Button, Icon } from '@wordpress/components';
import { createInterpolateElement } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { arrowUpRight, error } from '@wordpress/icons';
import { Link, Stack } from '@wordpress/ui';
import { useAnalytics } from '../../../../app/analytics';
import { useAuth } from '../../../../app/auth';
import { useHelpCenter } from '../../../../app/help-center';
import { useIntlLocale, useLocale } from '../../../../app/locale';
import { Text } from '../../../../components/text';
import { formatDate, getCalendarDaysUntil, getRelativeDayString } from '../../../../utils/datetime';
import {
	EXPIRY_ERROR_DAYS,
	EXPIRY_WARNING_DAYS,
	isA4ABillingDragonPurchase,
	isRenewingBeforeExpiration,
	isExpiring,
	isExpiredOrRemoved,
	isFreeTrialEndingOnExpiryDate,
	isGiftedPlanPurchase,
	isIncludedWithPlan,
	isOneTimePurchase,
	isAkismetFreeProduct,
	creditCardHasAlreadyExpired,
	creditCardExpiresBeforeSubscription,
	isCentennialPurchase,
	getRenewalUrlFromPurchase,
	isRetryingFailedRenewal,
} from '../../../../utils/purchase';
import { getScheduledChangeTargetName } from '../../utils/downgrade-target-name';
import {
	getExpiredCopy,
	getExpiredRenewalTitle,
	getExpiringSoonCopy,
	getExpiringSoonRenewalTitle,
} from '../../utils/purchase-expiry-copy';
import type { ExpiryStatusCopy } from '../../utils/purchase-expiry-copy';
import type { Purchase } from '@automattic/api-core';

// Renders a formatted purchase's expiry date in an inline-block span
// so that the text won't wrap by default.
function FormattedExpiryDate( { locale, purchase }: { locale: string; purchase: Purchase } ) {
	return (
		<span style={ { display: 'inline-block' } }>
			{ formatDate( new Date( purchase.expiry_date ), locale, {
				dateStyle: 'long',
			} ) }
		</span>
	);
}

/**
 * An urgent status as plain text, with the expiry date it leaves out in a tooltip.
 */
function UrgentExpiryText( {
	purchase,
	copy,
	untranslatedFallbackText,
}: {
	purchase: Purchase;
	copy: ExpiryStatusCopy;
	untranslatedFallbackText?: React.ReactNode;
} ) {
	const locale = useLocale();
	return (
		<Text
			tone={ copy.intent }
			title={ formatDate( new Date( purchase.expiry_date ), locale, { dateStyle: 'long' } ) }
		>
			{ copy.text ?? untranslatedFallbackText }
		</Text>
	);
}

/**
 * The expiry status of a subscription that is close to expiring or has already
 * expired: colored to draw attention, and linked to renewal checkout where
 * renewing is something the viewer can act on right now.
 *
 * Expiry further off than the warning window is not urgent, and is rendered as
 * plain text by the caller rather than through here.
 */
function UrgentExpiryStatus( {
	purchase,
	copy,
	hasExpired,
	untranslatedFallbackText,
}: {
	purchase: Purchase;
	copy: ExpiryStatusCopy;

	/**
	 * Whether `copy` describes a lapsed subscription rather than one still
	 * heading for expiry. Taken from the caller because that is decided by the
	 * subscription's status, which can disagree with its date in both
	 * directions — and the tooltip has to read the same way the status does.
	 */
	hasExpired: boolean;

	/**
	 * Wording for locales that have no translation for `copy` yet. A `ReactNode`
	 * because that older sentence interpolates the date into an element. Both
	 * this and `copy.text`'s nullability go away once the copy is translated.
	 */
	untranslatedFallbackText?: React.ReactNode;
} ) {
	const locale = useLocale();
	const { user } = useAuth();
	const { recordTracksEvent } = useAnalytics();

	// The wording drops the expiry date to keep the column short, so it moves to
	// a tooltip rather than disappearing.
	const daysUntilExpiry = getCalendarDaysUntil( new Date( purchase.expiry_date ) );
	const expiryDateTitle = formatDate( new Date( purchase.expiry_date ), locale, {
		dateStyle: 'long',
	} );

	// The purchase page gates its "Renew now" action on these same two
	// conditions. Calypso's equivalent surfaces apply a longer list; the two
	// clients are knowingly out of step here.
	const canRenew = purchase.can_explicit_renew && String( user.ID ) === String( purchase.user_id );

	// How close to expiry a subscription has to be before renewal is worth
	// offering. A monthly subscription is never far from expiring, so the annual
	// window would ask for a renewal within days of the purchase; it gets the
	// last week instead. Anything already past its expiry date is inside either.
	const renewalWindowDays =
		purchase.bill_period_days === SubscriptionBillPeriod.PLAN_MONTHLY_PERIOD
			? EXPIRY_ERROR_DAYS
			: EXPIRY_WARNING_DAYS;
	const isRenewalWorthOffering = canRenew && daysUntilExpiry <= renewalWindowDays;

	const expiryText = copy.text ?? untranslatedFallbackText;

	if ( ! isRenewalWorthOffering ) {
		return (
			<UrgentExpiryText
				purchase={ purchase }
				copy={ copy }
				untranslatedFallbackText={ untranslatedFallbackText }
			/>
		);
	}

	const renewalTitle = hasExpired
		? getExpiredRenewalTitle( expiryDateTitle )
		: getExpiringSoonRenewalTitle( expiryDateTitle );

	return (
		<Text tone={ copy.intent }>
			<a
				className="purchase-expiry-status__renew-link"
				// On the link rather than the wrapper, so that it describes the link
				// to a screen reader as well as showing on hover.
				title={ renewalTitle ?? expiryDateTitle }
				href={ getRenewalUrlFromPurchase( purchase ) }
				onClick={ () =>
					recordTracksEvent( 'calypso_purchases_renew_now_click', {
						product_slug: purchase.product_slug,
						position: 'purchase-list',
					} )
				}
			>
				{ expiryText }
				<Icon icon={ arrowUpRight } size={ 18 } />
			</a>
		</Text>
	);
}

export function PurchaseExpiryStatus( {
	purchase,
	isSiteMissing,
	omitDate = false,
}: {
	purchase: Purchase;
	isSiteMissing?: boolean;

	/**
	 * Leave the date out of the wording, for a caller that shows
	 * `getNextRenewalDate()` alongside it.
	 */
	omitDate?: boolean;
} ) {
	const locale = useLocale();
	const hasEnTranslation = useHasEnTranslation();
	const { setShowHelpCenter } = useHelpCenter();

	if (
		isSiteMissing &&
		! isManagedByPartner( purchase ) &&
		purchase.is_attached_to_holding_site &&
		purchase.product_type === 'jetpack'
	) {
		return (
			<>
				<span>{ __( 'Activate your product license key' ) }</span>
				<br />
				<Link
					openInNewTab
					href="https://jetpack.com/support/activate-a-jetpack-product-via-license-key/"
				>
					{ __( 'Learn more' ) }
				</Link>
			</>
		);
	}

	const isA4ABDPurchase = isA4ABillingDragonPurchase( purchase );
	const temporarySitePurchaseProductTypes = [
		'saas_plugin',
		'jetpack',
		'akismet',
		'studio_code',
		'wp_credential',
	];
	const isKnownTemporarySiteProductType =
		purchase.is_attached_to_holding_site &&
		temporarySitePurchaseProductTypes.includes( purchase.product_type );
	const isJetpack = purchase.is_jetpack_plan_or_product;

	if (
		isSiteMissing &&
		! isManagedByPartner( purchase ) &&
		! isA4ABDPurchase &&
		! isKnownTemporarySiteProductType &&
		isJetpack
	) {
		return <span>{ __( 'Disconnected from WordPress.com' ) }</span>;
	}

	if (
		isSiteMissing &&
		! isManagedByPartner( purchase ) &&
		! isA4ABDPurchase &&
		! isKnownTemporarySiteProductType &&
		! purchase.is_domain
	) {
		return (
			<span>
				{ createInterpolateElement(
					__( 'You no longer have access to this site and its purchases. <contactSupportLink/>' ),
					{
						contactSupportLink: (
							<Button
								variant="link"
								onClick={ () => {
									setShowHelpCenter( true );
								} }
							>
								{ __( 'Contact support' ) }
							</Button>
						),
					}
				) }
			</span>
		);
	}

	if (
		! isManagedByPartner( purchase ) &&
		purchase.is_iap_purchase &&
		purchase.iap_purchase_management_link
	) {
		return getInAppPurchaseText( <Link href={ purchase.iap_purchase_management_link } /> );
	}

	const status = describePurchaseExpiry( purchase, locale, hasEnTranslation, { omitDate } );
	return isUrgentExpiry( status ) ? (
		<UrgentExpiryStatus purchase={ purchase } { ...status } />
	) : (
		status
	);
}

/**
 * The date the purchase next renews, or expires (or did) if it won't renew: the
 * date `PurchaseExpiryStatus` is about. Undefined for a purchase with no date of
 * its own to show, like one included with a plan or managed elsewhere, or a plan
 * bought as a gift, whose list cell shows the gift's status instead.
 *
 * Follows the same order of cases as `describePurchaseExpiry`.
 */
export function getNextRenewalDate( purchase: Purchase ): string | undefined {
	if ( isGiftedPlanPurchase( purchase ) ) {
		return undefined;
	}
	if ( purchase.partner_name && ! isA4ABillingDragonPurchase( purchase ) ) {
		return undefined;
	}
	if ( purchase.is_iap_purchase && purchase.iap_purchase_management_link ) {
		return undefined;
	}
	if ( isIncludedWithPlan( purchase ) ) {
		return undefined;
	}
	if ( isCentennialPurchase( purchase ) || isFreeTrialEndingOnExpiryDate( purchase ) ) {
		return purchase.expiry_date || undefined;
	}
	if (
		purchase.renew_date &&
		( isRenewingBeforeExpiration( purchase ) || isRetryingFailedRenewal( purchase ) )
	) {
		return purchase.renew_date;
	}
	if ( isOneTimePurchase( purchase ) || isAkismetFreeProduct( purchase ) ) {
		return undefined;
	}
	return purchase.expiry_date || undefined;
}

/**
 * A purchase's next renewal or expiry date on a line of its own, with what
 * happens on that date underneath: easier to scan down a list than a sentence.
 */
export function PurchaseNextRenewal( {
	purchase,
	isSiteMissing,
}: {
	purchase: Purchase;
	isSiteMissing?: boolean;
} ) {
	const locale = useLocale();
	const intlLocale = useIntlLocale();
	const hasEnTranslation = useHasEnTranslation();
	const date = getNextRenewalDate( purchase );

	// The date takes the color of an expiring or expired status, so that what
	// needs attention stands out from the column. The icon marks it too, for
	// anyone who can't tell the colors apart. It goes after the date so that
	// the dates stay aligned down the column.
	const status = describePurchaseExpiry( purchase, locale, hasEnTranslation, { omitDate: true } );
	const intent = isUrgentExpiry( status ) ? status.copy.intent : undefined;

	return (
		<Stack direction="column" className="purchase-next-renewal">
			{ date && (
				<Text variant="heading-md" tone={ intent } className="purchase-next-renewal__date">
					{ formatDate( new Date( date ), intlLocale, { dateStyle: 'long' } ) }
					{ intent && <Icon icon={ error } size={ 16 } /> }
				</Text>
			) }
			<div>
				<PurchaseExpiryStatus purchase={ purchase } isSiteMissing={ isSiteMissing } omitDate />
			</div>
			{ isUrgentExpiry( status ) && status.note && <div>{ status.note }</div> }
		</Stack>
	);
}

/**
 * Why an expiring purchase won't renew, in the words its settings page uses,
 * or null where this locale has no translation for them yet. An expiring
 * purchase with auto-renew on is one with no payment method to charge.
 */
function getWontRenewReason(
	purchase: Purchase,
	hasEnTranslation: ( single: string ) => boolean
): string | null {
	if ( ! purchase.is_auto_renew_enabled ) {
		return hasEnTranslation( 'Auto-renew is disabled' ) ? __( 'Auto-renew is disabled' ) : null;
	}
	return hasEnTranslation( 'Needs payment method' ) ? __( 'Needs payment method' ) : null;
}

interface DescribeOptions {
	omitDate?: boolean;
}

/**
 * The renewal sentence for a billing period, without the date, or null where
 * this locale has no translation for it yet.
 */
function getDatelessRenewalText(
	billPeriodDays: number,
	amount: string,
	hasEnTranslation: ( single: string ) => boolean
): string | null {
	const args = { amount };
	switch ( billPeriodDays ) {
		case SubscriptionBillPeriod.PLAN_MONTHLY_PERIOD:
			return hasEnTranslation( 'Renews monthly at %(amount)s <excludeTaxStringAbbreviation />' )
				? sprintf(
						// translators: %(amount)s: a currency amount, excludeTaxStringAbbreviation: something like "excludes VAT"
						__( 'Renews monthly at %(amount)s <excludeTaxStringAbbreviation />' ),
						args
					)
				: null;
		case SubscriptionBillPeriod.PLAN_ANNUAL_PERIOD:
			return hasEnTranslation( 'Renews yearly at %(amount)s <excludeTaxStringAbbreviation />' )
				? sprintf(
						// translators: %(amount)s: a currency amount, excludeTaxStringAbbreviation: something like "excludes VAT"
						__( 'Renews yearly at %(amount)s <excludeTaxStringAbbreviation />' ),
						args
					)
				: null;
		case SubscriptionBillPeriod.PLAN_BIENNIAL_PERIOD:
			return hasEnTranslation(
				'Renews every two years at %(amount)s <excludeTaxStringAbbreviation />'
			)
				? sprintf(
						// translators: %(amount)s: a currency amount, excludeTaxStringAbbreviation: something like "excludes VAT"
						__( 'Renews every two years at %(amount)s <excludeTaxStringAbbreviation />' ),
						args
					)
				: null;
		case SubscriptionBillPeriod.PLAN_TRIENNIAL_PERIOD:
			return hasEnTranslation(
				'Renews every three years at %(amount)s <excludeTaxStringAbbreviation />'
			)
				? sprintf(
						// translators: %(amount)s: a currency amount, excludeTaxStringAbbreviation: something like "excludes VAT"
						__( 'Renews every three years at %(amount)s <excludeTaxStringAbbreviation />' ),
						args
					)
				: null;
		default:
			return hasEnTranslation( 'Renews at %(amount)s <excludeTaxStringAbbreviation />' )
				? sprintf(
						// translators: %(amount)s: a currency amount, excludeTaxStringAbbreviation: something like "excludes VAT"
						__( 'Renews at %(amount)s <excludeTaxStringAbbreviation />' ),
						args
					)
				: null;
	}
}

/**
 * What a purchase's expiry status says, with no links, for a caller that is itself
 * a link to the purchase. `PurchaseExpiryStatus` adds the links the purchases list offers.
 */
export function getPurchaseExpiryStatusText(
	purchase: Purchase,
	locale: string,
	hasEnTranslation: ( single: string ) => boolean
) {
	const status = describePurchaseExpiry( purchase, locale, hasEnTranslation );
	return isUrgentExpiry( status ) ? (
		<UrgentExpiryText purchase={ purchase } { ...status } />
	) : (
		status
	);
}

/** An expiring or expired status, which the purchases list links to renewal checkout. */
interface UrgentExpiry {
	kind: 'urgent';
	copy: ExpiryStatusCopy;
	hasExpired: boolean;
	untranslatedFallbackText?: React.ReactNode;

	/** Why it won't renew, for a caller that shows it on a line of its own. */
	note?: string;
}

function isUrgentExpiry( status: React.ReactNode | UrgentExpiry ): status is UrgentExpiry {
	return typeof status === 'object' && status !== null && 'kind' in status;
}

function isManagedByPartner( purchase: Purchase ) {
	return Boolean( purchase.partner_name ) && ! isA4ABillingDragonPurchase( purchase );
}

function getInAppPurchaseText( managePurchase: React.JSX.Element ) {
	return createInterpolateElement(
		__(
			'This product is an in-app purchase. You can manage it from within <managePurchase>the app store</managePurchase>.'
		),
		{ managePurchase }
	);
}

function getFailedRenewalCopy(
	purchase: Purchase,
	locale: string,
	hasEnTranslation: ( single: string ) => boolean,
	omitDate: boolean
): ExpiryStatusCopy | null {
	if ( ! isRetryingFailedRenewal( purchase ) ) {
		return null;
	}

	if (
		purchase.renew_date &&
		! ( omitDate && hasEnTranslation( 'Payment failed, we’ll retry' ) )
	) {
		return hasEnTranslation( 'Payment failed, retrying on %(date)s' )
			? {
					intent: 'error',
					text: sprintf(
						// translators: %(date)s is the date of the next renewal attempt, e.g. "January 1, 2026"
						__( 'Payment failed, retrying on %(date)s' ),
						{
							date: formatDate( new Date( purchase.renew_date ), locale, { dateStyle: 'long' } ),
						}
					),
				}
			: null;
	}

	return hasEnTranslation( 'Payment failed, we’ll retry' )
		? { intent: 'error', text: __( 'Payment failed, we’ll retry' ) }
		: null;
}

function describePurchaseExpiry(
	purchase: Purchase,
	locale: string,
	hasEnTranslation: ( single: string ) => boolean,
	{ omitDate = false }: DescribeOptions = {}
): React.ReactNode | UrgentExpiry {
	// Whether to use wording that leaves out the date, because the caller shows
	// it separately. Until a locale translates that wording, the older sentence
	// repeats the date instead.
	const shouldOmitDate = ( single: string ) => omitDate && hasEnTranslation( single );

	// @todo: There isn't currently a way to get the taxName based on the
	// country. The country is not included in the purchase information
	// envelope. We should add this information so we can utilize useTaxName
	// to retrieve the correct taxName. For now, we are using a fallback tax
	// name with context, to prevent mis-translation.
	// translators: Shortened form of 'Sales Tax', not a country-specific tax name
	const taxName = __( 'tax' );

	/* translators: %s is the name of taxes in the country (eg: "VAT" or "GST"). */
	const excludeTaxStringAbbreviation = sprintf( __( '(excludes %s)' ), [ taxName ] );

	/* translators: %s is the name of taxes in the country (eg: "VAT" or "GST"). */
	const excludeTaxStringTitle = sprintf( __( 'Renewal price excludes any applicable %s' ), [
		taxName,
	] );

	if ( purchase.partner_name && ! isA4ABillingDragonPurchase( purchase ) ) {
		// translators: partnerName is the name of the partner service who manages this product
		return sprintf( __( 'Managed by %(partnerName)s' ), {
			partnerName: purchase.partner_name,
		} );
	}

	if ( purchase.is_iap_purchase && purchase.iap_purchase_management_link ) {
		return getInAppPurchaseText( <span /> );
	}

	const isCentennial = isCentennialPurchase( purchase );

	if ( isCentennial ) {
		if ( isIncludedWithPlan( purchase ) ) {
			return __( 'Included with plan' );
		}
		if ( shouldOmitDate( 'Paid in advance' ) ) {
			return __( 'Paid in advance' );
		}
		return createInterpolateElement(
			// translators: date is a formatted expiry date
			__( 'Paid until <date />' ),
			{
				date: <FormattedExpiryDate locale={ locale } purchase={ purchase } />,
			}
		);
	}

	const isFreeTrial = isFreeTrialEndingOnExpiryDate( purchase );
	if ( isFreeTrial && isRenewingBeforeExpiration( purchase ) ) {
		if (
			shouldOmitDate(
				'Free trial, then renews automatically at %(amount)s <excludeTaxStringAbbreviation />'
			)
		) {
			return createInterpolateElement(
				sprintf(
					// translators: %(amount)s: a currency amount, excludeTaxStringAbbreviation: something like "excludes VAT"
					__(
						'Free trial, then renews automatically at %(amount)s <excludeTaxStringAbbreviation />'
					),
					{
						amount: formatCurrency( purchase.price_integer, purchase.currency_code, {
							isSmallestUnit: true,
							stripZeros: true,
						} ),
					}
				),
				{
					excludeTaxStringAbbreviation: (
						<abbr title={ excludeTaxStringTitle }>{ excludeTaxStringAbbreviation }</abbr>
					),
				}
			);
		}
		return createInterpolateElement(
			sprintf(
				// translators: %(date)s: a formatted date, %(amount)s: a currency amount, excludeTaxStringAbbreviation: something like "excludes VAT"
				__(
					'Free trial ends on %(date)s, renews automatically at %(amount)s <excludeTaxStringAbbreviation />'
				),
				{
					date: formatDate( new Date( purchase.expiry_date ), locale, { dateStyle: 'long' } ),
					amount: formatCurrency( purchase.price_integer, purchase.currency_code, {
						isSmallestUnit: true,
						stripZeros: true,
					} ),
				}
			),
			{
				excludeTaxStringAbbreviation: (
					<abbr title={ excludeTaxStringTitle }>{ excludeTaxStringAbbreviation }</abbr>
				),
			}
		);
	}

	if ( isFreeTrial && ! isExpiredOrRemoved( purchase ) ) {
		if ( shouldOmitDate( 'Free trial ends' ) ) {
			return <span>{ __( 'Free trial ends' ) }</span>;
		}
		return (
			<span>
				{
					// translators: %(date)s: a formatted date
					sprintf( __( 'Free trial ends on %(date)s' ), {
						date: formatDate( new Date( purchase.expiry_date ), locale, { dateStyle: 'long' } ),
					} )
				}
			</span>
		);
	}

	const isRenewingOnDate = Boolean( isRenewingBeforeExpiration( purchase ) && purchase.renew_date );
	if ( isRenewingOnDate && creditCardHasAlreadyExpired( purchase ) ) {
		return <span>{ __( 'Credit card expired' ) }</span>;
	}

	if ( isRenewingOnDate && creditCardExpiresBeforeSubscription( purchase ) ) {
		if ( shouldOmitDate( 'Credit card expires before this renewal' ) ) {
			return <span>{ __( 'Credit card expires before this renewal' ) }</span>;
		}
		return (
			<span>
				{ sprintf(
					// translators: %(date)s: a formatted date
					__( 'Credit card expires before your next renewal on %(date)s' ),
					{
						date: formatDate( new Date( purchase.renew_date ?? '' ), locale, {
							dateStyle: 'long',
						} ),
					}
				) }
			</span>
		);
	}

	const failedRenewalCopy = getFailedRenewalCopy( purchase, locale, hasEnTranslation, omitDate );
	if ( failedRenewalCopy ) {
		return {
			kind: 'urgent',
			copy: failedRenewalCopy,
			hasExpired: isExpiredOrRemoved( purchase ),
		};
	}

	// When a downgrade is scheduled for the next renewal, the plan won't simply
	// renew at its current price — it changes to a lower-tier plan. Say so instead
	// of the usual "Renews ... on <date>" line.
	if ( isRenewingOnDate && purchase.is_delayed_downgrade_pending ) {
		const targetPlanName = getScheduledChangeTargetName( purchase, hasEnTranslation );
		const renewalDate = formatDate( new Date( purchase.renew_date ?? '' ), locale, {
			dateStyle: 'long',
		} );
		if ( targetPlanName && shouldOmitDate( 'Changing to %(plan)s at renewal' ) ) {
			return (
				<span>
					{ sprintf(
						// translators: %(plan)s is the name of the lower-tier plan the subscription will downgrade to at renewal
						__( 'Changing to %(plan)s at renewal' ),
						{ plan: targetPlanName }
					) }
				</span>
			);
		}
		if ( ! targetPlanName && shouldOmitDate( 'Changing plan' ) ) {
			return <span>{ __( 'Changing plan' ) }</span>;
		}
		if ( targetPlanName ) {
			return (
				<span>
					{ sprintf(
						// translators: %(plan)s is the plan being downgraded to (e.g. "Personal"); %(date)s is a formatted date
						__( 'Changing to %(plan)s on %(date)s' ),
						{ plan: targetPlanName, date: renewalDate }
					) }
				</span>
			);
		}
		return (
			<span>
				{ sprintf(
					// translators: %(date)s is a formatted date
					__( 'Changing plan on %(date)s' ),
					{ date: renewalDate }
				) }
			</span>
		);
	}

	if ( isRenewingOnDate && purchase.bill_period_days ) {
		const translateArgs = {
			amount: formatCurrency( purchase.price_integer, purchase.currency_code, {
				isSmallestUnit: true,
				stripZeros: true,
			} ),
			date: formatDate( new Date( purchase.renew_date ?? '' ), locale, { dateStyle: 'long' } ),
		};
		const translateComponents = {
			excludeTaxStringAbbreviation: (
				<abbr title={ excludeTaxStringTitle }>{ excludeTaxStringAbbreviation }</abbr>
			),
		};
		const datelessRenewalText =
			omitDate &&
			getDatelessRenewalText( purchase.bill_period_days, translateArgs.amount, hasEnTranslation );
		if ( datelessRenewalText ) {
			return createInterpolateElement( datelessRenewalText, translateComponents );
		}
		switch ( purchase.bill_period_days ) {
			case SubscriptionBillPeriod.PLAN_MONTHLY_PERIOD:
				return createInterpolateElement(
					sprintf(
						// translators: %(date)s: a formatted date, %(amount)s: a currency amount, excludeTaxStringAbbreviation: something like "excludes VAT"
						__( 'Renews monthly at %(amount)s <excludeTaxStringAbbreviation /> on %(date)s' ),
						translateArgs
					),
					translateComponents
				);
			case SubscriptionBillPeriod.PLAN_ANNUAL_PERIOD:
				return createInterpolateElement(
					sprintf(
						// translators: %(date)s: a formatted date, %(amount)s: a currency amount, excludeTaxStringAbbreviation: something like "excludes VAT"
						__( 'Renews yearly at %(amount)s <excludeTaxStringAbbreviation /> on %(date)s' ),
						translateArgs
					),
					translateComponents
				);
			case SubscriptionBillPeriod.PLAN_BIENNIAL_PERIOD:
				return createInterpolateElement(
					sprintf(
						// translators: %(date)s: a formatted date, %(amount)s: a currency amount, excludeTaxStringAbbreviation: something like "excludes VAT"
						__(
							'Renews every two years at %(amount)s <excludeTaxStringAbbreviation /> on %(date)s'
						),
						translateArgs
					),
					translateComponents
				);
			case SubscriptionBillPeriod.PLAN_TRIENNIAL_PERIOD:
				return createInterpolateElement(
					sprintf(
						// translators: %(date)s: a formatted date, %(amount)s: a currency amount, excludeTaxStringAbbreviation: something like "excludes VAT"
						__(
							'Renews every three years at %(amount)s <excludeTaxStringAbbreviation /> on %(date)s'
						),
						translateArgs
					),
					translateComponents
				);
			default:
				return createInterpolateElement(
					sprintf(
						// translators: %(date)s: a formatted date, %(amount)s: a currency amount, excludeTaxStringAbbreviation: something like "excludes VAT"
						__( 'Renews at %(amount)s <excludeTaxStringAbbreviation /> on %(date)s' ),
						translateArgs
					),
					translateComponents
				);
		}
	}

	if ( isExpiring( purchase ) && ! isAkismetFreeProduct( purchase ) ) {
		const copy = getExpiringSoonCopy( new Date( purchase.expiry_date ) );
		const reason = omitDate ? getWontRenewReason( purchase, hasEnTranslation ) : null;

		if ( ! copy && reason ) {
			return reason;
		}

		if ( ! copy ) {
			return createInterpolateElement(
				// translators: date is a formatted expiry date
				__( 'Expires on <date />' ),
				{
					date: <FormattedExpiryDate locale={ locale } purchase={ purchase } />,
				}
			);
		}

		// Only reached where the day-count copy has no translation yet. Delete
		// this and the prop it is passed to once it does; see `getExpiringSoonCopy`.
		const untranslatedFallbackText = createInterpolateElement(
			sprintf(
				// translators: timeUntilExpiry is a formatted expiration string like "in 30 days" and date is a formatted expiry date
				__( 'Expires %(timeUntilExpiry)s on <date />' ),
				{
					timeUntilExpiry: getRelativeDayString( new Date( purchase.expiry_date ), 'upcoming' ),
				}
			),
			{
				date: <FormattedExpiryDate locale={ locale } purchase={ purchase } />,
			}
		);

		return {
			kind: 'urgent',
			copy,
			hasExpired: false,
			untranslatedFallbackText,
			...( reason && ! purchase.is_auto_renew_enabled && { note: reason } ),
		};
	}
	if ( isExpiredOrRemoved( purchase ) && 'concierge-session' === purchase.product_slug ) {
		if ( shouldOmitDate( 'Session used' ) ) {
			return __( 'Session used' );
		}
		// translators: %s is a formatted expiry date
		return sprintf( __( 'Session used on %s' ), [
			formatDate( new Date( purchase.expiry_date ), locale, { dateStyle: 'long' } ),
		] );
	}

	if ( isExpiredOrRemoved( purchase ) ) {
		return {
			kind: 'urgent',
			copy: getExpiredCopy( new Date( purchase.expiry_date ) ),
			hasExpired: true,
		};
	}

	if ( isIncludedWithPlan( purchase ) ) {
		return __( 'Included with Plan' );
	}

	if ( isOneTimePurchase( purchase ) && purchase.product_slug !== 'domain_transfer' ) {
		return __( 'One-time purchase' );
	}

	if ( isAkismetFreeProduct( purchase ) && purchase.product_slug !== 'domain_transfer' ) {
		return __( 'Never Expires' );
	}

	return null;
}
