/**
 * @vitest-environment jsdom
 */

import {
	omnibarAgentsManagerEnabledQuery,
	queryClient,
	readTeamsQuery,
} from '@automattic/api-queries';
import { act, render, waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import AsyncLoad from 'calypso/components/async-load';
import { createToolProvider } from 'calypso/my-sites/plugins/marketplace-ai-experience/agent-provider';
import {
	deliverPicks,
	setPicks,
} from 'calypso/my-sites/plugins/marketplace-ai-experience/picks-store';
import { getCurrentUser } from 'calypso/state/current-user/selectors';
import { getSelectedSite, getSelectedSiteSlug, isSiteSection } from 'calypso/state/ui/selectors';
import AgentsManagerLoader from '../agents-manager-loader';
import { useHelpCenterSite } from '../use-help-center-site';

vi.mock( 'react-redux', () => ( { useSelector: ( selector ) => selector() } ) );
vi.mock( 'calypso/state', () => {
	const store = { getState: () => ( {} ) };
	return { useStore: () => store };
} );
vi.mock( 'calypso/components/async-load', () => ( { default: vi.fn( () => null ) } ) );
vi.mock( 'calypso/state/current-user/selectors', () => ( { getCurrentUser: vi.fn() } ) );
vi.mock( 'calypso/state/ui/selectors', () => ( {
	getSelectedSite: vi.fn(),
	getSelectedSiteSlug: vi.fn(),
	isSiteSection: vi.fn(),
} ) );
vi.mock( '../use-help-center-site', () => ( { useHelpCenterSite: vi.fn() } ) );
vi.mock( 'calypso/my-sites/plugins/marketplace-ai-experience/agent-provider', () => ( {
	createToolProvider: vi.fn( ( options ) => options ),
} ) );
vi.mock( 'calypso/my-sites/plugins/marketplace-ai-experience/picks-store', () => ( {
	deliverPicks: vi.fn(),
	setPicks: vi.fn(),
} ) );

const selectedSite = { ID: 1 };
const primarySite = { ID: 2 };
const user = { ID: 3 };
const loadedProps = () => AsyncLoad.mock.calls.at( -1 )[ 0 ];

beforeEach( () => {
	vi.clearAllMocks();
	queryClient.setQueryData( omnibarAgentsManagerEnabledQuery().queryKey, false );
	queryClient.setQueryData( readTeamsQuery().queryKey, { teams: [ { slug: 'a8c' } ] } );
	delete window.agentsManagerData;
	getCurrentUser.mockReturnValue( user );
	getSelectedSite.mockReturnValue( selectedSite );
	getSelectedSiteSlug.mockReturnValue( 'first.wordpress.com' );
	isSiteSection.mockReturnValue( false );
	useHelpCenterSite.mockReturnValue( { selectedSite, site: primarySite } );
} );

it( 'registers the plugin provider before mounting and delivers picks to the current site', async () => {
	const existingProvider = {};
	window.agentsManagerData = { agentProviders: [ existingProvider ] };
	queryClient.setQueryData( omnibarAgentsManagerEnabledQuery().queryKey, true );
	const { rerender } = render( <AgentsManagerLoader sectionName="plugins" isInternalOnly /> );

	expect( AsyncLoad ).not.toHaveBeenCalled();
	expect( queryClient.getQueryData( omnibarAgentsManagerEnabledQuery().queryKey ) ).toBe( false );
	await waitFor( () => expect( AsyncLoad ).toHaveBeenCalled() );
	expect( queryClient.getQueryData( omnibarAgentsManagerEnabledQuery().queryKey ) ).toBe( true );
	expect( window.agentsManagerData.agentProviders ).toEqual( [
		existingProvider,
		{ toolProvider: createToolProvider.mock.results[ 0 ].value },
	] );
	expect( loadedProps() ).toMatchObject( {
		currentUser: user,
		sectionName: 'plugins',
		site: selectedSite,
		currentSiteId: 1,
		isInternalOnly: true,
	} );

	expect( loadedProps().agentId ).toBeUndefined();

	setPicks.mockClear();
	getSelectedSite.mockReturnValue( { ID: 4 } );
	getSelectedSiteSlug.mockReturnValue( 'second.wordpress.com' );
	useHelpCenterSite.mockReturnValue( { selectedSite: { ID: 4 }, site: primarySite } );
	rerender( <AgentsManagerLoader sectionName="plugins" isInternalOnly /> );
	expect( setPicks ).toHaveBeenCalledWith( [] );

	const picks = [ { slug: 'woocommerce', why: 'Sell products' } ];
	createToolProvider.mock.calls[ 0 ][ 0 ].onPicks( picks );
	expect( deliverPicks ).toHaveBeenCalledWith( picks, 'second.wordpress.com' );
	expect( window.agentsManagerData.agentProviders ).toHaveLength( 2 );
} );

it( 'preserves shared loader behavior outside plugins and initializes plugins on navigation', async () => {
	const { rerender } = render( <AgentsManagerLoader sectionName="hosting" isInternalOnly /> );
	expect( loadedProps() ).toMatchObject( {
		site: primarySite,
		currentSiteId: undefined,
		isInternalOnly: true,
	} );
	expect( window.agentsManagerData ).toBeUndefined();
	expect( setPicks ).not.toHaveBeenCalled();

	isSiteSection.mockReturnValue( true );
	rerender( <AgentsManagerLoader sectionName="hosting" /> );
	expect( loadedProps().currentSiteId ).toBe( 1 );

	rerender( <AgentsManagerLoader sectionName="plugins" /> );
	await waitFor( () => expect( loadedProps().sectionName ).toBe( 'plugins' ) );
	expect( window.agentsManagerData.agentProviders ).toHaveLength( 1 );
} );

it( 'declares the masterbar AI chat button only while the masterbar is visible', async () => {
	const { rerender } = render( <AgentsManagerLoader sectionName="hosting" isMasterbarVisible /> );
	expect( loadedProps().hasMasterbarAiChatButton ).toBe( true );

	rerender( <AgentsManagerLoader sectionName="hosting" isMasterbarVisible={ false } /> );
	expect( loadedProps().hasMasterbarAiChatButton ).toBe( false );
} );

it( 'renders nothing instead of breaking the page when the chat fails to load', () => {
	render( <AgentsManagerLoader sectionName="hosting" /> );

	expect( loadedProps().loadFailureFallback ).toBeNull();
} );

it( 'tells the chat whether the user is an Automattician', () => {
	const { rerender } = render( <AgentsManagerLoader sectionName="hosting" /> );
	expect( loadedProps().isA11n ).toBe( true );

	act( () => queryClient.setQueryData( readTeamsQuery().queryKey, { teams: [] } ) );
	rerender( <AgentsManagerLoader sectionName="hosting" /> );
	expect( loadedProps().isA11n ).toBe( false );
} );

it( 'does not fall back to the primary site on global plugin pages', async () => {
	getSelectedSite.mockReturnValue( null );
	useHelpCenterSite.mockReturnValue( { selectedSite: null, site: primarySite } );
	render( <AgentsManagerLoader sectionName="plugins" /> );
	await waitFor( () => expect( AsyncLoad ).toHaveBeenCalled() );
	expect( loadedProps() ).toMatchObject( { site: null, currentSiteId: undefined } );
} );

it( 'does not register a provider or mount plugins for logged-out users', async () => {
	getCurrentUser.mockReturnValue( null );
	await act( async () => {
		render( <AgentsManagerLoader sectionName="plugins" /> );
	} );
	expect( AsyncLoad ).not.toHaveBeenCalled();
	expect( window.agentsManagerData ).toBeUndefined();
} );

it( 'removes section tools on navigation and restores them without duplicates', async () => {
	const existingProvider = {};
	window.agentsManagerData = { agentProviders: [ existingProvider ] };
	const { rerender, unmount } = render( <AgentsManagerLoader sectionName="plugins" /> );
	await waitFor( () => expect( AsyncLoad ).toHaveBeenCalled() );
	const pluginProvider = window.agentsManagerData.agentProviders[ 1 ];

	rerender( <AgentsManagerLoader sectionName="hosting" /> );
	expect( window.agentsManagerData.agentProviders ).toEqual( [ existingProvider ] );
	expect( loadedProps().sectionName ).toBe( 'hosting' );

	rerender( <AgentsManagerLoader sectionName="plugins" /> );
	await waitFor( () => expect( loadedProps().sectionName ).toBe( 'plugins' ) );
	expect( window.agentsManagerData.agentProviders ).toEqual( [ existingProvider, pluginProvider ] );

	unmount();
	expect( window.agentsManagerData.agentProviders ).toEqual( [ existingProvider ] );
	expect( queryClient.getQueryData( omnibarAgentsManagerEnabledQuery().queryKey ) ).toBe( false );
} );

it( 'ignores a provider that finishes loading after leaving its section', async () => {
	const { rerender } = render( <AgentsManagerLoader sectionName="plugins" /> );
	rerender( <AgentsManagerLoader sectionName="hosting" /> );
	await act( async () => {} );
	expect( window.agentsManagerData ).toBeUndefined();
	expect( loadedProps().sectionName ).toBe( 'hosting' );
} );

it( 'removes section tools and stops rendering when the user logs out', async () => {
	const { rerender } = render( <AgentsManagerLoader sectionName="plugins" /> );
	await waitFor( () => expect( AsyncLoad ).toHaveBeenCalled() );
	expect( queryClient.getQueryData( omnibarAgentsManagerEnabledQuery().queryKey ) ).toBe( true );
	AsyncLoad.mockClear();
	getCurrentUser.mockReturnValue( null );
	rerender( <AgentsManagerLoader sectionName="plugins" /> );
	expect( AsyncLoad ).not.toHaveBeenCalled();
	expect( window.agentsManagerData.agentProviders ).toEqual( [] );
	expect( queryClient.getQueryData( omnibarAgentsManagerEnabledQuery().queryKey ) ).toBe( false );
} );
