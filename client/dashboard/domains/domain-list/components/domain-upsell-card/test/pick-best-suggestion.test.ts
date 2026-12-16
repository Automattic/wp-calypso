import { pickBestSuggestion } from '../pick-best-suggestion';
import type { DomainSuggestion } from '@automattic/api-core';

const suggestion = ( domain_name: string ): DomainSuggestion =>
	( { domain_name, product_slug: 'domain_reg' } ) as DomainSuggestion;

describe( 'pickBestSuggestion', () => {
	test( 'returns undefined for an empty suggestions array', () => {
		expect( pickBestSuggestion( [], 'examplesite' ) ).toBeUndefined();
	} );

	test( 'returns undefined when suggestions is undefined', () => {
		expect( pickBestSuggestion( undefined, 'examplesite' ) ).toBeUndefined();
	} );

	test( 'picks the clean exact match over a higher-ranked mangled respelling', () => {
		const result = pickBestSuggestion(
			[ suggestion( 'ex-ample-site.com' ), suggestion( 'examplesite.net' ) ],
			'examplesite'
		);
		expect( result?.domain_name ).toBe( 'examplesite.net' );
	} );

	test( 'prefers the .com exact match when several exact matches exist', () => {
		const result = pickBestSuggestion(
			[
				suggestion( 'examplesite.net' ),
				suggestion( 'examplesite.com' ),
				suggestion( 'examplesite.org' ),
			],
			'examplesite'
		);
		expect( result?.domain_name ).toBe( 'examplesite.com' );
	} );

	test( 'returns the first exact match when none ends in .com', () => {
		const result = pickBestSuggestion(
			[ suggestion( 'examplesite.net' ), suggestion( 'examplesite.org' ) ],
			'examplesite'
		);
		expect( result?.domain_name ).toBe( 'examplesite.net' );
	} );

	test( 'rejects a lone mangled respelling of a clean query', () => {
		const result = pickBestSuggestion( [ suggestion( 'ex-ample-site.com' ) ], 'examplesite' );
		expect( result ).toBeUndefined();
	} );

	test( 'rejects a hyphenated top result when no exact match exists for a clean query', () => {
		const result = pickBestSuggestion(
			[ suggestion( 'ex-ample-site.com' ), suggestion( 'examplesite-domains.com' ) ],
			'examplesite'
		);
		expect( result ).toBeUndefined();
	} );

	test( 'accepts a clean top result that does not introduce hyphens', () => {
		const result = pickBestSuggestion(
			[ suggestion( 'examplesiteblog.com' ), suggestion( 'otherthing.com' ) ],
			'examplesite'
		);
		expect( result?.domain_name ).toBe( 'examplesiteblog.com' );
	} );

	test( 'accepts an exact match whose SLD matches a hyphenated search term', () => {
		const result = pickBestSuggestion( [ suggestion( 'my-site.com' ) ], 'my-site' );
		expect( result?.domain_name ).toBe( 'my-site.com' );
	} );

	test( 'rejects a respelling that adds hyphens even when the search term has one', () => {
		const result = pickBestSuggestion( [ suggestion( 'm-y-s-i-t-e.com' ) ], 'my-site' );
		expect( result ).toBeUndefined();
	} );

	test( 'matches a site title with accents and spaces to its plain domain', () => {
		const result = pickBestSuggestion(
			[ suggestion( 'bluefernbakerycafe.blog' ), suggestion( 'bluefernbakerycafe.com' ) ],
			'Blue Fern Bakery Café'
		);
		expect( result?.domain_name ).toBe( 'bluefernbakerycafe.com' );
	} );

	test( 'spells letters without accents the way the vendor does', () => {
		expect(
			pickBestSuggestion(
				[ suggestion( 'so-renblog.com' ), suggestion( 'sorenblog.com' ) ],
				'Søren Blog'
			)?.domain_name
		).toBe( 'sorenblog.com' );
		expect(
			pickBestSuggestion( [ suggestion( 'strasecafe.com' ) ], 'Straße Café' )?.domain_name
		).toBe( 'strasecafe.com' );
	} );

	test( 'accepts a hyphen where a site title has a space', () => {
		const result = pickBestSuggestion( [ suggestion( 'blue-fern.com' ) ], 'Blue Fern' );
		expect( result?.domain_name ).toBe( 'blue-fern.com' );
	} );

	test( 'rejects a hyphen that is not between the words of a site title', () => {
		const result = pickBestSuggestion(
			[ suggestion( 'bl-uefern.com' ), suggestion( 'bluefern.com' ) ],
			'Blue Fern'
		);
		expect( result?.domain_name ).toBe( 'bluefern.com' );
	} );

	test( 'rejects a lone exact match with a hyphen inside a word', () => {
		expect( pickBestSuggestion( [ suggestion( 'bl-uefern.com' ) ], 'Blue Fern' ) ).toBeUndefined();
	} );

	test( 'accepts a top result that adds a hyphenated word to a hyphenated address', () => {
		const result = pickBestSuggestion( [ suggestion( 'mycoolblog-online.com' ) ], 'my-cool-blog' );
		expect( result?.domain_name ).toBe( 'mycoolblog-online.com' );
	} );

	test( 'rejects a top result that starts with the title and a hyphen inside a word', () => {
		expect(
			pickBestSuggestion( [ suggestion( 'bl-uefernbakery-shop.com' ) ], 'Blue Fern Bakery' )
		).toBeUndefined();
		expect(
			pickBestSuggestion( [ suggestion( 'blue-fernbakery-shop.com' ) ], 'Blue Fern Bakery' )
				?.domain_name
		).toBe( 'blue-fernbakery-shop.com' );
	} );

	test( 'rejects consecutive hyphens', () => {
		expect( pickBestSuggestion( [ suggestion( 'blue--fern.com' ) ], 'Blue Fern' ) ).toBeUndefined();
	} );

	test( 'counts punctuation between words as one gap', () => {
		const result = pickBestSuggestion( [ suggestion( 'blue-fern-shop.com' ) ], 'Blue & Fern' );
		expect( result ).toBeUndefined();
	} );

	test( 'counts no gap inside a word with an accent, an apostrophe or a letter like ø', () => {
		expect( pickBestSuggestion( [ suggestion( 'cre-me.com' ) ], 'Crème' ) ).toBeUndefined();
		expect( pickBestSuggestion( [ suggestion( 'joe-s.com' ) ], 'Joe’s' ) ).toBeUndefined();
		expect( pickBestSuggestion( [ suggestion( 'joe-s.com' ) ], "Joe's" ) ).toBeUndefined();
		expect(
			pickBestSuggestion( [ suggestion( 's-orenblog.com' ) ], 'Søren Blog' )
		).toBeUndefined();
	} );
} );
