import { MarketplaceSearchResult } from '@automattic/api-core';
import {
	marketplacePluginsQuery,
	marketplaceSearchQuery,
	pluginsQuery,
} from '@automattic/api-queries';
import { useQueries, useQuery } from '@tanstack/react-query';
import { useParams } from '@tanstack/react-router';
import { useViewportMatch } from '@wordpress/compose';
import { filterSortAndPaginate, View } from '@wordpress/dataviews';
import { __ } from '@wordpress/i18n';
import { useMemo, useState } from 'react';
import Breadcrumbs from '../../../../app/breadcrumbs';
import { PerformanceTrackerStop } from '../../../../app/performance-tracking';
import Grid from '../../../../components/grid';
import { PageHeader } from '../../../../components/page-header';
import PageLayout from '../../../../components/page-layout';
import { usePlugin } from '../../../../plugins/hooks/use-plugin';
import { useSitesById } from '../../../../plugins/hooks/use-sites-by-id';
import { PluginSwitcher } from '../../../../plugins/plugin-list/components/plugin-switcher';
import { PluginsEmptyState } from '../../../../plugins/plugin-list/components/plugins-empty-state';
import { usePluginsEmptyReason } from '../../../../plugins/plugin-list/hooks/use-plugins-empty-reason';
import { mapApiPluginsToDataViewPlugins } from '../../../../plugins/plugin-list/utils/map-api-plugins-to-dataview';
import { PluginSites } from '../../../../plugins/plugin-sites/components/plugin-sites';
import type { PluginListRow } from '../../../../plugins/types';

const BATCH_SIZE = 20;

const DEFAULT_VIEW: View = {
	type: 'list',
	page: 1,
	perPage: 100,
	sort: { field: 'name', direction: 'asc' },
};
const searchableFields = [
	{
		id: 'name',
		getValue: ( { item }: { item: PluginListRow } ) => item.name,
	},
	{
		id: 'slug',
		getValue: ( { item }: { item: PluginListRow } ) => item.slug,
	},
];

export default function PluginsManageScreen() {
	const [ view, setView ] = useState< View >( DEFAULT_VIEW );
	const isSmallViewport = useViewportMatch( 'xlarge', '<' );
	const {
		data: sitesPlugins,
		isLoading: pluginsQueryLoading,
		isError: pluginsQueryError,
	} = useQuery( pluginsQuery() );
	const { sitesById, isLoadingSites } = useSitesById();
	const sitesPluginsLoading = pluginsQueryLoading || isLoadingSites;
	const { pluginId: pluginSlug } = useParams( { strict: false } );
	const fields = useMemo( () => {
		return searchableFields.map( ( searchableField ) => ( {
			...searchableField,
			enableGlobalSearch: true,
		} ) );
	}, [] );
	const allPlugins = useMemo(
		() => mapApiPluginsToDataViewPlugins( sitesById, sitesPlugins ),
		[ sitesById, sitesPlugins ]
	);
	const { data: plugins, paginationInfo } = useMemo(
		() => filterSortAndPaginate( allPlugins, view, fields ),
		[ allPlugins, fields, view ]
	);
	const emptyReason = usePluginsEmptyReason();
	// A direct plugin link can still be installed from its "Available on" tab, as long as there is a site to install it on.
	const showEmptyState =
		emptyReason === 'no-sites' || ( emptyReason === 'no-plugins' && ! pluginSlug );
	const selectedPluginSlug = pluginSlug || plugins[ 0 ]?.slug;
	const { data: marketplacePlugins } = useQuery( marketplacePluginsQuery() );

	// Batch plugin slugs into chunks of BATCH_SIZE to comply with API limit
	const slugBatches = useMemo( () => {
		const pluginSlugs = plugins.map( ( plugin ) => plugin.slug );
		const batches: string[][] = [];
		for ( let i = 0; i < pluginSlugs.length; i += BATCH_SIZE ) {
			batches.push( pluginSlugs.slice( i, i + BATCH_SIZE ) );
		}
		return batches;
	}, [ plugins ] );

	const { marketplaceSearchData, allSearchQueriesLoaded } = useQueries( {
		queries:
			slugBatches.length > 0
				? slugBatches.map( ( slugs ) =>
						marketplaceSearchQuery( {
							perPage: BATCH_SIZE,
							slugs,
							groupId: 'wporg',
						} )
					)
				: [],
		combine: ( results ) => ( {
			marketplaceSearchData: results.flatMap( ( result ) => result.data?.data.results || [] ),
			allSearchQueriesLoaded: results.every( ( result ) => result.isSuccess ),
		} ),
	} );

	const iconBySlug = useMemo( () => {
		// Only recalculate once all queries have data
		if ( ! allSearchQueriesLoaded ) {
			return new Map< string, PluginListRow[ 'icon' ] >();
		}

		const marketplacePluginsBySlug = new Map( Object.entries( marketplacePlugins?.results || {} ) );

		const marketplaceSearchBySlug = marketplaceSearchData.reduce( ( acc, { fields } ) => {
			acc.set( fields.slug, fields );
			return acc;
		}, new Map< string, MarketplaceSearchResult[ 'fields' ] >() );

		return plugins.reduce( ( acc, { slug } ) => {
			let icon;
			if ( marketplacePluginsBySlug.has( slug ) ) {
				icon = marketplacePluginsBySlug.get( slug )?.icons;
			} else if ( marketplaceSearchBySlug.has( slug ) ) {
				icon = marketplaceSearchBySlug.get( slug )?.plugin?.icons;
			}

			acc.set( slug, icon );

			return acc;
		}, new Map< string, PluginListRow[ 'icon' ] >() );
	}, [ plugins, marketplacePlugins, marketplaceSearchData, allSearchQueriesLoaded ] );

	const pluginsWithIcon = useMemo( () => {
		return plugins.map( ( plugin ) => {
			return {
				...plugin,
				icon: iconBySlug?.get( plugin.slug ),
			};
		} );
	}, [ plugins, iconBySlug ] );

	const { isLoading: isPluginLoading } = usePlugin( selectedPluginSlug, {
		enabled: ! isSmallViewport,
	} );

	if ( showEmptyState ) {
		return (
			<PageLayout
				size="large"
				header={
					<PageHeader
						title={ __( 'Manage plugins' ) }
						description={ __( 'Install, activate, and manage plugins across your sites.' ) }
					/>
				}
			>
				<PluginsEmptyState reason={ emptyReason } />
				<PerformanceTrackerStop />
			</PageLayout>
		);
	}

	if ( isSmallViewport ) {
		return (
			<PageLayout
				size="large"
				header={
					<PageHeader
						title={ pluginSlug ? __( 'Plugin details' ) : __( 'Manage plugins' ) }
						description={
							pluginSlug ? null : __( 'Install, activate, and manage plugins across your sites.' )
						}
						prefix={ pluginSlug ? <Breadcrumbs length={ 2 } /> : null }
					/>
				}
			>
				{ pluginSlug ? (
					<PluginSites selectedPluginSlug={ selectedPluginSlug } />
				) : (
					<PluginSwitcher
						pluginsWithIcon={ sitesPluginsLoading ? undefined : pluginsWithIcon }
						searchableFields={ searchableFields }
						view={ view }
						onChangeView={ setView }
						paginationInfo={ paginationInfo }
						isError={ pluginsQueryError }
					/>
				) }
				{ ! sitesPluginsLoading && <PerformanceTrackerStop /> }
			</PageLayout>
		);
	}

	return (
		<PageLayout
			size="large"
			header={
				<PageHeader
					title={ __( 'Manage plugins' ) }
					description={ __( 'Install, activate, and manage plugins across your sites.' ) }
				/>
			}
		>
			<Grid gap="md" templateColumns="392px 1fr">
				<PluginSwitcher
					pluginsWithIcon={ sitesPluginsLoading ? undefined : pluginsWithIcon }
					searchableFields={ searchableFields }
					selectedPluginSlug={ selectedPluginSlug }
					view={ view }
					onChangeView={ setView }
					paginationInfo={ paginationInfo }
					isError={ pluginsQueryError }
				/>

				<PluginSites selectedPluginSlug={ selectedPluginSlug } />
			</Grid>
			{ ! sitesPluginsLoading && ! isPluginLoading && <PerformanceTrackerStop /> }
		</PageLayout>
	);
}
