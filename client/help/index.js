import page from '@automattic/calypso-router';
import { makeLayout, redirectLoggedOut, render as clientRender } from 'calypso/controller';
import { helpCenterWindow, reportMissingSession } from './controller';

export default function () {
	page(
		'/help',
		reportMissingSession,
		redirectLoggedOut,
		helpCenterWindow,
		makeLayout,
		clientRender
	);
}
