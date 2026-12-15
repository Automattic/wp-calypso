import {
	domainsQuery,
	sitesQuery,
	userPaymentMethodsQuery,
	userPurchasesQuery,
	userTransferredPurchasesQuery,
} from '@automattic/api-queries';
import { formatNumber } from '@automattic/number-formatters';
import { useQuery } from '@tanstack/react-query';
import { useResizeObserver } from '@wordpress/compose';
import { filterSortAndPaginate } from '@wordpress/dataviews';
import { createInterpolateElement } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import { useEffect, useMemo, useState } from 'react';
import { useAnalytics } from '../../../../../app/analytics';
import Breadcrumbs from '../../../../../app/breadcrumbs';
import { useAppContext } from '../../../../../app/context';
import { useConsumeSearchParams } from '../../../../../app/hooks/use-consume-search-params';
import { usePersistentView } from '../../../../../app/hooks/use-persistent-view';
import { PerformanceTrackerStop } from '../../../../../app/performance-tracking';
import { useIsSplitCancelRemoveEnabled } from '../../../../../billing/hooks/use-is-split-cancel-remove-enabled';
import { PurchaseRemovedNotice } from '../../../../../billing/purchase-list/components/purchase-removed-notice';
import {
	WIDE_FIELDS,
	DESKTOP_FIELDS,
	COLUMN_STYLES,
	MOBILE_FIELDS,
	DEFAULT_VIEW,
	getFields,
	getItemId,
	type DomainOnlySite,
} from '../../../../../billing/purchase-list/dataviews';
import { useOtherUsersSitePurchases } from '../../../../../billing/purchase-list/hooks/use-other-users-site-purchases';
import { DataViews } from '../../../../../components/dataviews';
import { DataViewsCard } from '../../../../../components/dataviews-card';
import Notice from '../../../../../components/notice';
import { PageHeader } from '../../../../../components/page-header';
import PageLayout from '../../../../../components/page-layout';
import RouterLinkButton from '../../../../../components/router-link-button';
import { adjustDataViewFieldsForWidth } from '../../../../../utils/dataviews-width';
import { billingHistoryRoute } from '../history/route';
import { billingMonetizeSubscriptionsRoute } from '../monetize-subscriptions/route';
import { billingPurchasesRoute } from './route';

export default function BillingPurchasesScreen() {
	const { supports } = useAppContext();
	// Hosts without a `me` section embed these screens already scoped to a site,
	// so the site filter is theirs to set rather than the visitor's.
	const supportsMe = Boolean( supports.me );
	const supportsMonetizeSubscriptions = Boolean(
		supports.me && supports.me.billing && supports.me.billing.monetizeSubscriptions
	);
	const isSplitCancelRemoveEnabled = useIsSplitCancelRemoveEnabled();
	const currentSearchParams = billingPurchasesRoute.useSearch();

	const { data: purchases = [], isLoading: isLoadingPurchases } = useQuery( userPurchasesQuery() );
	const [ isRemovedNoticeHidden, setIsRemovedNoticeHidden ] = useState( false );
	const removedNotice = useConsumeSearchParams( [ 'removed', 'removedDomain', 'removedId' ], {
		when: ( params ) => Boolean( params.removed ),
		// The removal may have rolled back already, before the page was ready to consume.
		onConsume: ( { removedId } ) =>
			setIsRemovedNoticeHidden( purchases.some( ( p ) => p.ID === Number( removedId ) ) ),
	} );
	const removedPurchaseId = removedNotice.removedId ? Number( removedNotice.removedId ) : null;
	const { data: transferredPurchases = [], isLoading: isLoadingTransferredPurchases } = useQuery(
		userTransferredPurchasesQuery()
	);
	const { data: sites = [], isLoading: isLoadingSites } = useQuery( sitesQuery() );
	// `sitesQuery()` leaves out domain-only sites, so find them from the domains list.
	const { data: domains, isLoading: isLoadingDomains } = useQuery( domainsQuery() );
	const domainOnlySites = useMemo( () => {
		const sitesById = new Map< number, DomainOnlySite >();
		domains?.forEach( ( domain ) => {
			if ( domain.is_domain_only_site ) {
				sitesById.set( domain.blog_id, domain );
			}
		} );
		return [ ...sitesById.values() ];
	}, [ domains ] );

	// Dismiss the success notice when the background mutation rolls back —
	// detected by the captured purchase reappearing in the userPurchasesQuery
	// cache. The cancel page's 15s cache guard re-strips transient stale
	// refetches synchronously inside the QueryCache notify callback, so this
	// effect never observes transient success-path reappearances.
	useEffect( () => {
		if ( ! removedPurchaseId ) {
			return;
		}
		if ( purchases.some( ( p ) => p.ID === removedPurchaseId ) ) {
			setIsRemovedNoticeHidden( true );
		}
	}, [ purchases, removedPurchaseId ] );

	const [ defaultView, setDefaultView ] = useState( DEFAULT_VIEW );
	const { view, updateView, resetView } = usePersistentView( {
		slug: 'me-billing-purchases',
		defaultView,
		queryParams: currentSearchParams,
		queryParamFilterFields: supportsMe
			? [ 'site', { field: 'renewalPayment', operator: 'is' } ]
			: [ 'site' ],
		lockQueryParamFilters: ! supportsMe,
	} );

	// A saved view keeps the layout it was saved with, so apply the widths here
	// rather than only in the default view.
	const viewWithColumnStyles = useMemo(
		() =>
			view.type === 'table' ? { ...view, layout: { ...view.layout, styles: COLUMN_STYLES } } : view,
		[ view ]
	);

	const ref = useResizeObserver( ( entries ) => {
		const firstEntry = entries[ 0 ];
		if ( firstEntry ) {
			adjustDataViewFieldsForWidth( {
				width: firstEntry.contentRect.width,
				setView: setDefaultView,
				wideFields: WIDE_FIELDS,
				desktopFields: DESKTOP_FIELDS,
				mobileFields: MOBILE_FIELDS,
			} );
		}
	} );

	const siteFilterValue = view.filters?.find( ( filter ) => filter.field === 'site' )?.value;
	const siteFilterIds = useMemo(
		() => ( Array.isArray( siteFilterValue ) ? siteFilterValue.map( Number ) : [] ),
		[ siteFilterValue ]
	);
	const { purchases: otherUsersPurchases, isLoading: isLoadingOtherUsersPurchases } =
		useOtherUsersSitePurchases( {
			siteIds: siteFilterIds,
			sites,
			domainOnlySiteIds: domainOnlySites.map( ( site ) => site.blog_id ),
		} );

	const isLoading =
		isLoadingPurchases ||
		isLoadingTransferredPurchases ||
		isLoadingSites ||
		isLoadingDomains ||
		isLoadingOtherUsersPurchases;

	const { data: paymentMethods = [] } = useQuery( userPaymentMethodsQuery( {} ) );
	const purchasesDataFields = getFields( {
		sites,
		domainOnlySites,
		paymentMethods,
		transferredPurchases,
		siteFilter: currentSearchParams.site,
		visibleFields: view.fields,
		canFilterBySite: supportsMe,
	} );

	// A transferred purchase can also be another user's purchase on a filtered site.
	const extraOtherUsersPurchases = useMemo( () => {
		const knownIds = new Set( transferredPurchases.map( ( purchase ) => purchase.ID ) );
		return otherUsersPurchases.filter( ( purchase ) => ! knownIds.has( purchase.ID ) );
	}, [ otherUsersPurchases, transferredPurchases ] );

	const allSubscriptions = useMemo( () => {
		return isLoading ? [] : [ ...purchases, ...transferredPurchases, ...extraOtherUsersPurchases ];
	}, [ isLoading, purchases, transferredPurchases, extraOtherUsersPurchases ] );

	const { data: filteredSubscriptions, paginationInfo } = useMemo( () => {
		return filterSortAndPaginate( allSubscriptions, view, purchasesDataFields );
	}, [ allSubscriptions, view, purchasesDataFields ] );

	const { recordTracksEvent } = useAnalytics();
	const activeSiteId = siteFilterIds.length === 1 ? siteFilterIds[ 0 ] : undefined;

	return (
		<PageLayout
			size="large"
			header={
				<PageHeader
					prefix={ <Breadcrumbs length={ 2 } /> }
					title={ __( 'Active upgrades' ) }
					description={
						supportsMonetizeSubscriptions
							? createInterpolateElement(
									__(
										'View and manage your active plans and purchases. Purchases from other WordPress.com sites are in <link>Memberships & donations</link>.'
									),
									{
										link: (
											<RouterLinkButton
												variant="link"
												to={ billingMonetizeSubscriptionsRoute.to }
											/>
										),
									}
								)
							: __( 'View and manage your active plans and purchases.' )
					}
					actions={
						supportsMe &&
						activeSiteId !== undefined && (
							<RouterLinkButton
								variant="secondary"
								to={ billingHistoryRoute.fullPath }
								search={ { site: activeSiteId } }
								onClick={ () =>
									recordTracksEvent(
										'calypso_dashboard_purchases_see_billing_history_for_site_click'
									)
								}
							>
								{ __( 'View billing history for this site' ) }
							</RouterLinkButton>
						)
					}
				/>
			}
		>
			{ isSplitCancelRemoveEnabled && removedNotice.removed && ! isRemovedNoticeHidden && (
				<PurchaseRemovedNotice
					productNoun={ removedNotice.removed ?? '' }
					atomicDomain={ removedNotice.removedDomain }
					onClose={ () => setIsRemovedNoticeHidden( true ) }
				/>
			) }
			{ ! isLoading && extraOtherUsersPurchases.length > 0 && (
				<Notice>
					{ siteFilterIds.length === 1
						? sprintf(
								/* translators: %s is the number of subscriptions. */
								_n(
									'Includes %s subscription on this site purchased by another user.',
									'Includes %s subscriptions on this site purchased by other users.',
									extraOtherUsersPurchases.length
								),
								formatNumber( extraOtherUsersPurchases.length )
							)
						: sprintf(
								/* translators: %s is the number of subscriptions. */
								_n(
									'Includes %s subscription on these sites purchased by another user.',
									'Includes %s subscriptions on these sites purchased by other users.',
									extraOtherUsersPurchases.length
								),
								formatNumber( extraOtherUsersPurchases.length )
							) }
				</Notice>
			) }
			<div ref={ ref }>
				<DataViewsCard className="purchases-list__wrapper">
					{ ! isLoading && <PerformanceTrackerStop /> }
					<DataViews
						isLoading={ isLoading }
						data={ filteredSubscriptions }
						fields={ purchasesDataFields }
						view={ viewWithColumnStyles }
						onChangeView={ updateView }
						onReset={ resetView }
						defaultLayouts={ { table: {} } }
						getItemId={ getItemId }
						paginationInfo={ paginationInfo }
					/>
				</DataViewsCard>
			</div>
		</PageLayout>
	);
}
