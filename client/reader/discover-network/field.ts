export interface FieldStar {
	key: string;
	x: number;
	y: number;
	opacity: number;
	link: { x: number; y: number } | null;
}

const BASE_CELL = 320;
const MAX_CELLS = 1600;

function hash( x: number, y: number, salt: number ) {
	let h = Math.imul( x, 374761393 ) ^ Math.imul( y, 668265263 ) ^ Math.imul( salt, 2147483647 );
	h = Math.imul( h ^ ( h >>> 13 ), 1274126177 );
	return ( ( h ^ ( h >>> 16 ) ) >>> 0 ) / 4294967296;
}

function starIn( cx: number, cy: number, cell: number ) {
	return {
		x: ( cx + hash( cx, cy, 1 ) ) * cell,
		y: ( cy + hash( cx, cy, 2 ) ) * cell,
	};
}

/**
 * A deterministic, endless field of faint stars and links, so the map reads as
 * the visible part of a much larger network. Cells are generated on demand
 * for whatever part of the world is on screen.
 */
export function getFieldStars(
	viewport: { x: number; y: number; k: number },
	width: number,
	height: number
): FieldStar[] {
	const halfW = width / 2 / viewport.k;
	const halfH = height / 2 / viewport.k;
	let cell = BASE_CELL;
	while ( ( ( halfW * 2 ) / cell + 2 ) * ( ( halfH * 2 ) / cell + 2 ) > MAX_CELLS ) {
		cell *= 2;
	}
	const minX = Math.floor( ( viewport.x - halfW ) / cell ) - 1;
	const maxX = Math.ceil( ( viewport.x + halfW ) / cell ) + 1;
	const minY = Math.floor( ( viewport.y - halfH ) / cell ) - 1;
	const maxY = Math.ceil( ( viewport.y + halfH ) / cell ) + 1;

	const stars: FieldStar[] = [];
	for ( let cx = minX; cx <= maxX; cx++ ) {
		for ( let cy = minY; cy <= maxY; cy++ ) {
			if ( hash( cx, cy, 3 ) < 0.15 ) {
				continue;
			}
			const { x, y } = starIn( cx, cy, cell );
			const wantsLink = hash( cx, cy, 4 ) < 0.6;
			const neighbour =
				hash( cx, cy, 5 ) < 0.5 ? starIn( cx + 1, cy, cell ) : starIn( cx, cy + 1, cell );
			stars.push( {
				key: `${ cell }:${ cx }:${ cy }`,
				x,
				y,
				opacity: 0.35 + hash( cx, cy, 6 ) * 0.5,
				link: wantsLink ? neighbour : null,
			} );
		}
	}
	return stars;
}
