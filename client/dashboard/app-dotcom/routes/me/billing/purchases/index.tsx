import {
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
import {
	billingHistoryRoute,
	monetizeSubscriptionsRoute,
	purchasesRoute,
} from '../../../../../app/router/me';
import { useIsSplitCancelRemoveEnabled } from '../../../../../billing/hooks/use-is-split-cancel-remove-enabled';
import { PurchaseRemovedNotice } from '../../../../../billing/purchase-list/components/purchase-removed-notice';
import {
	WIDE_FIELDS,
	DESKTOP_FIELDS,
	MOBILE_FIELDS,
	DEFAULT_VIEW,
	getFields,
	getItemId,
} from '../../../../../billing/purchase-list/dataviews';
import { useOtherUsersSitePurchases } from '../../../../../billing/purchase-list/hooks/use-other-users-site-purchases';
import { DataViews } from '../../../../../components/dataviews';
import { DataViewsCard } from '../../../../../components/dataviews-card';
import { DataViewsEmptyStateLayout } from '../../../../../components/dataviews-empty-state-layout';
import Notice from '../../../../../components/notice';
import OfferCard from '../../../../../components/offer-card';
import { PageHeader } from '../../../../../components/page-header';
import PageLayout from '../../../../../components/page-layout';
import RouterLinkButton from '../../../../../components/router-link-button';
import { adjustDataViewFieldsForWidth } from '../../../../../utils/dataviews-width';

function getEmptyResults( hasSearch: boolean, hasOwnFilters: boolean ) {
	if ( hasSearch ) {
		return (
			<DataViewsEmptyStateLayout
				isBorderless
				title={ __( 'No upgrades match your search' ) }
				description={ __( 'Try a different search term.' ) }
			/>
		);
	}
	if ( hasOwnFilters ) {
		return (
			<DataViewsEmptyStateLayout
				isBorderless
				title={ __( 'No upgrades match your filters' ) }
				description={ __( 'Try different filters, or reset them.' ) }
			/>
		);
	}
	// Neither narrowed the list, so the request failed: keep the default message.
	return undefined;
}

export default function PurchasesList() {
	const { supports } = useAppContext();
	// Hosts without a `me` section embed these screens already scoped to a site,
	// so the site filter is theirs to set rather than the visitor's.
	const supportsMe = Boolean( supports.me );
	const supportsMonetizeSubscriptions = Boolean(
		supports.me && supports.me.billing && supports.me.billing.monetizeSubscriptions
	);
	const isSplitCancelRemoveEnabled = useIsSplitCancelRemoveEnabled();
	const currentSearchParams = purchasesRoute.useSearch();

	const {
		data: purchases = [],
		isLoading: isLoadingPurchases,
		isSuccess: hasLoadedPurchases,
	} = useQuery( userPurchasesQuery() );
	const [ isRemovedNoticeHidden, setIsRemovedNoticeHidden ] = useState( false );
	const removedNotice = useConsumeSearchParams( [ 'removed', 'removedDomain', 'removedId' ], {
		when: ( params ) => Boolean( params.removed ),
		// The removal may have rolled back already, before the page was ready to consume.
		onConsume: ( { removedId } ) =>
			setIsRemovedNoticeHidden( purchases.some( ( p ) => p.ID === Number( removedId ) ) ),
	} );
	const removedPurchaseId = removedNotice.removedId ? Number( removedNotice.removedId ) : null;
	const {
		data: transferredPurchases = [],
		isLoading: isLoadingTransferredPurchases,
		isSuccess: hasLoadedTransferredPurchases,
	} = useQuery( userTransferredPurchasesQuery() );
	const {
		data: sites = [],
		isLoading: isLoadingSites,
		isSuccess: hasLoadedSites,
	} = useQuery( sitesQuery() );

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
	const {
		purchases: otherUsersPurchases,
		isLoading: isLoadingOtherUsersPurchases,
		isSuccess: hasLoadedOtherUsersPurchases,
	} = useOtherUsersSitePurchases( { siteIds: siteFilterIds, sites } );

	const isLoading =
		isLoadingPurchases ||
		isLoadingTransferredPurchases ||
		isLoadingSites ||
		isLoadingOtherUsersPurchases;

	const { data: paymentMethods = [] } = useQuery( userPaymentMethodsQuery( {} ) );
	const purchasesDataFields = getFields( {
		sites,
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

	// A locked filter is set by the surrounding page, so it is part of what the
	// list is, not of what the user narrowed it down to.
	const lockedFilters = useMemo(
		() => view.filters?.filter( ( filter ) => filter.isLocked ) ?? [],
		[ view.filters ]
	);
	const isSiteLocked = lockedFilters.length > 0;
	const hasOwnFilters = ( view.filters?.length ?? 0 ) > lockedFilters.length;
	const hasSubscriptions = useMemo( () => {
		if ( ! isSiteLocked ) {
			return allSubscriptions.length > 0;
		}
		const { data } = filterSortAndPaginate(
			allSubscriptions,
			{ ...view, search: '', filters: lockedFilters, page: 1 },
			purchasesDataFields
		);
		return data.length > 0;
	}, [ allSubscriptions, isSiteLocked, lockedFilters, view, purchasesDataFields ] );
	// Only successful responses can tell that there is nothing to list, and the
	// queries fall back to an empty list when they fail.
	const hasLoaded =
		! isLoading &&
		hasLoadedPurchases &&
		hasLoadedTransferredPurchases &&
		hasLoadedSites &&
		hasLoadedOtherUsersPurchases;
	const isEmpty = hasLoaded && ! hasSubscriptions;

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
										link: <RouterLinkButton variant="link" to={ monetizeSubscriptionsRoute.to } />,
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
				{ ! isLoading && <PerformanceTrackerStop /> }
				{ isEmpty && ! supportsMe && (
					<DataViewsEmptyStateLayout
						title={ __( 'No active upgrades for this site' ) }
						description={ __(
							'Plans, domains, and other purchases for this site will appear here.'
						) }
					/>
				) }
				{ isEmpty && supportsMe && (
					<DataViewsEmptyStateLayout
						title={ __( 'No active upgrades' ) }
						description={ __(
							'Plans, domains, and other purchases for your sites will appear here.'
						) }
					>
						<OfferCard
							onClick={ () =>
								recordTracksEvent( 'calypso_dashboard_purchases_empty_state_action_click', {
									action: 'offer',
								} )
							}
						/>
					</DataViewsEmptyStateLayout>
				) }
				{ ! isEmpty && (
					<DataViewsCard className="purchases-list__wrapper">
						<DataViews
							isLoading={ isLoading }
							data={ filteredSubscriptions }
							fields={ purchasesDataFields }
							view={ view }
							onChangeView={ updateView }
							onReset={ resetView }
							defaultLayouts={ { table: {} } }
							getItemId={ getItemId }
							paginationInfo={ paginationInfo }
							empty={ getEmptyResults( Boolean( view.search ), hasOwnFilters ) }
						/>
					</DataViewsCard>
				) }
			</div>
		</PageLayout>
	);
}
