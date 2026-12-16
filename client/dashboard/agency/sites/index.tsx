import {
	activeAgencyQuery,
	paginatedAgencySitesQuery,
	agencyPendingSitesQuery,
} from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { Button, Modal } from '@wordpress/components';
import { createInterpolateElement } from '@wordpress/element';
import { __, _n } from '@wordpress/i18n';
import { useCallback, useState } from 'react';
import { useAnalytics } from '../../app/analytics';
import { usePersistentView } from '../../app/hooks/use-persistent-view';
import { PerformanceTrackerStop } from '../../app/performance-tracking';
import {
	agencySitesRoute,
	hasAnyCapability,
	isRouteAllowedByCapabilities,
	marketplaceRoute,
} from '../../app/router/agency';
import { DataViews } from '../../components/dataviews';
import { DataViewsCard } from '../../components/dataviews-card';
import { DataViewsEmptyStateLayout } from '../../components/dataviews-empty-state-layout';
import { DataViewsErrorState } from '../../components/dataviews-error-state';
import { PageHeader } from '../../components/page-header';
import PageLayout from '../../components/page-layout';
import RouterLink from '../../components/router-link';
import {
	DEFAULT_PER_PAGE,
	DEFAULT_CONFIG,
	recordViewChanges,
} from '../../sites/site-list/dataviews/views';
import { AgencyNotices } from '../components/agency-notices';
import { DevSiteConfigurationModal } from '../marketplace/purchases/site-configuration-modal';
import AddNewSite from './add-new-site';
import ConnectSiteModal from './add-new-site/connect-site-modal';
import ImportFromPlatformModal from './add-new-site/import-from-platform-modal';
import ImportFromWPCOMModal from './add-new-site/import-from-wpcom-modal';
import { useAgencyFields, useAgencyActions } from './dataviews';
import { hasWpcomLicenseWithoutSite } from './lib';
import ProvisioningSiteNotices from './provisioning-notice';
import type { AddNewSiteAction } from './add-new-site/types';
import type { AgencySite, FetchAgencySitesOptions } from '@automattic/api-core';
import type { SupportedLayouts, View } from '@wordpress/dataviews';

const AGENCY_LAYOUTS: SupportedLayouts = {
	table: {
		showMedia: true,
		mediaField: 'site_icon',
		titleField: 'name',
		descriptionField: 'URL',
	},
	grid: {
		layout: {
			previewSize: 290,
		},
		showMedia: true,
		mediaField: 'preview',
		titleField: 'name',
		descriptionField: 'URL',
	},
};

const DEFAULT_VIEW = {
	type: 'table',
	perPage: DEFAULT_PER_PAGE,
	mediaField: 'site_icon',
	titleField: 'name',
	descriptionField: 'URL',
	fields: [ 'visibility', 'plan' ],
	sort: { field: 'URL', direction: 'asc' },
} as View;

const LEGACY_FIELDS = [ 'agency_boost', 'agency_backup' ];

const removeLegacyFields = ( fields: View[ 'fields' ] ) =>
	fields?.filter( ( field ) => ! LEGACY_FIELDS.includes( field ) );

// The agency endpoint only supports sorting by URL.
const SORT_FIELD_MAP: Record< string, 'url' > = { URL: 'url' };

function toAgencyFetchOptions( view: View ): FetchAgencySitesOptions {
	return {
		search: view.search,
		sort_field: view.sort?.field ? SORT_FIELD_MAP[ view.sort.field ] : undefined,
		sort_direction: view.sort?.direction,
		page: view.page,
		per_page: view.perPage,
	};
}

/**
 * WordPress.com licenses the agency has paid for but not yet turned into sites.
 */
function useLicensesReadyToSetUp(): number {
	const { data: agency } = useQuery( activeAgencyQuery() );
	const { data: pendingSites } = useQuery( {
		...agencyPendingSitesQuery( agency?.id ?? 0 ),
		enabled: !! agency?.id,
	} );

	// This counts on every `/sites` load, so a response that is not the expected
	// list must not take the route down with it.
	return Array.isArray( pendingSites )
		? pendingSites.filter( hasWpcomLicenseWithoutSite ).length
		: 0;
}

function NeedsSetupDescription( { count }: { count: number } ) {
	return createInterpolateElement(
		_n(
			'<count/> WordPress.com license is ready to set up. <link>Set it up in Purchases</link>',
			'<count/> WordPress.com licenses are ready to set up. <link>Set them up in Purchases</link>',
			count
		),
		{
			count: <>{ count }</>,
			link: (
				<RouterLink to="/purchases" search={ { status: 'unassigned', search: 'WordPress.com' } } />
			),
		}
	);
}

export default function AgencySites() {
	const { recordTracksEvent } = useAnalytics();
	const licensesReadyToSetUp = useLicensesReadyToSetUp();
	const currentSearchParams = agencySitesRoute.useSearch();
	const [ activeModal, setActiveModal ] = useState< 'menu' | AddNewSiteAction | null >( null );

	const { data: agency } = useQuery( activeAgencyQuery() );
	const capabilities = agency?.user?.capabilities ?? [];
	const canRemoveSites = hasAnyCapability( capabilities, 'a4a_remove_managed_sites' );
	// Issuing a license navigates to the Marketplace, so read the requirement off
	// that route rather than restating its capability list here.
	const canIssueLicenses = isRouteAllowedByCapabilities( marketplaceRoute, capabilities );
	const actions = useAgencyActions( { canIssueLicenses, canRemoveSites } );

	const { view, updateView, resetView } = usePersistentView( {
		slug: 'agency-sites',
		defaultView: DEFAULT_VIEW,
		queryParams: currentSearchParams,
		sanitizeFields: removeLegacyFields,
	} );

	const { data, isLoading, isError, isFetching, refetch } = useQuery(
		paginatedAgencySitesQuery( toAgencyFetchOptions( view ) )
	);

	const sites = data?.sites ?? [];
	const totalItems = data?.total ?? 0;

	const handleSiteClick = useCallback(
		( site: AgencySite ) =>
			recordTracksEvent( 'calypso_a4a_sites_item_click', { site_id: site.blog_id } ),
		[ recordTracksEvent ]
	);

	const fields = useAgencyFields( { viewType: view.type, onSiteClick: handleSiteClick } );

	const handleViewChange = ( nextView: View ) => {
		recordViewChanges( view, nextView, recordTracksEvent );
		updateView( nextView );
	};

	const closeModal = () => setActiveModal( null );

	const paginationInfo = {
		totalItems,
		totalPages: view.perPage ? Math.ceil( totalItems / view.perPage ) : 1,
	};

	const emptyState = view.search ? (
		<DataViewsEmptyStateLayout
			isBorderless
			title={ __( 'No sites match your search' ) }
			description={ __( 'Try a different search term.' ) }
		/>
	) : (
		<DataViewsEmptyStateLayout
			isBorderless
			title={ __( 'No sites' ) }
			description={ __( 'No agency-managed sites were found.' ) }
		/>
	);

	return (
		<PageLayout
			header={
				<PageHeader
					title={ __( 'Sites' ) }
					description={
						licensesReadyToSetUp > 0 ? (
							<NeedsSetupDescription count={ licensesReadyToSetUp } />
						) : undefined
					}
					actions={
						<Button
							variant="primary"
							onClick={ () => {
								recordTracksEvent( 'calypso_a4a_sites_add_new_site_clicked' );
								setActiveModal( 'menu' );
							} }
							__next40pxDefaultSize
						>
							{ __( 'Add new site' ) }
						</Button>
					}
				/>
			}
			notices={
				<>
					<ProvisioningSiteNotices />
					<AgencyNotices />
				</>
			}
		>
			{ activeModal === 'menu' && (
				<Modal title={ __( 'Add new site' ) } onRequestClose={ closeModal }>
					<AddNewSite onSelectAction={ setActiveModal } />
				</Modal>
			) }
			{ activeModal === 'dev-site-configurations' && (
				<DevSiteConfigurationModal closeModal={ closeModal } />
			) }
			{ ( activeModal === 'a4a-connection' || activeModal === 'jetpack-connection' ) && (
				<ConnectSiteModal action={ activeModal } onClose={ closeModal } />
			) }
			{ activeModal === 'import-from-wpcom' && <ImportFromWPCOMModal onClose={ closeModal } /> }
			{ activeModal === 'import-from-platform' && (
				<ImportFromPlatformModal onClose={ closeModal } />
			) }
			{ ! isLoading && <PerformanceTrackerStop /> }
			<DataViewsCard>
				<DataViews< AgencySite >
					getItemId={ ( item ) => item.blog_id.toString() }
					data={ sites }
					fields={ fields }
					actions={ actions }
					view={ view }
					isLoading={ isLoading }
					onChangeView={ handleViewChange }
					onReset={ resetView }
					defaultLayouts={ AGENCY_LAYOUTS }
					paginationInfo={ paginationInfo }
					config={ DEFAULT_CONFIG }
					empty={
						isError ? (
							<DataViewsErrorState
								isBorderless
								title={ __( 'We couldn’t load your sites' ) }
								onRetry={ refetch }
								isRetrying={ isFetching }
							/>
						) : (
							emptyState
						)
					}
				/>
			</DataViewsCard>
		</PageLayout>
	);
}
