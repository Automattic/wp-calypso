import { domainForwardingQuery, domainQuery } from '@automattic/api-queries';
import { useHasEnTranslation } from '@automattic/i18n-utils';
import { useSuspenseQuery } from '@tanstack/react-query';
import { Link, useRouter } from '@tanstack/react-router';
import { __experimentalVStack as VStack } from '@wordpress/components';
import { DataViews, filterSortAndPaginate } from '@wordpress/dataviews';
import { createInterpolateElement } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { useState, useMemo } from 'react';
import Breadcrumbs from '../../../../../app/breadcrumbs';
import { PerformanceTrackerStop } from '../../../../../app/performance-tracking';
import { DataViewsCard } from '../../../../../components/dataviews-card';
import { DataViewsEmptyStateLayout } from '../../../../../components/dataviews-empty-state-layout';
import InlineSupportLink from '../../../../../components/inline-support-link';
import { PageHeader } from '../../../../../components/page-header';
import PageLayout from '../../../../../components/page-layout';
import RouterLinkButton from '../../../../../components/router-link-button';
import { Text } from '../../../../../components/text';
import DomainForwardingDeleteModal from '../../../../../domains/forwarding/components/domain-forwarding-delete-modal';
import { DomainForwardingNotice } from '../../../../../domains/forwarding/components/domain-forwarding-notice';
import { getForwardingSummary } from '../../../../../domains/forwarding/utils';
import { domainRoute } from '../route';
import { domainForwardingAddRoute } from './add/route';
import { domainForwardingEditRoute } from './edit/forwarding/route';
import type { DomainForwarding as DomainForwardingType } from '@automattic/api-core';
import type { Action, Field, ViewTable, ViewList, View } from '@wordpress/dataviews';

function getForwardingId( forwarding: DomainForwardingType ) {
	return `${ forwarding.domain_redirect_id }-${ forwarding.domain }`;
}

type ForwardingView = ViewTable | ViewList;

const DEFAULT_VIEW: ForwardingView = {
	type: 'table',
	search: '',
	page: 1,
	perPage: 20,
	titleField: 'source',
	sort: {
		field: 'source',
		direction: 'asc',
	},
	fields: [ 'destination' ],
	filters: [],
};

const DEFAULT_LAYOUTS = {
	table: {},
	list: {},
};

function DomainForwarding() {
	const router = useRouter();
	const hasEnTranslation = useHasEnTranslation();

	const { domainName } = domainRoute.useParams();
	const { data: domainData } = useSuspenseQuery( domainQuery( domainName ) );
	const { data: forwardingData } = useSuspenseQuery( domainForwardingQuery( domainName ) );

	const actions: Action< DomainForwardingType >[] = useMemo(
		() => [
			{
				id: 'edit',
				label: __( 'Edit' ),
				callback: ( items ) => {
					const item = items[ 0 ];
					router.navigate( {
						to: domainForwardingEditRoute.fullPath,
						params: { domainName, forwardingId: item?.domain_redirect_id },
					} );
				},
			},
			{
				id: 'delete',
				label: __( 'Delete' ),
				RenderModal: ( { items, closeModal } ) => (
					<DomainForwardingDeleteModal
						domainName={ domainName }
						domainForwarding={ items[ 0 ] }
						onClose={ closeModal }
					/>
				),
			},
		],
		[ domainName, router ]
	);

	const fields: Field< DomainForwardingType >[] = useMemo(
		() => [
			{
				id: 'source',
				label: __( 'Source URL' ),
				enableHiding: false,
				enableSorting: true,
				enableGlobalSearch: true,
				getValue: ( { item } ) => {
					// Create full source URL
					const fqdn = item.fqdn || '';
					const sourcePath = item.source_path || '';
					return `${ fqdn }${ sourcePath }`;
				},
				render: ( { field, item } ) => (
					<Link
						to={ domainForwardingEditRoute.fullPath }
						params={ { domainName, forwardingId: item.domain_redirect_id } }
					>
						{ field.getValue( { item } ) }
					</Link>
				),
			},
			{
				id: 'destination',
				label: __( 'Destination URL' ),
				enableHiding: false,
				enableSorting: true,
				enableGlobalSearch: true,
				getValue: ( { item } ) => {
					const protocol = item.is_secure ? 'https://' : 'http://';
					const targetPath = item.target_path || '';
					return `${ protocol }${ item.target_host }${ targetPath }`;
				},
				render: ( { field, item } ) => (
					<VStack spacing={ 0 }>
						<span>{ field.getValue( { item } ) }</span>
						<Text variant="muted">
							{ getForwardingSummary( item.is_permanent, item.forward_paths ) }
						</Text>
					</VStack>
				),
			},
			{
				id: 'forward_paths',
				label: __( 'Path forwarding' ),
				enableHiding: true,
				enableSorting: true,
				enableGlobalSearch: false,
				getValue: ( { item } ) => {
					return item.forward_paths ? __( 'Yes' ) : __( 'No' );
				},
			},
			{
				id: 'is_permanent',
				label: __( 'Redirect type' ),
				enableHiding: true,
				enableSorting: true,
				enableGlobalSearch: false,
				getValue: ( { item } ) => {
					return item.is_permanent ? __( 'Permanent (301)' ) : __( 'Temporary (307)' );
				},
			},
		],
		[ domainName ]
	);

	const [ view, setView ] = useState< ForwardingView >( DEFAULT_VIEW );

	const { data: filteredData, paginationInfo } = filterSortAndPaginate(
		forwardingData,
		view,
		fields
	);

	return (
		<PageLayout
			size="small"
			header={
				<PageHeader
					prefix={ <Breadcrumbs length={ 2 } /> }
					description={ createInterpolateElement(
						hasEnTranslation(
							'Forward your domain name or subdomain to another address. <learnMoreLink />'
						)
							? __( 'Forward your domain name or subdomain to another address. <learnMoreLink />' )
							: __( 'Forward your domain or subdomain to another address. <learnMoreLink />' ),
						{
							learnMoreLink: <InlineSupportLink supportContext="domain-forwarding" />,
						}
					) }
					actions={
						<RouterLinkButton
							to={ domainForwardingAddRoute.fullPath }
							params={ { domainName } }
							variant="primary"
							__next40pxDefaultSize
						>
							{ hasEnTranslation( 'Add domain forwarding' )
								? __( 'Add domain forwarding' )
								: __( 'Add forwarding' ) }
						</RouterLinkButton>
					}
				/>
			}
		>
			<DomainForwardingNotice domainName={ domainName } domainData={ domainData } />
			{ ! forwardingData.length ? (
				<DataViewsEmptyStateLayout
					isCompact
					title={ __( 'Send visitors to another address' ) }
					description={ __( 'Each forwarding rule can be temporary or permanent.' ) }
				/>
			) : (
				<DataViewsCard>
					<DataViews< DomainForwardingType >
						data={ filteredData || [] }
						fields={ fields }
						onChangeView={ ( view: View ) => setView( view as ForwardingView ) }
						view={ view }
						actions={ actions }
						search
						paginationInfo={ paginationInfo }
						getItemId={ getForwardingId }
						defaultLayouts={ DEFAULT_LAYOUTS }
						empty={
							<DataViewsEmptyStateLayout
								isBorderless
								isCompact
								title={ __( 'No forwarding rules match your search' ) }
								description={ __( 'Try a different search term.' ) }
							/>
						}
					/>
				</DataViewsCard>
			) }
			<PerformanceTrackerStop />
		</PageLayout>
	);
}

export default DomainForwarding;
