import { getCurrencyObject } from '@automattic/number-formatters';
import { Stack } from '@wordpress/ui';
import clsx from 'clsx';
import { Text } from '../text';

import './style.scss';

function Currency( { symbol, discounted }: { symbol: string; discounted: boolean } ) {
	return (
		<Text
			tone={ discounted ? 'muted' : undefined }
			className={ clsx( 'dashboard-price-display__currency', { 'is-discounted': discounted } ) }
		>
			{ symbol }
		</Text>
	);
}

export function PriceDisplay( {
	price,
	currency,
	discounted = false,
}: {
	price: number;
	currency: string;
	discounted?: boolean;
} ) {
	const priceObj = getCurrencyObject( price, currency );

	return (
		<Stack
			gap={ discounted ? undefined : 'xs' }
			align="flex-start"
			justify="flex-start"
			className={ clsx( 'dashboard-price-display', { 'is-discounted': discounted } ) }
		>
			{ priceObj.symbolPosition === 'before' ? (
				<Currency symbol={ priceObj.symbol } discounted={ discounted } />
			) : null }
			<Text
				tone={ discounted ? 'muted' : undefined }
				render={ discounted ? <s /> : undefined }
				className={ clsx( 'dashboard-price-display__amount', { 'is-discounted': discounted } ) }
			>
				{ priceObj.integer }
				{ /* Wrap in span; avoids a Google Translate DOM crash (react/react#11538) */ }
				{ priceObj.hasNonZeroFraction && <span>{ priceObj.fraction }</span> }
			</Text>
			{ priceObj.symbolPosition === 'after' ? (
				<Currency symbol={ priceObj.symbol } discounted={ discounted } />
			) : null }
		</Stack>
	);
}
