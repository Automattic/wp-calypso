/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import {
	mockAgency,
	mockSmsCountryCodes,
	renderRoute,
	testAgency,
} from '../../../../../../test-utils/render-route';
import '../../../../../../agency/partner-directory/lead-matching/preferences';
import '../../../../../../agency/partner-directory/layout';
import '../../../../../../agency/layout';
import type { Agency } from '@automattic/api-core';

describe( '/partner-directory/lead-matching/preferences', () => {
	test( 'renders', async () => {
		mockAgency( {
			...testAgency,
			partner_directory: { allowed: true },
			profile: { partner_directory_application: { directories: [ { status: 'approved' } ] } },
		} as Agency );
		mockSmsCountryCodes();
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( `/wpcom/v2/agency/${ testAgency.id }/lead-matching` )
			.query( true )
			.reply( 200, {} );

		renderRoute( '/partner-directory/lead-matching/preferences', { app: 'a4a' } );

		expect(
			await screen.findByRole( 'heading', { name: 'Lead matching preferences' } )
		).toBeVisible();
	} );
} );
