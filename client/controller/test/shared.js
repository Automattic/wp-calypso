import { vi } from 'vitest';
import { setLocale } from '../../state/ui/language/actions';
import { setLocaleMiddleware } from '../shared';

vi.mock( '../../state/ui/language/actions', () => ( {
	setLocale: vi.fn( () => vi.fn() ),
} ) );

describe( 'setLocaleMiddleware', () => {
	const next = vi.fn();
	const dispatch = vi.fn();
	let context;
	let middleware;

	beforeEach( () => {
		next.mockClear();
		dispatch.mockClear();
		setLocale.mockClear();
		context = { query: {}, params: {}, store: { dispatch } };
		middleware = setLocaleMiddleware();
	} );

	it( "doesn't dispatch locale event if no language params found", () => {
		middleware( context, next );
		expect( next ).toHaveBeenCalledTimes( 1 );
		expect( context.store.dispatch ).toHaveBeenCalledTimes( 0 );
	} );

	it( 'Dispatch locale event if language param is in URL', () => {
		context.params.lang = 'fr';
		middleware( context, next );
		expect( next ).toHaveBeenCalledTimes( 1 );
		expect( context.store.dispatch ).toHaveBeenCalledTimes( 1 );
		expect( setLocale ).toHaveBeenCalledWith( 'fr' );
		// expect( context.store.dispatch ).toHaveBeenCalledWith( setLocale( 'fr' ) );
		expect( context.lang ).toEqual( 'fr' );
	} );

	it( 'Dispatch locale event if language param is query param', () => {
		context.query.lang = 'fr';
		middleware( context, next );
		expect( next ).toHaveBeenCalledTimes( 1 );
		expect( context.store.dispatch ).toHaveBeenCalledTimes( 1 );
		expect( setLocale ).toHaveBeenCalledWith( 'fr' );
		// expect( context.store.dispatch ).toHaveBeenCalledWith( setLocale( 'fr' ) );
		expect( context.lang ).toEqual( 'fr' );
	} );

	it.each( [ 'zz-notalocale', '../../x#' ] )(
		"doesn't dispatch locale event for the unsupported query param %s",
		( lang ) => {
			context.query.lang = lang;
			middleware( context, next );
			expect( next ).toHaveBeenCalledTimes( 1 );
			expect( context.store.dispatch ).not.toHaveBeenCalled();
			expect( context.lang ).toBeUndefined();
		}
	);

	it( "doesn't dispatch locale event for a query param that isn't a string", () => {
		context.query.lang = [ 'de', 'fr' ];
		middleware( context, next );
		expect( next ).toHaveBeenCalledTimes( 1 );
		expect( context.store.dispatch ).not.toHaveBeenCalled();
		expect( context.lang ).toBeUndefined();
	} );

	it( "doesn't dispatch locale event for an unsupported language param", () => {
		context.params.lang = 'zz-notalocale';
		middleware( context, next );
		expect( next ).toHaveBeenCalledTimes( 1 );
		expect( context.store.dispatch ).not.toHaveBeenCalled();
		expect( context.lang ).toBeUndefined();
	} );

	it.each( [ 'de', 'pt-br', 'zh-tw', 'de_formal' ] )( 'keeps the supported locale %s', ( lang ) => {
		context.query.lang = lang;
		middleware( context, next );
		expect( setLocale ).toHaveBeenCalledWith( lang );
		expect( context.lang ).toEqual( lang );
	} );

	it.each( [
		[ 'DE', 'de' ],
		[ 'pt-BR', 'pt-br' ],
		[ 'zh-TW', 'zh-tw' ],
	] )( 'ignores the letter case of the locale %s', ( lang, expected ) => {
		context.query.lang = lang;
		middleware( context, next );
		expect( setLocale ).toHaveBeenCalledWith( expected );
		expect( context.lang ).toEqual( expected );
	} );

	it( 'maps a locale to the language it resolves to', () => {
		context.query.lang = 'no';
		middleware( context, next );
		expect( setLocale ).toHaveBeenCalledWith( 'nb' );
		expect( context.lang ).toEqual( 'nb' );
	} );
} );
