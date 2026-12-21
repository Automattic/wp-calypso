import { formatCurrency } from '@automattic/number-formatters';
import { __experimentalText as Text } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { Badge, Stack } from '@wordpress/ui';
import type { ProductPriceInfo } from '../../utils/product-pricing';

interface ProductPriceProps {
	priceInfo: ProductPriceInfo;
	currency: string;
	size?: 'default' | 'large';
}

export default function ProductPrice( {
	priceInfo,
	currency,
	size = 'default',
}: ProductPriceProps ) {
	if ( priceInfo.isFree ) {
		return (
			<Text weight={ 600 } size={ size === 'large' ? 24 : undefined }>
				{ __( 'Free' ) }
			</Text>
		);
	}

	return (
		<Stack gap="sm" align="baseline" justify="flex-start" wrap="wrap">
			<Text weight={ 600 } size={ size === 'large' ? 24 : undefined }>
				{ formatCurrency( priceInfo.price, currency ) }
			</Text>
			{ priceInfo.regularPrice !== undefined && (
				<Text variant="muted">
					<s>{ formatCurrency( priceInfo.regularPrice, currency ) }</s>
				</Text>
			) }
			<Text variant="muted">{ priceInfo.intervalLabel }</Text>
			{ priceInfo.discountPercentage > 0 && (
				<Badge intent="stable">
					{ sprintf(
						/* translators: %d is the discount percentage. */
						__( 'Save %d%%' ),
						priceInfo.discountPercentage
					) }
				</Badge>
			) }
		</Stack>
	);
}
