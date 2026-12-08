import type { ClipboardEvent } from 'react';

const ALLOWED_PROTOCOLS = [ 'http:', 'https:', 'mailto:' ];
const SKIPPED_ELEMENTS = [ 'SCRIPT', 'STYLE', 'TEMPLATE', 'NOSCRIPT', 'HEAD', 'TITLE', 'META' ];
const INVISIBLE = /[\s\u200b-\u200d\u2060\ufeff]/;

type LinkRange = { href: string; rawHref: string; start: number; end: number };

function escapeText( value: string ) {
	return value
		.replace( /&(?=#?[a-z0-9]+;)/gi, '&amp;' )
		.replace( /</g, '&lt;' )
		.replace( />/g, '&gt;' );
}

function escapeAttribute( value: string ) {
	return value
		.replace( /&/g, '&amp;' )
		.replace( /"/g, '&quot;' )
		.replace( /</g, '&lt;' )
		.replace( />/g, '&gt;' );
}

function getSafeHref( href: string ) {
	try {
		const url = new URL( href );
		return ALLOWED_PROTOCOLS.includes( url.protocol ) ? url.href : null;
	} catch {
		return null;
	}
}

function parseHtml( html: string ) {
	try {
		// Template content is inert: nothing in it runs or loads, and it is never attached.
		const template = document.createElement( 'template' );
		template.innerHTML = html;
		return template.content;
	} catch {
		return null;
	}
}

/**
 * Reads the visible text of the pasted HTML without whitespace, and where each
 * link starts and ends in that text.
 */
function readHtml( root: Node ) {
	let text = '';
	const links: LinkRange[] = [];

	const walk = ( node: Node ) => {
		if ( node.nodeType === Node.TEXT_NODE ) {
			text += Array.from( node.textContent ?? '' )
				.filter( ( char ) => ! INVISIBLE.test( char ) )
				.join( '' );
			return;
		}

		if ( node.nodeType === Node.ELEMENT_NODE && SKIPPED_ELEMENTS.includes( node.nodeName ) ) {
			return;
		}

		const start = text.length;
		node.childNodes.forEach( walk );

		if ( node.nodeName === 'A' ) {
			const rawHref = ( node as Element ).getAttribute( 'href' )?.trim() ?? '';
			const href = getSafeHref( rawHref );

			if ( href && text.length > start ) {
				links.push( { href, rawHref, start, end: text.length } );
			}
		}
	};

	walk( root );

	return { text, links };
}

/**
 * Returns the clipboard's plain text, HTML-escaped, with the links from its
 * HTML written as `<a href>` markup, which the comment endpoint accepts. Returns
 * `null`, so the browser's own paste runs, when there is no link to keep or the
 * plain text and the HTML don't hold exactly the same text.
 */
export function getPastedTextWithLinks( clipboardData: DataTransfer | null ): string | null {
	const html = clipboardData?.getData( 'text/html' );
	const plain = clipboardData?.getData( 'text/plain' );

	if ( ! html || ! plain ) {
		return null;
	}

	const fragment = parseHtml( html );
	if ( ! fragment ) {
		return null;
	}

	const { text, links } = readHtml( fragment );
	if ( ! links.length ) {
		return null;
	}

	// Where each visible character of the plain text starts and ends, to line it up with the HTML.
	const starts: number[] = [];
	const ends: number[] = [];
	let plainText = '';
	let index = 0;
	for ( const char of plain ) {
		if ( ! INVISIBLE.test( char ) ) {
			// One entry per UTF-16 unit, so offsets into the HTML's text index these directly.
			for ( let unit = 0; unit < char.length; unit++ ) {
				starts.push( index );
				ends.push( index + char.length );
			}
			plainText += char;
		}
		index += char.length;
	}

	if ( plainText !== text ) {
		return null;
	}

	let result = '';
	let position = 0;

	for ( const link of links ) {
		const start = starts[ link.start ];
		const end = ends[ link.end - 1 ];
		const label = plain.slice( start, end );

		if ( label === link.rawHref || label === link.href ) {
			continue;
		}

		result +=
			escapeText( plain.slice( position, start ) ) +
			`<a href="${ escapeAttribute( link.href ) }">${ escapeText( label ) }</a>`;
		position = end;
	}

	return result ? result + escapeText( plain.slice( position ) ) : null;
}

/**
 * Whether markup can go in at this selection: not inside a tag the person has
 * typed, nor inside a link they have opened and not yet closed.
 */
function canInsertMarkup( value: string, start: number, end: number ) {
	const before = value.slice( 0, start );
	const after = value.slice( end );

	if ( before.lastIndexOf( '<' ) > before.lastIndexOf( '>' ) ) {
		return false;
	}

	const nextClose = after.indexOf( '>' );
	const nextOpen = after.indexOf( '<' );
	if ( nextClose !== -1 && ( nextOpen === -1 || nextClose < nextOpen ) ) {
		return false;
	}

	const openLinks = before.match( /<a[\s>]/gi )?.length ?? 0;
	const closedLinks = before.match( /<\/a\s*>/gi )?.length ?? 0;

	return openLinks <= closedLinks;
}

/**
 * Builds the reply box's value after a paste that holds links, and where the
 * caret goes. Returns `null` to leave the paste to the browser.
 */
export function getReplyAfterPaste(
	event: ClipboardEvent< HTMLTextAreaElement >
): { value: string; caret: number } | null {
	const { value, selectionStart, selectionEnd } = event.currentTarget;

	if ( ! canInsertMarkup( value, selectionStart, selectionEnd ) ) {
		return null;
	}

	const pasted = getPastedTextWithLinks( event.clipboardData );
	if ( pasted === null ) {
		return null;
	}

	return {
		value: value.slice( 0, selectionStart ) + pasted + value.slice( selectionEnd ),
		caret: selectionStart + pasted.length,
	};
}
