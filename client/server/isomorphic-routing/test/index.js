import { vi } from 'vitest';
import { applyMiddlewares, getNormalizedPath } from '..';

describe( 'getNormalizedPath', () => {
	test( 'should return expected results for a variety of inputs', () => {
		const pathnames = [ '/', '/shortpath', '/a/longer/path', '/specialchars/%2F%3F%26%3D%25' ];
		const queries = [
			{},
			{ a: 'query' },
			{ '?tricky=query': '' },
			{ key: '=tricky&value=;)' },
			{ emptyValue: '' },
			{ nullValue: null },
		];

		// Cartesian product: paths * queries
		pathnames.forEach( ( pathname ) =>
			queries.forEach( ( query ) =>
				expect( getNormalizedPath( pathname, query ) ).toMatchSnapshot()
			)
		);
	} );

	test( 'should return pathname for routes with no query', () => {
		const pathname = '/my/path';
		const query = {};

		expect( getNormalizedPath( pathname, query ) ).toBe( '/my/path' );
	} );

	test( 'should return normalized path for one query param', () => {
		const pathname = '/';
		const query = { cache_me: '1' };

		expect( getNormalizedPath( pathname, query ) ).toBe( '/?cache_me=1' );
	} );

	test( 'should return normalized pathname for multiple query params', () => {
		const pathname = '/';
		const query = { cache_me: '1', and_me: '2', me_too: '3' };

		expect( getNormalizedPath( pathname, query ) ).toBe( '/?and_me=2&cache_me=1&me_too=3' );
	} );

	test( 'should return a stable key pathname', () => {
		const pathname = '/';
		const query = { a: '1', b: '2' };
		const querySwapped = { b: '2', a: '1' };

		expect( getNormalizedPath( pathname, query ) ).toBe(
			getNormalizedPath( pathname, querySwapped )
		);
	} );

	test( 'should handle "empty" query params coherently', () => {
		expect( getNormalizedPath( '/', { empty: '' } ) ).toBe(
			getNormalizedPath( '/', { empty: null } )
		);
	} );

	test( 'should produce unique results', () => {
		expect( getNormalizedPath( '/', { key: 'val' } ) ).not.toBe(
			getNormalizedPath( '/', { 'key=val': '' } )
		);
	} );

	test( 'should consider paths with trailing slashes the same as paths without', () => {
		expect( getNormalizedPath( '/hello/' ) ).toBe( getNormalizedPath( '/hello' ) );
	} );
} );

describe( 'applyMiddlewares', () => {
	const flushPromises = () => new Promise( ( resolve ) => setTimeout( resolve, 0 ) );

	const makeContext = () => ( { res: { req: { logger: { error: vi.fn() } } } } );

	test( 'passes a synchronous throw to the error handler', () => {
		const error = new Error( 'sync' );
		const after = vi.fn();
		const errorHandler = vi.fn();

		applyMiddlewares(
			makeContext(),
			() => {
				throw error;
			},
			( context, next ) => after( next ),
			// eslint-disable-next-line no-unused-vars
			( err, context, next ) => errorHandler( err )
		);

		expect( after ).not.toHaveBeenCalled();
		expect( errorHandler ).toHaveBeenCalledWith( error );
	} );

	test( 'passes an async rejection to the error handler', async () => {
		const error = new URIError( 'URI malformed' );
		const after = vi.fn();
		const errorHandler = vi.fn();

		applyMiddlewares(
			makeContext(),
			async () => {
				throw error;
			},
			( context, next ) => after( next ),
			// eslint-disable-next-line no-unused-vars
			( err, context, next ) => errorHandler( err )
		);
		await flushPromises();

		expect( after ).not.toHaveBeenCalled();
		expect( errorHandler ).toHaveBeenCalledTimes( 1 );
		expect( errorHandler ).toHaveBeenCalledWith( error );
	} );

	test( 'passes a rejection without a reason to the error handler as an error', async () => {
		const after = vi.fn();
		const errorHandler = vi.fn();

		applyMiddlewares(
			makeContext(),
			() => Promise.reject(),
			( context, next ) => after( next ),
			// eslint-disable-next-line no-unused-vars
			( err, context, next ) => errorHandler( err )
		);
		await flushPromises();

		expect( after ).not.toHaveBeenCalled();
		expect( errorHandler ).toHaveBeenCalledTimes( 1 );
		expect( errorHandler ).toHaveBeenCalledWith( expect.any( Error ) );
	} );

	test( 'passes an async error handler rejection to the next error handler', async () => {
		const first = new Error( 'first' );
		const second = new Error( 'second' );
		const lastHandler = vi.fn();

		applyMiddlewares(
			makeContext(),
			( context, next ) => next( first ),
			// eslint-disable-next-line no-unused-vars
			async ( err, context, next ) => {
				throw second;
			},
			// eslint-disable-next-line no-unused-vars
			( err, context, next ) => lastHandler( err )
		);
		await flushPromises();

		expect( lastHandler ).toHaveBeenCalledWith( second );
	} );

	test( 'logs, without calling the error handler, a rejection after next was called', async () => {
		const error = new Error( 'late' );
		const context = makeContext();
		const after = vi.fn();
		const errorHandler = vi.fn();

		applyMiddlewares(
			context,
			async ( ctx, next ) => {
				next();
				throw error;
			},
			( ctx, next ) => after( next ),
			// eslint-disable-next-line no-unused-vars
			( err, ctx, next ) => errorHandler( err )
		);
		await flushPromises();

		expect( after ).toHaveBeenCalledTimes( 1 );
		expect( errorHandler ).not.toHaveBeenCalled();
		expect( context.res.req.logger.error ).toHaveBeenCalledWith( error );
	} );

	test( 'logs, without calling the error handler, a synchronous throw after next was called', () => {
		const error = new Error( 'late sync' );
		const context = makeContext();
		const after = vi.fn();
		const errorHandler = vi.fn();

		applyMiddlewares(
			context,
			( ctx, next ) => {
				next();
				throw error;
			},
			( ctx, next ) => after( next ),
			// eslint-disable-next-line no-unused-vars
			( err, ctx, next ) => errorHandler( err )
		);

		expect( after ).toHaveBeenCalledTimes( 1 );
		expect( errorHandler ).not.toHaveBeenCalled();
		expect( context.res.req.logger.error ).toHaveBeenCalledWith( error );
	} );

	test( 'logs a rejection from an async error handler that already called next', async () => {
		const first = new Error( 'first' );
		const late = new Error( 'late' );
		const context = makeContext();
		const lastHandler = vi.fn();

		applyMiddlewares(
			context,
			( ctx, next ) => next( first ),
			// eslint-disable-next-line no-unused-vars
			async ( err, ctx, next ) => {
				next( err );
				throw late;
			},
			// eslint-disable-next-line no-unused-vars
			( err, ctx, next ) => lastHandler( err )
		);
		await flushPromises();

		expect( lastHandler ).toHaveBeenCalledTimes( 1 );
		expect( lastHandler ).toHaveBeenCalledWith( first );
		expect( context.res.req.logger.error ).toHaveBeenCalledWith( late );
	} );

	test( 'logs, without calling the error handler, a rejection after the response was sent', async () => {
		const error = new Error( 'after redirect' );
		const context = makeContext();
		const errorHandler = vi.fn();

		applyMiddlewares(
			context,
			async ( ctx ) => {
				ctx.res.headersSent = true;
				throw error;
			},
			// eslint-disable-next-line no-unused-vars
			( err, ctx, next ) => errorHandler( err )
		);
		await flushPromises();

		expect( errorHandler ).not.toHaveBeenCalled();
		expect( context.res.req.logger.error ).toHaveBeenCalledWith( error );
	} );

	test( 'logs, without calling the error handler, a synchronous throw after the response was sent', () => {
		const error = new Error( 'after redirect' );
		const context = makeContext();
		const errorHandler = vi.fn();

		applyMiddlewares(
			context,
			( ctx ) => {
				ctx.res.headersSent = true;
				throw error;
			},
			// eslint-disable-next-line no-unused-vars
			( err, ctx, next ) => errorHandler( err )
		);

		expect( errorHandler ).not.toHaveBeenCalled();
		expect( context.res.req.logger.error ).toHaveBeenCalledWith( error );
	} );

	test( 'calls the error handler once when a middleware catches its own rejection with next', async () => {
		const error = new Error( 'handled' );
		const errorHandler = vi.fn();

		applyMiddlewares(
			makeContext(),
			( context, next ) =>
				Promise.reject( error )
					.then( () => next() )
					.catch( next ),
			// eslint-disable-next-line no-unused-vars
			( err, context, next ) => errorHandler( err )
		);
		await flushPromises();

		expect( errorHandler ).toHaveBeenCalledTimes( 1 );
		expect( errorHandler ).toHaveBeenCalledWith( error );
	} );

	test( 'runs the chain normally when async middlewares resolve', async () => {
		const after = vi.fn();
		const errorHandler = vi.fn();

		applyMiddlewares(
			makeContext(),
			async ( context, next ) => {
				await Promise.resolve();
				next();
			},
			( context, next ) => after( next ),
			// eslint-disable-next-line no-unused-vars
			( err, context, next ) => errorHandler( err )
		);
		await flushPromises();

		expect( after ).toHaveBeenCalledTimes( 1 );
		expect( errorHandler ).not.toHaveBeenCalled();
	} );
} );
