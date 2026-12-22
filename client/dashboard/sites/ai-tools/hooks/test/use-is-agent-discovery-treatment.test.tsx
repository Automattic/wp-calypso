/**
 * @vitest-environment jsdom
 */

import { disable, enable } from '@automattic/calypso-config';
import { renderHook, waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import { AuthContext } from '../../../../app/auth';
import { APP_CONTEXT_DEFAULT_CONFIG, AppProvider } from '../../../../app/context';
import { setSessionLocale } from '../../../../app/locale/session-locale';
import { defaultUser } from '../../../../test-utils';
import { assignAgentDiscovery } from '../../test/assign-agent-discovery';
import { AGENT_DISCOVERY_FORCE_TREATMENT_FLAG, isEligibleForAgentDiscovery } from '../../utils';
import { useIsAgentDiscoveryTreatment } from '../use-is-agent-discovery-treatment';
import type { Site, User } from '@automattic/api-core';

const freeSimpleSite = {
	ID: 123,
	jetpack: false,
	is_wpcom_atomic: false,
	plan: { product_slug: 'free_plan' },
	capabilities: { manage_options: true },
	big_sky_enabled: false,
} as Site;
const paidSimpleSite = { ...freeSimpleSite, plan: { product_slug: 'value_bundle' } } as Site;
const freeP2 = { ...freeSimpleSite, options: { is_wpforteams_site: true } } as Site;
const freeSiteThatHadTheAgent = { ...freeSimpleSite, big_sky_enabled: true } as Site;

function renderTreatmentHook(
	site: Site,
	{ agentDiscovery = true, user = defaultUser }: { agentDiscovery?: boolean; user?: User } = {}
) {
	const config = {
		...APP_CONTEXT_DEFAULT_CONFIG,
		supports: { ...APP_CONTEXT_DEFAULT_CONFIG.supports, agentDiscovery },
	};
	const { result } = renderHook( () => useIsAgentDiscoveryTreatment( site ), {
		wrapper: ( { children } ) => (
			<AppProvider config={ config }>
				<AuthContext.Provider value={ { user, logout: vi.fn() } }>
					{ children }
				</AuthContext.Provider>
			</AppProvider>
		),
	} );

	return result;
}

// Only an eligible site has an assignment seeded: a request for one from any other site fails
// the test.
describe( 'useIsAgentDiscoveryTreatment', () => {
	beforeEach( () => {
		window.localStorage.clear();
		setSessionLocale( null );
	} );

	test.each( [
		[ true, 'wp_agent_promotion' ],
		[ false, 'control' ],
	] )( 'returns %s for an eligible site assigned %s', async ( isTreatment, variationName ) => {
		assignAgentDiscovery( variationName );

		const result = renderTreatmentHook( freeSimpleSite );

		await waitFor( () => expect( result.current ).toBe( isTreatment ) );
	} );

	test.each( [
		[ 'a paid Simple site', paidSimpleSite ],
		[ 'a P2 on the Free plan', freeP2 ],
		[ 'a Free site that already had the agent', freeSiteThatHadTheAgent ],
		[
			'a Free site whose agent state is unknown',
			{ ...freeSimpleSite, big_sky_enabled: undefined } as Site,
		],
		[ 'a Free site on Atomic', { ...freeSimpleSite, is_wpcom_atomic: true } as Site ],
		[
			'a user who cannot manage the site',
			{ ...freeSimpleSite, capabilities: { manage_options: false } } as Site,
		],
	] )( 'keeps %s out of the experiment', async ( _, site ) => {
		const result = renderTreatmentHook( site );

		expect( result.current ).toBe( false );
	} );

	test( 'assigns a user whose language is British English', async () => {
		assignAgentDiscovery( 'wp_agent_promotion' );

		const result = renderTreatmentHook( freeSimpleSite, {
			user: { ...defaultUser, language: 'en-gb' },
		} );

		await waitFor( () => expect( result.current ).toBe( true ) );
	} );

	// The account's language decides, as in WP Admin, not the one the Dashboard is shown in.
	test( 'keeps a German account out of the experiment, even with the Dashboard in English', async () => {
		setSessionLocale( 'en' );

		const result = renderTreatmentHook( freeSimpleSite, {
			user: { ...defaultUser, language: 'de' },
		} );

		expect( result.current ).toBe( false );
	} );

	test( 'assigns an English account with the Dashboard in German', async () => {
		setSessionLocale( 'de' );
		assignAgentDiscovery( 'wp_agent_promotion' );

		const result = renderTreatmentHook( freeSimpleSite );

		await waitFor( () => expect( result.current ).toBe( true ) );
	} );

	test( 'leaves out a visit whose user is not loaded', () => {
		expect( isEligibleForAgentDiscovery( freeSimpleSite, undefined, true ) ).toBe( false );
	} );

	test( 'keeps an eligible site out of the experiment in an app that does not run it', async () => {
		const result = renderTreatmentHook( freeSimpleSite, { agentDiscovery: false } );

		expect( result.current ).toBe( false );
	} );

	describe( 'with the QA flag on', () => {
		beforeEach( () => {
			enable( AGENT_DISCOVERY_FORCE_TREATMENT_FLAG );
		} );

		afterEach( () => {
			disable( AGENT_DISCOVERY_FORCE_TREATMENT_FLAG );
		} );

		test( 'puts an eligible site in the treatment without assigning it', async () => {
			const result = renderTreatmentHook( freeSimpleSite );

			expect( result.current ).toBe( true );
		} );

		test( 'leaves an ineligible site out of the treatment', async () => {
			const result = renderTreatmentHook( paidSimpleSite );

			expect( result.current ).toBe( false );
		} );
	} );
} );
