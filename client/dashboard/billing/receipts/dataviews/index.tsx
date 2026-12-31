import { sendReceiptEmailMutation } from '@automattic/api-queries';
import { formatNumber } from '@automattic/number-formatters';
import { useMutation } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { filterSortAndPaginate } from '@wordpress/dataviews';
import { __, sprintf } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { useMemo, type JSX } from 'react';
import { withSnackbar } from '../../../app/snackbars/with-snackbar';
import { billingHistoryReceiptRoute } from '../../../app-dotcom/routes/me/billing/history/receipt/route';
import { Text } from '../../../components/text';
import { isAkismetPro500Plan } from '../../../utils/akismet';
import { formatGiftSentTo, GiftStatusBadge } from '../../components/gift-purchase';
import { getTaxName } from '../../tax-details/utils';
import {
	formatReceiptAmount,
	formatReceiptTaxAmount,
	getTransactionTermLabel,
	groupDomainProducts,
	renderTransactionQuantitySummary,
	shouldShowGiftStatus,
	summarizeReceiptItems,
	transactionIncludesTax,
} from '../utils';
import type { CountryListItem, Receipt, Site } from '@automattic/api-core';
import type { Fields, Operator, SortDirection, View } from '@wordpress/dataviews';

import './style.scss';

export const WIDE_FIELDS = [ 'date', 'service', 'type', 'amount' ];
export const DESKTOP_FIELDS = [ 'date', 'service' ];
export const MOBILE_FIELDS: string[] = [ 'service' ];

export const DEFAULT_VIEW: View = {
	type: 'table',
	perPage: 10,
	fields: WIDE_FIELDS,
	sort: {
		field: 'date',
		direction: 'desc' as SortDirection,
	},
	layout: {
		density: 'balanced',
		styles: {
			date: {
				width: '14%',
			},
			service: {
				width: '43%',
			},
			type: {
				width: '20%',
			},
			amount: {
				width: '23%',
			},
		},
	},
};

export function useActions() {
	const navigate = useNavigate();
	const { mutate: sendEmail } = useMutation(
		withSnackbar( sendReceiptEmailMutation(), {
			success: __( 'Your receipt was sent by email successfully.' ),
			error: __(
				'There was a problem sending your receipt. Please try again later or contact support.'
			),
		} )
	);

	return useMemo(
		() => [
			{
				id: 'view-receipt',
				isPrimary: true,
				label: __( 'View receipt' ),
				isEligible: ( item: Receipt ) => Boolean( item.id ),
				callback: ( items: Receipt[] ) => {
					const item = items[ 0 ];
					navigate( {
						to: billingHistoryReceiptRoute.fullPath,
						params: { receiptId: item.id },
					} );
				},
			},
			{
				id: 'email-receipt',
				label: __( 'Email receipt' ),
				isEligible: ( item: Receipt ) => Boolean( item.id ),
				callback: ( items: Receipt[] ) => {
					const item = items[ 0 ];
					sendEmail( String( item.id ) );
				},
			},
		],
		[ navigate, sendEmail ]
	);
}

type ReceiptComparator = ( firstReceipt: Receipt, secondReceipt: Receipt ) => number;

const RECEIPT_COMPARATORS: Record< string, ReceiptComparator > = {
	date: ( firstReceipt, secondReceipt ) =>
		new Date( firstReceipt.date ).getTime() - new Date( secondReceipt.date ).getTime(),
	service: ( firstReceipt, secondReceipt ) =>
		summarizeReceiptItems( firstReceipt ).label.localeCompare(
			summarizeReceiptItems( secondReceipt ).label
		),
	amount: ( firstReceipt, secondReceipt ) =>
		firstReceipt.amount_integer - secondReceipt.amount_integer,
};

/**
 * Wraps `filterSortAndPaginate()` to sort by the full receipt where a field's
 * `getValue()` is shaped for filtering rather than sorting. DataViews passes
 * `getValue()` results, not items, to a field's custom `sort()`.
 */
export function filterSortAndPaginateReceipts(
	receipts: Receipt[],
	view: View,
	fields: Fields< Receipt >
) {
	const compare = view.sort ? RECEIPT_COMPARATORS[ view.sort.field ] : undefined;
	if ( ! view.sort || ! compare ) {
		return filterSortAndPaginate( receipts, view, fields );
	}
	const factor = view.sort.direction === 'asc' ? 1 : -1;
	const sortedReceipts = [ ...receipts ].sort( ( a, b ) => factor * compare( a, b ) );
	return filterSortAndPaginate( sortedReceipts, { ...view, sort: undefined }, fields );
}

export function getFields(
	receipts: Receipt[],
	countryList: CountryListItem[] = [],
	visibleFields: string[] = WIDE_FIELDS,
	locale: string,
	sites: Site[] = [],
	siteFilter?: number,
	canFilterBySite: boolean = true
): Fields< Receipt > {
	// No point in having a filter if there's only one site, or if the host has
	// already scoped this screen to one site.
	const shouldAllowSiteFilter = canFilterBySite && sites.length > 1;

	return [
		{
			id: 'site',
			label: __( 'Site' ),
			type: 'text',
			enableGlobalSearch: true,
			enableSorting: false,
			enableHiding: false,
			...( shouldAllowSiteFilter
				? {
						elements: sites.map( ( site ) => {
							return { value: String( site.ID ), label: `${ site.name } (${ site.slug })` };
						} ),
						filterBy: {
							operators: [ 'isAny' as Operator ],
							...( siteFilter && { isPrimary: true } ),
						},
					}
				: { filterBy: false } ),
			getValue: ( { item }: { item: Receipt } ) => {
				return getReceiptSiteIds( item );
			},
		},
		{
			id: 'date',
			label: __( 'Date' ),
			type: 'text' as const,
			enableHiding: false,
			enableGlobalSearch: true,
			enableSorting: true,
			filterBy: {
				operators: [ 'is' as Operator ],
			},
			elements: getDatesForFiltering( receipts, locale ),
			getValue: ( { item }: { item: Receipt } ) => {
				return getDateForFiltering( item, locale );
			},
			render: ( { item }: { item: Receipt } ) => {
				return <time>{ formatReceiptDate( item, locale ) }</time>;
			},
		},
		{
			id: 'service',
			label: __( 'App' ),
			type: 'text' as const,
			enableHiding: false,
			enableGlobalSearch: true,
			enableSorting: true,
			filterBy: {
				operators: [ 'is' as Operator ],
			},
			elements: getServicesForFiltering( receipts ),
			getValue: ( { item }: { item: Receipt } ) => {
				return getServiceForFiltering( item );
			},
			render: ( { item }: { item: Receipt } ) => {
				return (
					<Stack direction="column" gap="xs" className="billing-history-service">
						<Link
							to={ billingHistoryReceiptRoute.fullPath }
							params={ { receiptId: item.id } }
							title={ __( 'View receipt' ) }
							className="receipts-link-to-receipt"
						>
							{ renderServiceNameDescription( item ) }
						</Link>
						{ renderInlineHiddenFields( item, visibleFields, locale ) }
					</Stack>
				);
			},
		},
		{
			id: 'type',
			label: __( 'Type' ),
			type: 'text' as const,
			enableHiding: false,
			enableGlobalSearch: true,
			enableSorting: true,
			filterBy: {
				operators: [ 'is' as Operator ],
			},
			elements: getReceiptItemTypesForFiltering( receipts ),
			getValue: ( { item }: { item: Receipt } ) => {
				return getReceiptItemTypeForDisplay( item );
			},
			render: ( { item }: { item: Receipt } ) => {
				return (
					<Text tone="muted" render={ <div /> }>
						{ getReceiptItemTypeForDisplay( item ) }
					</Text>
				);
			},
		},
		{
			id: 'amount',
			label: __( 'Amount' ),
			type: 'text' as const,
			enableHiding: false,
			enableGlobalSearch: true,
			enableSorting: true,
			filterBy: false,
			getValue: ( { item }: { item: Receipt } ) => {
				// Since we aren't using this value for sorting, filtering, or
				// display, we can optimize it specifically for search.
				const search_data = [ item.currency, formatReceiptAmount( item ) ];
				if ( transactionIncludesTax( item ) ) {
					search_data.push( formatReceiptTaxAmount( item ) );
				}
				return search_data;
			},
			render: ( { item }: { item: Receipt } ) =>
				renderReceiptAmount(
					item,
					item.tax_breakdown?.length
						? item.tax_breakdown.map( ( e ) => e.label ).join( ' + ' )
						: getTaxName( countryList, item.tax_country_code )
				),
		},
		{
			id: 'extra_receipt_data_for_search',
			// This empty space is a hack to prevent this hidden field from
			// having its ID listed in the "Hidden" section, when you click the
			// gear icon next to the view and scroll down to the bottom.
			// Ideally there would be a cleaner way to add content to search
			// without using a fake field like this at all.
			label: ' ',
			enableHiding: false,
			enableSorting: false,
			filterBy: false,
			enableGlobalSearch: true,
			// This function returns data from the other fields that could not
			// be returned there because it would interfere with their
			// getValue() implementations being used for sorting, filtering,
			// etc.
			getValue: ( { item }: { item: Receipt } ) => {
				const search_data = [];
				// Date field: Add the full date in a couple of formats, so
				// it's possible to search for e.g. "October 23" or "Oct 23".
				search_data.push(
					new Date( item.date ).toLocaleDateString( locale, {
						year: 'numeric',
						month: 'long',
						day: 'numeric',
					} )
				);
				search_data.push(
					new Date( item.date ).toLocaleDateString( locale, {
						year: 'numeric',
						month: 'short',
						day: 'numeric',
					} )
				);
				// App field: Include the overall field label and the label on
				// each receipt item (so that it's possible to search for items
				// within a multi-item receipt), as well as other data that is
				// shown with this field.
				const { groupedItems: receiptItems, label: receiptLabel } = summarizeReceiptItems( item );
				search_data.push( receiptLabel );
				search_data.push( ...receiptItems.map( ( receiptItem ) => receiptItem.variation ) );
				receiptItems.forEach( ( { gift } ) => {
					if ( gift ) {
						search_data.push( gift.recipient_name, gift.recipient_email );
					}
				} );
				const receiptItem = receiptItems[ 0 ];
				if ( receiptItem.domain ) {
					search_data.push( receiptItem.domain );
				}
				const termLabel = getTransactionTermLabel( receiptItem );
				if ( termLabel ) {
					search_data.push( termLabel );
				}
				if ( receiptItem.licensed_quantity ) {
					const quantitySummary = renderTransactionQuantitySummary( receiptItem );
					if ( quantitySummary ) {
						search_data.push( quantitySummary );
					}
				}
				return search_data;
			},
		},
	];
}

function getDatesForFiltering(
	receipts: Receipt[],
	locale: string
): Array< { value: string; label: string } > {
	const datesForFiltering = new Map< string, Date >();

	receipts.forEach( ( receipt ) => {
		const key = getDateForFiltering( receipt, locale );
		const date = new Date( receipt.date );
		datesForFiltering.set( key, date );
	} );

	return Array.from( datesForFiltering.entries() )
		.sort( ( [ , dateA ], [ , dateB ] ) => dateB.getTime() - dateA.getTime() )
		.map( ( [ formattedDate ] ) => ( {
			value: formattedDate,
			label: formattedDate,
		} ) );
}

function getDateForFiltering( receipt: Receipt, locale: string ): string {
	// Filter by year and month only.
	return new Date( receipt.date ).toLocaleDateString( locale, {
		year: 'numeric',
		month: 'long',
	} );
}

function formatReceiptDate( receipt: Receipt, locale: string ): string {
	return new Date( receipt.date ).toLocaleDateString( locale, {
		year: 'numeric',
		month: 'short',
		day: 'numeric',
	} );
}

function getReceiptSiteIds( receipt: Receipt ): string[] {
	return [ ...new Set( receipt.items.map( ( item ) => String( item.site_id ) ) ) ];
}

function getServicesForFiltering( receipts: Receipt[] ): Array< { value: string; label: string } > {
	return [ ...new Set( receipts.map( getServiceForFiltering ) ) ].sort().map( ( service ) => ( {
		value: service,
		label: service,
	} ) );
}

function getServiceForFiltering( receipt: Receipt ): string {
	return String( receipt.service || '' );
}

function renderServiceNameDescription( receipt: Receipt ) {
	const { groupedItems: receiptItems, label } = summarizeReceiptItems( receipt );

	if ( receiptItems.length !== 1 ) {
		return (
			<Text variant="heading-md" render={ <div /> }>
				{ label }
			</Text>
		);
	}

	const receiptItem = receiptItems[ 0 ];
	const termLabel = getTransactionTermLabel( receiptItem );
	const isAkismet =
		receiptItem.licensed_quantity && isAkismetPro500Plan( receiptItem.wpcom_product_slug );
	const displayLabel = isAkismet
		? sprintf(
				/* translators: 1: product name like "Akismet Pro", 2: formatted number of requests per month */
				__( '%1$s (%2$s requests/month)' ),
				label.replace( /\s*\(.*$/, '' ).trim(),
				formatNumber( 500 * parseInt( String( receiptItem.licensed_quantity ) ) )
			)
		: label;

	return (
		<Stack direction="column" gap="xs">
			<Stack gap="sm" align="center" wrap="wrap">
				<Text variant="heading-md" render={ <div /> }>
					{ displayLabel }
				</Text>
				{ receiptItem.gift && shouldShowGiftStatus( receiptItem ) && (
					<GiftStatusBadge isClaimed={ receiptItem.gift.is_claimed } />
				) }
			</Stack>
			{ receiptItem.gift?.recipient_email && (
				<Text variant="body-sm" tone="muted" render={ <div /> }>
					{ formatGiftSentTo( receiptItem.gift.recipient_email ) }
				</Text>
			) }
			{ receiptItem.domain && (
				<Text variant="body-sm" tone="muted" render={ <div /> }>
					{ receiptItem.domain }
				</Text>
			) }
			{ termLabel && (
				<Text variant="body-sm" tone="muted" render={ <div /> }>
					{ termLabel }
				</Text>
			) }
			{ !! receiptItem.licensed_quantity && (
				<Text variant="body-sm" tone="muted" render={ <div /> }>
					{ renderTransactionQuantitySummary( receiptItem ) }
				</Text>
			) }
		</Stack>
	);
}

function renderInlineHiddenField( key: string, label: string, value: string ) {
	return (
		<Text
			key={ key }
			variant="body-sm"
			tone="muted"
			render={ <div /> }
			className="billing-history-receipt-meta"
		>
			<span className="billing-history-receipt-meta-label">{ label }</span>
			<span className="billing-history-receipt-meta-value">{ value }</span>
		</Text>
	);
}

function renderInlineHiddenFields( receipt: Receipt, visibleFields: string[], locale: string ) {
	const lines: JSX.Element[] = [];

	if ( ! visibleFields.includes( 'date' ) ) {
		lines.push(
			renderInlineHiddenField( 'date', __( 'Date' ), formatReceiptDate( receipt, locale ) )
		);
	}
	if ( ! visibleFields.includes( 'type' ) ) {
		lines.push(
			renderInlineHiddenField( 'type', __( 'Type' ), getReceiptItemTypeForDisplay( receipt ) )
		);
	}
	if ( ! visibleFields.includes( 'amount' ) ) {
		lines.push(
			renderInlineHiddenField( 'amount', __( 'Amount' ), formatReceiptAmount( receipt ) )
		);
	}
	return lines;
}

function getReceiptItemTypesForFiltering(
	receipts: Receipt[]
): Array< { value: string; label: string } > {
	return [ ...new Set( receipts.map( getReceiptItemTypeForDisplay ) ) ]
		.sort()
		.map( ( itemType ) => ( {
			value: itemType,
			label: itemType,
		} ) );
}

/**
 * Returns the receipt item type of a receipt for display purposes (including sorting, filtering, searching, etc).
 */
function getReceiptItemTypeForDisplay( receipt: Receipt ): string {
	const [ receiptItem ] = groupDomainProducts( receipt.items );
	return String( receiptItem.type_localized || receiptItem.type || '' );
}

function renderReceiptAmount( receipt: Receipt, taxName?: string ) {
	if ( ! transactionIncludesTax( receipt ) ) {
		return (
			<Stack direction="column" gap="xs">
				<Text tone="muted" render={ <div /> }>
					{ formatReceiptAmount( receipt ) }
				</Text>
			</Stack>
		);
	}

	const taxAmount = formatReceiptTaxAmount( receipt );
	const includesTaxString = taxName
		? sprintf(
				/* translators: taxAmount is a localized price like $12.34, taxName is a tax name like VAT or GST */
				__( '(includes %(taxAmount)s %(taxName)s)' ),
				{ taxAmount, taxName }
			)
		: sprintf(
				/* translators: %s is a localized price, like $12.34 */
				__( '(includes %s tax)' ),
				taxAmount
			);

	return (
		<Stack direction="column" gap="xs">
			<Text tone="muted" render={ <div /> }>
				{ formatReceiptAmount( receipt ) }
			</Text>
			<Text tone="muted" render={ <div /> }>
				{ includesTaxString }
			</Text>
		</Stack>
	);
}
