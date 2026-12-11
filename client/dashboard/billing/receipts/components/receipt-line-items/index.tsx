import { countryListQuery } from '@automattic/api-queries';
import { formatCurrency } from '@automattic/number-formatters';
import { useSuspenseQuery } from '@tanstack/react-query';
import {
	__experimentalText as Text,
	__experimentalVStack as VStack,
	__experimentalHStack as HStack,
} from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import Divider from '../../../../components/divider';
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
		<VStack spacing={ 4 } alignment="flex-start">
			<Text weight={ 500 } size={ 15 }>
				{ __( 'Order summary' ) }
			</Text>
			<VStack className="receipt-table">
				<HStack justify="space-between" className="receipt-table-header">
					<Text upperCase variant="muted" size={ 11 }>
						{ __( 'Description' ) }
					</Text>
					<Text upperCase variant="muted" size={ 11 }>
						{ __( 'Amount' ) }
					</Text>
				</HStack>
				<Divider />
				<VStack className="receipt-table-body">
					<VStack spacing={ 4 }>
						{ groupedItems.map( ( item ) => (
							<ReceiptLineItem key={ item.id } item={ item } receipt={ receipt } />
						) ) }
					</VStack>
					{ ( transactionIncludesTax( receipt ) || hasBusinessUseTaxDetails( receipt ) ) && (
						<VStack className="receipt-tax-row">
							{ receipt.tax_breakdown && receipt.tax_breakdown.length > 0 ? (
								receipt.tax_breakdown.map( ( entry ) => (
									<HStack key={ entry.label } justify="space-between">
										<Text>{ `${ entry.label } ${ entry.rate_display }` }</Text>
										<Text>
											{ formatCurrency( entry.local_tax_collected_integer, receipt.currency, {
												isSmallestUnit: true,
												stripZeros: true,
											} ) }
										</Text>
									</HStack>
								) )
							) : (
								<HStack justify="space-between">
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
								</HStack>
							) }
						</VStack>
					) }
				</VStack>
				<Divider />
				<VStack className="receipt-total-row">
					<HStack justify="space-between">
						<Text weight={ 500 }>{ __( 'Total paid:' ) }</Text>
						<Text weight={ 500 }>{ formatReceiptAmount( receipt ) }</Text>
					</HStack>
				</VStack>
			</VStack>
		</VStack>
	);
}
