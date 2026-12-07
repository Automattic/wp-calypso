import {
	buildIndex,
	buildNetworkDocument,
	buildTopics,
	describeSite,
	describeTopic,
	networkMarkdown,
} from '../agent';
import type { NetworkSite, NetworkSnapshot } from '../types';

const site = (
	id: number,
	followers: number,
	links: number[],
	cats = [ 'writing' ]
): NetworkSite => ( {
	id,
	name: `Site ${ id }`,
	url: `https://site${ id }.example`,
	host: `site${ id }.example`,
	likes: 0,
	followers,
	cats,
	topTags: [ 'essays', 'memoir' ],
	sample: { title: '', url: '', image: '' },
	x: id * 10,
	y: 0,
	links,
} );

const snapshot: NetworkSnapshot = {
	categories: [ 'writing', 'poetry' ],
	hubs: {},
	sites: [ site( 1, 100, [ 2, 3 ] ), site( 2, 50, [ 1 ] ), site( 3, 10, [], [ 'poetry' ] ) ],
};

describe( 'agent summaries', () => {
	it( 'counts connections and recommendations for a site', () => {
		const index = buildIndex( snapshot );
		const summary = describeSite( snapshot.sites[ 0 ], index );
		expect( summary.paragraphs[ 0 ] ).toContain( 'connected to 2 other sites' );
		expect( summary.paragraphs[ 1 ] ).toContain( '100 followers' );
		expect( summary.paragraphs[ 1 ] ).toContain( 'linked to by 1 site' );
		expect( summary.links.map( ( link ) => link.name ) ).toEqual( [ 'Site 2', 'Site 3' ] );
		expect( summary.text ).toContain( 'https://site2.example' );
	} );

	it( 'summarises a topic', () => {
		const topics = buildTopics( snapshot );
		const writing = topics.find( ( topic ) => topic.name === 'writing' )!;
		const summary = describeTopic( writing, buildIndex( snapshot ) );
		expect( summary.paragraphs[ 0 ] ).toContain( '2 sites' );
		expect( summary.paragraphs[ 1 ] ).toContain( '150 followers' );
	} );

	it( 'only keeps tags shared by several sites', () => {
		const topics = buildTopics( snapshot );
		expect( topics.some( ( topic ) => topic.kind === 'tag' && topic.name === 'essays' ) ).toBe(
			true
		);
		expect( topics.some( ( topic ) => topic.kind === 'tag' && topic.name === 'writing' ) ).toBe(
			false
		);
	} );
} );

describe( 'network document', () => {
	it( 'builds markdown and JSON-ready data from the snapshot', () => {
		const snapshot = {
			categories: [ 'health' ],
			hubs: {},
			sites: [
				{
					id: 1,
					name: 'Alpha',
					url: 'https://alpha.example',
					host: 'alpha.example',
					likes: 1,
					followers: 10,
					cats: [ 'health' ],
					topTags: [],
					sample: { title: '', url: '', image: '' },
					x: 0,
					y: 0,
					links: [],
				},
			],
		};
		const doc = buildNetworkDocument( snapshot );
		expect( doc.summary.sites ).toBe( 1 );
		expect( doc.topics[ 0 ].leading[ 0 ].name ).toBe( 'Alpha' );
		expect( networkMarkdown( doc ) ).toContain( '[Alpha](https://alpha.example)' );
	} );
} );
