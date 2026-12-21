/**
 * @vitest-environment jsdom
 */
import { DomainSubtype, type Domain, type Purchase } from '@automattic/api-core';
import { domainQuery, purchaseQuery } from '@automattic/api-queries';
import { QueryClient } from '@tanstack/react-query';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import DangerZone from '..';
import { render } from '../../../../../test-utils';

vi.mock( '../../../../../app-dotcom/routes/domains/domain/route', async () => ( {
	...( await vi.importActual<
		typeof import( '../../../../../app-dotcom/routes/domains/domain/route' )
	>( '../../../../../app-dotcom/routes/domains/domain/route' ) ),
	domainRoute: {
		useParams: () => ( { domainName: 'example.com' } ),
	},
} ) );

function renderActions(
	domainProps: Partial< Domain >,
	purchaseProps: Partial< Purchase > = { is_renewable: true }
) {
	const domain = {
		domain: 'example.com',
		subscription_id: '456',
		current_user_is_owner: true,
		subtype: { id: DomainSubtype.DOMAIN_REGISTRATION, label: 'Domain Registration' },
		...domainProps,
	} as Domain;
	const queryClient = new QueryClient( {
		defaultOptions: { queries: { retry: false, staleTime: Infinity } },
	} );
	queryClient.setQueryData( domainQuery( domain.domain ).queryKey, domain );
	queryClient.setQueryData( purchaseQuery( 456 ).queryKey, {
		ID: 456,
		...purchaseProps,
	} as Purchase );
	return render(
		<>
			<DangerZone />
			<p>Rendered</p>
		</>,
		{ queryClient }
	);
}

describe( 'domain overview actions', () => {
	test( 'shows the Danger zone heading, without Renew', async () => {
		renderActions( {} );

		expect( await screen.findByRole( 'heading', { name: 'Danger zone' } ) ).toBeVisible();
		expect( screen.queryByText( 'Renew' ) ).not.toBeInTheDocument();
	} );

	test( 'hides the section when only Renew or Transfer-in would apply', async () => {
		renderActions( {
			subtype: { id: DomainSubtype.DOMAIN_CONNECTION, label: 'Domain Connection' },
			is_eligible_for_inbound_transfer: true,
			move_to_new_site_pending: true,
		} );

		await screen.findByText( 'Rendered' );
		expect( screen.queryByRole( 'heading', { name: 'Danger zone' } ) ).not.toBeInTheDocument();
	} );

	test( 'links Delete to the remove screen when auto-renew is off', async () => {
		renderActions( {}, { ID: 456, is_auto_renew_enabled: false } as Partial< Purchase > );

		expect( await screen.findByRole( 'link', { name: 'Delete' } ) ).toHaveAttribute(
			'href',
			expect.stringContaining( 'intent=remove&back_to=domain' )
		);
	} );

	test( 'links Delete to the remove screen when auto-renew is on', async () => {
		renderActions( {}, {
			ID: 456,
			is_auto_renew_enabled: true,
			subscription_status: 'active',
		} as Partial< Purchase > );

		expect( await screen.findByRole( 'link', { name: 'Delete' } ) ).toHaveAttribute(
			'href',
			expect.stringContaining( 'intent=remove&back_to=domain' )
		);
	} );

	test( 'passes on where the domain was opened from to the remove screen', async () => {
		window.history.replaceState( {}, '', '/?back_to=site-domains' );
		renderActions( {}, { ID: 456, is_auto_renew_enabled: false } as Partial< Purchase > );

		expect( await screen.findByRole( 'link', { name: 'Delete' } ) ).toHaveAttribute(
			'href',
			expect.stringContaining( 'back_to=domain&domain_back_to=site-domains' )
		);
	} );

	const trackedClick = ( item: string ) => [
		'calypso_dashboard_domain_overview_item_click',
		{ item, subtype: DomainSubtype.DOMAIN_REGISTRATION, domain: 'example.com' },
	];

	test( 'tracks Detach and still opens its dialog', async () => {
		const { recordTracksEvent } = renderActions( {} );

		await userEvent.click( await screen.findByRole( 'button', { name: 'Detach' } ) );

		expect( recordTracksEvent ).toHaveBeenCalledWith( ...trackedClick( 'action-disconnect' ) );
		expect( await screen.findByRole( 'dialog' ) ).toBeVisible();
	} );

	test( 'tracks the Transfer action', async () => {
		const { recordTracksEvent } = renderActions( {} );

		await userEvent.click( await screen.findByRole( 'link', { name: 'Transfer' } ) );

		expect( recordTracksEvent ).toHaveBeenCalledWith( ...trackedClick( 'action-transfer' ) );
	} );
} );
