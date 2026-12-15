import { addQueryArgs } from '@wordpress/url';
import validUrl from 'valid-url';
import { allowedTags, customTags } from './allowed-tags';

let root = 'undefined' !== typeof window && window;
let parser;

/**
 * Replace global root object with compatible one
 *
 * This is need in order to sanitize the content on the server.
 * @param {Object} newRoot window-like object to use as root
 */
export function overrideSanitizeSectionRoot( newRoot ) {
	root = newRoot;
	parser = new root.DOMParser();
}

/**
 * Determine if a given tag is allowed
 *
 * This only looks at the name of the tag to
 * determine if it's white-listed.
 * @param {string} tagName name of tag under inspection
 * @returns {boolean} whether the tag is allowed
 */
const isAllowedTag = ( tagName ) => {
	return !! allowedTags[ tagName ];
};

/**
 * Determine if a given attribute is allowed
 *
 * Note! Before adding more attributes here
 * make sure that we don't open up an
 * attribute which could allow for a
 * snippet of code to execute, such
 * as `onclick` or `onmouseover`
 * @param {string} tagName name of tag on which attribute is found
 * @param {string} attrName name of attribute under inspection
 * @returns {boolean} whether the attribute is allowed
 */
const isAllowedAttr = ( tagName, attrName ) => {
	return !! allowedTags[ tagName ]?.[ attrName ];
};

// Parsed markup can shadow DOM properties and methods: an element named `body` replaces the
// document's `body`, and a form field named `parentNode` its form's. Reach them through the
// prototypes, which markup can't change.
const domGet = ( type, prop, target ) =>
	Object.getOwnPropertyDescriptor( root[ type ].prototype, prop ).get.call( target );
const domCall = ( type, method, target, ...args ) =>
	root[ type ].prototype[ method ].apply( target, args );

const nameOf = ( node ) => domGet( 'Node', 'nodeName', node ).toLowerCase();
const attributeOf = ( node, name ) => domCall( 'Element', 'getAttribute', node, name );

const isValidYoutubeEmbed = ( node ) => {
	if ( nameOf( node ) !== 'iframe' ) {
		return false;
	}

	if ( attributeOf( node, 'class' ) !== 'youtube-player' ) {
		return false;
	}

	const link = root.document.createElement( 'a' );
	link.href = attributeOf( node, 'src' );

	return (
		validUrl.isWebUri( attributeOf( node, 'src' ) ) &&
		( link.hostname === 'youtube.com' || link.hostname === 'www.youtube.com' )
	);
};

const replacementFor = ( tagName ) => {
	switch ( tagName ) {
		case 'h1':
		case 'h2':
			return 'h3';

		default:
			return null;
	}
};

/**
 * Sanitizes input HTML for security and styling
 * @param {string} content unverified HTML
 * @returns {string} sanitized HTML
 */
export const sanitizeSectionContent = ( content ) => {
	parser = parser || new root.DOMParser();
	const doc = parser.parseFromString( content, 'text/html' );

	if ( ! doc ) {
		return '';
	}
	const body = domGet( 'Document', 'body', doc );
	// this will let us visit every single DOM node programmatically
	const walker = root.document.createTreeWalker( body, root.NodeFilter.SHOW_ALL );

	/**
	 * we don't want to remove nodes while walking the tree
	 * or we'll invite data-race bugs. instead, we'll track
	 * which ones we want to remove then drop them at the end
	 * @type {Array<Node>} List of nodes to remove
	 */
	const removeList = [];

	/**
	 * track any tags we want to replace, we'll need to
	 * transfer the children too when we do the swap
	 * @type {Array<Node, Node>} List of pairs of nodes and their replacements
	 */
	const replacements = [];

	// walk over every DOM node
	while ( walker.nextNode() ) {
		const node = walker.currentNode;
		const tagName = nameOf( node );
		const isYoutube = isValidYoutubeEmbed( node );

		if ( ! isAllowedTag( tagName ) && ! isYoutube ) {
			removeList.push( node );
			continue;
		}

		const replacement = replacementFor( tagName );
		if ( replacement ) {
			replacements.push( [ node, root.document.createElement( replacement ) ] );
		}

		// strip out anything not explicitly allowed
		// in the attributes. we want to eliminate
		// potential cross-site scripting attacks _and_
		// prevent custom styles from interfering with
		// our page's own rendering
		//
		// Node.attributes is a NamedNodeMap, not an Array
		// so it has no Array methods and the Attr nodes' indexes may differ
		// Also there is no support for Node.getAttributeNames in IE :(
		//
		// Note that we must iterate twice because Node.attributes is
		// a live collection and we will introduce bugs if we remove
		// as we go on the first pass.
		//
		// @see https://developer.mozilla.org/en-US/docs/Web/API/Element/attributes
		const isElement = domGet( 'Node', 'nodeType', node ) === root.Node.ELEMENT_NODE;
		Array.from( isElement ? domGet( 'Element', 'attributes', node ) : [] )
			.filter(
				( { name, value } ) =>
					! isAllowedAttr( isYoutube ? customTags.YOUTUBE : tagName, name ) ||
					// only valid http(s) URLs are allowed
					( ( 'href' === name || 'src' === name ) && ! validUrl.isWebUri( value ) )
			)
			.forEach( ( { name } ) => domCall( 'Element', 'removeAttribute', node, name ) );

		// of course, all links need to be normalized since
		// they now exist inside of the Calypso context
		if ( 'a' === tagName && attributeOf( node, 'href' ) ) {
			domCall( 'Element', 'setAttribute', node, 'target', '_blank' );
			domCall( 'Element', 'setAttribute', node, 'rel', 'external noopener noreferrer' );
			domCall(
				'Element',
				'setAttribute',
				node,
				'href',
				addQueryArgs( attributeOf( node, 'href' ), { referrer: 'wordpress.com' } )
			);
		}

		// prevent mixed-content issues from blocking Youtube embeds
		if ( isYoutube ) {
			domCall(
				'Element',
				'setAttribute',
				node,
				'src',
				attributeOf( node, 'src' ).replace( 'http://', 'https://' )
			);
		}
	}

	// swap out any nodes that need replacements
	replacements.forEach( ( [ node, newNode ] ) => {
		let child;

		while ( ( child = domGet( 'Node', 'firstChild', node ) ) ) {
			newNode.appendChild( child );
		}

		domCall( 'Node', 'replaceChild', domGet( 'Node', 'parentNode', node ), newNode, node );
	} );

	// remove the unwanted tags and transfer
	// their children up a level in their place
	removeList.forEach( ( node ) => {
		const parent = domGet( 'Node', 'parentNode', node );
		let child;

		try {
			// eslint-disable-next-line no-cond-assign
			while ( ( child = domGet( 'Node', 'firstChild', node ) ) ) {
				domCall( 'Node', 'insertBefore', parent, child, node );
			}

			domCall( 'Node', 'removeChild', parent, node );
		} catch ( e ) {
			// this one could have originally existed
			// under a node that we already removed,
			// which would lead to a failure right now
			// this is fine, just continue along
		}
	} );

	return body.innerHTML;
};
