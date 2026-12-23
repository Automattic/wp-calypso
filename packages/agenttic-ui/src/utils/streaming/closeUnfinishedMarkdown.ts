import { Lexer } from 'marked';

// The parts of the last paragraph, heading, list item or table cell. Empty when the text ends in code.
const getLastInlineTokens = ( markdown: string ): any[] => {
	let token: any = { tokens: Lexer.lex( markdown, { gfm: true } ) };
	while ( token && ! [ 'paragraph', 'heading', 'text' ].includes( token.type ) ) {
		if ( token.type === 'table' ) {
			const cells = [ token.header, ...token.rows ].at( -1 );
			return cells.findLast( ( cell: any ) => cell.text )?.tokens ?? [];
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
	// Marks that are still in plain text have no closing one. An `x` stands in for everything else.
	const line = getLastInlineTokens( text )
		.map( ( token ) => ( token.type === 'text' ? token.raw : 'x' ) )
		.join( '' )
		.split( '\n' )
		.at( -1 )!;

	const codeStart = line.search( /(^|[^\w`])`[^\s`]/ );
	const prose = codeStart === -1 ? line : line.slice( 0, codeStart + 2 );
	const marks = [ ...prose.matchAll( /(^|[^\w/*~])(\*\*\*?|~~)(?=[^\s/.,;:!?)\]}*~|<>=-])/g ) ].map(
		( match ) => match[ 2 ]
	);
	// Closing bold around a single `*`, or after a half-typed closing mark, would pair the wrong marks.
	const isAmbiguous = /(^|[^\w*])\*[^\s*]|[*~]$/.test( prose );
	const closing =
		( codeStart === -1 ? '' : '`' ) + ( isAmbiguous ? '' : marks.reverse().join( '' ) );

	return text + closing + markdown.slice( text.length );
};
