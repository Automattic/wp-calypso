import { createElement } from 'react';
import AccountSettingsClosedComponent from 'calypso/me/account-close/closed';

export function accountClosed( context, next ) {
	context.primary = createElement( AccountSettingsClosedComponent );
	next();
}
