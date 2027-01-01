import type { NetworkSite, NetworkSnapshot, Topic } from './types';

export interface NetworkIndex {
	byId: Map< number, NetworkSite >;
	inbound: Map< number, number[] >;
}

export interface AgentLink {
	name: string;
	url: string;
}

export interface AgentSummary {
	heading: string;
	paragraphs: string[];
	linksLabel: string;
	links: AgentLink[];
	benefits: string[];
	text: string;
}

const BENEFITS = [
	'Readers across the network can find and follow you through related sites and topics.',
	'Your posts surface in the Reader and Discover for people who follow similar topics.',
	'Sites hosted on WordPress.com are plugged into the network directly, with no plugin to maintain.',
	'You can promote your best posts across the network with Blaze.',
];

const formatNumber = ( value: number ) => new Intl.NumberFormat( 'en' ).format( value );

export function buildIndex( snapshot: NetworkSnapshot ): NetworkIndex {
	const byId = new Map( snapshot.sites.map( ( site ) => [ site.id, site ] ) );
	const inbound = new Map< number, number[] >();
	for ( const site of snapshot.sites ) {
		for ( const id of site.links ) {
			inbound.set( id, [ ...( inbound.get( id ) ?? [] ), site.id ] );
		}
	}
	return { byId, inbound };
}

const toLinks = ( sites: NetworkSite[] ): AgentLink[] =>
	sites.map( ( site ) => ( { name: site.name, url: site.url } ) );

const finish = (
	heading: string,
	paragraphs: string[],
	linksLabel: string,
	links: AgentLink[]
): AgentSummary => {
	const text = [
		heading,
		'',
		...paragraphs,
		'',
		`${ linksLabel }:`,
		...links.map( ( link ) => `- ${ link.name }: ${ link.url }` ),
		'',
		'Benefits of being on the WordPress.com network:',
		...BENEFITS.map( ( benefit ) => `- ${ benefit }` ),
	].join( '\n' );
	return { heading, paragraphs, linksLabel, links, benefits: BENEFITS, text };
};

export function describeSite( site: NetworkSite, index: NetworkIndex ): AgentSummary {
	const outbound = site.links;
	const recommendedBy = index.inbound.get( site.id ) ?? [];
	const connected = new Set( [ ...outbound, ...recommendedBy ] );
	const topics = [ ...new Set( [ ...site.cats, ...site.topTags ] ) ].slice( 0, 6 );
	const followers = site.followers ?? 0;
	const related = [ ...connected ]
		.map( ( id ) => index.byId.get( id ) )
		.filter( ( other ): other is NetworkSite => !! other )
		.sort( ( a, b ) => ( b.followers ?? 0 ) - ( a.followers ?? 0 ) )
		.slice( 0, 5 );

	return finish(
		site.name,
		[
			`${ site.name } is connected to ${ formatNumber( connected.size ) } other ${
				connected.size === 1 ? 'site' : 'sites'
			} on the WordPress.com network${
				topics.length ? ` that write about ${ topics.join( ', ' ) }` : ''
			}.`,
			`${ followers > 0 ? `It has ${ formatNumber( followers ) } followers and is` : 'It is' } strongly linked to by ${ formatNumber(
				recommendedBy.length
			) } ${ recommendedBy.length === 1 ? 'site' : 'sites' } through shared topics.`,
		],
		'Some of the connected sites',
		toLinks( related )
	);
}

export function describeTopic(
	topic: Topic,
	index: NetworkIndex,
	siteIds: number[] = topic.siteIds
): AgentSummary {
	const sites = siteIds
		.map( ( id ) => index.byId.get( id ) )
		.filter( ( site ): site is NetworkSite => !! site );
	const members = new Set( siteIds );
	let connections = 0;
	for ( const site of sites ) {
		connections += site.links.filter( ( id ) => members.has( id ) ).length;
	}
	const followers = sites.reduce( ( total, site ) => total + ( site.followers ?? 0 ), 0 );
	const top = [ ...sites ]
		.sort( ( a, b ) => ( b.followers ?? 0 ) - ( a.followers ?? 0 ) )
		.slice( 0, 5 );

	return finish(
		`#${ topic.name }`,
		[
			`${ formatNumber( sites.length ) } sites on the WordPress.com network write about ${
				topic.name
			}, with ${ formatNumber( connections ) } links between them.`,
			...( followers > 0
				? [ `Together they have ${ formatNumber( followers ) } followers.` ]
				: [] ),
		],
		'Leading sites',
		toLinks( top )
	);
}

export function buildTopics( snapshot: NetworkSnapshot, maxTags = 24 ): Topic[] {
	const groups = new Map< string, { kind: Topic[ 'kind' ]; ids: number[] } >();
	const add = ( kind: Topic[ 'kind' ], name: string, id: number ) => {
		const key = `${ kind }:${ name }`;
		const group = groups.get( key ) ?? { kind, ids: [] };
		group.ids.push( id );
		groups.set( key, group );
	};
	for ( const site of snapshot.sites ) {
		site.cats.forEach( ( cat ) => add( 'category', cat, site.id ) );
		site.topTags
			.filter( ( tag ) => ! snapshot.categories.includes( tag ) )
			.forEach( ( tag ) => add( 'tag', tag, site.id ) );
	}
	const byId = new Map( snapshot.sites.map( ( site ) => [ site.id, site ] ) );
	const topics: Topic[] = [];
	for ( const [ key, group ] of groups ) {
		if ( group.kind === 'tag' && group.ids.length < 3 ) {
			continue;
		}
		const members = group.ids.map( ( id ) => byId.get( id )! );
		const name = key.slice( key.indexOf( ':' ) + 1 );
		const core = members.filter( ( site ) => site.cats[ 0 ] === name );
		const focus = core.length >= 5 ? core : members;
		const x = focus.reduce( ( sum, site ) => sum + site.x, 0 ) / focus.length;
		const y = focus.reduce( ( sum, site ) => sum + site.y, 0 ) / focus.length;
		const distances = focus
			.map( ( site ) => Math.hypot( site.x - x, site.y - y ) )
			.sort( ( a, b ) => a - b );
		const extent = Math.max( 200, distances[ Math.floor( distances.length * 0.85 ) ] ?? 0 );
		let labelX = x;
		let labelY = y;
		if ( group.kind === 'tag' ) {
			const homes = new Map< string, number >();
			members.forEach( ( site ) =>
				homes.set( site.cats[ 0 ], ( homes.get( site.cats[ 0 ] ) ?? 0 ) + 1 )
			);
			const home = [ ...homes.entries() ].sort( ( a, b ) => b[ 1 ] - a[ 1 ] )[ 0 ][ 0 ];
			const inHome = members.filter( ( site ) => site.cats[ 0 ] === home );
			const angle = ( topics.length * 2.399 ) % ( Math.PI * 2 );
			labelX =
				inHome.reduce( ( sum, site ) => sum + site.x, 0 ) / inHome.length + Math.cos( angle ) * 260;
			labelY =
				inHome.reduce( ( sum, site ) => sum + site.y, 0 ) / inHome.length + Math.sin( angle ) * 260;
		}
		topics.push( {
			kind: group.kind,
			name: key.slice( key.indexOf( ':' ) + 1 ),
			siteIds: group.ids,
			x,
			y,
			extent,
			labelX,
			labelY,
		} );
	}
	const categories = topics.filter( ( topic ) => topic.kind === 'category' );
	const tags = topics
		.filter( ( topic ) => topic.kind === 'tag' )
		.sort( ( a, b ) => b.siteIds.length - a.siteIds.length )
		.slice( 0, maxTags );
	return [ ...categories, ...tags ];
}

export function describeNetwork( snapshot: NetworkSnapshot ): AgentSummary {
	const sites = snapshot.sites;
	const links = sites.reduce( ( total, site ) => total + site.links.length, 0 );
	const followers = sites.reduce( ( total, site ) => total + ( site.followers ?? 0 ), 0 );
	const top = [ ...sites ]
		.sort( ( a, b ) => ( b.followers ?? 0 ) - ( a.followers ?? 0 ) )
		.slice( 0, 5 );

	return finish(
		'The WordPress.com network',
		[
			`${ formatNumber( sites.length ) } sites across ${ formatNumber(
				snapshot.categories.length
			) } topics are mapped on the WordPress.com network, with ${ formatNumber( links ) } links between them.`,
			...( followers > 0
				? [ `Together they have ${ formatNumber( followers ) } followers.` ]
				: [] ),
		],
		'Leading sites',
		toLinks( top )
	);
}

export function topicStats( topic: Topic, index: NetworkIndex ) {
	const members = new Set( topic.siteIds );
	let links = 0;
	let followers = 0;
	for ( const id of topic.siteIds ) {
		const site = index.byId.get( id );
		if ( site ) {
			followers += site.followers ?? 0;
			links += site.links.filter( ( other ) => members.has( other ) ).length;
		}
	}
	return { sites: topic.siteIds.length, followers, links };
}

interface DocumentSite {
	name: string;
	url: string;
	followers: number;
	topics: string[];
}

export interface NetworkDocument {
	title: string;
	summary: { sites: number; topics: number; links: number; followers: number };
	topics: Array< { name: string; sites: number; followers: number; leading: DocumentSite[] } >;
	leadingSites: DocumentSite[];
	benefits: string[];
	join: { migrate: string; start: string; jetpack: string; learnMore: string };
	notes: string[];
}

const toDocumentSite = ( site: NetworkSite ): DocumentSite => ( {
	name: site.name,
	url: site.url,
	followers: site.followers ?? 0,
	topics: site.cats,
} );

export function buildNetworkDocument( snapshot: NetworkSnapshot ): NetworkDocument {
	const byFollowers = [ ...snapshot.sites ].sort(
		( a, b ) => ( b.followers ?? 0 ) - ( a.followers ?? 0 )
	);
	return {
		title: 'The WordPress.com network',
		summary: {
			sites: snapshot.sites.length,
			topics: snapshot.categories.length,
			links: snapshot.sites.reduce( ( total, site ) => total + site.links.length, 0 ),
			followers: snapshot.sites.reduce( ( total, site ) => total + ( site.followers ?? 0 ), 0 ),
		},
		topics: snapshot.categories.map( ( name ) => {
			const members = byFollowers.filter( ( site ) => site.cats.includes( name ) );
			return {
				name,
				sites: members.length,
				followers: members.reduce( ( total, site ) => total + ( site.followers ?? 0 ), 0 ),
				leading: members.slice( 0, 5 ).map( toDocumentSite ),
			};
		} ),
		leadingSites: byFollowers.slice( 0, 15 ).map( toDocumentSite ),
		benefits: BENEFITS,
		join: {
			migrate: '/setup/site-migration',
			start: '/start',
			jetpack: '/jetpack/connect',
			learnMore: '/discover-our-network/join',
		},
		notes: [
			'This is a sample of public WordPress.com sites, not the whole network.',
			'Links between sites are based on shared topics.',
			'Follower counts are subscriber counts where available.',
		],
	};
}

const siteLine = ( site: DocumentSite ) =>
	`- [${ site.name }](${ site.url }) - ${ formatNumber( site.followers ) } followers`;

export function networkMarkdown( doc: NetworkDocument ): string {
	const { summary } = doc;
	return [
		`# ${ doc.title }`,
		'',
		`${ formatNumber( summary.sites ) } sites across ${ formatNumber(
			summary.topics
		) } topics are mapped on the WordPress.com network, with ${ formatNumber(
			summary.links
		) } links between them and ${ formatNumber( summary.followers ) } followers in total.`,
		'',
		'## Leading sites',
		...doc.leadingSites.map( siteLine ),
		'',
		'## Topics',
		...doc.topics.flatMap( ( topic ) => [
			`### ${ topic.name }`,
			`${ formatNumber( topic.sites ) } sites, ${ formatNumber( topic.followers ) } followers. Leading sites:`,
			...topic.leading.map( siteLine ),
			'',
		] ),
		'## Benefits of being in the network',
		...doc.benefits.map( ( benefit ) => `- ${ benefit }` ),
		'',
		'## Join the network',
		`- Move an existing site to WordPress.com: ${ doc.join.migrate }`,
		`- Start a new site: ${ doc.join.start }`,
		`- Connect a site with Jetpack: ${ doc.join.jetpack }`,
		`- How the network helps your site: ${ doc.join.learnMore }`,
		'',
		'## Notes',
		...doc.notes.map( ( note ) => `- ${ note }` ),
		'',
	].join( '\n' );
}
