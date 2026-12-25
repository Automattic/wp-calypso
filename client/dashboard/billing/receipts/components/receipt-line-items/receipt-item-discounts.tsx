import { formatCurrency } from '@automattic/number-formatters';
import { Flex } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { Text } from '../../../../components/text';
import { doesIntroductoryOfferHaveDifferentTermLengthThanProduct } from '../../utils';
import {
	areReceiptItemDiscountsAccurate,
	filterCostOverridesForReceiptItem,
} from './cost-overrides';
import type { ReceiptItem } from '@automattic/api-core';

import './receipt-item-discounts.scss';

export default function ReceiptItemDiscounts( {
	item,
	receiptDate,
}: {
	item: ReceiptItem;
	receiptDate: string;
} ) {
	const shouldShowDiscount = areReceiptItemDiscountsAccurate( receiptDate );

	return (
		<ul className="receipt-discount-list">
			{ filterCostOverridesForReceiptItem( item ).map( ( costOverride ) => {
				const formattedDiscountAmount =
					shouldShowDiscount && costOverride.discountAmount
						? formatCurrency( -costOverride.discountAmount, item.currency, {
								isSmallestUnit: true,
								stripZeros: true,
							} )
						: '';

				if (
					doesIntroductoryOfferHaveDifferentTermLengthThanProduct(
						item.cost_overrides,
						item.introductory_offer_terms,
						item.months_per_renewal_interval
					)
				) {
					return (
						<li key={ costOverride.humanReadableReason }>
							<Flex justify="space-between">
								<Text>{ costOverride.humanReadableReason }</Text>
								{ item.introductory_offer_terms?.enabled && (
									<Text>
										{ sprintf(
											/* translators: %s: formatted price */
											__( 'Amount paid in transaction: %s' ),
											formatCurrency( item.amount_integer, item.currency, {
												isSmallestUnit: true,
												stripZeros: true,
											} )
										) }
									</Text>
								) }
							</Flex>
						</li>
					);
				}

				return (
					<li key={ costOverride.humanReadableReason }>
						<Flex justify="space-between">
							<Text>{ costOverride.humanReadableReason }</Text>
							<Text>{ formattedDiscountAmount }</Text>
						</Flex>
					</li>
				);
			} ) }
		</ul>
	);
}
