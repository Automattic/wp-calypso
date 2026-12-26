export type ContrastFailure = {
	element: string;
	text: string;
	ratio: number;
	required: number;
	foreground: string;
	background: string;
};

export function findContrastFailures( rootSelector: string ): ContrastFailure[] {
	const root = document.querySelector( rootSelector );
	if ( ! root ) {
		throw new Error( `No element matches ${ rootSelector }` );
	}
	const canvas = document.createElement( 'canvas' );
	canvas.width = canvas.height = 1;
	const context = canvas.getContext( '2d', { willReadFrequently: true } );
	if ( ! context ) {
		throw new Error( 'Could not create a canvas to resolve colors' );
	}

	const toRgba = ( color: string ) => {
		context.clearRect( 0, 0, 1, 1 );
		context.fillStyle = color;
		context.fillRect( 0, 0, 1, 1 );
		const [ red, green, blue, alpha ] = context.getImageData( 0, 0, 1, 1 ).data;
		return [ red, green, blue, alpha / 255 ];
	};

	function composite( top: number[], bottom: number[] ) {
		return [ 0, 1, 2 ]
			.map( ( channel ) => top[ channel ] * top[ 3 ] + bottom[ channel ] * ( 1 - top[ 3 ] ) )
			.concat( 1 );
	}

	function luminance( color: number[] ) {
		return color
			.slice( 0, 3 )
			.map( ( value ) => value / 255 )
			.map( ( value ) =>
				value <= 0.03928 ? value / 12.92 : ( ( value + 0.055 ) / 1.055 ) ** 2.4
			)
			.reduce( ( sum, value, channel ) => sum + value * [ 0.2126, 0.7152, 0.0722 ][ channel ], 0 );
	}

	function toHex( color: number[] ) {
		return (
			'#' +
			color
				.slice( 0, 3 )
				.map( ( value ) => Math.round( value ).toString( 16 ).padStart( 2, '0' ) )
				.join( '' )
		);
	}

	function backgroundOf( element: Element ) {
		const layers: number[][] = [];
		for ( let node: Element | null = element; node; node = node.parentElement ) {
			const style = getComputedStyle( node );
			if ( style.backgroundImage !== 'none' ) {
				return null;
			}
			const color = toRgba( style.backgroundColor );
			if ( color[ 3 ] > 0 ) {
				layers.push( color );
			}
			if ( color[ 3 ] === 1 ) {
				break;
			}
		}
		return layers.reduceRight(
			( below, layer ) => composite( layer, below ),
			[ 255, 255, 255, 1 ]
		);
	}

	function describe( element: Element ) {
		const classes = [ ...element.classList ].filter( ( name ) => ! name.includes( '__' ) );
		return [ element.tagName.toLowerCase(), ...classes.slice( 0, 2 ) ].join( '.' );
	}

	const failures: ContrastFailure[] = [];
	const checked = new Set< Element >();
	const walker = document.createTreeWalker( root, NodeFilter.SHOW_TEXT );
	for ( let text = walker.nextNode(); text; text = walker.nextNode() ) {
		const element = text.parentElement;
		if ( ! element || checked.has( element ) || ! text.textContent?.trim() ) {
			continue;
		}
		checked.add( element );

		const { width, height } = element.getBoundingClientRect();
		const isHidden =
			width <= 1 ||
			height <= 1 ||
			! element.checkVisibility( { opacityProperty: true, visibilityProperty: true } );
		const isDisabled = !! element.closest( ':disabled, [aria-disabled="true"]' );
		const background = isHidden || isDisabled ? null : backgroundOf( element );
		if ( ! background ) {
			continue;
		}

		const style = getComputedStyle( element );
		const foreground = composite( toRgba( style.color ), background );
		const [ lighter, darker ] = [ luminance( foreground ), luminance( background ) ].sort(
			( a, b ) => b - a
		);
		const ratio = ( lighter + 0.05 ) / ( darker + 0.05 );
		const fontSize = parseFloat( style.fontSize );
		const isLargeText =
			fontSize >= 24 || ( fontSize >= 18.66 && Number( style.fontWeight ) >= 700 );
		const required = isLargeText ? 3 : 4.5;
		if ( ratio < required ) {
			failures.push( {
				element: describe( element ),
				text: text.textContent.trim().slice( 0, 40 ),
				ratio: Math.round( ratio * 100 ) / 100,
				required,
				foreground: toHex( foreground ),
				background: toHex( background ),
			} );
		}
	}
	return failures;
}
