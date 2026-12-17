/**
 * @vitest-environment jsdom
 */
import { activeAgencyQuery, agencyProductsQuery } from '@automattic/api-queries';
import { QueryClient } from '@tanstack/react-query';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { vi } from 'vitest';
import Snackbars from '../../../../app/snackbars';
import { render } from '../../../../test-utils';
import RevokeLicenseModal from '../revoke-license-modal';
import type { Agency, AgencyProduct, JetpackLicense } from '@automattic/api-core';

const API = 'https://public-api.wordpress.com';
const AGENCY_ID = 123;

const baseLicense: JetpackLicense = {
	license_id: 1,
	license_key: 'jetpack-backup-t1_abc',
	product_id: 1,
	product: 'Jetpack VaultPress Backup',
	user_id: null,
	username: null,
	blog_id: null,
	siteurl: null,
	has_downloads: true,
	issued_at: '2026-01-01 00:00:00',
	attached_at: null,
	revoked_at: null,
	owner_type: 'jetpack_partner_key',
	quantity: null,
	parent_license_id: null,
	meta: null,
	referral: null,
};

function mockRevoke( status = 200, body: object = {} ) {
	return nock( API ).delete( '/wpcom/v2/agency/license' ).reply( status, body );
}

function captureSurvey() {
	const body: { value?: unknown } = {};
	const scope = nock( API )
		.post( '/wpcom/v2/marketing/survey', ( posted ) => {
			body.value = posted;
			return true;
		} )
		.reply( 200, { success: true, err: null } );
	return { body, scope };
}

function renderModal( license: JetpackLicense, products: AgencyProduct[] = [] ) {
	const closeModal = vi.fn();
	const queryClient = new QueryClient();
	queryClient.setQueryData( activeAgencyQuery().queryKey, { id: AGENCY_ID } as Agency );
	queryClient.setQueryData( agencyProductsQuery( AGENCY_ID ).queryKey, products );
	render(
		<>
			<RevokeLicenseModal license={ license } closeModal={ closeModal } />
			<Snackbars />
		</>,
		{ queryClient }
	);
	return { closeModal };
}

describe( '<RevokeLicenseModal> churn feedback', () => {
	beforeEach( () => nock.cleanAll() );

	test( 'does not revoke until a reason is picked', async () => {
		const user = userEvent.setup();
		renderModal( baseLicense );

		const revoke = screen.getByRole( 'button', { name: 'Revoke license' } );
		expect( revoke ).toBeDisabled();

		await user.click( screen.getByRole( 'checkbox', { name: 'It was the wrong product' } ) );
		expect( revoke ).toBeEnabled();
	} );

	test( 'files the churn survey once the license is revoked', async () => {
		const user = userEvent.setup();
		mockRevoke();
		const { body } = captureSurvey();
		const { closeModal } = renderModal( {
			...baseLicense,
			referral: { id: 1 } as JetpackLicense[ 'referral' ],
		} );

		await user.click( screen.getByRole( 'checkbox', { name: 'It was the wrong product' } ) );
		await user.click( screen.getByRole( 'checkbox', { name: 'I was just trying it out' } ) );
		await user.type(
			screen.getByRole( 'textbox', { name: 'Anything else we should know?' } ),
			'Too pricey'
		);
		await user.click( screen.getByRole( 'button', { name: 'Revoke license' } ) );

		await waitFor( () => expect( closeModal ).toHaveBeenCalled() );
		await waitFor( () => expect( body.value ).toBeDefined() );
		expect( body.value ).toEqual( {
			site_id: AGENCY_ID,
			survey_id: 'a4a-feedback-license-cancel-product',
			survey_responses: {
				comment: { text: 'Too pricey' },
				suggestions: { text: 'it-was-the-wrong-product, i-was-just-trying-it-out' },
				cta: 'cancel',
				meta: {
					product_name: 'Jetpack VaultPress Backup',
					license_key: 'jetpack-backup-t1_abc',
					license_type: 'client',
				},
			},
		} );
	} );

	test( 'does not file the survey when the revoke fails, and shows a generic error', async () => {
		const user = userEvent.setup();
		const revoke = mockRevoke( 500, { message: '' } );
		const { scope } = captureSurvey();
		const { closeModal } = renderModal( baseLicense );

		await user.click( screen.getByRole( 'checkbox', { name: 'It was the wrong product' } ) );
		await user.click( screen.getByRole( 'button', { name: 'Revoke license' } ) );

		await waitFor( () => expect( revoke.isDone() ).toBe( true ) );
		await waitFor( () =>
			expect( screen.getByRole( 'button', { name: 'Revoke license' } ) ).toBeEnabled()
		);
		expect( scope.isDone() ).toBe( false );
		expect( closeModal ).not.toHaveBeenCalled();
		await waitFor( () =>
			expect(
				screen.getByText( 'Something went wrong. Please try again.', {
					ignore: '.a11y-speak-region, script, style',
				} )
			).toBeVisible()
		);
	} );

	test( 'files a hosting survey for a Pressable plan after the second confirmation', async () => {
		const user = userEvent.setup();
		mockRevoke();
		const { body } = captureSurvey();
		renderModal( { ...baseLicense, license_key: 'pressable-wp-1_abc', product: 'Pressable' } );

		await user.click( screen.getByRole( 'checkbox', { name: 'My client no longer needs it' } ) );
		await user.click( screen.getByRole( 'button', { name: 'Revoke license' } ) );
		await user.click( screen.getByRole( 'button', { name: 'Revoke Pressable plan license' } ) );

		await waitFor( () => expect( body.value ).toBeDefined() );
		expect( body.value ).toMatchObject( {
			survey_id: 'a4a-feedback-license-cancel-hosting',
			survey_responses: {
				suggestions: { text: 'my-client-no-longer-needs-it' },
				meta: { license_type: 'agency' },
			},
		} );
	} );

	test( 'lists the Pressable plan limits for a license bought on the yearly term', async () => {
		const pressablePlan: AgencyProduct = {
			name: 'Pressable Signature 1',
			slug: 'pressable-hosting-signature-1',
			product_id: 100,
			monthly_product_id: 100,
			yearly_product_id: 101,
			currency: 'USD',
			metadata: {
				sites: 5,
				visits: 50000,
				storage: 20,
				php_worker_count: 2,
				category: 'signature',
			},
			family_slug: 'pressable-hosting',
		};
		renderModal(
			{ ...baseLicense, license_key: 'pressable-wp-1_abc', product: 'Pressable', product_id: 101 },
			[ pressablePlan ]
		);

		expect( screen.getByText( '5 WordPress installs' ) ).toBeVisible();
		expect( screen.getByText( '20GB of storage' ) ).toBeVisible();
		expect( screen.queryByText( 'Custom WordPress installs' ) ).not.toBeInTheDocument();
	} );
} );
