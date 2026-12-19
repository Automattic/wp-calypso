import { useEffect, useRef, useState } from 'react';
import { logBuildWowEvent } from 'calypso/landing/stepper/utils/build-wow';
import { getBuildWowApiOverride } from '../poller';
import { subscribeToBuildWowStream } from './subscribe';
import type { BuildWowStreamState } from './reducer';
import type { BuildWowStreamInfo } from './types';

const LOCAL_FEED_AUTHORIZATION = 'Bearer local-status-server';

export type BuildWowStreamView = {
	info: BuildWowStreamInfo;
	state: BuildWowStreamState;
	authorize?: () => Promise< string | null >;
};

/**
 * Follows the run the status endpoint advertises. A new run id starts over
 * from nothing, so a retried build never shows the previous run's plan. When
 * the feed stops, the last state stays on screen and status polling carries
 * on alone.
 */
export function useBuildWowStream(
	info: BuildWowStreamInfo | null,
	token: string | null = null
): BuildWowStreamView | null {
	const [ view, setView ] = useState< BuildWowStreamView | null >( null );
	// Read on every request, so the feed goes on with the latest token after the first expires.
	const tokenRef = useRef( token );
	useEffect( () => {
		tokenRef.current = token;
	}, [ token ] );

	useEffect( () => {
		setView( null );
		if ( ! info ) {
			return;
		}

		// Site-scoped: a Bearer for this blog, the WordPress.com OAuth token where
		// Calypso has one, otherwise a JWT minted through the proxy. Loaded on
		// demand so runs without a feed never pull in the agents-manager code.
		// A feed from a local status server (?build_wow_api=) ignores credentials
		// and names no WordPress.com site, so it gets a placeholder and never sees
		// the signed-in user's token.
		const isLocalFeed = getBuildWowApiOverride() !== null;
		let authProvider: ( () => Promise< Record< string, string > > ) | undefined;
		const authorize = async () => {
			if ( isLocalFeed ) {
				return LOCAL_FEED_AUTHORIZATION;
			}
			// A visitor without an account has only the token the status reply hands out.
			if ( tokenRef.current ) {
				return `Bearer ${ tokenRef.current }`;
			}
			try {
				if ( ! authProvider ) {
					const { createCalypsoAuthProvider } =
						await import( '@automattic/agents-manager/src/auth/calypso-auth-provider' );
					authProvider = createCalypsoAuthProvider( info.blogId );
				}
				return ( await authProvider() ).Authorization ?? null;
			} catch {
				return null;
			}
		};

		const unsubscribe = subscribeToBuildWowStream( {
			info,
			authorize,
			onState: ( state ) => setView( { info, state, authorize } ),
			onStop: ( reason ) =>
				logBuildWowEvent(
					'site_generation_stream_stopped',
					{ reason, run_id: info.runId, graph: info.graph },
					info.blogId
				),
		} );

		return unsubscribe;
	}, [ info ] );

	return view;
}
