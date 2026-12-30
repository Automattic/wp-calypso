import { RadioControl } from '@wordpress/components';
import { filterSortAndPaginate } from '@wordpress/dataviews';
import { createInterpolateElement } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { useMemo, useState } from 'react';
import { DataViews } from '../../../../components/dataviews';
import { Notice } from '../../../../components/notice';
import RouterLink from '../../../../components/router-link';
import { Text } from '../../../../components/text';
import { urlToSlug } from '../../../../utils/url';
import { PAYMENT_GATEWAYS } from '../../utils/gateways';
import { getSiteGateways } from '../../utils/sites';
import type { GatewaySite, ManagedSite, PaymentGatewayId } from '../../types';
import type { Field, View } from '@wordpress/dataviews';

import './site-step.scss';

/** What to know before a store that already has the other gateway gets this one too. */
function SecondGatewayNotice( { gateway }: { gateway: PaymentGatewayId } ) {
	if ( gateway === 'stripe' ) {
		return (
			<Notice variant="warning" title={ __( 'This store already has WooPayments.' ) }>
				{ __(
					'Moving a store from WooPayments to Stripe doesn’t qualify for revenue share, so you’d stop earning on the payments that move.'
				) }
			</Notice>
		);
	}
	return (
		<Notice title={ __( 'This store already has Stripe.' ) }>
			{ __(
				'It can run both. To show customers a single card form, turn off card payments in one of them from WooCommerce settings.'
			) }
		</Notice>
	);
}

export default function SiteStep( {
	gateway,
	sites,
	gatewaySites,
	isLoading,
	selectedSite,
	onSelectSite,
	onSitesLinkClick,
}: {
	gateway: PaymentGatewayId;
	sites: ManagedSite[];
	gatewaySites: GatewaySite[];
	isLoading: boolean;
	selectedSite: ManagedSite | null;
	onSelectSite: ( site: ManagedSite ) => void;
	onSitesLinkClick: () => void;
} ) {
	const [ view, setView ] = useState< View >( {
		type: 'table',
		page: 1,
		perPage: 10,
		search: '',
		filters: [],
		fields: [ 'site', 'current' ],
		layout: { density: 'compact' },
	} );

	const fields = useMemo< Field< ManagedSite >[] >(
		() => [
			{
				id: 'site',
				label: __( 'Site' ),
				getValue: ( { item } ) => urlToSlug( item.siteUrl ),
				render: ( { item } ) => (
					// The sites that have this gateway aren’t in the list, so any gateway is the other one.
					<div data-has-other-gateway={ getSiteGateways( gatewaySites, item.blogId ).length > 0 }>
						<RadioControl
							selected={ selectedSite?.blogId === item.blogId ? String( item.blogId ) : '' }
							options={ [ { label: urlToSlug( item.siteUrl ), value: String( item.blogId ) } ] }
							onChange={ () => onSelectSite( item ) }
						/>
					</div>
				),
				enableGlobalSearch: true,
				enableHiding: false,
				enableSorting: false,
				filterBy: false,
			},
			{
				id: 'current',
				label: __( 'Current gateway' ),
				getValue: ( { item } ) => getSiteGateways( gatewaySites, item.blogId ).join( ',' ),
				render: ( { item } ) => {
					const [ current ] = getSiteGateways( gatewaySites, item.blogId );
					return current ? PAYMENT_GATEWAYS[ current ].name : <Text tone="muted">&mdash;</Text>;
				},
				enableHiding: false,
				enableSorting: false,
				filterBy: false,
			},
		],
		[ gatewaySites, onSelectSite, selectedSite?.blogId ]
	);

	const { data, paginationInfo } = useMemo(
		() => filterSortAndPaginate( sites, view, fields ),
		[ sites, view, fields ]
	);

	const hasOtherGateway =
		!! selectedSite && getSiteGateways( gatewaySites, selectedSite.blogId ).length > 0;

	return (
		<Stack direction="column" gap="lg" className="payment-gateway-site-step">
			<Text>
				{ createInterpolateElement(
					__( 'If you don’t see the site in the list, <a>connect it first</a>.' ),
					{ a: <RouterLink to="/sites" onClick={ onSitesLinkClick } /> }
				) }
			</Text>
			<DataViews< ManagedSite >
				data={ data }
				getItemId={ ( item ) => String( item.blogId ) }
				paginationInfo={ paginationInfo }
				fields={ fields }
				view={ view }
				onChangeView={ setView }
				isLoading={ isLoading }
				searchLabel={ __( 'Search by site' ) }
				defaultLayouts={ { table: {} } }
			/>
			{ /* Below the list, so picking a site doesn’t move the options. */ }
			{ hasOtherGateway && <SecondGatewayNotice gateway={ gateway } /> }
		</Stack>
	);
}
