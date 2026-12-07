export type MergePost = { title: string; blocks: string[] };

const sameBlocks = ( a: string[], b: string[] ) =>
	a.length === b.length && a.every( ( block, i ) => block === b[ i ] );

function applyEdits(
	base: string[],
	edits: string[],
	target: string[],
	keepUnmatched: boolean,
	ours: ( i: number ) => string[] = () => []
) {
	const result = [ ...target ];
	const used = new Set< number >();
	const inserts: [ number, string ][] = [];
	let position = 0;
	const find = ( matches: ( block: string ) => boolean ) => {
		const free = ( j: number ) => ! used.has( j ) && matches( result[ j ] );
		const next = result.findIndex( ( block, j ) => j >= position && free( j ) );
		return next >= 0 ? next : result.findIndex( ( block, j ) => free( j ) );
	};
	base.forEach( ( block, i ) => {
		let found = find( ( other ) => other === block );
		if ( found < 0 && edits[ i ] !== block ) {
			found = find( ( other ) => other === edits[ i ] );
			if ( found < 0 ) {
				found = find( ( other ) => ours( i ).includes( other ) );
			}
		}
		if ( found >= 0 ) {
			result[ found ] = edits[ i ];
			used.add( found );
			position = found + 1;
		} else if ( keepUnmatched && edits[ i ] !== block ) {
			inserts.push( [ position, edits[ i ] ] );
		}
	} );
	inserts
		.reverse()
		.sort( ( a, b ) => b[ 0 ] - a[ 0 ] )
		.forEach( ( [ at, block ] ) => result.splice( at, 0, block ) );
	return result;
}

function range( base: string[], next: string[] ) {
	let start = 0;
	while ( start < base.length && start < next.length && base[ start ] === next[ start ] ) {
		start++;
	}
	let end = base.length;
	let nextEnd = next.length;
	while ( end > start && nextEnd > start && base[ end - 1 ] === next[ nextEnd - 1 ] ) {
		end--;
		nextEnd--;
	}
	return { start, end, blocks: next.slice( start, nextEnd ) };
}

export function mergePost(
	base: MergePost,
	local: MergePost,
	remote: MergePost,
	sent?: MergePost
): MergePost & { conflict?: true } {
	const title = local.title === base.title ? remote.title : local.title;
	let blocks: string[];
	if ( sameBlocks( local.blocks, remote.blocks ) ) {
		blocks = local.blocks;
	} else if ( sameBlocks( local.blocks, base.blocks ) ) {
		blocks = remote.blocks;
	} else if (
		sameBlocks( remote.blocks, base.blocks ) ||
		( sent && sameBlocks( remote.blocks, sent.blocks ) )
	) {
		blocks = local.blocks;
	} else if ( local.blocks.length === base.blocks.length ) {
		const ours = ( i: number ) => {
			if ( sent?.blocks.length === base.blocks.length ) {
				return sent.blocks[ i ] === base.blocks[ i ] ? [] : [ sent.blocks[ i ] ];
			}
			return sent?.blocks.filter( ( block ) => ! base.blocks.includes( block ) ) ?? [];
		};
		blocks = applyEdits( base.blocks, local.blocks, remote.blocks, true, ours );
	} else if ( remote.blocks.length === base.blocks.length ) {
		blocks = applyEdits( base.blocks, remote.blocks, local.blocks, false );
	} else {
		const first = range( base.blocks, local.blocks );
		const second = range( base.blocks, remote.blocks );
		if ( first.end > second.start && second.end > first.start ) {
			return { title, blocks: local.blocks, conflict: true };
		}
		blocks = [ ...base.blocks ];
		for ( const change of [ second, first ].sort(
			( a, b ) => b.start - a.start || b.end - a.end
		) ) {
			blocks.splice( change.start, change.end - change.start, ...change.blocks );
		}
	}
	return { title, blocks };
}
