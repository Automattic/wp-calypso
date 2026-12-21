import type { ClipboardEvent } from 'react';

const HTML_NAMESPACE = 'http://www.w3.org/1999/xhtml';
const ALLOWED_PROTOCOLS = [ 'http:', 'https:', 'mailto:' ];
const SKIPPED_ELEMENTS = [ 'SCRIPT', 'STYLE', 'TEMPLATE', 'NOSCRIPT', 'HEAD', 'TITLE', 'META' ];
const BLOCK_ELEMENTS = [
	'ADDRESS',
	'ARTICLE',
	'ASIDE',
	'BLOCKQUOTE',
	'BR',
	'DD',
	'DIV',
	'DL',
	'DT',
	'FIGCAPTION',
	'FIGURE',
	'FOOTER',
	'H1',
	'H2',
	'H3',
	'H4',
	'H5',
	'H6',
	'HEADER',
	'HR',
	'LI',
	'OL',
	'P',
	'PRE',
	'SECTION',
	'TABLE',
	'TD',
	'TH',
	'TR',
	'UL',
];
// Elements whose content is text even when it looks like markup, and links, which can't nest.
const TEXT_CONTAINERS = [
	'A',
	'IFRAME',
	'NOEMBED',
	'NOFRAMES',
	'NOSCRIPT',
	'PLAINTEXT',
	'SCRIPT',
	'STYLE',
	'TEXTAREA',
	'TITLE',
	'XMP',
];
const TABLE_TAG = /<\/?(?:table|caption|colgroup|col|thead|tbody|tfoot|tr|td|th)[\s/>]/i;
// Whitespace, and invisible characters that don't join or hold words together.
const SPACE = /[\s\u200b\ufeff]/;

type LinkRange = { href: string; rawHref: string; start: number; end: number };

/**
 * Visible text without spaces, one entry per UTF-16 unit, and whether a space
 * (or a line or block break) comes before each unit.
 */
type Layout = { text: string; spaceBefore: boolean[] };

function escapeText( value: string ) {
	return value
		.replace( /&(?=[#a-z0-9]|$)/gi, '&amp;' )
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

function isSkipped( element: Element ) {
	return (
		element.namespaceURI !== HTML_NAMESPACE ||
		SKIPPED_ELEMENTS.includes( element.nodeName ) ||
		element.hasAttribute( 'hidden' ) ||
		( element as HTMLElement ).style?.display === 'none'
	);
}

function addText( layout: Layout, value: string, pendingSpace: boolean ) {
	let space = pendingSpace;
	for ( const unit of value.split( '' ) ) {
		if ( SPACE.test( unit ) ) {
			space = true;
		} else {
			layout.text += unit;
			layout.spaceBefore.push( space );
			space = false;
		}
	}
	return space;
}

/**
 * Reads the visible text of the pasted HTML, and where each link starts and
 * ends in it.
 */
function readHtml( root: Node ) {
	const layout: Layout = { text: '', spaceBefore: [] };
	const links: LinkRange[] = [];
	let pendingSpace = false;

	const walk = ( node: Node ) => {
		if ( node.nodeType === Node.TEXT_NODE ) {
			pendingSpace = addText( layout, node.textContent ?? '', pendingSpace );
			return;
		}

		if ( node.nodeType === Node.ELEMENT_NODE && isSkipped( node as Element ) ) {
			return;
		}

		const isBlock = BLOCK_ELEMENTS.includes( node.nodeName );
		pendingSpace = pendingSpace || isBlock;
		const start = layout.text.length;
		node.childNodes.forEach( walk );
		pendingSpace = pendingSpace || isBlock;

		if ( node.nodeName === 'A' ) {
			const rawHref = ( node as Element ).getAttribute( 'href' )?.trim() ?? '';
			const href = getSafeHref( rawHref );

			if ( href && layout.text.length > start ) {
				links.push( { href, rawHref, start, end: layout.text.length } );
			}
		}
	};

	walk( root );

	return { layout, links: links.sort( ( a, b ) => a.start - b.start ) };
}

/**
 * Whether the HTML and the plain text agree on where words break around and
 * inside a link, so that the link lands on exactly the words it had.
 */
function hasSameBreaks( html: Layout, plain: Layout, { start, end }: LinkRange ) {
	for (
		let index = Math.max( start, 1 );
		index <= Math.min( end, html.text.length - 1 );
		index++
	) {
		if ( html.spaceBefore[ index ] !== plain.spaceBefore[ index ] ) {
			return false;
		}
	}
	return true;
}

/**
 * Returns the clipboard's plain text, HTML-escaped, with the links from its
 * HTML written as `<a href>` markup, which the comment endpoint accepts. Returns
 * `null`, so the browser's own paste runs, when there is no link to keep or the
 * plain text and the HTML don't line up exactly.
 */
export function getPastedTextWithLinks( clipboardData: DataTransfer | null ): string | null {
	const html = clipboardData?.getData( 'text/html' );
	// A textarea stores line breaks as \n, so its caret offsets count them that way.
	const plain = clipboardData?.getData( 'text/plain' )?.replace( /\r\n?/g, '\n' );

	if ( ! html || ! plain ) {
		return null;
	}

	const fragment = parseHtml( html );
	if ( ! fragment ) {
		return null;
	}

	const { layout: htmlLayout, links } = readHtml( fragment );
	if ( ! links.length ) {
		return null;
	}

	// Where each visible UTF-16 unit of the plain text is, to line it up with the HTML.
	const plainLayout: Layout = { text: '', spaceBefore: [] };
	const indices: number[] = [];
	let space = false;
	for ( let index = 0; index < plain.length; index++ ) {
		const before = plainLayout.text.length;
		space = addText( plainLayout, plain[ index ], space );
		if ( plainLayout.text.length > before ) {
			indices.push( index );
		}
	}

	if ( plainLayout.text !== htmlLayout.text ) {
		return null;
	}

	let result = '';
	let position = 0;

	for ( const link of links ) {
		const start = indices[ link.start ];
		const end = indices[ link.end - 1 ] + 1;

		if ( start < position || ! hasSameBreaks( htmlLayout, plainLayout, link ) ) {
			return null;
		}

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
 * Whether markup can go in place of this selection of the draft: only in plain
 * text, not inside a tag, attribute, comment or link the person has typed, nor
 * right after a character reference they haven't finished.
 */
function canInsertMarkup( value: string, start: number, end: number ) {
	const before = value.slice( 0, start );

	if ( /&[#a-z0-9]*$/i.test( before ) ) {
		return false;
	}

	// Inside table markup the parser moves misplaced content out of the table, so
	// a link could survive the checks below but land somewhere else.
	if ( TABLE_TAG.test( value ) ) {
		return false;
	}

	if ( ! /[<>&]/.test( value ) ) {
		return true;
	}

	const after = value.slice( end );
	const marker = `x${ Math.random().toString( 36 ).slice( 2 ) }x`;

	return (
		isMarkerInPlainText( parseHtml( before + marker + after ), marker ) &&
		isMarkerLinkInPlainText(
			parseHtml( `${ before }<a href="#${ marker }">x</a>${ after }` ),
			marker
		)
	);
}

function isInPlainText( node: Node ) {
	for ( let parent = node.parentElement; parent; parent = parent.parentElement ) {
		if ( parent.namespaceURI !== HTML_NAMESPACE || TEXT_CONTAINERS.includes( parent.nodeName ) ) {
			return false;
		}
	}
	return true;
}

/**
 * Whether the marker, put in the draft as text, is one piece of plain text: not
 * in a tag, attribute, comment, or inside a link or an element that holds raw text.
 */
function isMarkerInPlainText( fragment: DocumentFragment | null, marker: string ) {
	if ( ! fragment ) {
		return false;
	}

	const walker = document.createTreeWalker( fragment, NodeFilter.SHOW_TEXT );
	const nodes = [];
	for ( let node = walker.nextNode(); node; node = walker.nextNode() ) {
		if ( node.textContent?.includes( marker ) ) {
			nodes.push( node );
		}
	}

	return nodes.length === 1 && isInPlainText( nodes[ 0 ] );
}

/**
 * Whether a marker link, put in the draft as markup, comes out as an HTML link
 * where links can go (a select, for example, drops it).
 */
function isMarkerLinkInPlainText( fragment: DocumentFragment | null, marker: string ) {
	if ( ! fragment ) {
		return false;
	}

	const links = Array.from( fragment.querySelectorAll( 'a' ) ).filter(
		( link ) => link.getAttribute( 'href' ) === `#${ marker }`
	);

	return (
		links.length === 1 && links[ 0 ].namespaceURI === HTML_NAMESPACE && isInPlainText( links[ 0 ] )
	);
}

/**
 * Builds the reply box's value after a paste that holds links, and where the
 * caret goes. Returns `null` to leave the paste to the browser.
 */
export function getReplyAfterPaste(
	event: ClipboardEvent< HTMLTextAreaElement >
): { pasted: string; value: string; caret: number } | null {
	const { value, selectionStart, selectionEnd } = event.currentTarget;

	const pasted = getPastedTextWithLinks( event.clipboardData );
	if ( pasted === null || ! canInsertMarkup( value, selectionStart, selectionEnd ) ) {
		return null;
	}

	return {
		pasted,
		value: value.slice( 0, selectionStart ) + pasted + value.slice( selectionEnd ),
		caret: selectionStart + pasted.length,
	};
}

/**
 * Puts the pasted text in the reply box like a typed edit, so the browser can
 * undo it, and returns whether that worked. When it returns false, the caller
 * sets the value itself.
 */
export function insertIntoTextarea(
	textarea: HTMLTextAreaElement,
	text: string,
	expected: string
) {
	try {
		return (
			typeof document.execCommand === 'function' &&
			document.execCommand( 'insertText', false, text ) &&
			textarea.value === expected
		);
	} catch {
		return false;
	}
}
