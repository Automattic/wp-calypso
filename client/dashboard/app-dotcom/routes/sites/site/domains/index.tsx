import { domainsQuery, siteBySlugQuery, siteRedirectQuery } from '@automattic/api-queries';
import { useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useViewportMatch } from '@wordpress/compose';
import { createInterpolateElement } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { useCallback, useMemo, useState } from 'react';
import { useAuth } from '../../../../../app/auth';
import { usePersistentView } from '../../../../../app/hooks/use-persistent-view';
import { PerformanceTrackerStop } from '../../../../../app/performance-tracking';
import { siteSettingsRedirectRoute } from '../../../../../app/router/sites';
import { DataViews } from '../../../../../components/dataviews';
import {
	DataViewsActionModal,
	useDeepLinkedDataViewsAction,
} from '../../../../../components/dataviews-action-modal';
import { DataViewsCard } from '../../../../../components/dataviews-card';
import { DataViewsEmptyStateLayout } from '../../../../../components/dataviews-empty-state-layout';
import { Notice } from '../../../../../components/notice';
import { PageHeader } from '../../../../../components/page-header';
import PageLayout from '../../../../../components/page-layout';
import { usePendingPrimaryDomain } from '../../../../../components/pending-primary-domain-notice';
import RouterLink from '../../../../../components/router-link';
import AddDomainButton from '../../../../../domains/domain-list/components/add-domain-button';
import {
	DOMAINS_TABLE_CLASS_NAME,
	DomainCardsLayout,
	filterSortAndPaginateDomains,
	getTableActions,
	useActions,
	useFields,
	DOMAINS_LIST_CONFIG,
	SITE_CONTEXT_VIEW,
	sanitizeDomainFields,
	sanitizeDomainsListPageSize,
	useBulkActionsProgressNotice,
	useDomainsListLayouts,
	withDomainsListDefaultLayout,
} from '../../../../../domains/domain-list/dataviews';
import { SitesNoticeArbiter } from '../../../../../sites/components/notice-arbiter';
import ChangePrimaryDomainModal from '../../../../../sites/domains/components/change-primary-domain-modal';
import ExpiredDomainNotice from '../../../../../sites/domains/components/expired-domain-notice';
import PrimaryDomainSelectorNotice from '../../../../../sites/domains/components/primary-domain-selector-notice';
import {
	canUserSetPrimaryDomain,
	isDomainRenewable,
	isPendingPrimaryDomain,
	isPrimaryDomainCandidate,
} from '../../../../../utils/domain';
import type { DataViewsSearch } from '../../../../../utils/dataviews-search';
import type { DomainSummary } from '@automattic/api-core';
import type { View } from '@wordpress/dataviews';

function getDomainId( domain: DomainSummary ) {
	return `${ domain.domain }-${ domain.blog_id }`;
}

export type SiteDomainsSearch = DataViewsSearch & {
	action?: 'change-site-address';
};

function SiteDomains( {
	siteSlug,
	search = {},
}: {
	siteSlug: string;
	search?: SiteDomainsSearch;
} ) {
	const queryClient = useQueryClient();
	const { user } = useAuth();
	const { data: site } = useSuspenseQuery( siteBySlugQuery( siteSlug ) );
	const { data: siteDomains } = useSuspenseQuery( {
		...domainsQuery(),
		select: ( data ) => {
			return data.filter( ( domain ) => domain.blog_id === site.ID );
		},
	} );

	const pendingDomain = siteDomains.find( isPendingPrimaryDomain );
	usePendingPrimaryDomain( pendingDomain?.domain, () =>
		queryClient.invalidateQueries( domainsQuery() )
	);
	const expiredDomain = siteDomains.find(
		( domain ) => domain.expired && isDomainRenewable( domain )
	);

	const { data: redirect } = useSuspenseQuery( siteRedirectQuery( site.ID ) );
	const hasRedirect = redirect && Object.keys( redirect ).length > 0;

	const bulkActionsNotice = useBulkActionsProgressNotice();

	const fields = useFields( {
		site,
	} );

	const [ isChangePrimaryDomainOpen, setIsChangePrimaryDomainOpen ] = useState( false );
	const canChangePrimaryDomain =
		! hasRedirect &&
		canUserSetPrimaryDomain( site, user ) &&
		siteDomains.some( isPrimaryDomainCandidate );
	const openChangePrimaryDomain = useCallback( () => setIsChangePrimaryDomainOpen( true ), [] );

	const sites = useMemo( () => [ site ], [ site ] );

	const navigate = useNavigate();

	const {
		view: persistentView,
		updateView,
		resetView,
	} = usePersistentView( {
		slug: 'site-domains',
		defaultView: withDomainsListDefaultLayout( SITE_CONTEXT_VIEW, siteDomains.length ),
		queryParams: search,
		sanitizeFields: sanitizeDomainFields,
	} );
	const view = sanitizeDomainsListPageSize( persistentView );
	const {
		layouts,
		recordLayoutChoice,
		resetView: resetViewAndLayoutChoice,
	} = useDomainsListLayouts( {
		slug: 'site-domains',
		domainCount: siteDomains.length,
		view,
		resetView,
	} );
	const isNarrow = useViewportMatch( 'xlarge', '<' );
	const shownView = isNarrow ? ( { ...view, type: 'grid' } as View ) : view;
	const isCardsLayout = shownView.type === 'grid';

	const actions = useActions( {
		site,
		sites,
		layout: shownView.type,
		onChangePrimaryDomain: canChangePrimaryDomain ? openChangePrimaryDomain : undefined,
	} );

	const tableActions = useMemo( () => getTableActions( actions ), [ actions ] );

	const deepLinkedAction = useDeepLinkedDataViewsAction( {
		queryParams: search,
		navigate,
		actions,
		items: siteDomains,
	} );

	const { data: filteredData, paginationInfo } = filterSortAndPaginateDomains(
		siteDomains,
		shownView,
		fields
	);

	// Hide actions column when no domain has eligible actions.
	const hasEligibleActions = siteDomains.some( ( item ) =>
		tableActions.some( ( action ) => action.isEligible === undefined || action.isEligible( item ) )
	);

	return (
		<PageLayout
			header={
				<PageHeader
					title={ __( 'Domains' ) }
					actions={ <AddDomainButton siteSlug={ site.slug } /> }
				/>
			}
			notices={
				<>
					{ /* Action feedback, not an on-load banner: rendered outside the arbiter. */ }
					{ bulkActionsNotice }
					<SitesNoticeArbiter>
						{ expiredDomain && <ExpiredDomainNotice domain={ expiredDomain } /> }
						{ ! hasRedirect && (
							<PrimaryDomainSelectorNotice domains={ siteDomains } site={ site } user={ user } />
						) }
						{ hasRedirect && (
							<Notice variant="warning">
								{ createInterpolateElement(
									__(
										'This site <site/> and all domains attached to it will redirect to <redirect/>. If you want to change that <link>click here</link>.'
									),
									{
										site: <b>{ site.slug }</b>,
										redirect: <b>{ redirect.location }</b>,
										link: (
											<RouterLink
												to={ siteSettingsRedirectRoute.fullPath }
												params={ { siteSlug: site.slug } }
											/>
										),
									}
								) }
							</Notice>
						) }
					</SitesNoticeArbiter>
				</>
			}
		>
			<DataViewsCard className={ DOMAINS_TABLE_CLASS_NAME }>
				<DataViews< DomainSummary >
					data={ filteredData || [] }
					fields={ fields }
					onChangeView={ ( nextView ) => {
						recordLayoutChoice( shownView, nextView );
						updateView( isNarrow ? ( { ...nextView, type: view.type } as View ) : nextView );
					} }
					onReset={ resetViewAndLayoutChoice }
					view={ shownView }
					// The cards render their own actions.
					actions={ isCardsLayout || ! hasEligibleActions ? [] : tableActions }
					search
					paginationInfo={ paginationInfo }
					getItemId={ getDomainId }
					defaultLayouts={ isNarrow ? { grid: layouts.grid } : layouts }
					config={ DOMAINS_LIST_CONFIG }
					empty={
						view.search ? (
							<DataViewsEmptyStateLayout
								isBorderless
								title={ __( 'No domains match your search' ) }
								description={ __( 'Try a different search term.' ) }
							/>
						) : (
							<DataViewsEmptyStateLayout
								isBorderless
								title={ __( 'No domains match your filters' ) }
								description={ __( 'Try different filters, or reset them.' ) }
							/>
						)
					}
				>
					{ isCardsLayout ? (
						<DomainCardsLayout
							data={ filteredData }
							fields={ fields }
							actions={ actions }
							view={ shownView }
							site={ site }
						/>
					) : undefined }
				</DataViews>
			</DataViewsCard>
			{ deepLinkedAction && <DataViewsActionModal { ...deepLinkedAction } /> }
			{ isChangePrimaryDomainOpen && (
				<ChangePrimaryDomainModal
					site={ site }
					currentPrimaryDomain={ siteDomains.find( ( domain ) => domain.primary_domain ) }
					eligibleDomains={ siteDomains.filter( isPrimaryDomainCandidate ) }
					onClose={ () => setIsChangePrimaryDomainOpen( false ) }
				/>
			) }
			<PerformanceTrackerStop />
		</PageLayout>
	);
}

export default SiteDomains;
