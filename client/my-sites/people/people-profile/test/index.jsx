/**
 * @vitest-environment jsdom
 */
import { sitePurchasesQuery } from '@automattic/api-queries';
import { QueryClient } from '@tanstack/react-query';
import { screen } from '@testing-library/react';
import { vi } from 'vitest';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import PeopleProfile from '../index';

vi.mock( 'calypso/data/external-contributors/use-external-contributors', () => ( {
	default: () => ( { data: [] } ),
} ) );
vi.mock( 'calypso/data/p2/use-p2-guests-query', () => ( {
	default: () => ( { data: undefined } ),
} ) );

const SITE_ID = 1337;
const OWNER_ID = 42;

function renderProfile( user, plan = { product_slug: 'business-bundle', is_free: false } ) {
	const queryClient = new QueryClient();
	queryClient.setQueryData( sitePurchasesQuery( SITE_ID ).queryKey, [
		{ is_plan: false, product_slug: 'domain_map', user_id: 7 },
		{ is_plan: true, product_slug: 'business-bundle', user_id: OWNER_ID },
	] );

	return renderWithProvider( <PeopleProfile siteId={ SITE_ID } user={ user } />, {
		queryClient,
		initialState: { sites: { items: { [ SITE_ID ]: { ID: SITE_ID, plan } } } },
	} );
}

describe( 'PeopleProfile plan owner badge', () => {
	it.each( [
		[ 'a Simple site user', { ID: OWNER_ID, roles: [ 'administrator' ] } ],
		[
			'a Jetpack site user linked to the owner',
			{ ID: 3, linked_user_ID: OWNER_ID, roles: [ 'administrator' ] },
		],
	] )( 'labels %s who bought the plan', ( _, user ) => {
		renderProfile( user );
		expect( screen.getByText( 'Plan Owner' ) ).toBeVisible();
	} );

	it.each( [
		[ 'another user', { ID: 3, roles: [ 'administrator' ] }, undefined ],
		[
			'the buyer of a plan the site no longer has',
			{ ID: OWNER_ID, roles: [ 'administrator' ] },
			{ product_slug: 'free_plan', is_free: true },
		],
	] )( 'does not label %s', ( _, user, plan ) => {
		renderProfile( user, plan );
		expect( screen.queryByText( 'Plan Owner' ) ).not.toBeInTheDocument();
	} );
} );
