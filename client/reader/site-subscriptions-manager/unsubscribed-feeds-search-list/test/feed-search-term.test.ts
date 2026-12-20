import { feedSearchTerm } from '../feed-search-term';

describe( 'feedSearchTerm', () => {
	const site = 'https://tools.tensorust.com';

	it.each( [
		[ 'research-watches', 'nasa-posts' ],
		[ 'research-watches', 'us-software-jobs' ],
		[ 'watch-card', 'w-0123456789abcdef0123456789abcdef' ],
	] )( 'finds the public RSS feed for %s and %s', ( path, id ) => {
		expect( feedSearchTerm( `${ site }/${ path }?id=${ id }&channel=workflow` ) ).toBe(
			`${ site }/watches/${ id }?format=rss`
		);
	} );

	it.each( [
		'',
		'jobs',
		'https://tools.tensorust.com.example.org/research-watches?id=nasa-posts',
		`${ site }/watches/nasa-posts?format=rss`,
		`${ site }/watch-card?id=nasa-posts#grant=private`,
		`${ site }/research-watches?id=nasa-posts&id=us-software-jobs`,
		`${ site }/research-watches?id=arbitrary`,
		`${ site }/research-watches?id=nasa-posts&days=30`,
	] )( 'preserves other search input (%s)', ( term ) => {
		expect( feedSearchTerm( term ) ).toBe( term );
	} );
} );
