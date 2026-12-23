import type { WpcomRequestParams } from 'wpcom-proxy-request';

type RequestCallback = ( error: unknown, response: unknown ) => void;
type RequestQuery = Record< string, string | number >;

interface WpcomClient {
	req: {
		get: ( params: WpcomRequestParams, query: RequestQuery, callback: RequestCallback ) => unknown;
		post: (
			params: WpcomRequestParams,
			query: RequestQuery,
			body: object | undefined,
			callback: RequestCallback
		) => unknown;
	};
}

/**
 * Makes a request function that packages can use in place of `wpcom-proxy-request`.
 *
 * An account created in a flow is signed in by a bearer token that only the shared wpcom client
 * carries. A bare proxy request is authenticated by a JWT bound to the browser's login cookie
 * instead, and a login, logout or second signup in another tab invalidates that JWT while the
 * token stays good.
 * @param wpcom The shared client, from `calypso/lib/wp`.
 */
export function createWpcomRequester( wpcom: WpcomClient ) {
	return < T >( params: WpcomRequestParams ): Promise< T > => {
		const { query, body, method, ...rest } = params;
		const queryObject =
			typeof query === 'string'
				? Object.fromEntries( new URLSearchParams( query ) )
				: ( query ?? {} );

		return new Promise< T >( ( resolve, reject ) => {
			const callback: RequestCallback = ( error, response ) => {
				if ( error ) {
					reject( error );
				} else {
					resolve( response as T );
				}
			};

			if ( method && method.toUpperCase() !== 'GET' ) {
				wpcom.req.post( { ...rest, method }, queryObject, body, callback );
			} else {
				wpcom.req.get( rest, queryObject, callback );
			}
		} );
	};
}
