/**
 * @vitest-environment jsdom
 */
import {
	activeAgencyQuery,
	agencyLeadMatchingMutation,
	agencyLeadMatchingQuery,
} from '@automattic/api-queries';
import { QueryClient, useMutation } from '@tanstack/react-query';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { vi } from 'vitest';
import OverviewScreen from '..';
import {
	API,
	completeProfile,
	incompleteProfile,
	makeAgencyProfile,
	mockLeadMatchingSave,
} from '../../../../agency/partner-directory/lead-matching/test/fixtures';
import { render, queryClient } from '../../../../test-utils';
import type { Agency, AgencyLeadMatchingProfile } from '@automattic/api-core';

vi.mock( '../../../../agency/earn/use-has-commission-activity', () => ( {
	useHasCommissionActivity: () => ( { hasActivity: false, isLoading: false } ),
} ) );

const matchingKey = agencyLeadMatchingQuery( 123 ).queryKey;
const matchingPath = '/wpcom/v2/agency/123/lead-matching';
const profileLink = () => screen.queryByRole( 'link', { name: /^(Set up|Finish) preferences$/ } );

function makeAgency(): Agency {
	return {
		id: 123,
		name: 'Test Agency',
		profile: makeAgencyProfile(),
		tier: { id: 'pro-agency-partner' },
		partner_directory: { allowed: true },
		user: { capabilities: [ 'a4a_read_partner_directory' ] },
	} as Agency;
}

function SaveProfile() {
	const { mutate, isPending } = useMutation( agencyLeadMatchingMutation( 123 ) );
	return (
		<button disabled={ isPending } onClick={ () => mutate( completeProfile ) }>
			Save matching profile
		</button>
	);
}

function renderOverview( agency = makeAgency(), withSave = false ) {
	nock( API ).get( '/wpcom/v2/agency' ).query( true ).reply( 200, [ agency ] );
	nock( API ).get( '/wpcom/v2/agency/123/announcements' ).query( true ).reply( 200, [] ).persist();
	nock( API )
		.get( '/rest/v1.1/me/preferences' )
		.query( true )
		.reply( 200, { calypso_preferences: {} } )
		.persist();
	return render(
		<>
			<OverviewScreen />
			{ withSave && <SaveProfile /> }
		</>,
		{ queryClient }
	);
}

beforeEach( () => {
	queryClient.setDefaultOptions( { queries: { retry: false }, mutations: { retry: false } } );
} );

test( 'shows an ampersand in the agency name', async () => {
	const agency = { ...makeAgency(), name: 'Design &amp; Development', user: { capabilities: [] } };
	renderOverview( agency );
	expect(
		await screen.findByRole( 'heading', { name: 'Design & Development', level: 1 } )
	).toBeVisible();
} );

test( 'shows empty and partial saved preferences, then hides after a successful native save', async () => {
	nock( API )
		.get( matchingPath )
		.query( true )
		.reply( 200, { agency_id: 123, lead_matching_profile: null } );
	const { recordTracksEvent } = renderOverview( makeAgency(), true );
	const link = await screen.findByRole( 'link', { name: 'Set up preferences' } );
	expect( link ).toHaveAttribute( 'href', '/partner-directory/lead-matching/preferences' );
	await userEvent.click( link );
	expect( recordTracksEvent ).toHaveBeenCalledWith( 'calypso_a4a_overview_lead_matching_click', {
		agency_id: 123,
	} );

	nock( API )
		.get( matchingPath )
		.query( true )
		.reply( 200, { agency_id: 123, lead_matching_profile: incompleteProfile } );
	await act( async () => {
		await queryClient.refetchQueries( { queryKey: matchingKey } );
	} );
	expect( await screen.findByRole( 'link', { name: 'Finish preferences' } ) ).toBeVisible();
	expect(
		screen.getByRole( 'progressbar', { value: { text: /questions answered/ } } )
	).toHaveAttribute( 'aria-valuenow', '10' );

	mockLeadMatchingSave();
	await userEvent.click( screen.getByRole( 'button', { name: 'Save matching profile' } ) );
	await waitFor( () => expect( profileLink() ).not.toBeInTheDocument() );
} );

test( 'requires a qualifying tier and saved agency availability for the native card', async () => {
	nock( API )
		.get( matchingPath )
		.query( true )
		.reply( 200, { agency_id: 123, lead_matching_profile: incompleteProfile } )
		.persist();
	renderOverview();
	expect( await screen.findByRole( 'link', { name: 'Finish preferences' } ) ).toBeVisible();

	const setAgency = ( agency: Agency ) => {
		act( () => queryClient.setQueryData( activeAgencyQuery().queryKey, agency ) );
	};
	setAgency( { ...makeAgency(), tier: { id: 'agency-partner' } } );
	await waitFor( () => expect( profileLink() ).not.toBeInTheDocument() );
	setAgency( { ...makeAgency(), tier: { id: 'vip-pro-agency-partner' } } );
	expect( await screen.findByRole( 'link', { name: 'Finish preferences' } ) ).toBeVisible();
	setAgency( { ...makeAgency(), profile: makeAgencyProfile( false ) } );
	await waitFor( () => expect( profileLink() ).not.toBeInTheDocument() );
} );

test( 'hides cached preferences without native read access', async () => {
	queryClient.setQueryData( matchingKey, {
		agency_id: 123,
		lead_matching_profile: incompleteProfile,
	} );
	const agency = makeAgency();
	agency.user = { capabilities: [] };
	renderOverview( agency );
	await screen.findByRole( 'button', { name: 'Contact sales & support' } );
	expect( profileLink() ).not.toBeInTheDocument();
} );

test( 'hides cached preferences after a failed native refetch', async () => {
	nock( API )
		.get( matchingPath )
		.query( true )
		.reply( 200, { agency_id: 123, lead_matching_profile: incompleteProfile } );
	renderOverview();
	expect( await screen.findByRole( 'link', { name: 'Finish preferences' } ) ).toBeVisible();
	nock( API ).get( matchingPath ).query( true ).reply( 500, { code: 'error', message: 'Error' } );
	await act( async () => {
		await queryClient.refetchQueries( { queryKey: matchingKey } );
	} );
	await waitFor( () => expect( profileLink() ).not.toBeInTheDocument() );
} );

test( 'links VIP Pro and Premier partners to the enterprise hosting referral', async () => {
	const referLink = () =>
		screen.queryByRole( 'link', { name: 'Refer your client to VIP hosting' } );
	const agency = { ...makeAgency(), user: { capabilities: [] } } as Agency;
	renderOverview( agency );
	await screen.findByRole( 'button', { name: 'Contact sales & support' } );
	expect( referLink() ).not.toBeInTheDocument();

	const setTier = ( id: string ) => {
		act( () =>
			queryClient.setQueryData( activeAgencyQuery().queryKey, {
				...agency,
				tier: { id },
			} as Agency )
		);
	};
	setTier( 'vip-pro-agency-partner' );
	expect(
		await screen.findByRole( 'link', { name: 'Refer your client to VIP hosting' } )
	).toHaveAttribute( 'href', '/hosting/refer-enterprise-hosting' );
	setTier( 'premier-partner' );
	expect( referLink() ).toBeVisible();
	setTier( 'agency-partner' );
	await waitFor( () => expect( referLink() ).not.toBeInTheDocument() );
} );

test( 'announces missing saved contact options only to eligible native partners with complete answers', async () => {
	const agency = {
		id: 123,
		name: 'Test Agency',
		tier: { id: 'pro-agency-partner' },
		profile: makeAgencyProfile( false ),
		partner_directory: { allowed: true },
		user: { capabilities: [ 'a4a_read_partner_directory' ] },
	} as Agency;
	const profile = {
		...completeProfile,
		availability: {
			...completeProfile.availability,
			accepting_work: false,
			profile_v2_complete: null,
		},
	};
	const leadMatchingRequest = nock( API )
		.get( `/wpcom/v2/agency/${ agency.id }/lead-matching` )
		.query( true )
		.reply( 200, { agency_id: agency.id, lead_matching_profile: profile } );
	nock( API ).get( '/wpcom/v2/agency' ).query( true ).reply( 200, [ agency ] );
	nock( API )
		.get( `/wpcom/v2/agency/${ agency.id }/announcements` )
		.query( true )
		.reply( 200, [] )
		.persist();
	nock( API )
		.get( '/rest/v1.1/me/preferences' )
		.query( true )
		.reply( 200, { calypso_preferences: {} } )
		.persist();
	const announcementQueryClient = new QueryClient( {
		defaultOptions: { queries: { retry: false, staleTime: Infinity } },
	} );
	const leadMatchingQuery = agencyLeadMatchingQuery( agency.id );
	const announcement = () => screen.queryByText( 'Update your details' );
	const view = render( <OverviewScreen />, { queryClient: announcementQueryClient } );
	expect( announcement() ).not.toBeInTheDocument();
	await screen.findByText( 'Update your details' );
	expect( screen.getByRole( 'link', { name: 'Update your details' } ) ).toHaveAttribute(
		'href',
		'/partner-directory/lead-matching/preferences'
	);
	expect( leadMatchingRequest.isDone() ).toBe( true );

	const setProfile = ( savedProfile: AgencyLeadMatchingProfile | null ) => {
		act( () =>
			announcementQueryClient.setQueryData( leadMatchingQuery.queryKey, {
				agency_id: agency.id,
				lead_matching_profile: savedProfile,
			} )
		);
	};
	const contact = { phone: '+442012345678', booking_link: 'https://booking.example.com' };
	setProfile( { ...profile, contact } );
	await waitFor( () => expect( announcement() ).not.toBeInTheDocument() );
	setProfile( { ...profile, contact: { ...contact, phone: '' } } );
	expect( await screen.findByText( 'Update your details' ) ).toBeVisible();

	setProfile( {
		...profile,
		availability: { ...profile.availability, profile_v2_complete: true },
		project_types: { ...profile.project_types, supported_project_types: [ 'unknown' ] },
	} );
	await waitFor( () => expect( announcement() ).not.toBeInTheDocument() );
	setProfile( profile );
	expect( await screen.findByText( 'Update your details' ) ).toBeVisible();

	const setAgency = ( changes: Partial< Agency > ) => {
		act( () =>
			announcementQueryClient.setQueryData( activeAgencyQuery().queryKey, {
				...agency,
				...changes,
			} )
		);
	};
	setAgency( { tier: { id: 'agency-partner' } } );
	await waitFor( () => expect( announcement() ).not.toBeInTheDocument() );
	setAgency( {} );
	expect( await screen.findByText( 'Update your details' ) ).toBeVisible();
	setAgency( { user: { capabilities: [] } } );
	await waitFor( () => expect( announcement() ).not.toBeInTheDocument() );
	view.unmount();
	announcementQueryClient.clear();
} );
