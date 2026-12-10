import { _n, sprintf } from '@wordpress/i18n';
import type { ReceiptItem } from '@automattic/api-core';

export default function DomainTransactionVolumeSummary( { item }: { item: ReceiptItem } ) {
	if ( ! item.volume ) {
		return null;
	}

	const isRenewal = 'recurring' === item.type;
	const volume = parseInt( String( item.volume ) );

	if ( 'wp-domains' !== item.product_slug || item.variation_slug === 'wp-domain-mapping' ) {
		return null;
	}

	if ( isRenewal ) {
		return (
			<em>
				{ sprintf(
					/* translators: %d: number of years */
					_n( 'Domain renewed for %d year', 'Domain renewed for %d years', volume ),
					volume
				) }
			</em>
		);
	}

	return (
		<em>
			{ sprintf(
				/* translators: %d: number of years */
				_n( 'Domain registered for %d year', 'Domain registered for %d years', volume ),
				volume
			) }
		</em>
	);
}
