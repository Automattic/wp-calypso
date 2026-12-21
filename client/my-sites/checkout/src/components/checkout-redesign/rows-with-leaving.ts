import { useEffect, useState } from 'react';

const LEAVE_MS = 250;

export interface Row< T > {
	item: T;
	isLeaving: boolean;
	/** Added after the page loaded, so it grows in. */
	isNew?: boolean;
}

/**
 * The cart's items, plus any just removed, kept in their place a moment
 * longer so they can fold away instead of vanishing. Worked out while
 * rendering, so a removed row is never missing for a render in between.
 */
export function useRowsWithLeaving< T >( items: T[], getKey: ( item: T ) => string ): Row< T >[] {
	const [ rows, setRows ] = useState< Row< T >[] >( () =>
		items.map( ( item ) => ( { item, isLeaving: false } ) )
	);
	const [ lastItems, setLastItems ] = useState( items );

	// Rows keep the order they first appeared in, and an item added since
	// joins at the end, whatever order the cart returns them in.
	if ( items !== lastItems ) {
		const byKey = new Map( items.map( ( item ) => [ getKey( item ), item ] ) );
		const next: Row< T >[] = rows.map( ( row ) => {
			const item = byKey.get( getKey( row.item ) );
			return item ? { ...row, item, isLeaving: false } : { ...row, isLeaving: true };
		} );
		const shown = new Set( rows.map( ( row ) => getKey( row.item ) ) );
		items
			.filter( ( item ) => ! shown.has( getKey( item ) ) )
			.forEach( ( item ) => next.push( { item, isLeaving: false, isNew: true } ) );
		setLastItems( items );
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
