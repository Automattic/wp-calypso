import striptags from 'striptags';
import { domForHtml } from './utils';

const EXCERPT_ATTRIBUTES = [ 'dir', 'lang' ];

// Content whose text is left out of excerpts and `content_no_html`.
export const EXCERPT_OMITTED_SELECTOR =
	'.wp-caption, blockquote[class^="instagram-"], figure, .tiled-gallery';

/**
 * Removes an HTML element from the DOM
 * @param {Node} element DOM element to remove
 */
function removeElement( element ) {
	element.parentNode && element.parentNode.removeChild( element );
}

/**
 *  Trims any empty starting `br` tags.  Recurses into non-empty tags.
 *  will remove all of the leading `br`s it can find.
 * @param {Node} dom DOM element to remove br tags from.
 */
function stripLeadingBreaklines( dom ) {
	if ( ! dom ) {
		return;
	}

	// first element is breakline actually returns the node in case of success
	while ( firstElementIsBreakline( dom ) ) {
		removeElement( firstElementIsBreakline( dom ) );
	}
}

/**
 *  Returns the node if first element ( checking nested ) is a `br`
 *  else returns falsy
 * @param {Node} dom DOM element to check
 */
function firstElementIsBreakline( dom ) {
	if ( dom.childNodes.length === 0 ) {
		return dom.nodeName === 'BR' && dom;
	}

	return firstElementIsBreakline( dom.firstChild );
}

function buildStrippedDom( content ) {
	// Spin up a new DOM for the linebreak markup
	const dom = domForHtml( content );

	// Ditch any photo captions, styles, scripts
	Array.from( dom.querySelectorAll( `${ EXCERPT_OMITTED_SELECTOR }, style, script` ) ).forEach(
		removeElement
	);
	return dom.innerHTML;
}

export function formatExcerpt( content ) {
	if ( ! content ) {
		return '';
	}

	const dom = domForHtml( striptags( content, [ 'p', 'br', 'sup', 'sub' ] ) );
	dom.id = '__better_excerpt__';

	// strip any p's that are empty
	Array.from( dom.querySelectorAll( 'p' ) )
		.filter( ( element ) => ( element.textContent ?? '' ).trim().length === 0 )
		.forEach( removeElement );

	// `striptags` keeps the whole opening tag of an allowed element, attributes included. `dir` and
	// `lang` are the only ones that still do anything once the excerpt is rendered.
	Array.from( dom.querySelectorAll( '*' ) ).forEach( ( element ) => {
		element
			.getAttributeNames()
			.filter( ( name ) => ! EXCERPT_ATTRIBUTES.includes( name ) )
			.forEach( ( name ) => element.removeAttribute( name ) );
	} );

	stripLeadingBreaklines( dom );

	// now limit it to the first three elements
	Array.from( dom.querySelectorAll( '#__better_excerpt__ > p, #__better_excerpt__ > br' ) ).forEach(
		function ( element, index ) {
			if ( index >= 3 ) {
				element.parentNode && element.parentNode.removeChild( element );
			}
		}
	);

	// trim and replace &nbsp; entities
	const betterExcerpt = dom.innerHTML.replace( /&nbsp;/g, ' ' ).trim();
	dom.innerHTML = '';
	return betterExcerpt;
}

export default function createBetterExcerpt( post ) {
	if ( ! post || ! post.content ) {
		return post;
	}

	const strippedDom = buildStrippedDom( post.content );

	post.content_no_html = striptags( strippedDom ).trim();

	post.better_excerpt = formatExcerpt( strippedDom );
	post.better_excerpt_no_html = striptags( post.better_excerpt ).trim();

	// also make a shorter excerpt...
	if ( post.better_excerpt_no_html ) {
		// replace any trailing [...] with an actual ellipsis
		let shorterExcerpt = post.better_excerpt_no_html.replace( /\[...\]\w*$/, '…' );
		// limit to 160 characters
		if ( shorterExcerpt.length > 160 ) {
			const lastSpace = shorterExcerpt.lastIndexOf( ' ', 160 );
			shorterExcerpt = shorterExcerpt.substring( 0, lastSpace ) + '…';
		}
		post.short_excerpt = shorterExcerpt;
	}

	return post;
}
