import { useDomainRow } from '../checkout-redesign/cart-cards/domains-card';
import type { ReactNode } from 'react';

/** Under the preview's address: how long its domain is registered for, and what it costs. */
export function PreviewDomainTerms( {
	remove,
	...props
}: Parameters< typeof useDomainRow >[ 0 ] & { remove: ReactNode } ) {
	const { was, price, line, note, select } = useDomainRow( props );
	return (
		<div className="claim-preview-terms">
			<div className="claim-preview-terms__row">
				{ select || <span>{ note }</span> }
				<span className="claim-preview-terms__price">
					{ was && <s>{ was }</s> } { price }
				</span>
			</div>
			<div className="claim-preview-terms__row is-muted">
				<span>{ line }</span>
				{ remove }
			</div>
		</div>
	);
}
