import config from '@automattic/calypso-config';
import { makeLayout, render as clientRender } from 'calypso/controller';
import { setLocaleMiddleware } from 'calypso/controller/shared';
import { sidebar } from 'calypso/reader/controller';
import { readerNotFound } from 'calypso/reader/lib/reader-router';
import { agentNetwork, discoverNetwork, joinNetwork } from './controller';

export default function ( router ) {
	if ( ! config.isEnabled( 'reader/discover-network' ) ) {
		router( '/discover-our-network', readerNotFound );
		router( '/discover-our-network/join', readerNotFound );
		router( '/discover-our-network/agent', readerNotFound );
		return;
	}

	router(
		'/discover-our-network',
		setLocaleMiddleware(),
		sidebar,
		discoverNetwork,
		makeLayout,
		clientRender
	);

	router(
		'/discover-our-network/join',
		setLocaleMiddleware(),
		sidebar,
		joinNetwork,
		makeLayout,
		clientRender
	);

	router(
		'/discover-our-network/agent',
		setLocaleMiddleware(),
		sidebar,
		agentNetwork,
		makeLayout,
		clientRender
	);
}
