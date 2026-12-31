import { formatCurrency, formatNumber } from '@automattic/number-formatters';
import { __, sprintf } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { Text } from '../../../../components/text';
import { isAkismetPro500Plan } from '../../../../utils/akismet';
import { formatGiftTitle } from '../../../../utils/purchase';
import { formatGiftSentTo, GiftStatusBadge } from '../../../components/gift-purchase';
import {
	doesIntroductoryOfferHaveDifferentTermLengthThanProduct,
	getTransactionTermLabel,
	isGiftReceiptItem,
	isTransactionJetpackSearch10kTier,
	renderJetpackSearch10kTierBreakdown,
	renderTransactionQuantitySummary,
	shouldShowGiftStatus,
} from '../../utils';
import DomainTransactionVolumeSummary from '../domain-transaction-volume-summary';
import { areReceiptItemDiscountsAccurate, getReceiptItemOriginalCost } from './cost-overrides';
import ReceiptItemDiscounts from './receipt-item-discounts';
import type { Receipt, ReceiptItem } from '@automattic/api-core';

import './style.scss';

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
	const typeLabel = item.type_localized.toLowerCase();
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
						{ isGiftReceiptItem( receipt, item ) ? (
							<Stack gap="sm" align="center" wrap="wrap">
								<Text variant="heading-md" className="receipt-gift-screen-only">
									{ formatGiftTitle( variationDisplay, item.gift?.recipient_name ) } ({ typeLabel })
								</Text>
								<Text variant="heading-md" className="receipt-gift-print-only">
									{ formatGiftTitle( variationDisplay ) } ({ typeLabel })
								</Text>
								{ item.gift && shouldShowGiftStatus( item ) && (
									<span className="receipt-gift-screen-only">
										<GiftStatusBadge isClaimed={ item.gift.is_claimed } />
									</span>
								) }
							</Stack>
						) : (
							<Text variant="heading-md">
								{ variationDisplay } ({ typeLabel })
							</Text>
						) }
						<Stack direction="column">
							{ termLabel && <Text>{ termLabel }</Text> }
							{ item.gift?.recipient_email && (
								<Text tone="muted" className="receipt-gift-screen-only">
									{ formatGiftSentTo( item.gift.recipient_email ) }
								</Text>
							) }
							{ item.domain && <Text tone="muted">{ item.domain }</Text> }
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
