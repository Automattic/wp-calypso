/**
 * @vitest-environment jsdom
 */
import { TRANSFERRING_HOSTED_SITE_FLOW } from '@automattic/onboarding';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { mockStepProps, renderStep } from '../../test/helpers';
import WaitForAtomic from '../index';

const mockSetPendingAction = vi.fn();
const mockNeedsTransferConfirmation = vi.fn();
const mockRequireEligiblePlan = vi.fn();
const mockWaitForInitiateTransfer = vi.fn();

vi.mock( '@wordpress/data', async () => ( {
	...( await vi.importActual< typeof import( '@wordpress/data' ) >( '@wordpress/data' ) ),
	useSelect: () => ( { getIntent: () => '' } ),
	useDispatch: () => ( {
		setPendingAction: mockSetPendingAction,
		setProgress: vi.fn(),
		setTransferStartedAt: vi.fn(),
		setTransferStatus: vi.fn(),
		setTransferTimedOut: vi.fn(),
	} ),
} ) );

vi.mock( 'calypso/landing/stepper/stores', () => ( { ONBOARD_STORE: 'automattic/onboard' } ) );

vi.mock( 'calypso/landing/stepper/hooks/use-site', () => ( {
	useSite: () => ( { ID: 123, name: 'My Blog', slug: 'myblog.wordpress.com' } ),
} ) );

vi.mock( '../../../../../hooks/use-wait-for-atomic', () => ( {
	useWaitForAtomic: () => ( {
		needsTransferConfirmation: mockNeedsTransferConfirmation,
		requireEligiblePlan: mockRequireEligiblePlan,
		waitForInitiateTransfer: mockWaitForInitiateTransfer,
		waitForTransfer: vi.fn(),
		waitForFeature: vi.fn(),
		waitForLatestSiteData: vi.fn(),
	} ),
} ) );

const renderWaitForAtomic = () => {
	const props = mockStepProps( { flow: TRANSFERRING_HOSTED_SITE_FLOW, stepName: 'waitForAtomic' } );
	renderStep( <WaitForAtomic { ...props } />, {
		initialEntry: '/setup/transferring-hosted-site?siteId=123&initiate_transfer_context=hosting',
	} );
	return props;
};

describe( 'WaitForAtomic', () => {
	beforeEach( () => {
		vi.clearAllMocks();
	} );

	it( 'asks the customer to confirm before starting a transfer a link asked for', async () => {
		mockNeedsTransferConfirmation.mockResolvedValue( true );
		const { navigation } = renderWaitForAtomic();

		expect( await screen.findByRole( 'button', { name: 'Start transfer' } ) ).toBeVisible();
		expect( screen.getByText( /This moves My Blog/ ) ).toBeVisible();
		expect( mockSetPendingAction ).not.toHaveBeenCalled();
		expect( navigation.submit ).not.toHaveBeenCalled();
	} );

	it( 'starts the transfer once the customer confirms', async () => {
		mockNeedsTransferConfirmation.mockResolvedValue( true );
		const { navigation } = renderWaitForAtomic();

		await userEvent.click( await screen.findByRole( 'button', { name: 'Start transfer' } ) );

		expect( navigation.submit ).toHaveBeenCalled();
		await mockSetPendingAction.mock.calls[ 0 ][ 0 ]().catch( () => {} );
		expect( mockWaitForInitiateTransfer ).toHaveBeenCalled();
	} );

	it( 'fails without asking or starting a transfer when the plan is not eligible', async () => {
		const planError = Object.assign( new Error(), { code: 'plan_not_eligible' } );
		mockNeedsTransferConfirmation.mockResolvedValue( true );
		mockRequireEligiblePlan.mockRejectedValueOnce( planError );
		const { navigation } = renderWaitForAtomic();

		await waitFor( () => expect( navigation.submit ).toHaveBeenCalled() );
		expect( screen.queryByRole( 'button', { name: 'Start transfer' } ) ).not.toBeInTheDocument();
		await expect( mockSetPendingAction.mock.calls[ 0 ][ 0 ]() ).rejects.toBe( planError );
		expect( mockWaitForInitiateTransfer ).not.toHaveBeenCalled();
	} );

	it( 'goes straight to waiting when there is nothing to confirm', async () => {
		mockNeedsTransferConfirmation.mockResolvedValue( false );
		const { navigation } = renderWaitForAtomic();

		await waitFor( () => expect( navigation.submit ).toHaveBeenCalled() );
		expect( mockSetPendingAction ).toHaveBeenCalled();
		expect( screen.queryByRole( 'button', { name: 'Start transfer' } ) ).not.toBeInTheDocument();
	} );

	it( 'only waits, without starting a transfer, when there is nothing to confirm', async () => {
		mockNeedsTransferConfirmation.mockResolvedValue( false );
		renderWaitForAtomic();

		await waitFor( () => expect( mockSetPendingAction ).toHaveBeenCalled() );
		await mockSetPendingAction.mock.calls[ 0 ][ 0 ]().catch( () => {} );
		expect( mockWaitForInitiateTransfer ).not.toHaveBeenCalled();
	} );
} );
