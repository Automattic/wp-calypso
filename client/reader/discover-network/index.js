import { makeLayout, render as clientRender } from 'calypso/controller';
import { setLocaleMiddleware } from 'calypso/controller/shared';
import { sidebar } from 'calypso/reader/controller';
import { agentNetwork, discoverNetwork, joinNetwork } from './controller';

export default function ( router ) {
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
