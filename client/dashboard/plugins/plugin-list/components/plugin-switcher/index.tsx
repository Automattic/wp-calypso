import { formatNumber } from '@automattic/number-formatters';
import { throttle } from '@wordpress/compose';
import { Field, View } from '@wordpress/dataviews';
import { decodeEntities } from '@wordpress/html-entities';
import { __, _n, sprintf } from '@wordpress/i18n';
import clsx from 'clsx';
import { Dispatch, SetStateAction, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { pluginRoute } from '../../../../app/router/plugins';
import { Card, CardBody } from '../../../../components/card';
import SwitcherContent from '../../../../components/switcher/switcher-content';
import SwitcherItem from '../../../../components/switcher/switcher-item';
import { PluginIcon } from '../../../components/plugin-icon';
import { PluginListRow } from '../../../types';
import { PluginUpdatesFilter } from '../plugin-updates-filter';

import './style.scss';

export const PluginSwitcher = ( {
	pluginsWithIcon,
	searchableFields,
	selectedPluginSlug = '',
	view,
	onChangeView,
	paginationInfo,
	isError,
}: {
	pluginsWithIcon?: PluginListRow[];
	searchableFields: Field< PluginListRow >[];
	selectedPluginSlug?: string;
	view: View;
	onChangeView: Dispatch< SetStateAction< View > >;
	paginationInfo: { totalItems: number; totalPages: number };
	isError: boolean;
} ) => {
	const scrollRef = useRef< HTMLDivElement >( null );
	const [ itemsPerPage ] = useState( view.perPage );

	// Load next page when scrolling near bottom
	const handleLoadMore = useCallback( () => {
		if ( ! paginationInfo ) {
			return;
		}

		if ( paginationInfo.totalPages > 1 ) {
			onChangeView( ( currentView ) => ( {
				...currentView,
				// @ts-expect-error: perPage can't be undefined
				perPage: currentView.perPage + itemsPerPage, // Accumulate items
			} ) );
		}
	}, [ paginationInfo, onChangeView, itemsPerPage ] );

	// Set up scroll listener
	useEffect( () => {
		const menuElement = scrollRef.current;

		if ( ! menuElement || ! paginationInfo ) {
			return;
		}

		const handleScroll = throttle( () => {
			const scrollTop = menuElement.scrollTop;
			const scrollHeight = menuElement.scrollHeight;
			const clientHeight = menuElement.clientHeight;
			// Load more when within 100px of bottom
			if ( scrollTop + clientHeight >= scrollHeight - 100 ) {
				handleLoadMore();
			}
		}, 100 );

		// Initial check in case content is shorter than container
		handleScroll();

		menuElement.addEventListener( 'scroll', handleScroll );
		return () => menuElement.removeEventListener( 'scroll', handleScroll );
	}, [ handleLoadMore, paginationInfo ] );

	const itemClassName = useCallback(
		( item: PluginListRow ) =>
			clsx( 'plugin-switcher-item', {
				'is-selected': selectedPluginSlug === item.slug,
			} ),
		[ selectedPluginSlug ]
	);

	const renderItem = useCallback( ( { item }: { item: PluginListRow } ) => {
		const sitesText = sprintf(
			// translators: %(siteCount)s is the formatted number of sites the plugin is installed on.
			_n( '%(siteCount)s site', '%(siteCount)s sites', item.sitesCount ),
			{ siteCount: formatNumber( item.sitesCount ) }
		);

		const updatesText = item.sitesWithPluginUpdate.length
			? sprintf(
					// translators: %(updateCount)s is the formatted number of updates available.
					_n(
						'%(updateCount)s update available',
						'%(updateCount)s updates available',
						item.sitesWithPluginUpdate.length
					),
					{ updateCount: formatNumber( item.sitesWithPluginUpdate.length ) }
				)
			: '';

		return (
			<SwitcherItem
				spacing={ 3 }
				media={ <PluginIcon item={ item } /> }
				title={ decodeEntities( item.name ) }
				description={ updatesText ? `${ sitesText }, ${ updatesText }` : sitesText }
			/>
		);
	}, [] );

	const updatesField = useMemo(
		() => ( {
			id: 'hasUpdates',
			type: 'boolean' as const,
			elements: [
				{ value: true, label: __( 'Has updates' ) },
				{ value: false, label: __( 'No updates' ) },
			],
			getValue: ( { item }: { item: PluginListRow } ) => item.sitesWithPluginUpdate.length > 0,
		} ),
		[]
	);

	return (
		<Card className="plugin-switcher-card">
			<CardBody className="plugin-switcher-card-body" ref={ scrollRef }>
				<SwitcherContent
					itemClassName={ itemClassName }
					searchClassName="plugin-switcher-search"
					view={ view }
					onChangeView={ onChangeView }
					items={ pluginsWithIcon }
					loading={ { itemCount: 10, hasMedia: true, hasDescription: true, spacing: 3 } }
					resetScroll={ false }
					getItemUrl={ ( item ) => pluginRoute.to.replace( '$pluginId', item.slug ) }
					renderItem={ renderItem }
					searchableFields={ searchableFields }
					noResultsText={
						isError
							? __( 'Couldn’t load your plugins. Please try again later.' )
							: __( 'No plugins found.' )
					}
					onClose={ () => {} }
					width="auto"
					filter={
						<PluginUpdatesFilter
							siteCount={
								pluginsWithIcon?.filter( ( plugin ) => plugin.sitesWithPluginUpdate.length > 0 )
									.length
							}
							updatesField={ updatesField }
							view={ view }
							onChangeView={ onChangeView }
						/>
					}
					filterField={ updatesField }
				/>
			</CardBody>
		</Card>
	);
};
