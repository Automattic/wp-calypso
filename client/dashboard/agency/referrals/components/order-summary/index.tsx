import { Stack } from '@wordpress/ui';
import { Infotip } from '../../../../components/infotip';
import {
	getOrderProductNames,
	getOrderSummary,
	MAX_SUMMARY_PRODUCT_NAMES,
} from '../../utils/order-summary';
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
		<Stack gap="xs" align="center" render={ <span /> }>
			{ summary }
			<Infotip>
				{ names.map( ( name, index ) => (
					<div key={ index }>{ name }</div>
				) ) }
			</Infotip>
		</Stack>
	);
}
