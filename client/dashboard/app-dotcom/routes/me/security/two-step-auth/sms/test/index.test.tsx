/**
 * @vitest-environment jsdom
 */
import { smsCountryCodesQuery, userSettingsQuery } from '@automattic/api-queries';
import { QueryClient } from '@tanstack/react-query';
import { act, screen } from '@testing-library/react';
import nock from 'nock';
import { render } from '../../../../../../../test-utils';
import SecurityTwoStepAuthSMS from '../index';
import type { UserSettings } from '@automattic/api-core';

const codes = [ '11111111', '22222222' ];

function createQueryClient( settings: Partial< UserSettings > ) {
	const queryClient = new QueryClient( { defaultOptions: { queries: { retry: false } } } );
	queryClient.setQueryData( userSettingsQuery().queryKey, {
		user_login: 'testuser',
		two_step_backup_codes_printed: false,
		...settings,
	} as UserSettings );
	queryClient.setQueryData( smsCountryCodesQuery().queryKey, [
		{ code: 'US', country_name: 'United States', name: 'United States', numeric_code: '+1' },
	] );
	return queryClient;
}

describe( '<SecurityTwoStepAuthSMS>', () => {
	afterEach( () => nock.cleanAll() );

	test( 'generates backup codes right after SMS two-step authentication is turned on', async () => {
		const scope = nock( 'https://public-api.wordpress.com' )
			.post( '/rest/v1.1/me/two-step/backup-codes/new' )
			.reply( 200, { codes } );
		const queryClient = createQueryClient( { two_step_sms_enabled: false } );
		render( <SecurityTwoStepAuthSMS />, { queryClient } );

		await act( async () => {
			queryClient.setQueryData( userSettingsQuery().queryKey, ( settings ) => ( {
				...( settings as UserSettings ),
				two_step_sms_enabled: true,
			} ) );
		} );

		expect( await screen.findByText( codes[ 0 ] ) ).toBeVisible();
		expect( scope.isDone() ).toBe( true );
	} );

	test( 'asks before generating backup codes when returning with unverified codes', async () => {
		const scope = nock( 'https://public-api.wordpress.com' )
			.post( '/rest/v1.1/me/two-step/backup-codes/new' )
			.reply( 200, { codes } );
		render( <SecurityTwoStepAuthSMS />, {
			queryClient: createQueryClient( { two_step_sms_enabled: true } ),
		} );

		expect( await screen.findByRole( 'button', { name: 'Generate new codes' } ) ).toBeVisible();
		expect( scope.isDone() ).toBe( false );
	} );
} );
