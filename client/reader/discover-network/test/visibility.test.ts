import { getVisibleSites } from '../visibility';
import type { NetworkSite, NetworkSnapshot } from '../types';

const site = (
	id: number,
	x: number,
	y: number,
	likes: number,
	links: number[] = []
): NetworkSite => ( {
	id,
	name: `Site ${ id }`,
	url: `https://site${ id }.example`,
	host: `site${ id }.example`,
	likes,
	cats: [ 'writing' ],
	topTags: [],
	sample: { title: '', url: '', image: '' },
	x,
	y,
	links,
} );

const snapshot: NetworkSnapshot = {
	categories: [ 'writing' ],
	hubs: { writing: [ 0, 0 ] },
	sites: [ site( 1, 0, 0, 10, [ 3 ] ), site( 2, 50, 50, 5 ), site( 3, 5000, 5000, 1 ) ],
};

describe( 'getVisibleSites', () => {
	it( 'only returns sites inside the viewport', () => {
		const ids = getVisibleSites( snapshot, { x: 0, y: 0, k: 1 }, 800, 600, null ).map(
			( s ) => s.id
		);
		expect( ids ).toEqual( [ 1, 2 ] );
	} );

	it( 'loads in the sites a selected site links to, even off screen', () => {
		const ids = getVisibleSites(
			snapshot,
			{ x: 0, y: 0, k: 1 },
			800,
			600,
			snapshot.sites[ 0 ]
		).map( ( s ) => s.id );
		expect( ids ).toContain( 3 );
	} );

	it( 'thins out sites per category when zoomed out', () => {
		const crowded: NetworkSnapshot = {
			...snapshot,
			sites: Array.from( { length: 40 }, ( _, i ) => site( i + 1, i * 5, 0, i ) ),
		};
		const zoomedOut = getVisibleSites( crowded, { x: 0, y: 0, k: 0.25 }, 800, 600, null );
		expect( zoomedOut.length ).toBeLessThan( 10 );
	} );
} );
