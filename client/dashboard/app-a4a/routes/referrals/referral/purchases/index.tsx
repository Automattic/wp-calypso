import { agencyProductsQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { filterSortAndPaginate } from '@wordpress/dataviews';
import { __ } from '@wordpress/i18n';
import { useMemo, useState } from 'react';
import { useReferral } from '../../../../../agency/earn/referrals/hooks/use-referral';
import { getProductName } from '../../../../../agency/earn/referrals/lib/get-product-name';
import { getPurchaseTotal } from '../../../../../agency/earn/referrals/lib/get-purchase-total';
import { getActivePurchases } from '../../../../../agency/earn/referrals/lib/referral-orders';
import ReferralNotFound from '../../../../../agency/earn/referrals/referral/not-found';
import { usePlacePurchaseActions } from '../../../../../agency/earn/referrals/referral/place-purchase';
import PurchaseSiteDetails from '../../../../../agency/earn/referrals/referral/purchase-site-details';
import { useLocale } from '../../../../../app/locale';
import { DataViews } from '../../../../../components/dataviews';
import { DataViewsCard } from '../../../../../components/dataviews-card';
import { PageHeader } from '../../../../../components/page-header';
import PageLayout from '../../../../../components/page-layout';
import { formatDate } from '../../../../../utils/datetime';
import type { ReferralPurchase } from '@automattic/api-core';
import type { Field, View } from '@wordpress/dataviews';

type PurchaseItem = ReferralPurchase & { _id: string };

const DEFAULT_VIEW: View = {
	type: 'table',
	page: 1,
	perPage: 20,
	titleField: 'product',
	fields: [ 'site', 'date', 'total' ],
};

export default function ReferralPurchasesScreen() {
	const locale = useLocale();
	const { referral, agencyId } = useReferral();
	const { data: products } = useQuery( agencyProductsQuery( agencyId ) );
	const [ view, setView ] = useState< View >( DEFAULT_VIEW );

	const items = useMemo< PurchaseItem[] >(
		() =>
			( referral ? getActivePurchases( referral ) : [] ).map( ( purchase, index ) => ( {
				...purchase,
				_id: `${ purchase.referral_id }-${ purchase.product_id }-${ index }`,
			} ) ),
		[ referral ]
	);

	const fields = useMemo< Field< PurchaseItem >[] >(
		() => [
			{
				id: 'product',
				label: __( 'Product details' ),
				enableHiding: false,
				enableSorting: false,
				getValue: ( { item } ) => getProductName( item, products ),
			},
			{
				id: 'site',
				label: __( 'Site details' ),
				enableHiding: false,
				enableSorting: false,
				getValue: ( { item } ) => item.site_assigned || item.status,
				render: ( { item } ) => <PurchaseSiteDetails purchase={ item } products={ products } />,
			},
			{
				id: 'date',
				label: __( 'Assigned on' ),
				enableHiding: false,
				enableSorting: false,
				getValue: ( { item } ) =>
					( item.license?.attached_at &&
						formatDate( new Date( item.license.attached_at ), locale ) ) ||
					'—',
			},
			{
				id: 'total',
				label: __( 'Total' ),
				enableHiding: false,
				enableSorting: false,
				getValue: ( { item } ) => getPurchaseTotal( item, products ) ?? '—',
			},
		],
		[ locale, products ]
	);

	const actions = usePlacePurchaseActions< PurchaseItem >( {
		products,
		clientEmail: referral?.client.email,
	} );

	const { data: paginatedItems, paginationInfo } = useMemo(
		() => filterSortAndPaginate( items, view, fields ),
		[ items, view, fields ]
	);

	if ( ! referral ) {
		return <ReferralNotFound />;
	}

	return (
		<PageLayout header={ <PageHeader title={ __( 'Purchases' ) } /> }>
			<DataViewsCard>
				<DataViews< PurchaseItem >
					data={ paginatedItems }
					fields={ fields }
					actions={ actions }
					view={ view }
					onChangeView={ setView }
					search={ false }
					getItemId={ ( item ) => item._id }
					defaultLayouts={ { table: { titleField: 'product' } } }
					paginationInfo={ paginationInfo }
				/>
			</DataViewsCard>
		</PageLayout>
	);
}
