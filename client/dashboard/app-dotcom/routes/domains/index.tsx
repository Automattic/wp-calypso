import { DomainSubtype } from '@automattic/api-core';
import { domainsQuery, sitesQuery } from '@automattic/api-queries';
import { useSuspenseQuery } from '@tanstack/react-query';
import { useViewportMatch } from '@wordpress/compose';
import { __ } from '@wordpress/i18n';
import { useMemo } from 'react';
import { useAnalytics } from '../../../app/analytics';
import { usePersistentView } from '../../../app/hooks/use-persistent-view';
import { PerformanceTrackerStop } from '../../../app/performance-tracking';
import { domainsIndexRoute } from '../../../app/router/domains';
import ComponentViewTracker from '../../../components/component-view-tracker';
import { DataViews } from '../../../components/dataviews';
import { DataViewsCard } from '../../../components/dataviews-card';
import { DataViewsEmptyStateLayout } from '../../../components/dataviews-empty-state-layout';
import { PageHeader } from '../../../components/page-header';
import PageLayout from '../../../components/page-layout';
import AddDomainButton from '../../../domains/domain-list/components/add-domain-button';
import { BulkActionsProgressNotice } from '../../../domains/domain-list/components/bulk-actions-progress-notice';
import { DomainCardsLayout } from '../../../domains/domain-list/components/domain-cards-layout';
import EmptyDomainsStateActions from '../../../domains/domain-list/components/empty-domains-state-actions';
import { EmptyDomainsStateUpsell } from '../../../domains/domain-list/components/empty-domains-state-upsell';
import {
	DOMAINS_TABLE_CLASS_NAME,
	getTableActions,
	useActions,
	useFields,
	DOMAINS_LIST_CONFIG,
	DOMAINS_LIST_DEFAULT_VIEW,
	recordDomainViewChanges,
	sanitizeDomainFields,
	sanitizeDomainsListLayout,
	sanitizeDomainsListPageSize,
	withDomainsListDefaultLayout,
} from '../../../domains/domain-list/dataviews';
import { useDomainsListLayouts } from '../../../domains/domain-list/hooks/use-domains-list-layouts';
import { filterSortAndPaginateDomains } from '../../../domains/domain-list/utils/filter-sort-and-paginate';
import { getDomainId } from '../../../domains/domain-list/utils/get-domain-id';
import type { DomainSummary } from '@automattic/api-core';
import type { View } from '@wordpress/dataviews';

const defaultView = {
	...DOMAINS_LIST_DEFAULT_VIEW,
	filters: [
		{
			field: 'owner',
			operator: 'isAny' as const,
			value: [ 'owned-by-me' ],
		},
	],
};

function Domains() {
	const { recordTracksEvent } = useAnalytics();
	const fields = useFields( { showPrimaryDomainBadge: false } );
	const { data: sites } = useSuspenseQuery( sitesQuery() );
	const searchParams = domainsIndexRoute.useSearch();
	const { data: domains } = useSuspenseQuery( {
		...domainsQuery(),
		select: ( data ) => {
			return data.filter( ( domain ) => domain.subtype.id !== DomainSubtype.DEFAULT_ADDRESS );
		},
	} );

	const {
		view: persistentView,
		updateView,
		resetView,
	} = usePersistentView( {
		slug: 'domains',
		defaultView: withDomainsListDefaultLayout( defaultView, domains.length ),
		queryParams: searchParams,
		sanitizeFields: sanitizeDomainFields,
	} );
	const view = sanitizeDomainsListPageSize( sanitizeDomainsListLayout( persistentView ) );
	const {
		layouts,
		recordLayoutChoice,
		resetView: resetViewAndLayoutChoice,
	} = useDomainsListLayouts( { slug: 'domains', domainCount: domains.length, view, resetView } );
	const isNarrow = useViewportMatch( 'xlarge', '<' );
	const shownView = isNarrow ? ( { ...view, type: 'grid' } as View ) : view;

	const actions = useActions( { sites, layout: shownView.type } );
	const tableActions = useMemo( () => getTableActions( actions ), [ actions ] );

	const { data: filteredData, paginationInfo } = filterSortAndPaginateDomains(
		domains ?? [],
		shownView,
		fields
	);

	const hasDomains = domains.length > 0;
	const isCardsLayout = shownView.type === 'grid';

	return (
		<>
			<PageLayout
				header={
					<PageHeader
						title={ __( 'Domains' ) }
						actions={ ! hasDomains ? null : <AddDomainButton /> }
					/>
				}
				notices={ <BulkActionsProgressNotice /> }
			>
				{ ! hasDomains ? (
					<DataViewsEmptyStateLayout
						title={ __( 'Add your first domain name' ) }
						description={ __( 'Establish a unique online identity for your site.' ) }
					>
						<EmptyDomainsStateActions />
						<EmptyDomainsStateUpsell />
					</DataViewsEmptyStateLayout>
				) : (
					<DataViewsCard className={ DOMAINS_TABLE_CLASS_NAME }>
						<DataViews< DomainSummary >
							data={ filteredData || [] }
							fields={ fields }
							onChangeView={ ( nextView ) => {
								recordDomainViewChanges( shownView, nextView, recordTracksEvent );
								recordLayoutChoice( shownView, nextView );
								updateView( isNarrow ? ( { ...nextView, type: view.type } as View ) : nextView );
							} }
							onReset={ resetViewAndLayoutChoice }
							view={ shownView }
							// The cards render their own actions.
							actions={ isCardsLayout ? undefined : tableActions }
							search
							paginationInfo={ paginationInfo }
							getItemId={ getDomainId }
							defaultLayouts={ isNarrow ? { grid: layouts.grid } : layouts }
							config={ DOMAINS_LIST_CONFIG }
							empty={
								<DataViewsEmptyStateLayout
									title={ __( 'No domains match your search' ) }
									description={ __( 'Try again, or add a new domain with the options below.' ) }
									isBorderless
								>
									<EmptyDomainsStateActions />
								</DataViewsEmptyStateLayout>
							}
						>
							{ isCardsLayout ? (
								<DomainCardsLayout
									data={ filteredData }
									fields={ fields }
									actions={ actions }
									view={ shownView }
								/>
							) : undefined }
						</DataViews>
					</DataViewsCard>
				) }
			</PageLayout>
			{ view.type !== persistentView.type && (
				<ComponentViewTracker
					eventName="calypso_dashboard_domains_saved_layout_fallback"
					properties={ { saved_layout: persistentView.type, fallback_layout: view.type } }
				/>
			) }
			<PerformanceTrackerStop />
		</>
	);
}

export default Domains;
