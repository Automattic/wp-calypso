/** @vitest-environment jsdom */
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { render } from '../../../../../test-utils';
import { SiteSettings } from '../index';

const SITE_ID = 1;

const streamSettings = {
	new_comment: false,
	comment_like: false,
	post_like: false,
	follow: false,
	achievement: false,
	mentions: false,
	scheduled_publicize: false,
	recommended_blog: false,
	blogging_prompt: false,
	draft_post_prompt: false,
	form_response: false,
};

const settings = {
	blogs: [
		{
			blog_id: SITE_ID,
			timeline: streamSettings,
			email: streamSettings,
			devices: [ { ...streamSettings, device_id: 5 } ],
		},
	],
	other: {},
	wpcom: {},
};

function mockSettingsAndDevices() {
	nock( 'https://public-api.wordpress.com' )
		.get( '/rest/v1.1/me/notifications/settings' )
		.query( true )
		.reply( 200, settings );
	nock( 'https://public-api.wordpress.com' )
		.get( '/rest/v1.1/notifications/devices' )
		.query( true )
		.reply( 200, [
			{ device_id: '5', device_name: 'Phone', device_model: 'Phone', device_type: 'ios' },
		] );
}

function mockPendingSave() {
	const { promise: released, resolve: release } = Promise.withResolvers< void >();
	nock( 'https://public-api.wordpress.com' )
		.post( '/rest/v1.1/me/notifications/settings' )
		.query( ( query ) => ! query.applyToAll )
		.reply( async () => {
			await released;
			return [ 200, settings ];
		} );
	return release;
}

describe( '<SiteSettings>', () => {
	afterEach( () => nock.cleanAll() );

	test.each( [ 'Web', 'Email', 'Devices' ] )(
		'%s: "Apply to all sites" stays idle during a per-site save, and the dialog waits for it',
		async ( tab ) => {
			const user = userEvent.setup();
			mockSettingsAndDevices();
			render( <SiteSettings siteId={ SITE_ID } /> );

			await user.click( await screen.findByRole( 'tab', { name: tab } ) );
			const [ firstToggle ] = await screen.findAllByRole( 'checkbox' );
			const releaseSave = mockPendingSave();
			await user.click( firstToggle );
			await waitFor( () => expect( firstToggle ).toBeDisabled() );

			const applyToAll = screen.getByRole( 'button', { name: 'Apply to all sites' } );
			expect( applyToAll ).toBeEnabled();
			expect( applyToAll ).not.toHaveClass( 'is-busy' );

			await user.click( applyToAll );
			const confirm = await screen.findByRole( 'button', { name: 'Yes, apply to all sites' } );
			expect( confirm ).toBeDisabled();

			releaseSave();
			await waitFor( () => expect( confirm ).toBeEnabled() );

			const applyAll = nock( 'https://public-api.wordpress.com' )
				.post( '/rest/v1.1/me/notifications/settings' )
				.query( { applyToAll: 'true' } )
				.reply( 200, settings );
			await user.click( confirm );
			await waitFor( () => expect( applyAll.isDone() ).toBe( true ) );
		}
	);
} );
