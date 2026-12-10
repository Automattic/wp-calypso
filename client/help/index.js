import page from '@automattic/calypso-router';
import { makeLayout, redirectLoggedOut, render as clientRender } from 'calypso/controller';
import { helpCenterWindow } from './controller';

export default function () {
	page( '/help', redirectLoggedOut, helpCenterWindow, makeLayout, clientRender );
}
