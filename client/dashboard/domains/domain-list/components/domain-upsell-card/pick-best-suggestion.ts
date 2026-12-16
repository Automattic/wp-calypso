import type { DomainSuggestion } from '@automattic/api-core';

// How the `domain-upsell` vendor spells letters that have no accent to strip.
const LETTERS: Record< string, string > = {
	æ: 'ae',
	ð: 'd',
	ø: 'o',
	þ: 'th',
	ß: 's',
	đ: 'd',
	ı: 'i',
	ł: 'l',
	œ: 'oe',
};

const LETTER_PATTERN = new RegExp( `[${ Object.keys( LETTERS ).join( '' ) }]`, 'g' );

const normalize = ( value: string ) =>
	value
		.normalize( 'NFD' )
		.toLowerCase()
		.replace( LETTER_PATTERN, ( letter ) => LETTERS[ letter ] )
		.replace( /[^a-z0-9]/g, '' );

const getSld = ( domainName: string ) => domainName.split( '.' )[ 0 ];

/**
 * The positions in the normalized search term where one word ends and the next starts.
 * Words are measured with `normalize`, so letters it drops, such as "ø", or accents and
 * apostrophes don't split a word.
 */
const getWordBoundaries = ( value: string ) => {
	const words = value
		.replace( /['’]/g, '' )
		.split( /[^\p{L}\p{M}\p{N}]+/u )
		.map( normalize )
		.filter( Boolean );
	let offset = 0;
	return new Set( words.slice( 0, -1 ).map( ( word ) => ( offset += word.length ) ) );
};

const countHyphens = ( value: string ) => ( value.match( /-/g ) ?? [] ).length;

/**
 * A suggestion introduces hyphens when its SLD has two in a row, or more hyphens than the
 * search term has gaps between words. This is how the `domain-upsell` vendor mangles a
 * query (turning "examplesite" into "ex-ample-site", or "my-site" into "m-y-s-i-t-e"),
 * so such results are never trustworthy.
 */
const introducesHyphens = ( sld: string, search: string ) =>
	sld.includes( '--' ) || countHyphens( sld ) > getWordBoundaries( search ).size;

/**
 * Where an SLD spells the search term, each of its hyphens there must fall between two of
 * the term's words, as in "blue-fern" for "Blue Fern". The vendor can mangle a term
 * without adding hyphens, turning "Blue Fern" into "bl-uefern". Hyphens after the term,
 * as in "mycoolblog-online" for "my-cool-blog", are words the vendor added.
 */
const hasHyphensOnlyBetweenWords = ( sld: string, search: string ) => {
	const boundaries = getWordBoundaries( search );
	const length = normalize( search ).length;
	let offset = 0;
	return sld
		.split( '-' )
		.slice( 0, -1 )
		.every( ( part ) => {
			offset += part.length;
			return part.length > 0 && ( offset >= length || boundaries.has( offset ) );
		} );
};

/**
 * Picks the best domain suggestion for an upsell instead of blindly trusting the
 * top-ranked result. The `domain-upsell` vendor sometimes ranks a mangled,
 * hyphenated respelling (e.g. "ex-ample-site.com") above the clean exact match for a
 * clean query like "examplesite", so we prefer a clean exact match. Otherwise we take the
 * top result unless it introduces hyphens, or puts one inside a word where it spells the
 * search term.
 */
export function pickBestSuggestion(
	suggestions: DomainSuggestion[] | undefined,
	search: string
): DomainSuggestion | undefined {
	if ( ! suggestions?.length ) {
		return undefined;
	}

	const normalizedSearch = normalize( search );

	const exactMatches = suggestions.filter( ( suggestion ) => {
		const sld = getSld( suggestion.domain_name );
		return normalize( sld ) === normalizedSearch && hasHyphensOnlyBetweenWords( sld, search );
	} );
	if ( exactMatches.length > 0 ) {
		return (
			exactMatches.find( ( suggestion ) =>
				suggestion.domain_name.toLowerCase().endsWith( '.com' )
			) ?? exactMatches[ 0 ]
		);
	}

	const topSld = getSld( suggestions[ 0 ].domain_name );
	if (
		! introducesHyphens( topSld, search ) &&
		( ! normalize( topSld ).startsWith( normalizedSearch ) ||
			hasHyphensOnlyBetweenWords( topSld, search ) )
	) {
		return suggestions[ 0 ];
	}

	return undefined;
}
