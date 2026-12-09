import { useEffect, useState } from 'react';
import type { ResponseCartProduct } from '@automattic/shopping-cart';

const LEAVE_MS = 250;

export interface Row {
	product: ResponseCartProduct;
	isLeaving: boolean;
	/** Added after the page loaded, so it grows in. */
	isNew?: boolean;
}

/**
 * The cart's items, plus any just removed, kept in their place a moment
 * longer so they can fold away instead of vanishing. Worked out while
 * rendering, so a removed row is never missing for a render in between.
 */
export function useRowsWithLeaving(
	products: ResponseCartProduct[],
	getKey: ( product: ResponseCartProduct ) => string
): Row[] {
	const [ rows, setRows ] = useState< Row[] >( () =>
		products.map( ( product ) => ( { product, isLeaving: false } ) )
	);
	const [ lastProducts, setLastProducts ] = useState( products );

	// Rows keep the order they first appeared in, and an item added since
	// joins at the end, whatever order the cart returns them in.
	if ( products !== lastProducts ) {
		const byKey = new Map( products.map( ( product ) => [ getKey( product ), product ] ) );
		const next: Row[] = rows.map( ( row ) => {
			const product = byKey.get( getKey( row.product ) );
			return product ? { ...row, product, isLeaving: false } : { ...row, isLeaving: true };
		} );
		const shown = new Set( rows.map( ( row ) => getKey( row.product ) ) );
		products
			.filter( ( product ) => ! shown.has( getKey( product ) ) )
			.forEach( ( product ) => next.push( { product, isLeaving: false, isNew: true } ) );
		setLastProducts( products );
		setRows( next );
	}

	const hasLeaving = rows.some( ( row ) => row.isLeaving );
	useEffect( () => {
		if ( ! hasLeaving ) {
			return;
		}
		const timer = window.setTimeout(
			() => setRows( ( current ) => current.filter( ( row ) => ! row.isLeaving ) ),
			LEAVE_MS
		);
		return () => window.clearTimeout( timer );
	}, [ hasLeaving ] );

	return rows;
}
