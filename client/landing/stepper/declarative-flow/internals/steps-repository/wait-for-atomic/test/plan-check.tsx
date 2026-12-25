/**
 * @vitest-environment jsdom
 */
import { fetchSiteAutomatedTransfersEligibility } from '@automattic/api-core';
import { TRANSFERRING_HOSTED_SITE_FLOW } from '@automattic/onboarding';
import { screen, waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import { initiateThemeTransfer } from 'calypso/state/themes/actions';
import { mockStepProps, renderStep } from '../../test/helpers';
import WaitForAtomic from '../index';

const mockSetPendingAction = vi.fn();

vi.mock( '@automattic/api-core', async () => ( {
	...( await vi.importActual< typeof import( '@automattic/api-core' ) >( '@automattic/api-core' ) ),
	fetchSiteAutomatedTransfersEligibility: vi.fn(),
} ) );

vi.mock( '@wordpress/data', async () => ( {
	...( await vi.importActual< typeof import( '@wordpress/data' ) >( '@wordpress/data' ) ),
	useSelect: () => ( {
		getIntent: () => '',
		getSiteLatestAtomicTransfer: () => undefined,
		getSiteLatestAtomicTransferError: () => undefined,
	} ),
	useDispatch: () => ( {
		requestLatestAtomicTransfer: vi.fn(),
		setPendingAction: mockSetPendingAction,
	} ),
} ) );

vi.mock( 'calypso/landing/stepper/stores', () => ( {
	ONBOARD_STORE: 'automattic/onboard',
	SITE_STORE: 'automattic/site',
} ) );

vi.mock( 'calypso/landing/stepper/hooks/use-site', () => ( {
	useSite: () => ( { ID: 123, name: 'My Blog', slug: 'myblog.wordpress.com' } ),
} ) );

vi.mock( 'calypso/landing/stepper/hooks/use-site-data', () => ( {
	useSiteData: () => ( { siteId: 123 } ),
} ) );

vi.mock( 'calypso/state/themes/actions', () => ( { initiateThemeTransfer: vi.fn() } ) );

describe( 'WaitForAtomic with the real plan check', () => {
	it( 'rejects a plan without hosting features before asking to start a transfer', async () => {
		vi.mocked( fetchSiteAutomatedTransfersEligibility ).mockResolvedValue( {
			is_eligible: false,
			errors: [ { code: 'no_business_plan', message: '' } ],
			warnings: { subdomains: [] },
		} );
		const props = mockStepProps( {
			flow: TRANSFERRING_HOSTED_SITE_FLOW,
			stepName: 'waitForAtomic',
		} );
		renderStep( <WaitForAtomic { ...props } />, {
			initialEntry: '/setup/transferring-hosted-site?siteId=123&initiate_transfer_context=ai',
		} );

		await waitFor( () => expect( props.navigation.submit ).toHaveBeenCalled() );
		expect( screen.queryByRole( 'button', { name: 'Start transfer' } ) ).not.toBeInTheDocument();
		await expect( mockSetPendingAction.mock.calls[ 0 ][ 0 ]() ).rejects.toMatchObject( {
			code: 'plan_not_eligible',
		} );
		expect( initiateThemeTransfer ).not.toHaveBeenCalled();
	} );
} );
