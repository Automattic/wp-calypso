/**
 * Characters that spreadsheet applications (Excel, Google Sheets, etc.) treat as the
 * start of a formula. A field beginning with one of these can execute on open, so we
 * neutralize it. Includes tab and carriage return, which some parsers strip before
 * evaluating the remaining formula.
 */
const FORMULA_TRIGGERS = [ '=', '+', '-', '@', '\t', '\r' ];

/**
 * Encodes a value as one CSV cell, quoting it when needed and neutralizing values that a
 * spreadsheet would run as a formula.
 */
export function csvEscape( value: unknown ): string {
	let str = value == null ? '' : String( value );
	// A lone trigger character (e.g. the '-' placeholder used for missing values) is not a
	// formula, so only neutralize when there is content after the trigger.
	if ( str.length > 1 && FORMULA_TRIGGERS.some( ( char ) => str.startsWith( char ) ) ) {
		str = `'${ str }`;
	}
	const needsQuotes = /[",\n\r]/.test( str );
	const escaped = str.replace( /"/g, '""' );
	return needsQuotes ? `"${ escaped }"` : escaped;
}
