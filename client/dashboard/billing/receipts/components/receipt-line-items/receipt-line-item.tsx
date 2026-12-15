import { formatCurrency, formatNumber } from '@automattic/number-formatters';
import { __experimentalText as Text } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { isAkismetPro500Plan } from '../../../../utils/akismet';
import {
	doesIntroductoryOfferHaveDifferentTermLengthThanProduct,
	getTransactionTermLabel,
	isTransactionJetpackSearch10kTier,
	renderJetpackSearch10kTierBreakdown,
	renderTransactionQuantitySummary,
} from '../../utils';
import DomainTransactionVolumeSummary from '../domain-transaction-volume-summary';
import { areReceiptItemDiscountsAccurate, getReceiptItemOriginalCost } from './cost-overrides';
import ReceiptItemDiscounts from './receipt-item-discounts';
import type { Receipt, ReceiptItem } from '@automattic/api-core';

export default function ReceiptLineItem( {
	item,
	receipt,
}: {
	item: ReceiptItem;
	receipt: Receipt;
} ) {
	const termLabel = getTransactionTermLabel( item );
	const isAkismet = item.licensed_quantity && isAkismetPro500Plan( item.wpcom_product_slug );
	const variationDisplay = isAkismet
		? sprintf(
				/* translators: 1: product name like "Akismet Pro", 2: formatted number of requests per month */
				__( '%1$s (%2$s requests/month)' ),
				item.variation.replace( /\s*\(.*$/, '' ).trim(),
				formatNumber( 500 * parseInt( String( item.licensed_quantity ) ) )
			)
		: item.variation;
	const shouldShowDiscount = areReceiptItemDiscountsAccurate( receipt.date );
	const subtotalInteger = shouldShowDiscount
		? getReceiptItemOriginalCost( item )
		: item.subtotal_integer;
	const formattedAmount = formatCurrency( subtotalInteger, item.currency, {
		isSmallestUnit: true,
		stripZeros: true,
	} );

	return (
		<Stack direction="column" gap="sm" className="receipt-line-item">
			<Stack gap="sm" align="flex-start" justify="space-between">
				<Stack direction="column" gap="sm" className="receipt-line-item-cell">
					<Stack direction="column" gap="xs" align="flex-start">
						<Text weight={ 500 }>
							{ variationDisplay } ({ item.type_localized.toLowerCase() })
						</Text>
						<Stack direction="column">
							{ termLabel && <Text>{ termLabel }</Text> }
							{ item.domain && <Text variant="muted">{ item.domain }</Text> }
							{ !! item.licensed_quantity && (
								<Text>{ renderTransactionQuantitySummary( item ) }</Text>
							) }
							{ isTransactionJetpackSearch10kTier( item ) && (
								<Text>{ renderJetpackSearch10kTierBreakdown( item, subtotalInteger ) }</Text>
							) }
							<DomainTransactionVolumeSummary item={ item } />
						</Stack>
					</Stack>
				</Stack>
				<Stack direction="column" gap="sm" className="receipt-line-item-cell-price">
					<Text>
						{ doesIntroductoryOfferHaveDifferentTermLengthThanProduct(
							item.cost_overrides,
							item.introductory_offer_terms,
							item.months_per_renewal_interval
						) ? (
							<s>{ formattedAmount }</s>
						) : (
							formattedAmount
						) }
					</Text>
				</Stack>
			</Stack>
			{ shouldShowDiscount && (
				<div className="receipt-discount-cell">
					<ReceiptItemDiscounts item={ item } receiptDate={ receipt.date } />
				</div>
			) }
		</Stack>
	);
}
