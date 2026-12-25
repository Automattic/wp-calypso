import { wpcom } from '../wpcom-fetcher';
import type { User, TwoStep, WebSession } from './types';

let decode: Promise< typeof import( 'he' ).decode > | undefined;

async function decodeText( text: string ) {
	if ( ! decode ) {
		decode = ( async () => ( await import( 'he' ) ).decode )();
	}
	return ( await decode )( text );
}

async function decodeEntities( text: string ) {
	// Bypass decode if text doesn't include entities
	if ( 'string' !== typeof text || -1 === text.indexOf( '&' ) ) {
		return text;
	}
	return await decodeText( text );
}

async function decodeUserObject( user: User ): Promise< User > {
	const decodedKeys = [ 'display_name', 'description', 'user_URL' ];
	const decodedUser = { ...user };

	for ( const key of Object.keys( decodedUser ) as Array< keyof User > ) {
		if ( ! decodedKeys.includes( key ) ) {
			continue;
		}

		const value = decodedUser[ key ];
		if ( typeof value === 'string' ) {
			decodedUser[ key ] = ( await decodeEntities( value ) ) as never;
		}
	}

	return decodedUser;
}

export async function fetchUser(): Promise< User > {
	const user = await wpcom.req.get( '/me', { meta: 'flags' } );
	return decodeUserObject( user );
}

export async function fetchTwoStep(): Promise< TwoStep > {
	return wpcom.req.get( '/me/two-step' );
}

export function fetchWebSessions(
	page: number,
	perPage: number
): Promise< { sessions: WebSession[]; totalItems: number; totalPages: number } > {
	return new Promise( ( resolve, reject ) => {
		wpcom.req.get< WebSession[] >(
			{ path: '/me/sessions', apiNamespace: 'wpcom/v2' },
			{ page, per_page: perPage },
			( error: Error | null, sessions: WebSession[], headers: Record< string, string > ) => {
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
