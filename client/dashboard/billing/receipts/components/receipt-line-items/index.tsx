import { countryListQuery } from '@automattic/api-queries';
import { formatCurrency } from '@automattic/number-formatters';
import { useSuspenseQuery } from '@tanstack/react-query';
import { __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import Divider from '../../../../components/divider';
import { Text } from '../../../../components/text';
import { getTaxName } from '../../../tax-details/utils';
import {
	formatReceiptAmount,
	formatReceiptTaxAmount,
	getBusinessTaxSuffixLabel,
	groupDomainProducts,
	hasBusinessUseTaxDetails,
	transactionIncludesTax,
} from '../../utils';
import ReceiptLineItem from './receipt-line-item';
import type { Receipt } from '@automattic/api-core';

import './style.scss';

export default function ReceiptLineItems( { receipt }: { receipt: Receipt } ) {
	const groupedItems = groupDomainProducts( receipt.items );
	const { data: countryList } = useSuspenseQuery( countryListQuery() );
	const taxName = getTaxName( countryList, receipt.tax_country_code );
	const taxLabel = taxName ?? __( 'Tax' );
	const businessTaxSuffixLabel = getBusinessTaxSuffixLabel( receipt );

	return (
		<Stack direction="column" gap="lg" align="flex-start">
			<Text variant="heading-lg">{ __( 'Order summary' ) }</Text>
			<Stack direction="column" gap="sm" className="receipt-table">
				<Stack gap="sm" align="center" justify="space-between" className="receipt-table-header">
					<Text variant="heading-sm" tone="muted">
						{ __( 'Description' ) }
					</Text>
					<Text variant="heading-sm" tone="muted">
						{ __( 'Amount' ) }
					</Text>
				</Stack>
				<Divider />
				<Stack direction="column" gap="sm" className="receipt-table-body">
					<Stack direction="column" gap="lg">
						{ groupedItems.map( ( item ) => (
							<ReceiptLineItem key={ item.id } item={ item } receipt={ receipt } />
						) ) }
					</Stack>
					{ ( transactionIncludesTax( receipt ) || hasBusinessUseTaxDetails( receipt ) ) && (
						<Stack direction="column" gap="sm" className="receipt-tax-row">
							{ receipt.tax_breakdown && receipt.tax_breakdown.length > 0 ? (
								receipt.tax_breakdown.map( ( entry ) => (
									<Stack gap="sm" align="center" justify="space-between" key={ entry.label }>
										<Text>{ `${ entry.label } ${ entry.rate_display }` }</Text>
										<Text>
											{ formatCurrency( entry.local_tax_collected_integer, receipt.currency, {
												isSmallestUnit: true,
												stripZeros: true,
											} ) }
										</Text>
									</Stack>
								) )
							) : (
								<Stack gap="sm" align="center" justify="space-between">
									<Text>
										{ taxLabel }
										{ businessTaxSuffixLabel && (
											<>
												{ ' (' }
												<em>{ businessTaxSuffixLabel }</em>)
											</>
										) }
									</Text>
									<Text>{ formatReceiptTaxAmount( receipt ) }</Text>
								</Stack>
							) }
						</Stack>
					) }
				</Stack>
				<Divider />
				<Stack direction="column" gap="sm" className="receipt-total-row">
					<Stack gap="sm" align="center" justify="space-between">
						<Text variant="heading-md">{ __( 'Total paid:' ) }</Text>
						<Text variant="heading-md">{ formatReceiptAmount( receipt ) }</Text>
					</Stack>
				</Stack>
			</Stack>
		</Stack>
	);
}
