import type { NetworkSite, NetworkSnapshot, Viewport } from './types';

export const MIN_ZOOM = 0.04;
export const MAX_ZOOM = 2.5;
const MARGIN = 160;
const MAX_VISIBLE = 140;

export function getVisibleSites(
	snapshot: NetworkSnapshot,
	viewport: Viewport,
	width: number,
	height: number,
	selected: NetworkSite | null,
	focus?: Set< number >
): NetworkSite[] {
	const halfW = width / ( 2 * viewport.k ) + MARGIN;
	const halfH = height / ( 2 * viewport.k ) + MARGIN;
	const inView = snapshot.sites.filter(
		( site ) => Math.abs( site.x - viewport.x ) < halfW && Math.abs( site.y - viewport.y ) < halfH
	);

	const perCategoryBudget = Math.round( viewport.k * viewport.k * 14 ) + 4;
	const taken = new Map< string, number >();
	const result = new Map< number, NetworkSite >();

	for ( const site of [ ...inView ].sort( ( a, b ) => b.likes - a.likes ) ) {
		if ( result.size >= MAX_VISIBLE ) {
			break;
		}
		const home = site.cats[ 0 ];
		const count = taken.get( home ) ?? 0;
		if ( count < perCategoryBudget ) {
			taken.set( home, count + 1 );
			result.set( site.id, site );
		}
	}

	if ( focus ) {
		for ( const site of snapshot.sites ) {
			if ( focus.has( site.id ) && result.size < MAX_VISIBLE * 2 ) {
				result.set( site.id, site );
			}
		}
	}

	if ( selected ) {
		const byId = new Map( snapshot.sites.map( ( site ) => [ site.id, site ] ) );
		result.set( selected.id, selected );
		for ( const id of selected.links ) {
			const neighbour = byId.get( id );
			if ( neighbour ) {
				result.set( id, neighbour );
			}
		}
	}

	return [ ...result.values() ];
}
