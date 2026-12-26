import { isUserLoggedIn } from 'calypso/state/current-user/selectors';
import { recordReaderTracksEvent } from 'calypso/state/reader/analytics/actions';
import { NetworkAgentPage } from './agent-page';
import { JoinNetwork } from './landing';
import { DiscoverNetwork } from './main';
import type { Context } from '@automattic/calypso-router';

export const discoverNetwork = ( context: Context, next: () => void ) => {
	const state = context.store.getState();
	context.store.dispatch(
		recordReaderTracksEvent( 'calypso_reader_discover_network_viewed', {
			logged_in: isUserLoggedIn( state ),
		} )
	);
	context.primary = <DiscoverNetwork />;
	next();
};

export const joinNetwork = ( context: Context, next: () => void ) => {
	const state = context.store.getState();
	context.store.dispatch(
		recordReaderTracksEvent( 'calypso_reader_discover_network_landing_viewed', {
			logged_in: isUserLoggedIn( state ),
		} )
	);
	context.primary = <JoinNetwork />;
	next();
};

export const agentNetwork = ( context: Context, next: () => void ) => {
	const state = context.store.getState();
	context.store.dispatch(
		recordReaderTracksEvent( 'calypso_reader_discover_network_agent_page_viewed', {
			logged_in: isUserLoggedIn( state ),
		} )
	);
	context.primary = <NetworkAgentPage />;
	next();
};
