import { Infotip } from '../../../../components/infotip';
import {
	getOrderProductNames,
	getOrderSummary,
	MAX_SUMMARY_PRODUCT_NAMES,
} from '../lib/get-order-summary';
import type { AgencyProduct, ReferralApiResponse } from '@automattic/api-core';

export default function OrderSummary( {
	order,
	products,
}: {
	order: ReferralApiResponse;
	products?: AgencyProduct[];
} ) {
	const summary = getOrderSummary( order, products );
	const names = getOrderProductNames( order, products );

	if ( names.length <= MAX_SUMMARY_PRODUCT_NAMES ) {
		return summary;
	}

	return (
		<Infotip title={ summary } description={ names.join( '\n' ) }>
			{ summary }
		</Infotip>
	);
}
