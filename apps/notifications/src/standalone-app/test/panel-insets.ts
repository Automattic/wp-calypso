import { getPanelInsets } from '../use-iframe-clipping';

const rectangle = ( left: number, top: number, right: number, bottom: number ) =>
	( { left, top, right, bottom } ) as DOMRect;

beforeEach( () => {
	document.body.innerHTML =
		'<div class="wpnc-app"><div class="wpnc-app__detail-pane"></div><div class="wpnc-app__list-pane"></div></div>';
	Object.defineProperty( window, 'innerWidth', { value: 1200, configurable: true } );
	Object.defineProperty( window, 'innerHeight', { value: 800, configurable: true } );
	vi.spyOn( document.querySelector( '.wpnc-app' )!, 'getBoundingClientRect' ).mockReturnValue(
		rectangle( 296, 8, 1192, 792 )
	);
	vi.spyOn(
		document.querySelector( '.wpnc-app__list-pane' )!,
		'getBoundingClientRect'
	).mockReturnValue( rectangle( 744, 8, 1192, 792 ) );
	vi.spyOn(
		document.querySelector( '.wpnc-app__detail-pane' )!,
		'getBoundingClientRect'
	).mockReturnValue( rectangle( 296, 8, 744, 792 ) );
} );

afterEach( () => {
	vi.restoreAllMocks();
	document.body.innerHTML = '';
} );

test( 'excludes the closed detail pane so the parent stays clickable', () => {
	expect( getPanelInsets() ).toEqual( { top: 0, left: 736, right: 0, bottom: 0 } );
} );

test( 'includes the open detail and a portaled menu outside the panel', () => {
	document.querySelector( '.wpnc-app__detail-pane' )!.classList.add( 'is-open' );
	const menu = document.createElement( 'div' );
	menu.className = 'components-popover__content';
	document.body.append( menu );
	vi.spyOn( menu, 'getBoundingClientRect' ).mockReturnValue( rectangle( 240, 100, 400, 300 ) );
	expect( getPanelInsets() ).toEqual( { top: 0, left: 232, right: 0, bottom: 0 } );
} );

test( 'clips sliding panes to the app viewport', () => {
	document.querySelector( '.wpnc-app__detail-pane' )!.classList.add( 'is-open' );
	vi.mocked(
		document.querySelector( '.wpnc-app__list-pane' )!.getBoundingClientRect
	).mockReturnValue( rectangle( -200, 8, 248, 792 ) );
	vi.mocked(
		document.querySelector( '.wpnc-app__detail-pane' )!.getBoundingClientRect
	).mockReturnValue( rectangle( 744, 8, 1640, 792 ) );
	expect( getPanelInsets() ).toEqual( { top: 0, left: 736, right: 0, bottom: 0 } );
} );

test( 'retains an exiting detail only while its slide is running', () => {
	const pane = document.querySelector( '.wpnc-app__detail-pane' )!;
	const animation = { playState: 'running' };
	Object.defineProperty( pane, 'getAnimations', { value: () => [ animation ] } );
	expect( getPanelInsets() ).toEqual( { top: 0, left: 288, right: 0, bottom: 0 } );
	animation.playState = 'finished';
	expect( getPanelInsets() ).toEqual( { top: 0, left: 736, right: 0, bottom: 0 } );
} );

test( 'rounds fractional bounds outward and preserves all four insets', () => {
	vi.mocked( document.querySelector( '.wpnc-app' )!.getBoundingClientRect ).mockReturnValue(
		rectangle( 100.25, 40.5, 1100.5, 750.25 )
	);
	vi.mocked(
		document.querySelector( '.wpnc-app__list-pane' )!.getBoundingClientRect
	).mockReturnValue( rectangle( 700.25, 40.5, 1100.5, 750.25 ) );
	expect( getPanelInsets() ).toEqual( { top: 32, left: 692, right: 91, bottom: 41 } );
} );
