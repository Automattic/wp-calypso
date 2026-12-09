/**
 * @vitest-environment jsdom
 */
import { DomainSubtype, type Domain, type Purchase } from '@automattic/api-core';
import { isSupportSession } from '@automattic/calypso-support-session';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type Mock, vi } from 'vitest';
import DomainOverviewRegistration from '..';
import { render } from '../../../../../test-utils';

vi.mock( '@automattic/calypso-support-session', () => ( {
	isSupportSession: vi.fn( () => false ),
} ) );

afterEach( () => {
	( isSupportSession as Mock ).mockReturnValue( false );
} );

function renderRegistration( customProps: Partial< Domain > = {}, purchase?: Partial< Purchase > ) {
	const domain = {
		domain: 'example.com',
		auto_renewing: true,
		auto_renewal_date: '2030-07-15T12:00:00+00:00',
		expiry: '2030-06-15T12:00:00+00:00',
		current_user_can_manage: true,
		privacy_available: true,
		subscription_id: '123',
		subtype: { id: DomainSubtype.DOMAIN_REGISTRATION, label: 'Domain Registration' },
		...customProps,
	} as Domain;

	return render(
		<DomainOverviewRegistration domain={ domain } purchase={ purchase as Purchase | undefined } />
	);
}

const CONTACT = 'Contact details & privacy';
const RENEWAL = 'Renewal & billing';

describe( 'DomainOverviewRegistration', () => {
	test.each< [ string, Partial< Domain >, Partial< Purchase > | undefined ] >( [
		[ 'Auto-renew on', {}, undefined ],
		[ 'Auto-renew off', { auto_renewing: false }, undefined ],
		[ 'Expired', { expired: true }, undefined ],
		[ 'Needs payment method', {}, { expiry_status: 'manual-renew' } ],
		[ 'Auto-renew on', {}, { expiry_status: 'included' } ],
	] )( 'shows %s on the renewal row', async ( badge, customProps, purchase ) => {
		renderRegistration( customProps, purchase );

		expect( await screen.findByText( badge ) ).toBeVisible();
		expect( screen.getByText( CONTACT ) ).toBeVisible();
	} );

	test( 'shows renewal to a non-owner, as the renew card did', async () => {
		renderRegistration( { current_user_is_owner: false, current_user_can_manage: false } );

		expect( await screen.findByText( RENEWAL ) ).toBeVisible();
	} );

	test.each( [
		[ 'has no subscription', { subscription_id: null } ],
		[ 'has no date', { auto_renewal_date: '' } ],
	] )( 'hides renewal when the domain %s', async ( _, customProps ) => {
		renderRegistration( customProps );

		expect( await screen.findByText( CONTACT ) ).toBeVisible();
		expect( screen.queryByText( RENEWAL ) ).not.toBeInTheDocument();
	} );

	const contactRow = () => screen.getByRole( 'link', { name: /Contact details/ } );

	test.each< [ string, Partial< Domain > ] >( [
		[ 'an expired domain', { expired: true } ],
		[ 'a pending transfer', { pending_transfer: true } ],
		[ 'a site redirect', { subtype: { id: DomainSubtype.SITE_REDIRECT, label: 'Site Redirect' } } ],
	] )( 'keeps the link to contact details for %s', async ( _, customProps ) => {
		renderRegistration( customProps );

		await screen.findByText( CONTACT );
		expect( contactRow() ).toHaveAttribute( 'href', '/domains/example.com/contact-info' );
	} );

	test( 'links to the registry policy when privacy is unavailable and the page can’t open', async () => {
		renderRegistration( { current_user_can_manage: false, privacy_available: false } );

		await screen.findByText( CONTACT );
		expect( contactRow() ).toHaveAttribute(
			'href',
			expect.stringContaining( 'privacy-protection' )
		);
	} );

	test( 'shows a disabled row with the privacy state to a non-manager', async () => {
		renderRegistration( { current_user_can_manage: false, private_domain: true } );

		await screen.findByText( CONTACT );
		expect( contactRow() ).toHaveAttribute( 'aria-disabled', 'true' );
		expect( screen.getByText( 'Privacy protection on' ) ).toBeVisible();
	} );

	test( 'opens contact details in a support session', async () => {
		( isSupportSession as Mock ).mockReturnValue( true );
		renderRegistration( { current_user_can_manage: false } );

		await screen.findByText( CONTACT );
		expect( contactRow() ).toHaveAttribute( 'href', '/domains/example.com/contact-info' );
	} );

	test.each( [
		[ 'renew', /Renewal & billing/ ],
		[ 'contact-details', /Contact details & privacy/ ],
	] )( 'tracks a click on the %s row', async ( item, name ) => {
		const { recordTracksEvent } = renderRegistration();

		await userEvent.click( await screen.findByRole( 'link', { name } ) );

		expect( recordTracksEvent ).toHaveBeenCalledWith(
			'calypso_dashboard_domain_overview_item_click',
			{ item, subtype: DomainSubtype.DOMAIN_REGISTRATION, domain: 'example.com' }
		);
	} );

	test( 'hides the section for a connected domain', async () => {
		const { router } = renderRegistration( {
			subtype: { id: DomainSubtype.DOMAIN_CONNECTION, label: 'Domain Connection' },
		} );

		await router.load();
		expect( screen.queryByText( 'Registration' ) ).not.toBeInTheDocument();
	} );
} );
