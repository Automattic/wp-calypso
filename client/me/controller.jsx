import page from '@automattic/calypso-router';
import { localizeUrl } from '@automattic/i18n-utils';
import { createElement } from 'react';
import ConnectClaudeComponent from 'calypso/me/connect-claude';
import SidebarComponent from 'calypso/me/sidebar';

export function sidebar( context, next ) {
	context.secondary = createElement( SidebarComponent, {
		context: context,
	} );

	next();
}

export function connectClaude( context, next ) {
	context.primary = <ConnectClaudeComponent />;
	next();
}

export function appsRedirect() {
	window.location.replace( localizeUrl( 'https://apps.wordpress.com/' ) );
}

export function developerRedirect() {
	window.location.replace( localizeUrl( 'https://developer.wordpress.com/' ) );
}

export function profileRedirect() {
	page.redirect( '/me' );
}
