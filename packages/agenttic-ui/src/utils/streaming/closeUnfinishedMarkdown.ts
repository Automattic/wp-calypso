import { Lexer } from 'marked';

// The parts of the last paragraph, heading, list item or table cell. Empty when the text ends in code.
const getLastInlineTokens = ( markdown: string ): any[] => {
	let token: any = { tokens: Lexer.lex( markdown, { gfm: true } ) };
	while ( token && ! [ 'paragraph', 'heading', 'text' ].includes( token.type ) ) {
		if ( token.type === 'table' ) {
			// A closing `|` means that the last cell is finished.
			const row = token.raw.trimEnd().endsWith( '|' )
				? []
				: ( token.rows.at( -1 ) ?? token.header );
			return row.findLast( ( cell: any ) => cell.text )?.tokens ?? [];
		}
		token = ( token.items ?? token.tokens )?.at( -1 );
	}
	return token?.tokens ?? [];
};

/**
 * Closes bold, strikethrough and inline code that is still being typed at the end of a streamed reply.
 * A finished reply looks the same as a half-typed one, so marks that are usually literal, such as a
 * single `*` or the `**` in `src/**`, are left alone.
 */
export const closeUnfinishedMarkdown = ( markdown: string ): string => {
	const text = markdown.trimEnd();
	// Marks that Markdown paired are no longer plain text. A `#` stands in for everything else.
	const line = getLastInlineTokens( text )
		.map( ( token ) => {
			if ( token.type === 'br' ) {
				return '\n';
			}
			return token.type === 'text' ? token.raw : '#';
		} )
		.join( '' )
		.split( '\n' )
		.at( -1 )!;

	const codeStart = line.search( /(^|[^\w`])`[^\s`][^`]*$/ );
	const prose = codeStart === -1 ? line : line.slice( 0, codeStart + 2 );
	const openings = [
		...prose.matchAll( /(^|[^\w/*~])(\*\*\*?|~~)(?=[-~]\$?\d|[^\s/.,;:!?)\]}*~|>=-])/g ),
	].map( ( match ) => match[ 2 ] );
	// An even number is a pair that Markdown can't match, as in `**重点：**文字`, or literal text.
	const runs: string[] = prose.match( /\*+|~+/g ) ?? [];
	const marks = [ ...new Set( openings ) ].filter(
		( mark ) => runs.filter( ( run ) => run === mark ).length % 2
	);
	// Closing bold around a single `*`, or after a half-typed closing mark, would pair the wrong marks.
	const isAmbiguous = /(^|[^\w*])\*[^\s*]|[*~]$/.test( prose );
	const closing =
		( codeStart === -1 ? '' : '`' ) + ( isAmbiguous ? '' : marks.reverse().join( '' ) );

	return text + closing + markdown.slice( text.length );
};
