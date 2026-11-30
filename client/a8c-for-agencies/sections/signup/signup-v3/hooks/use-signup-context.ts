/**
 * Who is signing up, as far as the signup needs to know: Automatticians and
 * proxied visitors see internal flags, and some domains (gmail.com and the
 * like) are too common to check for duplicate agencies. The same request as
 * signup-v2's contact form.
 */
import { useEffect, useState } from 'react';
import wpcom from 'calypso/lib/wp';

export type SignupContext = {
	is_automattician: boolean;
	is_proxied: boolean;
	non_unique_domains: string[];
};

export default function useSignupContext(): SignupContext | null {
	const [ context, setContext ] = useState< SignupContext | null >( null );

	useEffect( () => {
		let cancelled = false;
		wpcom.req
			.get( { path: '/agency/signup-context', apiNamespace: 'wpcom/v2' } )
			.then( ( response: SignupContext ) => ! cancelled && setContext( response ) )
			.catch( () => ! cancelled && setContext( null ) );
		return () => {
			cancelled = true;
		};
	}, [] );

	return context;
}
