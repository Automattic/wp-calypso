import { Icon, calendar, chevronDown } from '@wordpress/icons';
import clsx from 'clsx';
import { useDomainRow } from '../checkout-redesign/cart-cards/domains-card';

/**
 * Under the preview's address, in a box like it: how long its domain is registered
 * for, and what it costs today. The summary says what it renews at. The menu itself lies over the box, unseen,
 * so pressing anywhere opens it.
 */
export function PreviewDomainTerms( props: Parameters< typeof useDomainRow >[ 0 ] ) {
	const { was, price, line, note, length, select } = useDomainRow( props );
	return (
		<div className={ clsx( 'claim-preview-terms', select && 'has-menu' ) }>
			<Icon icon={ calendar } size={ 20 } />
			{ /* The menu's own options say the length and the price. */ }
			<span className="claim-preview-terms__text" aria-hidden={ !! select }>
				{ select ? length : ( note ?? line ) }
			</span>
			<span className="claim-preview-terms__price" aria-hidden={ !! select }>
				{ was && <s>{ was }</s> } { price }
			</span>
			{ select && <Icon icon={ chevronDown } size={ 20 } /> }
			{ select }
		</div>
	);
}
