/**
 * @vitest-environment jsdom
 */

const path = require( 'path' );
const postcss = require( 'postcss' );
const sass = require( 'sass' );

describe( 'Credits meter CSS contract', () => {
	const rules = [];
	const wordPressRules = [];
	const tokens = { light: {}, dark: {} };
	const ringStrokes = {};

	beforeAll( () => {
		const nodeModules = path.resolve( __dirname, '../../../node_modules' );
		const stylesheet = path.resolve(
			__dirname,
			'../../../packages/agents-manager/src/components/credits-meter/style.scss'
		);
		postcss
			.parse( sass.compile( stylesheet, { loadPaths: [ nodeModules ] } ).css )
			.walkRules( ( rule ) => {
				rules.push( rule );
			} );

		const wordPressStylesheet = require.resolve( '@wordpress/components/build-style/style.css' );
		postcss.parse( sass.compile( wordPressStylesheet ).css ).walkRules( ( rule ) => {
			if ( ! rule.parent.name?.endsWith( 'keyframes' ) ) {
				wordPressRules.push( rule );
			}
		} );

		const tokensFile = path.resolve(
			__dirname,
			'../../../packages/agenttic-ui/src/styles/tokens.css'
		);
		postcss.parse( sass.compile( tokensFile ).css ).walkRules( ( rule ) => {
			const theme = { '.agenttic': 'light', '.agenttic.dark': 'dark' }[ rule.selector ];
			if ( theme ) {
				rule.walkDecls( /^--/, ( declaration ) => {
					tokens[ theme ][ declaration.prop ] = declaration.value;
				} );
			}
		} );
		tokens.dark = { ...tokens.light, ...tokens.dark };

		const ringFile = path.resolve(
			__dirname,
			'../../../packages/agenttic-ui/src/components/ui/progress-ring.module.css'
		);
		postcss.parse( sass.compile( ringFile ).css ).walkRules( ( rule ) => {
			rule.walkDecls( 'stroke', ( declaration ) => {
				ringStrokes[ rule.selector ] = declaration.value;
			} );
		} );
	} );

	// Counts classes, attributes and pseudo-classes only. `:not()`, `:is()` and `:has()` weigh as
	// their heaviest argument and `:where()` as nothing, worked out from the innermost out.
	const specificity = ( selector ) => {
		const functional = /:(not|is|where|has)\(([^()]*)\)/;
		let rest = selector;
		for ( let match = rest.match( functional ); match; match = rest.match( functional ) ) {
			const [ whole, name, args ] = match;
			const weight = name === 'where' ? 0 : Math.max( ...args.split( ',' ).map( specificity ) );
			rest = rest.replace( whole, '.x'.repeat( weight ) );
		}
		return rest.match( /\.[\w-]+|\[[^\]]+\]|:[\w-]+/g )?.length ?? 0;
	};

	// The winning value of `prop` on `target`. `[data-hover]` and `[data-focus]` stand in for
	// `:hover` and keyboard focus. With `wordPressLast`, wp's components stylesheet comes after
	// ours, as a host page may load it.
	const resolve = (
		prop,
		{
			dark = false,
			hover = false,
			focus = false,
			open = false,
			empty = false,
			wordPressLast = false,
		} = {},
		target = 'button'
	) => {
		const state = `${ hover ? ' data-hover' : '' }${ focus ? ' data-focus' : '' }`;
		const root = document.createElement( 'div' );
		root.className = dark ? 'agenttic dark' : 'agenttic';
		root.innerHTML = `<div class="agents-manager-credits-meter"><button class="agents-manager-credits-meter__toggle components-button" aria-expanded="${ open }"${ state }><svg class="agents-manager-credits-meter__ring${
			empty ? ' agents-manager-credits-meter__ring--empty' : ''
		}" data-slot="progress-ring"></svg></button><span class="agents-manager-credits-meter__pool-percent is-exhausted"></span></div>
		<div class="agents-manager-credits-meter__pool is-balance-only"><span class="agents-manager-credits-meter__pool-label"></span><span class="agents-manager-credits-meter__pool-date"></span><span class="agents-manager-credits-meter__pool-detail"></span></div>
		<p class="agents-manager-credits-meter__message"></p><a class="agents-manager-credits-meter__manage components-button"></a>
		<div class="agents-manager-credits-meter__popover components-popover components-dropdown__content"><div class="components-popover__content"><div class="agents-manager-credits-meter__content"><span class="agents-manager-credits-meter__title"></span>
		<div class="agents-manager-credits-meter__actions"><a class="components-button agents-manager-credits-meter__cta is-next-40px-default-size is-primary"${ state }></a><button class="components-button agents-manager-credits-meter__cta is-next-40px-default-size is-secondary"${ state }></button></div></div></div></div>`;
		const toggle = root.querySelector( target );

		let winner;
		( wordPressLast ? [ ...rules, ...wordPressRules ] : rules ).forEach( ( rule, order ) => {
			let value;
			rule.walkDecls( prop, ( declaration ) => {
				value = declaration.value;
			} );
			if ( value === undefined ) {
				return;
			}
			rule.selectors
				// A pseudo-element is never the element itself.
				.filter( ( selector ) => ! selector.includes( '::' ) )
				.forEach( ( selector ) => {
					const inState = selector
						.replace( /:hover/g, '[data-hover]' )
						.replace( /:focus(?:-visible)?(?![\w-])/g, '[data-focus]' );
					if ( ! toggle.matches( inState ) ) {
						return;
					}
					const weight = specificity( selector );
					if (
						! winner ||
						weight > winner.weight ||
						( weight === winner.weight && order > winner.order )
					) {
						winner = { weight, order, value };
					}
				} );
		} );
		return winner?.value;
	};

	// A colour as [ r, g, b, alpha ], with agenttic tokens and srgb `color-mix()` worked out.
	const evaluate = ( value, theme ) => {
		const css = value.trim();
		const token = css.match( /^var\(\s*(--[\w-]+)\s*\)$/ );
		if ( token ) {
			return evaluate( tokens[ theme ][ token[ 1 ] ], theme );
		}
		if ( css === 'transparent' ) {
			return [ 0, 0, 0, 0 ];
		}
		if ( /^#[\da-f]{3}$/i.test( css ) ) {
			return evaluate( css.replace( /[\da-f]/gi, '$&$&' ), theme );
		}
		if ( /^#[\da-f]{6}$/i.test( css ) ) {
			return [ 1, 3, 5 ].map( ( i ) => parseInt( css.slice( i, i + 2 ), 16 ) ).concat( 1 );
		}
		const mix = css.match( /^color-mix\(\s*in srgb\s*,(.*)\)$/ );
		if ( ! mix ) {
			throw new Error( `Can't evaluate ${ css }` );
		}
		const [ a, b ] = mix[ 1 ].split( /,(?![^(]*\))/ ).map( ( part ) => {
			const [ , color, percent ] = part.trim().match( /^(.*?)(?:\s+([\d.]+)%)?$/ );
			return { color: evaluate( color, theme ), weight: percent && percent / 100 };
		} );
		a.weight ??= 1 - b.weight;
		b.weight ??= 1 - a.weight;
		const alpha = a.color[ 3 ] * a.weight + b.color[ 3 ] * b.weight;
		return [ 0, 1, 2 ]
			.map(
				( i ) =>
					( a.color[ i ] * a.color[ 3 ] * a.weight + b.color[ i ] * b.color[ 3 ] * b.weight ) /
					alpha
			)
			.concat( alpha );
	};

	const luminance = ( rgb ) =>
		rgb
			.slice( 0, 3 )
			.map( ( c ) => c / 255 )
			.map( ( c ) => ( c <= 0.03928 ? c / 12.92 : ( ( c + 0.055 ) / 1.055 ) ** 2.4 ) )
			.reduce( ( sum, c, i ) => sum + c * [ 0.2126, 0.7152, 0.0722 ][ i ], 0 );
	const contrast = ( a, b ) => {
		const [ high, low ] = [ luminance( a ), luminance( b ) ].sort( ( x, y ) => y - x );
		return ( high + 0.05 ) / ( low + 0.05 );
	};
	const hex = ( rgb ) =>
		'#' +
		rgb
			.slice( 0, 3 )
			.map( ( c ) => Math.round( c ).toString( 16 ).padStart( 2, '0' ) )
			.join( '' );

	const themes = [ 'light', 'dark' ];
	const ring = '.agents-manager-credits-meter__ring';
	const TRACK = '.track';
	// `CreditsMeter` draws the ring with `tone="primary"`, whose arc keeps `.fill`'s stroke.
	const ARC = '.fill';

	// The colour the ring draws `part` in. At each `var()`, a value our stylesheet sets on the ring,
	// or on an element it inherits from, wins over the fallback and agenttic's token.
	const drawn = ( part, state, theme ) => {
		const options = { dark: theme === 'dark', ...state };
		const declared = ( variable ) =>
			[ ring, '.agents-manager-credits-meter__toggle', '.agents-manager-credits-meter' ]
				.map( ( target ) => resolve( variable, options, target ) )
				.find( ( value ) => value !== undefined );
		const substitute = ( value ) => {
			const [ , variable, fallback ] =
				value.match( /^\s*var\(\s*(--[\w-]+)\s*(?:,(.*))?\)\s*$/ ) ?? [];
			if ( ! variable ) {
				return value;
			}
			const next = declared( variable ) ?? fallback;
			return next ? substitute( next ) : value;
		};
		return evaluate( substitute( ringStrokes[ part ] ), theme );
	};

	// What the ring sits on: the toggle's translucent background, if any, over the composer.
	const backdrop = ( state, theme ) => {
		const composer = evaluate( 'var(--color-popover-muted)', theme );
		const background = resolve( 'background-color', { dark: theme === 'dark', ...state } );
		if ( ! background ) {
			return composer;
		}
		const [ r, g, b, alpha ] = evaluate( background, theme );
		return [ r, g, b ].map( ( c, i ) => c * alpha + composer[ i ] * ( 1 - alpha ) ).concat( 1 );
	};

	const POPOVER = '.agents-manager-credits-meter__popover .components-popover__content';
	const popoverSurface = ( theme ) =>
		evaluate( resolve( 'background-color', { dark: theme === 'dark' }, POPOVER ), theme );

	// Light's track is 1.03:1 from Figma's #e0e0e0, and dark's arc 1.03:1 from its #3858e9: the
	// designer asked for the Upgrade button's blue. Figma doesn't draw the dark hover.
	const DESIGN = {
		light: { arc: '#2d5af2', track: '#e3e3e3', emptyRing: '#757575', hover: '#f1f1f1' },
		dark: { arc: '#2d5af2', track: '#3d3d3d', emptyRing: '#8f8f8f', hover: '#333333' },
	};
	const STATES = { 'at rest': {}, 'on hover': { hover: true }, 'when open': { open: true } };
	const ACTIVE_STATES = { 'on hover': { hover: true }, 'when open': { open: true } };
	const mapStates = ( states, callback ) =>
		Object.fromEntries(
			Object.entries( states ).map( ( [ name, state ] ) => [ name, callback( state ) ] )
		);

	// One case per theme and state, so a failure names both.
	const eachState = ( states ) =>
		themes.flatMap( ( theme ) =>
			Object.entries( states ).map( ( [ name, state ] ) => [ theme, name, state ] )
		);

	// Our stylesheet recolours the empty ring through this variable, so agenttic-ui must keep reading it.
	it( 'draws the ring track from --color-progress-ring-track, falling back to the input border', () => {
		expect( ringStrokes[ TRACK ] ).toMatch(
			/^var\(\s*--color-progress-ring-track\s*,\s*var\(\s*--color-input-border\s*\)\s*\)$/
		);
	} );

	// A default would recolour every ring, the demo's included, so only hosts set it.
	it.each( themes )(
		'leaves the ring’s track variable unset in agenttic’s default %s tokens',
		( theme ) => {
			expect( tokens[ theme ] ).not.toHaveProperty( [ '--color-progress-ring-track' ] );
		}
	);

	it( 'colours the empty ring and the toggle’s hover with agenttic tokens only', () => {
		[
			resolve( '--color-progress-ring-track', { empty: true }, ring ),
			resolve( 'background-color', { hover: true } ),
			resolve( 'background-color', { dark: true, hover: true } ),
		].forEach( ( value ) => {
			expect( value.replace( /var\(\s*--color-[\w-]+\s*\)/g, '' ) ).not.toMatch(
				/#|\b(rgba?|hsla?|var)\(/
			);
		} );
	} );

	it.each( themes )(
		'draws each part of the ring in the design’s colours in every state in %s',
		( theme ) => {
			const { arc, track, emptyRing } = DESIGN[ theme ];
			expect(
				mapStates( STATES, ( state ) => ( {
					arc: hex( drawn( ARC, state, theme ) ),
					track: hex( drawn( TRACK, state, theme ) ),
					emptyRing: hex( drawn( TRACK, { ...state, empty: true }, theme ) ),
				} ) )
			).toEqual( mapStates( STATES, () => ( { arc, track, emptyRing } ) ) );
		}
	);

	it.each( themes )(
		'tints the toggle over the composer on hover and when open in the design’s grey in %s',
		( theme ) => {
			expect( mapStates( ACTIVE_STATES, ( state ) => hex( backdrop( state, theme ) ) ) ).toEqual(
				mapStates( ACTIVE_STATES, () => DESIGN[ theme ].hover )
			);
		}
	);

	it.each( eachState( STATES ) )(
		'keeps an empty ring at 3:1 on what sits behind it in %s %s',
		( theme, _, state ) => {
			expect(
				contrast( drawn( TRACK, { ...state, empty: true }, theme ), backdrop( state, theme ) )
			).toBeGreaterThanOrEqual( 3 );
		}
	);

	it.each( eachState( STATES ) )(
		'draws an empty ring stronger than a partly full ring’s track in %s %s',
		( theme, _, state ) => {
			const behind = backdrop( state, theme );
			expect(
				contrast( drawn( TRACK, { ...state, empty: true }, theme ), behind )
			).toBeGreaterThan( contrast( drawn( TRACK, state, theme ), behind ) );
		}
	);

	it.each( eachState( ACTIVE_STATES ) )(
		'keeps a partly full ring’s track apart from the toggle’s tint in %s %s',
		( theme, _, state ) => {
			expect( hex( drawn( TRACK, state, theme ) ) ).not.toBe( hex( backdrop( state, theme ) ) );
		}
	);

	it( 'draws the popover’s 0% in the error red', () => {
		const percent = '.agents-manager-credits-meter__pool-percent';
		themes.forEach( ( theme ) => {
			expect( resolve( 'color', { dark: theme === 'dark' }, percent ) ).toBe(
				'var(--color-error-strong)'
			);
		} );
	} );

	it.each( themes )( 'keeps the popover’s secondary text at 4.5:1 in %s', ( theme ) => {
		const dark = theme === 'dark';
		const surface = popoverSurface( theme );
		[
			'.agents-manager-credits-meter__pool-label',
			'.agents-manager-credits-meter__pool-date',
			'.agents-manager-credits-meter__pool-detail',
			'.agents-manager-credits-meter__message',
			'.agents-manager-credits-meter__manage',
		].forEach( ( target ) => {
			const text = evaluate( resolve( 'color', { dark }, target ), theme );
			expect( [ target, contrast( text, surface ) >= 4.5 ] ).toEqual( [ target, true ] );
		} );
	} );

	// It opens upward from the composer's toggle, so its lower edge can sit over the composer and
	// the rest over the panel. Light's surface matches both, so the outline alone sets it apart.
	it.each( themes )(
		'outlines the popover apart from its surface and from the panel and composer behind it in %s',
		( theme ) => {
			const [ , outline ] =
				resolve( 'border', { dark: theme === 'dark' }, POPOVER )?.match(
					/^[1-9][\d.]*px solid (.+)$/
				) ?? [];
			expect( outline ).toBeDefined();

			const edge = hex( evaluate( outline, theme ) );
			Object.entries( {
				surface: popoverSurface( theme ),
				panel: evaluate( 'var(--color-background)', theme ),
				composer: evaluate( 'var(--color-popover-muted)', theme ),
			} ).forEach( ( [ name, color ] ) => {
				expect( [ name, edge ] ).not.toEqual( [ name, hex( color ) ] );
			} );
		}
	);

	it( 'keeps the popover’s surface apart from the panel in dark', () => {
		expect( hex( popoverSurface( 'dark' ) ) ).not.toBe(
			hex( evaluate( 'var(--color-background)', 'dark' ) )
		);
	} );

	// Each value wins over wp's own, even when the page loads wp's stylesheet after ours.
	const drawnOverWordPress = ( design, target ) =>
		Object.fromEntries(
			Object.keys( design ).map( ( prop ) => [
				prop,
				resolve( prop, { wordPressLast: true }, target ),
			] )
		);

	it( 'draws the popover’s frame to the design over wp’s dropdown padding', () => {
		const frame = { padding: '16px', 'border-radius': '16px' };
		expect( drawnOverWordPress( frame, POPOVER ) ).toEqual( frame );
	} );

	// Padding added without width takes its room from the plan row's label, date and percent.
	it( 'leaves the plan row 246px inside the popover’s padding and border', () => {
		const [ width, padding, border ] = [ 'width', 'padding', 'border' ].map( ( prop ) =>
			parseFloat( resolve( prop, { wordPressLast: true }, POPOVER ) )
		);
		expect( width - 2 * padding - 2 * border ).toBe( 246 );
	} );

	it( 'sets the popover’s title in 14px semibold', () => {
		const title = { 'font-size': '14px', 'font-weight': '600' };
		expect( drawnOverWordPress( title, '.agents-manager-credits-meter__title' ) ).toEqual( title );
	} );

	const ACTIONS = '.agents-manager-credits-meter__actions';
	const VARIANTS = [ 'primary', 'secondary' ];
	const cta = ( variant ) => `${ ACTIONS } .agents-manager-credits-meter__cta.is-${ variant }`;

	it( 'lays the buttons out in one row that wraps, 8px apart', () => {
		const row = { display: 'flex', 'flex-wrap': 'wrap', gap: '8px' };
		expect( drawnOverWordPress( row, ACTIONS ) ).toEqual( row );
	} );

	// Equal growth from no width gives equal shares. A label that can't break makes a second
	// button that doesn't fit move to the next line, rather than squeeze beside the first, even
	// on a host whose wp stylesheet doesn't set nowrap.
	it.each( VARIANTS )( 'gives the %s button an equal share of the row', ( variant ) => {
		const share = { flex: '1', 'white-space': 'nowrap' };
		expect( drawnOverWordPress( share, cta( variant ) ) ).toEqual( share );
		expect( resolve( 'white-space', {}, cta( variant ) ) ).toBe( 'nowrap' );
	} );

	// A 14px label at 160%, plus 7px of padding and a 1px border above and below: the design's
	// 38px, not wp's 36px or 40px.
	it.each( VARIANTS )( 'draws the %s button to the design’s size over wp’s rules', ( variant ) => {
		const button = {
			height: 'auto',
			padding: '7px 11px',
			border: '1px solid transparent',
			'border-radius': '4px',
			'font-size': '14px',
			'font-weight': '500',
			'line-height': '1.6',
			'letter-spacing': '-0.15px',
		};
		expect( drawnOverWordPress( button, cta( variant ) ) ).toEqual( button );
	} );

	// wp colours a secondary button's border on hover and focus. The design draws no outline, and
	// forced colours draw the transparent border as the button's edge.
	const BUTTON_STATES = { 'at rest': {}, 'on hover': { hover: true }, 'on focus': { focus: true } };
	it.each( VARIANTS )(
		'keeps the %s button’s border transparent in every state over wp’s rules',
		( variant ) => {
			const borderColour = ( state ) =>
				resolve( /^border(-color)?$/, { ...state, wordPressLast: true }, cta( variant ) )
					.split( ' ' )
					.pop();
			expect( mapStates( BUTTON_STATES, borderColour ) ).toEqual(
				mapStates( BUTTON_STATES, () => 'transparent' )
			);
		}
	);
} );
