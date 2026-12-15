/**
 * @vitest-environment jsdom
 */
import config from '@automattic/calypso-config';
import { renderHook } from '@testing-library/react';
import { useSelector } from 'react-redux';
import { type Mock, vi } from 'vitest';
import { useExperiment } from 'calypso/lib/explat';
import {
	TRY_THIS_THEME_LOGGED_IN_EXPERIMENT,
	TRY_THIS_THEME_LOGGED_OUT_EXPERIMENT,
	useTryThisThemeExperiment,
} from '../use-try-this-theme-experiment';

vi.mock( '@automattic/calypso-config', async () => {
	const original = await vi.importActual< typeof import( '@automattic/calypso-config' ) >(
		'@automattic/calypso-config'
	);
	const config = Object.assign( ( key: string ) => original.default( key ), {
		...original.default,
		isEnabled: vi.fn(),
	} );
	return { ...config, default: config };
} );

vi.mock( 'react-redux', () => ( {
	useSelector: vi.fn(),
} ) );

vi.mock( 'calypso/lib/explat', () => ( {
	useExperiment: vi.fn(),
} ) );

const loggedOut = { currentUser: { id: null } };
const loggedIn = { currentUser: { id: 1 } };

function setUp( {
	flag = true,
	state = loggedOut,
	experiment = [ false, { variationName: 'treatment' } ],
}: {
	flag?: boolean;
	state?: object;
	experiment?: [ boolean, { variationName: string | null } | null ];
} = {} ) {
	( config.isEnabled as Mock ).mockImplementation( ( key: string ) =>
		key === 'themes/try-this-theme' ? flag : false
	);
	( useSelector as unknown as Mock ).mockImplementation( ( selector ) => selector( state ) );
	( useExperiment as Mock ).mockImplementation( ( name, { isEligible } ) =>
		isEligible ? experiment : [ false, null ]
	);
	return renderHook( () => useTryThisThemeExperiment() ).result.current;
}

/** What the hook last asked ExPlat about each experiment. */
const lastEligibility = () =>
	Object.fromEntries(
		( useExperiment as Mock ).mock.calls.map( ( [ name, { isEligible } ] ) => [ name, isEligible ] )
	);

describe( 'useTryThisThemeExperiment', () => {
	beforeEach( () => {
		vi.clearAllMocks();
	} );

	test( 'assigns a logged-out visitor in the logged-out experiment', () => {
		expect( setUp() ).toEqual( { isLoading: false, isTreatment: true, arm: 'treatment' } );
		expect( lastEligibility() ).toEqual( {
			[ TRY_THIS_THEME_LOGGED_OUT_EXPERIMENT ]: true,
			[ TRY_THIS_THEME_LOGGED_IN_EXPERIMENT ]: false,
		} );
	} );

	test( 'assigns a logged-in user in the logged-in experiment', () => {
		expect( setUp( { state: loggedIn } ) ).toEqual( {
			isLoading: false,
			isTreatment: true,
			arm: 'treatment',
		} );
		expect( lastEligibility() ).toEqual( {
			[ TRY_THIS_THEME_LOGGED_OUT_EXPERIMENT ]: false,
			[ TRY_THIS_THEME_LOGGED_IN_EXPERIMENT ]: true,
		} );
	} );

	test( 'keeps the showcase as it is for control', () => {
		expect( setUp( { experiment: [ false, { variationName: 'control' } ] } ) ).toEqual( {
			isLoading: false,
			isTreatment: false,
			arm: 'control',
		} );
	} );

	test( 'puts a visitor outside the experiment in no arm', () => {
		// ExPlat's null variation: not running, ramped down, or the assignment failed.
		expect( setUp( { experiment: [ false, { variationName: null } ] } ) ).toEqual( {
			isLoading: false,
			isTreatment: false,
			arm: null,
		} );
		expect( setUp( { experiment: [ false, null ] } ) ).toEqual( {
			isLoading: false,
			isTreatment: false,
			arm: null,
		} );
	} );

	test( 'reports loading while the assignment loads', () => {
		expect( setUp( { experiment: [ true, null ] } ) ).toEqual( {
			isLoading: true,
			isTreatment: false,
			arm: null,
		} );
	} );

	test( 'does not assign anyone with the flag off', () => {
		expect( setUp( { flag: false } ) ).toEqual( {
			isLoading: false,
			isTreatment: false,
			arm: null,
		} );
		expect( lastEligibility() ).toEqual( {
			[ TRY_THIS_THEME_LOGGED_OUT_EXPERIMENT ]: false,
			[ TRY_THIS_THEME_LOGGED_IN_EXPERIMENT ]: false,
		} );
	} );

	test( 'does not ask before the page has mounted', () => {
		( config.isEnabled as Mock ).mockReturnValue( true );
		( useSelector as unknown as Mock ).mockImplementation( ( selector ) => selector( loggedOut ) );
		( useExperiment as Mock ).mockReturnValue( [ false, null ] );
		renderHook( () => useTryThisThemeExperiment() );
		expect( ( useExperiment as Mock ).mock.calls[ 0 ][ 1 ] ).toEqual( { isEligible: false } );
	} );
} );
