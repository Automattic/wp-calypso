// The router and error reporters can see the original URL before the callback
// cleans up browser history. Never retain its query or fragment in diagnostics.
export function stripChatGPTDiagnosticUrl( url: string, depth = 0 ): string {
	if ( ! url.includes( 'chatgpt' ) && ! url.includes( '%' ) ) {
		return url;
	}
	const start = url.search( /[?#]/ );
	if ( start < 0 ) {
		return url;
	}
	const path = url.slice( 0, start );
	const params = new URLSearchParams( url.slice( start + 1 ).replace( '#', '&' ) );
	if (
		/\/log-in\/chatgpt\/(?:callback|connector)(?:\/|$)/.test( path ) ||
		params.has( 'chatgpt_resume' ) ||
		( params.getAll( 'service' ).includes( 'chatgpt' ) &&
			[ 'code', 'state', 'error', 'error_description' ].some( ( name ) => params.has( name ) ) )
	) {
		return path;
	}
	// Account switching wraps the authorize URL in login, then login in logout.
	if (
		depth < 2 &&
		params
			.getAll( 'redirect_to' )
			.some( ( target ) => stripChatGPTDiagnosticUrl( target, depth + 1 ) !== target )
	) {
		return path;
	}
	return url;
}

// An earlier question mark or hash in prose must not hide a later callback.
// Match disjoint tokens so long runs of slashes are scanned only once.
export function stripChatGPTDiagnosticText( text: string ): string {
	if ( ! text.includes( 'chatgpt' ) && ! text.includes( '%' ) ) {
		return text;
	}
	return text.replace( /[^\s"'<>]+/g, ( token ) => stripChatGPTDiagnosticUrl( token ) );
}

// Also cover URL copies in stack frames, previous paths and event metadata.
export function redactChatGPTDiagnosticValue( _key: string, value: unknown ) {
	return typeof value === 'string' ? stripChatGPTDiagnosticText( value ) : value;
}
