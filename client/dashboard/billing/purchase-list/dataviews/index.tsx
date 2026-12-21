import { JETPACK_CONTACT_SUPPORT } from '@automattic/urls';
import { Link } from '@tanstack/react-router';
import { Icon, Popover, Button } from '@wordpress/components';
import { createInterpolateElement } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { brush, cloud, code, envelope, globe, info, plugins, wordpress } from '@wordpress/icons';
import { Link as UILink, Stack } from '@wordpress/ui';
import { useState } from 'react';
import akismetIcon from 'calypso/assets/images/icons/akismet-icon.svg';
import jetpackIcon from 'calypso/assets/images/icons/jetpack-icon.svg';
import passportIcon from 'calypso/assets/images/icons/passport-icon.svg';
import { useAuth } from '../../../app/auth';
import { billingPaymentMethodsRoute } from '../../../app-dotcom/routes/me/billing/payment-methods/route';
import { billingPurchaseRoute } from '../../../app-dotcom/routes/me/billing/purchases/purchase/route';
import RouterLink from '../../../components/router-link';
import SiteIcon from '../../../components/site-icon';
import {
	mightStillAutoRenew,
	isRetryingFailedRenewal,
	isTransferredOwnership,
	isAkismetHoldingSitePurchase,
	isMarketplaceHoldingSitePurchase,
	isMarketplacePlugin,
	isStorageUpgrade,
	isTitanMail,
	isGSuiteOrGoogleWorkspaceProductSlug,
	getTitleForListDisplay,
	isGiftedPlanPurchase,
} from '../../../utils/purchase';
import {
	GiftPurchaseStatusBadge,
	GiftPurchaseTitle,
	ReceivedGiftBadge,
} from '../../components/gift-purchase';
import { PurchasePaymentMethod } from '../../payment-methods/components/purchase-payment-method';
import {
	PurchaseNextRenewal,
	getNextRenewalDate,
} from '../../purchase-status/components/purchase-expiry-status';
import { PurchaseProduct } from '../components/purchase-product';
import type { DomainSummary, StoredPaymentMethod, Purchase, Site } from '@automattic/api-core';
import type { ColumnStyle, SortDirection, View, Fields } from '@wordpress/dataviews';
import type { ReactNode, ComponentProps, ReactElement } from 'react';

import './style.scss';

export const WIDE_FIELDS = [ 'status', 'payment-method' ];
export const DESKTOP_FIELDS = WIDE_FIELDS;
export const MOBILE_FIELDS: string[] = [];

// Without fixed widths, the table sizes its columns from the longest cell on
// each page, so they move as you page through the list. The product column
// takes the rest.
export const COLUMN_STYLES: Record< string, ColumnStyle > = {
	status: { width: '22%' },
	'payment-method': { width: '15%' },
};

export const DEFAULT_VIEW: View = {
	type: 'table',
	perPage: 10,
	titleField: 'product',
	showTitle: true,
	mediaField: 'site',
	showMedia: true,
	descriptionField: 'description',
	showDescription: true,
	showLevels: false,
	fields: DESKTOP_FIELDS,
	sort: {
		field: 'status',
		direction: 'asc' as SortDirection,
	},
	layout: {
		density: 'balanced',
		styles: COLUMN_STYLES,
	},
};

export function BillingPurchaseInfoPopover( { children }: { children: ReactNode } ) {
	const [ isTooltipVisible, setIsTooltipVisible ] = useState( false );
	const handleClick = ( event: React.MouseEvent< HTMLButtonElement > ) => {
		event.preventDefault();
		event.stopPropagation();
		setIsTooltipVisible( ( val ) => ! val );
	};

	return (
		<span style={ { display: 'inline-flex', pointerEvents: 'auto' } }>
			<Button
				icon={ info }
				iconSize={ 16 }
				size="small"
				label={ __( 'More information' ) }
				onClick={ handleClick }
			/>
			{ isTooltipVisible && (
				<Popover className="billing-purchase-info-popover">{ children }</Popover>
			) }
		</span>
	);
}

function ProductIcon( { icon, label }: { icon: ReactElement; label: string } ) {
	const containerSize = 48;
	const iconSize = 20;
	return (
		<span
			aria-label={ label }
			className="dashboard-site-letter"
			style={ {
				display: 'inline-flex',
				alignItems: 'center',
				justifyContent: 'center',
				width: containerSize,
				height: containerSize,
				minWidth: containerSize,
				color: 'white',
				fill: 'white',
			} }
		>
			<Icon icon={ icon } size={ iconSize } />
		</span>
	);
}

function PurchaseItemSiteIcon( { site, purchase }: { site?: Site; purchase: Purchase } ) {
	const size = 48;

	if ( purchase.is_jetpack_plan_or_product ) {
		return (
			<img
				src={ jetpackIcon }
				alt={ __( 'Jetpack icon' ) }
				style={ { display: 'block', width: size, height: size, minWidth: size } }
			/>
		);
	}

	if (
		isMarketplaceHoldingSitePurchase( purchase ) &&
		purchase.product_slug.startsWith( 'passport' )
	) {
		return (
			<img
				src={ passportIcon }
				alt={ __( 'Passport icon' ) }
				style={ { width: size, height: size, minWidth: size } }
			/>
		);
	}

	if ( isAkismetHoldingSitePurchase( purchase ) ) {
		return (
			<img
				src={ akismetIcon }
				alt={ __( 'Akismet icon' ) }
				style={ { width: size, height: size, minWidth: size } }
			/>
		);
	}

	if ( isGSuiteOrGoogleWorkspaceProductSlug( purchase.product_slug ) || isTitanMail( purchase ) ) {
		return <ProductIcon icon={ envelope } label={ __( 'Email icon' ) } />;
	}

	if ( isMarketplacePlugin( purchase ) ) {
		return <ProductIcon icon={ plugins } label={ __( 'Plugin icon' ) } />;
	}

	if (
		purchase.product_type === 'theme' ||
		purchase.product_type === 'marketplace_theme' ||
		purchase.product_slug === 'premium_theme' ||
		purchase.product_slug === 'unlimited_themes'
	) {
		return <ProductIcon icon={ brush } label={ __( 'Theme icon' ) } />;
	}

	if ( purchase.product_slug === 'custom-design' ) {
		return <ProductIcon icon={ code } label={ __( 'CSS icon' ) } />;
	}

	if ( isStorageUpgrade( purchase ) ) {
		return <ProductIcon icon={ cloud } label={ __( 'Storage icon' ) } />;
	}

	if ( isGiftedPlanPurchase( purchase ) ) {
		return <ProductIcon icon={ wordpress } label={ __( 'WordPress.com icon' ) } />;
	}

	if ( ! site ) {
		return <ProductIcon icon={ globe } label={ __( 'Domain icon' ) } />;
	}

	return <SiteIcon site={ site } size={ size } />;
}

function BackupPaymentMethodNotice() {
	const noticeText = createInterpolateElement(
		__( 'If the renewal fails, a <link>backup payment method</link> may be used.' ),
		{
			link: <RouterLink to={ billingPaymentMethodsRoute.fullPath } />,
		}
	);
	return <BillingPurchaseInfoPopover>{ noticeText }</BillingPurchaseInfoPopover>;
}

function OwnerInfo( {
	purchase,
	isTransferredOwnership = false,
}: {
	purchase: Purchase;
	isTransferredOwnership?: boolean;
} ) {
	const { user } = useAuth();
	if ( String( user.ID ) === String( purchase.user_id ) ) {
		return null;
	}

	const tooltipContent = isTransferredOwnership ? (
		<span>
			{ createInterpolateElement(
				// translators: domain is a domain name
				__(
					'This license was activated on <domain/> by another user. If you haven’t given the license to them on purpose, <link>contact our support team</link> for more assistance.'
				),
				{
					domain: <strong>{ purchase.domain || purchase.site_slug || __( 'a site' ) }</strong>,
					link: <UILink openInNewTab href={ JETPACK_CONTACT_SUPPORT } rel="noopener noreferrer" />,
				}
			) }
		</span>
	) : (
		<span>
			{ __(
				'To manage this subscription, log in to the WordPress.com account that purchased it or contact the owner.'
			) }
		</span>
	);

	return <BillingPurchaseInfoPopover>{ tooltipContent }</BillingPurchaseInfoPopover>;
}

// Only the purchaser can change how a purchase is paid for, and the backup
// methods are the viewer's own, so show nothing for anyone else's purchase.
function PurchasePaymentMethodCell( {
	purchase,
	isSiteMissing,
	isBackupMethodAvailable,
}: {
	purchase: Purchase;
	isSiteMissing: boolean;
	isBackupMethodAvailable: boolean;
} ) {
	const { user } = useAuth();
	if ( String( user.ID ) !== String( purchase.user_id ) ) {
		return null;
	}

	return (
		<PurchasePaymentMethod
			purchase={ purchase }
			isSiteMissing={ isSiteMissing }
			compact
			notice={ isBackupMethodAvailable && <BackupPaymentMethodNotice /> }
		/>
	);
}

function PurchaseSettingLink( {
	purchase,
	disabled,
	...props
}: ComponentProps< typeof Link > & { purchase: Purchase; disabled: boolean } ) {
	return (
		<Link
			{ ...props }
			to={ billingPurchaseRoute.fullPath }
			params={ Object.assign( {}, props.params, { purchaseId: purchase.ID } ) }
			title={ __( 'Manage purchase' ) }
			disabled={ disabled }
			style={ {
				width: 'auto',
				minWidth: 'unset',
				textDecoration: 'none',
				pointerEvents: disabled ? 'none' : undefined,
				...props.style,
			} }
		/>
	);
}

export type DomainOnlySite = Pick< DomainSummary, 'blog_id' | 'blog_name' | 'site_slug' >;

export function getFields( {
	sites,
	domainOnlySites = [],
	paymentMethods,
	transferredPurchases,
	siteFilter,
	visibleFields,
	canFilterBySite = true,
}: {
	sites: Site[];
	domainOnlySites?: DomainOnlySite[];
	paymentMethods: Array< StoredPaymentMethod >;
	transferredPurchases: Array< Purchase >;
	siteFilter?: number;
	visibleFields?: string[];
	canFilterBySite?: boolean;
} ): Fields< Purchase > {
	const backupPaymentMethods = paymentMethods.filter(
		( paymentMethod ) => paymentMethod.is_backup === true
	);

	// No point in having a filter if there's only one site, or if the host has
	// already scoped this screen to one site.
	const filterableSites = [
		...sites.map( ( { ID, name, slug } ) => ( { ID, name, slug } ) ),
		...domainOnlySites.map( ( { blog_id, blog_name, site_slug } ) => ( {
			ID: blog_id,
			name: blog_name,
			slug: site_slug,
		} ) ),
	];
	// The sites list leaves out domain-only sites, so a purchase on one has no
	// site in it even though the user still has access.
	const isSiteMissing = ( purchase: Purchase, site?: Site ) =>
		! site && ! domainOnlySites.some( ( { blog_id } ) => blog_id === purchase.blog_id );
	const shouldAllowSiteFilter = canFilterBySite && filterableSites.length > 1;
	return [
		{
			id: 'site',
			label: __( 'Site' ),
			type: 'text',
			enableGlobalSearch: true,
			enableSorting: true,
			enableHiding: false,
			...( shouldAllowSiteFilter
				? {
						elements: filterableSites.map( ( site ) => {
							return { value: String( site.ID ), label: `${ site.name } (${ site.slug })` };
						} ),
						filterBy: { operators: [ 'isAny' ], ...( siteFilter && { isPrimary: true } ) },
					}
				: { filterBy: false } ),
			getValue: ( { item }: { item: Purchase } ) => {
				// getValue must return a string because the DataViews search feature calls `trim()` on it.
				return String( item.blog_id );
			},
			// Render the site icon
			render: ( { item }: { item: Purchase } ) => {
				const site = sites.find( ( site ) => site.ID === item.blog_id );
				const isTransferred = isTransferredOwnership( item.ID, transferredPurchases );
				return (
					<PurchaseSettingLink purchase={ item } disabled={ isTransferred } style={ { zIndex: 1 } }>
						<PurchaseItemSiteIcon purchase={ item } site={ site } />
					</PurchaseSettingLink>
				);
			},
		},
		{
			id: 'product',
			label: __( 'Product' ),
			type: 'text',
			enableGlobalSearch: true,
			enableSorting: true,
			enableHiding: false,
			filterBy: false,
			getValue: ( { item }: { item: Purchase } ) => {
				const site = sites.find( ( site ) => site.ID === item.blog_id );
				// Render a bunch of things to make this easily searchable.
				return (
					getTitleForListDisplay( item ) +
					' ' +
					item.blogname +
					' ' +
					( item.site_slug || item.domain ) +
					' ' +
					( site?.URL ?? '' )
				);
			},
			render: ( { item }: { item: Purchase } ) => {
				const isTransferred = isTransferredOwnership( item.ID, transferredPurchases );
				return (
					<Stack gap="xs" align="center" justify="flex-start">
						<PurchaseSettingLink purchase={ item } disabled={ isTransferred }>
							{ isGiftedPlanPurchase( item ) ? (
								<GiftPurchaseTitle purchase={ item } />
							) : (
								getTitleForListDisplay( item, false )
							) }
						</PurchaseSettingLink>
						<ReceivedGiftBadge purchase={ item } />
						<OwnerInfo purchase={ item } isTransferredOwnership={ isTransferred } />
					</Stack>
				);
			},
		},
		{
			id: 'description',
			label: __( 'Description' ),
			type: 'text',
			enableGlobalSearch: true,
			enableSorting: true,
			enableHiding: false,
			filterBy: false,
			getValue: ( { item }: { item: Purchase } ) => {
				// Render a bunch of things to make this easily searchable.
				const site = sites.find( ( site ) => site.ID === item.blog_id );
				return item.blogname + ' ' + ( item.site_slug || item.domain ) + ' ' + ( site?.URL ?? '' );
			},
			render: ( { item }: { item: Purchase } ) => {
				const site = sites.find( ( site ) => site.ID === item.blog_id );
				return (
					<>
						<PurchaseProduct purchase={ item } site={ site } />
						{ ! visibleFields?.includes( 'status' ) && (
							<div className="billing-purchase__inline-status">
								{ isGiftedPlanPurchase( item ) ? (
									<GiftPurchaseStatusBadge purchase={ item } />
								) : (
									<PurchaseNextRenewal
										purchase={ item }
										isSiteMissing={ isSiteMissing( item, site ) }
									/>
								) }
							</div>
						) }
					</>
				);
			},
		},
		{
			id: 'type',
			label: __( 'Type' ),
			enableHiding: false,
			enableSorting: true,
			type: 'text',
			elements: [
				{ value: 'domain', label: __( 'Domains' ) },
				{ value: 'plan', label: __( 'Plans' ) },
				{ value: 'other', label: __( 'Other' ) },
			],
			filterBy: { operators: [ 'is' ] },
			getValue: ( { item } ) => {
				if ( item.is_domain || item.is_domain_registration ) {
					return 'domain';
				}
				if ( item.product_type === 'bundle' ) {
					return 'plan';
				}
				return 'other';
			},
		},
		{
			id: 'expiring-soon',
			enableHiding: false,
			enableSorting: true,
			label: __( 'Expiring soon' ),
			type: 'text',
			elements: [
				{
					value: '7',
					// translators: %(days)d is a number of days
					label: sprintf( __( 'Expires in %(days)d days' ), { days: 7 } ),
				},
				{
					value: '14',
					// translators: %(days)d is a number of days
					label: sprintf( __( 'Expires in %(days)d days' ), { days: 14 } ),
				},
				{
					value: '30',
					// translators: %(days)d is a number of days
					label: sprintf( __( 'Expires in %(days)d days' ), { days: 30 } ),
				},
				{
					value: '60',
					// translators: %(days)d is a number of days
					label: sprintf( __( 'Expires in %(days)d days' ), { days: 60 } ),
				},
				{
					value: '365',
					// translators: %(days)d is a number of days
					label: sprintf( __( 'Expires in %(days)d days' ), { days: 365 } ),
				},
			],
			filterBy: { operators: [ 'is' ] },
			getValue: ( { item } ) => {
				const now = Date.now();
				const expiryDate = Date.parse( item.expiry_date );
				if ( ! item.is_renewable || ! expiryDate || expiryDate < now ) {
					return 'not-expiring-soon';
				}
				const msPerDay = 86_400_000;
				const msTilExpiry = expiryDate - now;
				if ( msTilExpiry <= 7 * msPerDay ) {
					return '7';
				}
				if ( msTilExpiry <= 14 * msPerDay ) {
					return '14';
				}
				if ( msTilExpiry <= 30 * msPerDay ) {
					return '30';
				}
				if ( msTilExpiry <= 60 * msPerDay ) {
					return '60';
				}
				if ( msTilExpiry <= 365 * msPerDay ) {
					return '365';
				}
				return 'not-expiring-soon';
			},
		},
		{
			id: 'renewalPayment',
			enableHiding: false,
			enableSorting: false,
			label: __( 'Renewal payment' ),
			type: 'text',
			elements: [ { value: 'failed', label: __( 'Failed' ) } ],
			filterBy: { operators: [ 'is' ] },
			getValue: ( { item } ) => ( isRetryingFailedRenewal( item ) ? 'failed' : 'not-failed' ),
		},
		{
			id: 'status',
			label: __( 'Next renewal' ),
			type: 'date',
			enableSorting: true,
			enableHiding: false,
			filterBy: false,
			getValue: ( { item }: { item: Purchase } ) => getNextRenewalDate( item ),
			sort: sortDatesWithUndatedLast,
			render: ( { item }: { item: Purchase } ) => {
				const site = sites.find( ( site ) => site.ID === item.blog_id );
				return isGiftedPlanPurchase( item ) ? (
					<GiftPurchaseStatusBadge purchase={ item } />
				) : (
					<PurchaseNextRenewal purchase={ item } isSiteMissing={ isSiteMissing( item, site ) } />
				);
			},
		},
		{
			id: 'payment-method',
			label: __( 'Payment method' ),
			type: 'text',
			enableGlobalSearch: true,
			enableSorting: true,
			enableHiding: false,
			filterBy: false,
			getValue: ( { item }: { item: Purchase } ) => {
				// Allows sorting by card number or payment partner (eg: `type === 'paypal'`).
				return ! mightStillAutoRenew( item )
					? // Do not return the card number when the payment method isn't in
						// use, since it won't be displayed; sorting it alongside active
						// purchases that have the same card would look wrong.
						'expired'
					: ( item.payment_details ?? item.payment_card_type ?? 'no-payment-method' );
			},
			render: ( { item }: { item: Purchase } ) => {
				let isBackupMethodAvailable = false;
				if ( backupPaymentMethods ) {
					const backupPaymentMethodsWithoutCurrentPurchase = backupPaymentMethods.filter(
						// A payment method is only a back up if it isn't already assigned to the current purchase
						( paymentMethod ) => item.stored_details_id !== paymentMethod.stored_details_id
					);
					isBackupMethodAvailable = backupPaymentMethodsWithoutCurrentPurchase.length >= 1;
				}
				const site = sites.find( ( site ) => site.ID === item.blog_id );
				return (
					<PurchasePaymentMethodCell
						purchase={ item }
						isSiteMissing={ isSiteMissing( item, site ) }
						isBackupMethodAvailable={ isBackupMethodAvailable }
					/>
				);
			},
		},
	];
}

// DataViews passes the field's values here, not the items, despite its types.
// Its own date sort would compare `NaN` for a purchase with no date, which
// scatters those through the list; keep them at the end in either direction.
function sortDatesWithUndatedLast( a: unknown, b: unknown, direction: SortDirection ) {
	const timeA = a ? new Date( a as string ).getTime() : NaN;
	const timeB = b ? new Date( b as string ).getTime() : NaN;
	if ( isNaN( timeA ) || isNaN( timeB ) ) {
		return Number( isNaN( timeA ) ) - Number( isNaN( timeB ) );
	}
	return direction === 'asc' ? timeA - timeB : timeB - timeA;
}

export const getItemId = ( purchase: Purchase ) => {
	return purchase.ID.toString();
};
