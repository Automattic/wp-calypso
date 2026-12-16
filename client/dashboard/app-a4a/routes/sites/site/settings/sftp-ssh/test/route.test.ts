/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import {
	mockAgencySite,
	mockSite,
	mockSiteSettings,
	renderRoute,
	testSite,
} from '../../../../../../../test-utils/render-route';
import '../../../../../../../app-dotcom/routes/sites/site/settings/sftp-ssh';
import '../../../layout';
import '../../../../../layout';

describe( '/sites/$siteSlug/settings/sftp-ssh', () => {
	test( 'renders', async () => {
		mockSite();
		mockAgencySite();
		mockSiteSettings();

		renderRoute( `/sites/${ testSite.slug }/settings/sftp-ssh`, { app: 'a4a' } );

		expect( await screen.findByRole( 'heading', { name: 'SFTP/SSH' } ) ).toBeVisible();
	} );
} );
