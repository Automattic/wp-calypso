import { wpcom } from '../wpcom-fetcher';
import type { AccountSession } from './types';

export function fetchAccountSessions(
	page: number,
	perPage: number
): Promise< { sessions: AccountSession[]; totalItems: number; totalPages: number } > {
	return new Promise( ( resolve, reject ) => {
		wpcom.req.get< AccountSession[] >(
			{ path: '/me/sessions', apiNamespace: 'wpcom/v2' },
			{ page, per_page: perPage },
			( error: Error | null, sessions: AccountSession[], headers: Record< string, string > ) => {
				if ( error ) {
					reject( error );
					return;
				}
				const count = headers?.[ 'X-WP-Total' ] ?? headers?.[ 'x-wp-total' ];
				const pages = headers?.[ 'X-WP-TotalPages' ] ?? headers?.[ 'x-wp-totalpages' ];
				const loaded = sessions.length ? ( page - 1 ) * perPage + sessions.length : 0;
				const totalItems = Number( count ?? loaded );
				const totalPages = Number(
					pages ??
						( count === undefined && sessions.length === perPage
							? page + 1
							: Math.ceil( totalItems / perPage ) )
				);
				resolve( { sessions, totalItems, totalPages } );
			}
		);
	} );
}
