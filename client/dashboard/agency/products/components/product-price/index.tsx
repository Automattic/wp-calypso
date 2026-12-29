import { formatCurrency } from '@automattic/number-formatters';
import { __, sprintf } from '@wordpress/i18n';
import { Badge, Stack } from '@wordpress/ui';
import { Text } from '../../../../components/text';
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
		return <Text variant={ size === 'large' ? 'heading-xl' : 'heading-md' }>{ __( 'Free' ) }</Text>;
	}

	return (
		<Stack gap="sm" align="baseline" justify="flex-start" wrap="wrap">
			<Text variant={ size === 'large' ? 'heading-xl' : 'heading-md' }>
				{ formatCurrency( priceInfo.price, currency ) }
			</Text>
			{ priceInfo.regularPrice !== undefined && (
				<Text tone="muted">
					<s>{ formatCurrency( priceInfo.regularPrice, currency ) }</s>
				</Text>
			) }
			<Text tone="muted">{ priceInfo.intervalLabel }</Text>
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
