/**
 * @vitest-environment jsdom
 */

import { screen, waitFor, within } from '@testing-library/react';
import nock from 'nock';
import { vi } from 'vitest';
import HostingActivationDeepLink from '..';
import { render } from '../../../../../test-utils';
import type { Site } from '@automattic/api-core';

vi.mock( '@automattic/calypso-config', () => {
	globalThis.window.configData = { env_id: 'dashboard-horizon' };
	return import( '../../../../../../../packages/calypso-config/src' );
} );

const businessSite = {
	ID: 1,
	slug: 'example.wordpress.com',
	is_wpcom_atomic: false,
	plan: { features: { active: [ 'atomic', 'sftp' ] } },
} as Site;

const originalUrl = window.location.href;

afterEach( () => {
	nock.cleanAll();
	window.history.replaceState( null, '', originalUrl );
} );

test( 'opens the activation modal for a site that can activate hosting, and clears the param', async () => {
	nock( 'https://public-api.wordpress.com' )
		.get( '/rest/v1/sites/1/automated-transfers/eligibility' )
		.reply( 200, { is_eligible: true, errors: [], warnings: {} } );
	window.history.replaceState( null, '', '/?activate-hosting=true' );

	render( <HostingActivationDeepLink site={ businessSite } /> );

	const dialog = await screen.findByRole( 'dialog', { name: 'One more step' } );
	expect(
		within( dialog ).getByRole( 'button', { name: 'Activate hosting features' } )
	).toBeEnabled();
	await waitFor( () => expect( window.location.search ).toBe( '' ) );
} );

test( 'does not open the modal for a site whose hosting features are already active', async () => {
	window.history.replaceState( null, '', '/?activate-hosting=true' );

	render( <HostingActivationDeepLink site={ { ...businessSite, is_wpcom_atomic: true } } /> );

	await waitFor( () => expect( window.location.search ).toBe( '' ) );
	expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument();
} );
