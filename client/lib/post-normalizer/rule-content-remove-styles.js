function matches( element, selector ) {
	const ep = Element.prototype;
	// modern browsers support `matches` but IE11 and older safari support it as `matchesSelector` with a prefix
	const matcher =
		ep.matches || ep.webkitMatchesSelector || ep.mozMatchesSelector || ep.msMatchesSelector;
	if ( ! matcher ) {
		return false;
	}
	return matcher.call( element, selector );
}

// Properties a post may keep on the elements that are allowed styling: colors, typography, sizing,
// spacing, borders and flex layout. Nothing that moves an element out of its place in the post
// (`position`, offsets, `z-index`, `transform`, negative margins), nothing that paints outside its
// box (shadows), and nothing that loads a URL.
const allowedProperties = new Set( [
	'opacity',
	'writing-mode',
	'aspect-ratio',
	'column-count',
	'row-gap',
	'column-gap',
	'color',
	'background-color',
	'text-align',
	'text-decoration',
	'text-decoration-color',
	'text-decoration-line',
	'text-decoration-style',
	'text-decoration-thickness',
	'text-indent',
	'text-transform',
	'font',
	'font-family',
	'font-size',
	'font-style',
	'font-variant',
	'font-weight',
	'letter-spacing',
	'line-height',
	'word-spacing',
	'white-space',
	'vertical-align',
	'display',
	'float',
	'clear',
	'box-sizing',
	'width',
	'height',
	'min-width',
	'min-height',
	'max-width',
	'max-height',
	'flex',
	'flex-basis',
	'flex-direction',
	'flex-grow',
	'flex-shrink',
	'flex-wrap',
	'align-items',
	'align-self',
	'justify-content',
	'gap',
] );
const allowedPropertyPattern =
	/^(?:margin|padding)(?:-(?:top|right|bottom|left|block|inline)(?:-(?:start|end))?)?$|^border(?:-(?:top|right|bottom|left|block|inline)(?:-(?:start|end))?)?(?:-(?:width|style|color))?$|^border(?:-(?:top|bottom)-(?:left|right)|-(?:start|end)-(?:start|end))?-radius$/;

const backgroundFunctions = new Set( [
	'linear-gradient',
	'radial-gradient',
	'conic-gradient',
	'repeating-linear-gradient',
	'repeating-radial-gradient',
	'repeating-conic-gradient',
	'rgb',
	'rgba',
	'hsl',
	'hsla',
] );

// Colors and gradients only. Without quotes, backslashes or comments, a value can't hide a function
// name, so every function in it is one of the above and none of them loads an image.
function isAllowedBackground( value ) {
	return (
		/^[\w\s#%.,()+-]*$/.test( value ) &&
		Array.from( value.matchAll( /([\w-]*)\(/g ) ).every( ( [ , name ] ) =>
			backgroundFunctions.has( name.toLowerCase() )
		)
	);
}

function isAllowedDeclaration( property, value ) {
	if ( property === 'background' || property === 'background-image' ) {
		return isAllowedBackground( value );
	}
	// Plain lengths and keywords only: a function such as `calc( cos( 180deg ) * 1px )` can turn
	// negative without a minus sign.
	if (
		( property.startsWith( 'margin' ) ||
			[ 'text-indent', 'letter-spacing', 'word-spacing' ].includes( property ) ) &&
		! /^[a-z0-9.%\s]*$/i.test( value )
	) {
		return false;
	}
	// A length would lift or drop the element out of its line.
	if (
		property === 'vertical-align' &&
		! /^(?:baseline|sub|super|text-top|text-bottom|middle|top|bottom)$/i.test( value )
	) {
		return false;
	}
	return allowedProperties.has( property ) || allowedPropertyPattern.test( property );
}

// Splitting on every `;` means each `;` in the rebuilt attribute is followed by an allowed property
// name, so however the browser tokenizes the values (quotes, comments, escapes), it can't read a
// declaration for any other property.
function allowedDeclarations( style ) {
	return style.split( ';' ).flatMap( ( declaration ) => {
		const colon = declaration.indexOf( ':' );
		if ( colon === -1 ) {
			return [];
		}
		const property = declaration.slice( 0, colon ).trim().toLowerCase();
		const value = declaration.slice( colon + 1 ).trim();
		return value && isAllowedDeclaration( property, value ) ? [ [ property, value ] ] : [];
	} );
}

export default function removeContentStyles( post, dom ) {
	if ( ! dom ) {
		throw new Error( 'this transform must be used as part of withContentDOM' );
	}

	// Styling will be allowed on elements that match this selector.
	const allowedMarkupSelector =
		// Inline highlighted text
		'mark.has-inline-color, ' +
		// Gallery
		'.gallery, .gallery *, .gallery-row, .gallery-row *, .gallery-group, .gallery-group *, ' +
		// Jetpack Paywall. These styles are coming from backend and we are keeping it so that it will be consistent with the email styles.
		'.jetpack-paywall-simple, .jetpack-paywall-simple *, ' +
		// Instagram
		'blockquote[class^="instagram-"], blockquote[class^="instagram-"] *, ' +
		// Twitter
		'blockquote[class^="twitter-"], blockquote[class^="twitter-"] *';

	// Remove most style attributes, and keep only allowed declarations on the rest. Elements that set
	// `text-transform` keep their styles too. The result parses back to itself, which the Reader's
	// repeated sanitizing passes rely on.
	const styled = dom.querySelectorAll( '[style]' );
	Array.from( styled ).forEach( function ( element ) {
		const declarations = allowedDeclarations( element.getAttribute( 'style' ) );
		const isAllowed =
			matches( element, allowedMarkupSelector ) ||
			declarations.some( ( [ property ] ) => property === 'text-transform' );
		const style = isAllowed
			? declarations.map( ( [ property, value ] ) => `${ property }: ${ value };` ).join( ' ' )
			: '';
		if ( style ) {
			element.setAttribute( 'style', style );
		} else {
			element.removeAttribute( 'style' );
		}
	} );

	// A style element applies to the whole page, wherever it sits in the post.
	Array.from( dom.querySelectorAll( 'style' ) ).forEach( function ( element ) {
		element.parentNode && element.parentNode.removeChild( element );
	} );

	// remove align from non images. Unlike above, img align is permitted anywhere.
	Array.from( dom.querySelectorAll( '[align]' ) ).forEach( ( element ) => {
		if ( element.tagName !== 'IMG' ) {
			element.removeAttribute( 'align' );
		}
	} );

	return post;
}
