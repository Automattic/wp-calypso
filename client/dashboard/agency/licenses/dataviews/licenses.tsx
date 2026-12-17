import {
	JetpackLicenseFilter,
	JetpackLicenseSortDirection,
	JetpackLicenseSortField,
} from '@automattic/api-core';
import { formatCurrency, formatNumber } from '@automattic/number-formatters';
import { __experimentalText as Text } from '@wordpress/components';
import { createInterpolateElement } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import { Badge, Link, Stack } from '@wordpress/ui';
import { Text as DashboardText } from '../../../components/text';
import { TextBlur } from '../../../components/text-blur';
import { DEFAULT_PER_PAGE } from '../../../sites/site-list/dataviews/views';
import { formatDate, parseDateAsUTC } from '../../../utils/datetime';
import { crossoverLinkProps } from '../../crossover/utils/store';
import LicenseStatusBadge from '../components/license-status-badge';
import TransferredBadge from '../components/transferred-badge';
import {
	LICENSE_STATUS_FILTERS,
	getLicenseDisplayStatus,
	getLicenseRenewalDate,
	getLicenseStatus,
	getLicenseProductName,
	getLicenseStatusLabels,
	getLicenseTags,
	getRenewalBadgeLabels,
	getRenewalBadges,
	getSiteHostname,
	isBundleParent,
	isLicenseStatus,
	isPressableLicense,
	isPressableTitanLicense,
	isRecentlyTransferred,
	isWooCommerceSiteLicense,
} from '../utils/license-status';
import type { LicenseStatus, RenewalBadge } from '../utils/license-status';
import type { FetchJetpackLicensesPageOptions, JetpackLicense } from '@automattic/api-core';
import type { Field, View } from '@wordpress/dataviews';
import type { ComponentProps } from 'react';

export const DEFAULT_VIEW: View = {
	type: 'table',
	perPage: DEFAULT_PER_PAGE,
	page: 1,
	titleField: 'product',
	fields: [ 'status', 'site', 'issued_at', 'renewal', 'cost' ],
	sort: { field: 'issued_at', direction: 'desc' },
};

// Wide enough for the renewal date and one badge on a line; two badges move below it together.
const RENEWAL_COLUMN_MIN_WIDTH = 240;

// Applied on top of the saved view, which replaces the default view rather than merging with it.
export function withLicenseColumnStyles( view: View ): View {
	if ( view.type !== 'table' ) {
		return view;
	}
	return {
		...view,
		layout: {
			...view.layout,
			styles: {
				...view.layout?.styles,
				renewal: { ...view.layout?.styles?.renewal, minWidth: RENEWAL_COLUMN_MIN_WIDTH },
			},
		},
	};
}

// The endpoint only sorts by these date fields.
const SORTABLE_FIELDS = [
	JetpackLicenseSortField.IssuedAt,
	JetpackLicenseSortField.AttachedAt,
	JetpackLicenseSortField.RevokedAt,
];

export function toFetchOptions( view: View ): FetchJetpackLicensesPageOptions {
	// The endpoint takes one status, so the field is single-select. A view
	// persisted while it was multi-select still holds an array.
	const rawStatus = view.filters?.find( ( filter ) => filter.field === 'status' )?.value;
	const status = Array.isArray( rawStatus ) ? rawStatus[ 0 ] : rawStatus;
	const sortField = SORTABLE_FIELDS.find( ( field ) => field === view.sort?.field );

	return {
		filter: isLicenseStatus( status )
			? LICENSE_STATUS_FILTERS[ status ]
			: JetpackLicenseFilter.NotRevoked,
		search: view.search || undefined,
		sortField: sortField ?? SORTABLE_FIELDS[ 0 ],
		sortDirection:
			view.sort?.direction === 'asc'
				? JetpackLicenseSortDirection.Ascending
				: JetpackLicenseSortDirection.Descending,
		page: view.page,
		perPage: view.perPage,
	};
}

export function recordLicenseViewChanges(
	oldView: View,
	newView: View,
	recordTracksEvent: ( eventName: string, properties?: Record< string, unknown > ) => void
) {
	const before = toFetchOptions( oldView );
	const after = toFetchOptions( newView );
	const isSortChanged =
		before.sortField !== after.sortField || before.sortDirection !== after.sortDirection;

	// Once per search rather than per keystroke, and without the search term.
	if ( ! before.search && after.search ) {
		recordTracksEvent( 'calypso_a4a_license_list_search' );
	}

	if ( isSortChanged ) {
		recordTracksEvent( 'calypso_a4a_license_list_sort_button_click', {
			sort_field: after.sortField,
			current_sort_field: before.sortField,
			current_sort_direction: before.sortDirection,
		} );
	}

	if ( before.filter !== after.filter ) {
		recordTracksEvent( 'calypso_a4a_license_list_state_filter_click', { status: after.filter } );
	}

	// A new search, filter, sort or page size also resets the page; only count real page clicks.
	if (
		before.page !== after.page &&
		before.perPage === after.perPage &&
		before.search === after.search &&
		before.filter === after.filter &&
		! isSortChanged
	) {
		recordTracksEvent( 'calypso_a4a_license_list_pagination_page_click', { page: after.page } );
	}
}

export const getLicenseId = ( license: JetpackLicense ) => String( license.license_id );

// Roughly the width of a store hostname, so the column doesn't jump when it resolves.
const SITE_PLACEHOLDER_LENGTH = 16;

export function SiteCell( {
	license,
	isAgencyOwner,
	isProvisioning,
	isResolvingSite,
	onManageSite,
}: {
	license: JetpackLicense;
	isAgencyOwner: boolean;
	isProvisioning: boolean;
	isResolvingSite: boolean;
	onManageSite: ( license: JetpackLicense ) => void;
} ) {
	if ( isPressableTitanLicense( license ) ) {
		const titanDomain = license.meta?.pressable_titan_domain;
		return <Text variant={ titanDomain ? undefined : 'muted' }>{ titanDomain || '—' }</Text>;
	}
	if ( isPressableLicense( license ) && ! license.revoked_at ) {
		return isAgencyOwner ? (
			<Link openInNewTab { ...crossoverLinkProps( 'pressable', () => onManageSite( license ) ) }>
				{ __( 'Manage in Pressable' ) }
			</Link>
		) : (
			<Text variant="muted">{ __( 'Managed by agency owner' ) }</Text>
		);
	}
	if ( isBundleParent( license ) ) {
		return <Text variant="muted">—</Text>;
	}
	return (
		<TextBlur isBlurred={ isResolvingSite } length={ SITE_PLACEHOLDER_LENGTH }>
			{ license.siteurl ? (
				<Link openInNewTab href={ license.siteurl }>
					{ getSiteHostname( license.siteurl ) }
				</Link>
			) : (
				<Text variant="muted">
					{ isProvisioning ? __( 'Being created…' ) : __( 'Not assigned' ) }
				</Text>
			) }
		</TextBlur>
	);
}

function CostCell( { license }: { license: JetpackLicense } ) {
	const subscription = license.subscription;
	const amount = Number( subscription?.purchase_price );
	if ( ! subscription || ! amount ) {
		return <Text variant="muted">—</Text>;
	}

	const formatted = formatCurrency( amount, subscription.purchase_currency );
	return (
		<Text>
			{ subscription.billing_interval_unit === 'year'
				? /* translators: %s is a price, e.g. $47.95 */
					sprintf( __( '%s/year' ), formatted )
				: /* translators: %s is a price, e.g. $47.95 */
					sprintf( __( '%s/month' ), formatted ) }
		</Text>
	);
}

const RENEWAL_BADGE_INTENT: Record< RenewalBadge, ComponentProps< typeof Badge >[ 'intent' ] > = {
	expired: 'high',
	'auto-renew-off': 'medium',
	refundable: 'informational',
};

export function RenewalCell( { license, locale }: { license: JetpackLicense; locale: string } ) {
	const expiry = getLicenseRenewalDate( license );
	if ( ! expiry ) {
		return <Text variant="muted">—</Text>;
	}

	const badges = getRenewalBadges( license );
	const labels = getRenewalBadgeLabels();
	return (
		<Stack direction="column">
			<Stack gap="sm" align="center" justify="flex-start" wrap="wrap">
				<DashboardText
					intent={ badges.includes( 'expired' ) ? 'error' : undefined }
					style={ { whiteSpace: 'nowrap' } }
				>
					{ formatDate( parseDateAsUTC( expiry ), locale, {
						dateStyle: 'medium',
						timeZone: 'UTC',
					} ) }
				</DashboardText>
				{ badges.length > 0 && (
					<Stack gap="sm" align="center" justify="flex-start">
						{ badges.map( ( badge ) => (
							<Badge key={ badge } intent={ RENEWAL_BADGE_INTENT[ badge ] }>
								{ labels[ badge ] }
							</Badge>
						) ) }
					</Stack>
				) }
			</Stack>
			<BillingTermLine license={ license } />
		</Stack>
	);
}

function BillingTermLine( { license }: { license: JetpackLicense } ) {
	const unit = license.subscription?.billing_interval_unit;
	if ( unit === 'year' ) {
		return <Text variant="muted">{ __( 'Yearly' ) }</Text>;
	}
	if ( unit === 'month' ) {
		return <Text variant="muted">{ __( 'Monthly' ) }</Text>;
	}
	return null;
}

function TitanTrialLine( { license, locale }: { license: JetpackLicense; locale: string } ) {
	const trialEnd = license.subscription?.trial_end;
	if ( ! trialEnd || license.revoked_at ) {
		return null;
	}

	const date = formatDate( parseDateAsUTC( trialEnd ), locale, {
		dateStyle: 'medium',
		timeZone: 'UTC',
	} );
	return (
		<Text variant="muted">
			{ license.subscription?.is_active_trial
				? /* translators: %s is the date the trial ends, e.g. Oct 22, 2026. */
					sprintf( __( '90-day trial ends %s' ), date )
				: /* translators: %s is the date the trial ended, e.g. Oct 22, 2026. */
					sprintf( __( '90-day trial expired %s' ), date ) }
		</Text>
	);
}

export function ProductCell( { license, locale }: { license: JetpackLicense; locale: string } ) {
	const transferredUntil = license.meta?.a4a_transferred_subscription_expiration;
	const clientEmail = license.referral?.client?.email;
	const isTitan = isPressableTitanLicense( license );
	const inboxes = license.quantity ?? 0;
	return (
		<Stack direction="column">
			<Stack gap="sm" align="center" justify="flex-start" wrap="wrap">
				<Text weight={ 500 }>{ getLicenseProductName( license ) }</Text>
				{ isBundleParent( license ) && (
					<Text variant="muted">×{ formatNumber( license.quantity ?? 0 ) }</Text>
				) }
				{ isTitan && inboxes > 0 && (
					<Text variant="muted">
						{ sprintf(
							/* translators: %s is the formatted number of email inboxes. */
							_n( '%s inbox', '%s inboxes', inboxes ),
							formatNumber( inboxes )
						) }
					</Text>
				) }
				{ getLicenseTags( license ).map( ( tag ) => (
					<Badge key={ tag }>{ tag }</Badge>
				) ) }
				{ transferredUntil && isRecentlyTransferred( license ) && (
					<TransferredBadge billedFrom={ transferredUntil } locale={ locale } />
				) }
			</Stack>
			{ isTitan && <TitanTrialLine license={ license } locale={ locale } /> }
			{ clientEmail && (
				<Text variant="muted" title={ clientEmail }>
					{ createInterpolateElement( __( '<email /> owns this' ), {
						email: <strong>{ clientEmail }</strong>,
					} ) }
				</Text>
			) }
		</Stack>
	);
}

export function getLicenseFields( {
	locale,
	isAgencyOwner,
	provisioningLicenseKeys,
	isLoadingWooCommerceSites,
	onManageSite,
}: {
	locale: string;
	isAgencyOwner: boolean;
	provisioningLicenseKeys: Set< string >;
	isLoadingWooCommerceSites: boolean;
	onManageSite: ( license: JetpackLicense ) => void;
} ): Field< JetpackLicense >[] {
	const statusLabels = getLicenseStatusLabels();
	const renderDate = ( value: string | null ) => (
		<Text>{ value ? formatDate( parseDateAsUTC( value ), locale ) : '—' }</Text>
	);

	return [
		{
			id: 'product',
			label: __( 'Product' ),
			type: 'text',
			filterBy: false,
			enableGlobalSearch: true,
			enableSorting: false,
			enableHiding: false,
			getValue: ( { item } ) => getLicenseProductName( item ),
			render: ( { item } ) => <ProductCell license={ item } locale={ locale } />,
		},
		{
			id: 'status',
			label: __( 'Status' ),
			type: 'text',
			enableSorting: false,
			enableHiding: false,
			elements: ( Object.keys( statusLabels ) as LicenseStatus[] ).map( ( value ) => ( {
				value,
				label: statusLabels[ value ],
			} ) ),
			filterBy: { operators: [ 'is' ] },
			getValue: ( { item } ) => getLicenseStatus( item ),
			render: ( { item } ) => {
				const status = getLicenseDisplayStatus( item );
				return status ? <LicenseStatusBadge status={ status } /> : <Text variant="muted">—</Text>;
			},
		},
		{
			id: 'site',
			label: __( 'Site' ),
			type: 'text',
			filterBy: false,
			enableSorting: false,
			getValue: ( { item } ) =>
				isPressableTitanLicense( item )
					? ( item.meta?.pressable_titan_domain ?? '' )
					: ( item.siteurl ?? '' ),
			render: ( { item } ) => (
				<SiteCell
					license={ item }
					isAgencyOwner={ isAgencyOwner }
					isProvisioning={ provisioningLicenseKeys.has( item.license_key ) }
					isResolvingSite={ isLoadingWooCommerceSites && isWooCommerceSiteLicense( item ) }
					onManageSite={ onManageSite }
				/>
			),
		},
		{
			id: 'issued_at',
			label: __( 'Issued' ),
			type: 'datetime',
			filterBy: false,
			enableSorting: true,
			getValue: ( { item } ) => item.issued_at,
			render: ( { item } ) => renderDate( item.issued_at ),
		},
		{
			id: 'attached_at',
			label: __( 'Assigned on' ),
			type: 'datetime',
			filterBy: false,
			enableSorting: true,
			getValue: ( { item } ) => item.attached_at ?? '',
			render: ( { item } ) => renderDate( item.attached_at ),
		},
		{
			id: 'revoked_at',
			label: __( 'Revoked on' ),
			type: 'datetime',
			filterBy: false,
			enableSorting: true,
			getValue: ( { item } ) => item.revoked_at ?? '',
			render: ( { item } ) => renderDate( item.revoked_at ),
		},
		{
			id: 'renewal',
			label: __( 'Renewal/expiry' ),
			type: 'text',
			filterBy: false,
			enableSorting: false,
			getValue: ( { item } ) => getLicenseRenewalDate( item ) ?? '',
			render: ( { item } ) => <RenewalCell license={ item } locale={ locale } />,
		},
		{
			id: 'cost',
			label: __( 'Cost' ),
			type: 'text',
			filterBy: false,
			enableSorting: false,
			getValue: ( { item } ) => String( item.subscription?.purchase_price ?? '' ),
			render: ( { item } ) => <CostCell license={ item } />,
		},
	];
}
