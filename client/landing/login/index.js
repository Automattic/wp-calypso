import page from '@automattic/calypso-router';
import { QueryClient } from '@tanstack/react-query';
import { setupLocale } from 'calypso/boot/locale';
import { render, revealServerRenderedMarkup } from 'calypso/controller/web-util';
import { loadBilmurSpa } from 'calypso/lib/bilmur-spa/module';
import { initializeCurrentUser } from 'calypso/lib/user/shared-utils';
import initLoginSection from 'calypso/login';
import { captureChatGPTConnectorAttempt } from 'calypso/login/chatgpt-connector/storage';
import { getStateFromCache } from 'calypso/state/initial-state';
import { setStore } from 'calypso/state/redux-store';
import { setupMiddlewares, configureReduxStore } from './common';
import createStore from './store';

import '@wordpress/theme/design-tokens.css';
import 'calypso/assets/stylesheets/style.scss';

async function main() {
	let initialConnector = captureChatGPTConnectorAttempt();
	// The login section is part of this entry, so its styles are all injected by now.
	revealServerRenderedMarkup();
	loadBilmurSpa();
	const currentUser = await initializeCurrentUser();
	const store = createStore();
	setStore( store, getStateFromCache( currentUser?.ID ) );
	configureReduxStore( currentUser, store );
	setupMiddlewares( currentUser, store );
	await setupLocale( currentUser, store );
	// Plain client (no persistence): /log-in is logged-out-only, so the user-keyed
	// cache from createQueryClient would never hit. Skips the async hydrate too.
	// If this boot ever needs to support logged-in users, switch to createQueryClient().
	const queryClient = new QueryClient();

	page( '*', ( context, next ) => {
		context.initialConnector = initialConnector;
		initialConnector = null;
		context.store = store;
		context.queryClient = queryClient;
		next();
	} );

	page.exit( '*', ( context, next ) => {
		context.store = store;
		context.queryClient = queryClient;
		next();
	} );

	initLoginSection( ( route, ...handlers ) => page( route, ...handlers, render ) );
	page.start();
}

main();
