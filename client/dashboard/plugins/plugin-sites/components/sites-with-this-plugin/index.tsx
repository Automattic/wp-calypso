import {
	invalidatePlugins,
	pluginsQuery,
	sitePluginActivateMutation,
	sitePluginAutoupdateDisableMutation,
	sitePluginAutoupdateEnableMutation,
	sitePluginDeactivateMutation,
	sitePluginRemoveMutation,
	sitePluginUpdateMutation,
} from '@automattic/api-queries';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { __experimentalText as Text, Button, Icon } from '@wordpress/components';
import {
	DataViews,
	filterSortAndPaginate,
	View,
	type Field,
	type DataViewRenderFieldProps,
} from '@wordpress/dataviews';
import { __, sprintf } from '@wordpress/i18n';
import { link, linkOff, trash } from '@wordpress/icons';
import clsx from 'clsx';
import { Dispatch, SetStateAction, useCallback, useMemo, useState } from 'react';
import { DATAVIEWS_FIT_COLUMNS_CLASS_NAME } from '../../../../components/dataviews/dataviews-fit-columns';
import { SiteLink } from '../../../../components/site-link';
import { Name } from '../../../../components/site-name';
import { URL } from '../../../../components/site-url';
import { getSiteDisplayName } from '../../../../utils/site-name';
import { getSiteDisplayUrl } from '../../../../utils/site-url';
import { SiteWithPluginData } from '../../../hooks/use-plugin';
import { getAllowedPluginActions } from '../../../utils/get-allowed-plugin-actions';
import { buildBulkSitesPluginAction } from '../../utils/build-bulk-sites-plugin-action';
import { mapToPluginListRow } from '../../utils/map-to-plugin-list-row';
import { removePluginsFromSites } from '../../utils/remove-plugins-from-sites';
import { getViewFilteredByUpdates } from '../../utils/update-filters';
import ActionRenderModal, { getModalHeader } from '../action-render-modal';
import { ActionRenderModalWrapper } from '../action-render-modal-wrapper';
import { ActiveToggle } from '../active-toggle';
import { AutoupdateToggle } from '../autoupdate-toggle';
import { PluginsHeaderActions } from '../plugins-header-actions';
import type { PluginListRow } from '../../../types';
import type { PluginItem, PluginsResponse } from '@automattic/api-core';

const defaultView: View = {
	type: 'table',
	fields: [ 'active', 'autoupdate', 'update' ],
	sort: { field: 'name', direction: 'asc' },
	titleField: 'name',
	descriptionField: 'URL',
	perPage: 10,
};

type SitesWithThisPluginProps = {
	pluginSlug: string;
	isLoading: boolean;
	plugin: PluginItem | undefined;
	pluginBySiteId: Map< number, PluginItem >;
	setOptimisticDelete: Dispatch< SetStateAction< Record< number, boolean > > >;
	sitesWithThisPlugin: SiteWithPluginData[];
};

export const SitesWithThisPlugin = ( {
	pluginSlug,
	isLoading,
	plugin,
	pluginBySiteId,
	setOptimisticDelete,
	sitesWithThisPlugin,
}: SitesWithThisPluginProps ) => {
	const { mutateAsync: updateMutate } = useMutation( sitePluginUpdateMutation() );
	const updateAction = buildBulkSitesPluginAction( updateMutate );
	const [ view, setView ] = useState< View >( defaultView );
	const { mutateAsync: activateMutate } = useMutation( sitePluginActivateMutation() );
	const { mutateAsync: deactivateMutate } = useMutation( sitePluginDeactivateMutation() );
	const { mutateAsync: enableAutoupdateMutate } = useMutation(
		sitePluginAutoupdateEnableMutation()
	);
	const { mutateAsync: disableAutoupdateMutate } = useMutation(
		sitePluginAutoupdateDisableMutation()
	);
	const [ selection, setSelection ] = useState< SiteWithPluginData[] >( [] );
	const [ updateModalOpen, setUpdateModalOpen ] = useState( false );
	const [ siteToUpdate, setSiteToUpdate ] = useState< SiteWithPluginData | null >( null );
	const [ optimisticActive, setOptimisticActive ] = useState<
		Record< number, boolean | undefined >
	>( {} );
	const [ optimisticAutoupdate, setOptimisticAutoupdate ] = useState<
		Record< number, boolean | undefined >
	>( {} );

	const closeUpdateModal = () => {
		setUpdateModalOpen( false );
		setSiteToUpdate( null );
	};

	const fields: Field< SiteWithPluginData >[] = useMemo(
		() => [
			{
				id: 'name',
				label: __( 'Site' ),
				type: 'text',
				getValue: ( { item }: { item: SiteWithPluginData } ) => getSiteDisplayName( item ),
				render: ( { field, item } ) => (
					<SiteLink site={ item }>
						<Name site={ item } value={ field.getValue( { item } ) as string } />
					</SiteLink>
				),
				enableHiding: false,
				enableSorting: true,
				enableGlobalSearch: true,
			},
			{
				id: 'URL',
				label: __( 'URL' ),
				type: 'text',
				getValue: ( { item }: { item: SiteWithPluginData } ) => getSiteDisplayUrl( item ),
				render: ( { field, item } ) => (
					<URL site={ item } value={ field.getValue( { item } ) as string } />
				),
				enableHiding: false,
				enableSorting: false,
				enableGlobalSearch: true,
			},
			{
				id: 'active',
				label: __( 'Active' ),
				type: 'boolean',
				getValue: ( { item }: { item: SiteWithPluginData } ) => {
					const pluginItem = pluginBySiteId.get( item.ID );
					const serverChecked = pluginItem?.active ?? false;
					const optimistic = optimisticActive[ item.ID ];

					// Use optimistic value if we have one, otherwise use server value
					return optimistic ?? serverChecked;
				},
				render: ( { field, item }: DataViewRenderFieldProps< SiteWithPluginData > ) => (
					<ActiveToggle
						item={ item }
						plugin={ plugin }
						active={ field.getValue?.( { item } ) as boolean }
						activateMutate={ activateMutate }
						deactivateMutate={ deactivateMutate }
						optimisticActive={ optimisticActive }
						setOptimisticActive={ setOptimisticActive }
					/>
				),
				enableHiding: false,
				enableSorting: true,
			},
			{
				id: 'autoupdate',
				label: __( 'Autoupdate' ),
				type: 'boolean',
				getValue: ( { item }: { item: SiteWithPluginData } ) => {
					const pluginItem = pluginBySiteId.get( item.ID );
					const checked = pluginItem?.autoupdate ?? false;
					const optimistic = optimisticAutoupdate[ item.ID ];
					return optimistic ?? checked;
				},
				render: ( { field, item }: DataViewRenderFieldProps< SiteWithPluginData > ) => {
					// Determine if this plugin is managed on this site; if so, disable interaction
					const { autoupdate } = getAllowedPluginActions( item, pluginSlug );
					// when not allowed, it's either managed or user lacks permission
					const isManaged = ! autoupdate;

					return (
						<AutoupdateToggle
							item={ item }
							plugin={ plugin }
							autoupdate={ field.getValue?.( { item } ) as boolean }
							enableAutoupdateMutate={ enableAutoupdateMutate }
							disableAutoupdateMutate={ disableAutoupdateMutate }
							optimisticAutoupdate={ optimisticAutoupdate }
							setOptimisticAutoupdate={ setOptimisticAutoupdate }
							disabled={ isManaged }
						/>
					);
				},
				enableHiding: false,
				enableSorting: true,
			},
			{
				id: 'update',
				label: __( 'Update' ),
				getValue: ( { item }: { item: SiteWithPluginData } ) => {
					const pluginItem = pluginBySiteId.get( item.ID );
					const { autoupdate, isManagedPlugin } = getAllowedPluginActions( item, pluginSlug );

					if ( isManagedPlugin ) {
						return 0;
					}

					return autoupdate && !! pluginItem?.update ? 2 : 1;
				},
				elements: [
					{ value: 2, label: __( 'Update available' ) },
					{ value: 1, label: __( 'Up to date' ) },
					{ value: 0, label: __( 'Auto-managed' ) },
				],
				render: ( { item }: { item: SiteWithPluginData } ) => {
					const update = pluginBySiteId.get( item.ID )?.update;
					const version = pluginBySiteId.get( item.ID )?.version;

					const { autoupdate } = getAllowedPluginActions( item, pluginSlug );
					if ( ! autoupdate ) {
						return <Text>{ __( 'Auto-managed' ) }</Text>;
					}

					if ( ! update && version ) {
						return (
							<Text>
								{ sprintf(
									// translators: %s is the version number of the plugin.
									__( '%s (current)' ),
									version
								) }
							</Text>
						);
					}

					if ( ! update?.new_version ) {
						return null;
					}

					return (
						<Button
							variant="link"
							onClick={ ( e: React.MouseEvent ) => {
								e.preventDefault();
								setSiteToUpdate( item );
								setUpdateModalOpen( true );
							} }
							__next40pxDefaultSize
						>
							{ sprintf(
								// translators: %s is the new version of the plugin.
								__( 'Update to version %s' ),
								update.new_version
							) }
						</Button>
					);
				},
				enableHiding: false,
				enableSorting: false,
			},
		],
		[
			pluginBySiteId,
			optimisticActive,
			optimisticAutoupdate,
			plugin,
			activateMutate,
			deactivateMutate,
			pluginSlug,
			disableAutoupdateMutate,
			enableAutoupdateMutate,
			setOptimisticAutoupdate,
		]
	);

	const { data, paginationInfo } = filterSortAndPaginate( sitesWithThisPlugin, view, fields );

	const updateCount = useMemo( () => {
		if ( ! sitesWithThisPlugin ) {
			return 0;
		}

		return sitesWithThisPlugin.filter( ( item ) => {
			const pluginItem = pluginBySiteId.get( item.ID );
			const { autoupdate } = getAllowedPluginActions( item, pluginSlug );

			return autoupdate && !! pluginItem?.update;
		} ).length;
	}, [ sitesWithThisPlugin, pluginBySiteId, pluginSlug ] );

	const handleFilterUpdates = useCallback( () => {
		if ( updateCount <= 0 ) {
			return;
		}

		setView( getViewFilteredByUpdates( view, 'update', 2 ) );
	}, [ updateCount, view, setView ] );

	return (
		<div className={ clsx( 'sites-with-this-plugin', DATAVIEWS_FIT_COLUMNS_CLASS_NAME ) }>
			<DataViews
				isLoading={ isLoading }
				data={ data }
				fields={ fields }
				view={ view }
				onChangeView={ setView }
				header={
					<PluginsHeaderActions
						updateCount={ updateCount }
						onFilterUpdates={ handleFilterUpdates }
						isSitesWithThisPluginView
					/>
				}
				defaultLayouts={ { table: {} } }
				actions={ [
					{
						id: 'update',
						label: __( 'Update' ),
						modalHeader: getModalHeader( 'update' ),
						RenderModal: ( { items, closeModal } ) => {
							const { mutateAsync } = useMutation( sitePluginUpdateMutation() );
							const action = buildBulkSitesPluginAction( mutateAsync );

							return (
								<ActionRenderModal
									actionId="update"
									items={ [ mapToPluginListRow( plugin, items ) as PluginListRow ] }
									closeModal={ closeModal }
									onExecute={ action }
								/>
							);
						},
						isEligible: ( item ) => {
							const { autoupdate } = getAllowedPluginActions( item, pluginSlug );
							const pluginItem = pluginBySiteId.get( item.ID );
							return !! autoupdate && !! pluginItem?.update;
						},
						supportsBulk: true,
					},
					{
						id: 'activate',
						icon: link,
						label: __( 'Activate' ),
						modalHeader: getModalHeader( 'activate' ),
						RenderModal: ( { items, closeModal } ) => {
							const { mutateAsync } = useMutation( sitePluginActivateMutation() );
							const action = buildBulkSitesPluginAction( mutateAsync );

							return (
								<ActionRenderModal
									actionId="activate"
									items={ [ mapToPluginListRow( plugin, items ) as PluginListRow ] }
									closeModal={ closeModal }
									onExecute={ action }
								/>
							);
						},
						isEligible: ( item ) => ! item.isPluginActive,
						supportsBulk: true,
					},
					{
						id: 'deactivate',
						icon: linkOff,
						label: __( 'Deactivate' ),
						modalHeader: getModalHeader( 'deactivate' ),
						RenderModal: ( { items, closeModal } ) => {
							const { mutateAsync } = useMutation( sitePluginDeactivateMutation() );
							const action = buildBulkSitesPluginAction( mutateAsync );

							return (
								<ActionRenderModal
									actionId="deactivate"
									items={ [ mapToPluginListRow( plugin, items ) as PluginListRow ] }
									closeModal={ closeModal }
									onExecute={ action }
									onActionPerformed={ invalidatePlugins }
								/>
							);
						},
						isEligible: ( item ) => item.isPluginActive,
						supportsBulk: true,
					},
					{
						id: 'enable-autoupdate',
						label: __( 'Enable auto‑updates' ),
						modalHeader: getModalHeader( 'enable-autoupdate' ),
						RenderModal: ( { items, closeModal } ) => {
							const { mutateAsync } = useMutation( sitePluginAutoupdateEnableMutation() );
							const action = buildBulkSitesPluginAction( mutateAsync );
							return (
								<ActionRenderModal
									actionId="enable-autoupdate"
									items={ [ mapToPluginListRow( plugin, items ) as PluginListRow ] }
									closeModal={ closeModal }
									onExecute={ action }
									onActionPerformed={ invalidatePlugins }
								/>
							);
						},
						isEligible: ( item ) => {
							const { autoupdate } = getAllowedPluginActions( item, pluginSlug );

							return !! autoupdate && ! ( pluginBySiteId.get( item.ID )?.autoupdate ?? false );
						},
						supportsBulk: true,
					},
					{
						id: 'disable-autoupdate',
						label: __( 'Disable auto‑updates' ),
						modalHeader: getModalHeader( 'disable-autoupdate' ),
						RenderModal: ( { items, closeModal } ) => {
							const { mutateAsync } = useMutation( sitePluginAutoupdateDisableMutation() );
							const action = buildBulkSitesPluginAction( mutateAsync );
							return (
								<ActionRenderModal
									actionId="disable-autoupdate"
									items={ [ mapToPluginListRow( plugin, items ) as PluginListRow ] }
									closeModal={ closeModal }
									onExecute={ action }
									onActionPerformed={ invalidatePlugins }
								/>
							);
						},
						isEligible: ( item ) => {
							const { autoupdate } = getAllowedPluginActions( item, pluginSlug );

							return !! autoupdate && ( pluginBySiteId.get( item.ID )?.autoupdate ?? false );
						},
						supportsBulk: true,
					},
					{
						id: 'delete',
						label: __( 'Delete' ),
						modalHeader: getModalHeader( 'delete' ),
						RenderModal: ( { items, closeModal } ) => {
							const queryClient = useQueryClient();
							const { mutateAsync: deactivate } = useMutation(
								sitePluginDeactivateMutation( false )
							);
							const { mutateAsync: disableAutoupdate } = useMutation(
								sitePluginAutoupdateDisableMutation( false )
							);
							const { mutateAsync: remove } = useMutation( sitePluginRemoveMutation( false ) );

							const action = async ( items: PluginListRow[] ) => {
								const bulkDeactivate = buildBulkSitesPluginAction( deactivate );
								const bulkDisableAutoupdate = buildBulkSitesPluginAction( disableAutoupdate );
								const bulkRemove = buildBulkSitesPluginAction( remove );

								// First deactivate all plugins
								await bulkDeactivate( items );
								// Then disable auto-updates
								await bulkDisableAutoupdate( items );
								// Finally remove the plugins
								const { successCount, errorCount } = await bulkRemove( items );

								if ( errorCount === 0 ) {
									setOptimisticDelete( ( prev ) => {
										const newState = { ...prev };
										items.forEach( ( plugin ) => {
											plugin.siteIds.forEach( ( id ) => {
												newState[ id ] = true;
											} );
										} );
										return newState;
									} );

									// `/me/sites/plugins` lags behind writes, so apply the removal to the
									// cache and mark it stale rather than refetching, letting the next
									// read reconcile once the server has caught up.
									queryClient.setQueryData(
										pluginsQuery().queryKey,
										( old: PluginsResponse | undefined ) => removePluginsFromSites( old, items )
									);
									queryClient.invalidateQueries( {
										queryKey: pluginsQuery().queryKey,
										refetchType: 'none',
									} );
								}

								return { successCount, errorCount };
							};

							const willDeactivate = items.some( ( item ) => item.isPluginActive );
							const willDisableAutoupdate = items.some( ( item ) => {
								const { autoupdate } = getAllowedPluginActions( item, pluginSlug );

								return !! autoupdate && ( pluginBySiteId.get( item.ID )?.autoupdate ?? false );
							} );
							const extraActions = Array.from(
								new Map( [
									[ 'deactivate', willDeactivate ],
									[ 'disable-autoupdate', willDisableAutoupdate ],
								] )
							)
								.filter( ( [ , isActive ] ) => isActive )
								.map( ( [ action ] ) => action );

							return (
								<ActionRenderModal
									actionId="delete"
									extraActions={ extraActions }
									items={ [ mapToPluginListRow( plugin, items ) as PluginListRow ] }
									closeModal={ closeModal }
									onExecute={ action }
								/>
							);
						},
						isEligible: ( item ) => {
							const { canDelete } = getAllowedPluginActions( item, pluginSlug );

							return canDelete;
						},
						supportsBulk: true,
						icon: <Icon icon={ trash } />,
					},
				] }
				getItemId={ ( item ) => String( item.ID ) }
				paginationInfo={ paginationInfo }
				selection={ selection.map( ( site ) => String( site.ID ) ) }
				onChangeSelection={ ( ids ) => {
					setSelection(
						sitesWithThisPlugin.filter( ( site ) => ids.includes( String( site.ID ) ) )
					);
				} }
			/>

			<ActionRenderModalWrapper
				actionId="update"
				closeModal={ closeUpdateModal }
				isOpen={ updateModalOpen }
				items={ [
					mapToPluginListRow( plugin, siteToUpdate ? [ siteToUpdate ] : [] ) as PluginListRow,
				] }
				onExecute={ updateAction }
				onActionPerformed={ invalidatePlugins }
				onRequestClose={ closeUpdateModal }
				title={ __( 'Update Plugin' ) }
			/>
		</div>
	);
};
