/**
 * @vitest-environment jsdom
 */
import { fetchSiteAutomatedTransfersEligibility } from '@automattic/api-core';
import { renderHook } from '@testing-library/react';
import { vi } from 'vitest';
import { fetchSiteFeatures } from 'calypso/state/sites/features/actions';
import { initiateThemeTransfer } from 'calypso/state/themes/actions';
import { useWaitForAtomic, type FailureInfo } from '../use-wait-for-atomic';

let mockSearchParams = 'feature=sftp';
const mockReduxDispatch = vi.fn();
const mockRequestLatestAtomicTransfer = vi.fn();
const mockGetSiteLatestAtomicTransfer = vi.fn();
const mockGetSiteLatestAtomicTransferError = vi.fn();

vi.mock( '@automattic/api-core', () => ( {
	fetchSiteAutomatedTransfersEligibility: vi.fn(),
} ) );
vi.mock( 'calypso/state', () => ( {
	useDispatch: () => mockReduxDispatch,
} ) );
vi.mock( '@wordpress/data', () => ( {
	useDispatch: () => ( { requestLatestAtomicTransfer: mockRequestLatestAtomicTransfer } ),
	useSelect: () => ( {
		getSiteLatestAtomicTransfer: mockGetSiteLatestAtomicTransfer,
		getSiteLatestAtomicTransferError: mockGetSiteLatestAtomicTransferError,
	} ),
} ) );
vi.mock( 'react-router-dom', () => ( {
	useSearchParams: () => [ new URLSearchParams( mockSearchParams ) ],
} ) );
vi.mock( 'calypso/landing/stepper/stores', () => ( { SITE_STORE: 'site-store' } ) );
vi.mock( '../use-site-data', () => ( { useSiteData: () => ( { siteId: 123 } ) } ) );
vi.mock( 'calypso/state/sites/actions', () => ( {
	requestSite: ( siteId: number ) => ( { type: 'REQUEST_SITE', siteId } ),
} ) );
vi.mock( 'calypso/state/sites/features/actions', () => ( {
	fetchSiteFeatures: vi.fn( ( siteId: number ) => ( { type: 'FETCH_FEATURES', siteId } ) ),
} ) );
vi.mock( 'calypso/state/themes/actions', () => ( {
	initiateThemeTransfer: vi.fn(),
} ) );

const SITE_ID = 123;

const renderWaitForAtomic = () => {
	const failures: FailureInfo[] = [];
	const { result } = renderHook( () =>
		useWaitForAtomic( {
			siteId: SITE_ID,
			handleTransferFailure: ( failureInfo ) => failures.push( failureInfo ),
		} )
	);
	return { result, failures };
};

// A transfer that began as this wait did, which is what the created_at-anchored clocks expect. A
// fixed date would read as an ancient transfer and trip them on the first poll.
const startedNow = () => new Date().toISOString().replace( 'T', ' ' ).slice( 0, 19 );

describe( 'useWaitForAtomic', () => {
	beforeEach( () => {
		mockSearchParams = 'feature=sftp';
		vi.useFakeTimers();
		mockReduxDispatch.mockReset();
		mockRequestLatestAtomicTransfer.mockReset();
		mockGetSiteLatestAtomicTransfer.mockReset();
		mockGetSiteLatestAtomicTransferError.mockReset();
		vi.mocked( initiateThemeTransfer ).mockClear();
		vi.mocked( fetchSiteAutomatedTransfersEligibility )
			.mockReset()
			.mockResolvedValue( {
				is_eligible: true,
				errors: [],
				warnings: { subdomains: [] },
			} );
	} );

	afterEach( () => {
		vi.useRealTimers();
	} );

	describe( 'waitForInitiateTransfer', () => {
		const inFlightTransfer = () => ( {
			atomic_transfer_id: 1,
			status: 'active',
			created_at: new Date( Date.now() - 60_000 ).toISOString().replace( 'T', ' ' ).slice( 0, 19 ),
		} );

		it( 'resumes a transfer already in flight instead of starting a second one', async () => {
			mockSearchParams = 'feature=sftp&initiate_transfer_context=hosting';
			mockGetSiteLatestAtomicTransfer.mockReturnValue( inFlightTransfer() );

			const { result } = renderWaitForAtomic();
			await result.current.waitForInitiateTransfer();

			expect( initiateThemeTransfer ).not.toHaveBeenCalled();
		} );

		it( 'initiates when the site’s latest transfer is an old one', async () => {
			mockSearchParams = 'feature=sftp&initiate_transfer_context=hosting';
			mockGetSiteLatestAtomicTransfer.mockReturnValue( {
				atomic_transfer_id: 1,
				status: 'active',
				created_at: '2025-04-11 08:03:58',
			} );

			const { result } = renderWaitForAtomic();
			await result.current.waitForInitiateTransfer();

			expect( initiateThemeTransfer ).toHaveBeenCalled();
		} );

		it( 'initiates when the site has never transferred', async () => {
			mockSearchParams = 'feature=sftp&initiate_transfer_context=hosting';
			mockGetSiteLatestAtomicTransfer.mockReturnValue( undefined );

			const { result } = renderWaitForAtomic();
			await result.current.waitForInitiateTransfer();

			expect( initiateThemeTransfer ).toHaveBeenCalled();
		} );

		const refuse = ( code: string ) =>
			vi.mocked( fetchSiteAutomatedTransfersEligibility ).mockResolvedValue( {
				is_eligible: false,
				errors: [ { code, message: '' } ],
				warnings: { subdomains: [] },
			} );

		it( 'stops before the transfer when the plan is not eligible', async () => {
			mockSearchParams = 'initiate_transfer_context=ai';
			refuse( 'no_business_plan' );

			const { result } = renderWaitForAtomic();

			await expect( result.current.waitForInitiateTransfer() ).rejects.toMatchObject( {
				code: 'plan_not_eligible',
			} );
			expect( initiateThemeTransfer ).not.toHaveBeenCalled();
		} );

		it( 'leaves other holds to the transfer request', async () => {
			mockSearchParams = 'initiate_transfer_context=ai';
			refuse( 'transfer_already_exists' );

			const { result } = renderWaitForAtomic();
			await result.current.waitForInitiateTransfer();

			expect( initiateThemeTransfer ).toHaveBeenCalled();
		} );

		it( 'initiates when the eligibility lookup fails', async () => {
			mockSearchParams = 'initiate_transfer_context=ai';
			vi.mocked( fetchSiteAutomatedTransfersEligibility ).mockRejectedValue( new Error() );

			const { result } = renderWaitForAtomic();
			await result.current.waitForInitiateTransfer();

			expect( initiateThemeTransfer ).toHaveBeenCalled();
		} );

		it( 'initiates for a plugin whose purchase has not reached the site yet', async () => {
			refuse( 'no_business_plan' );

			const { result } = renderWaitForAtomic();
			await result.current.waitForInitiateTransfer( 'woocommerce' );

			expect( initiateThemeTransfer ).toHaveBeenCalled();
		} );

		it( 'always initiates for a plugin, which needs a transfer of its own', async () => {
			mockGetSiteLatestAtomicTransfer.mockReturnValue( inFlightTransfer() );

			const { result } = renderWaitForAtomic();
			await result.current.waitForInitiateTransfer( 'woocommerce' );

			expect( initiateThemeTransfer ).toHaveBeenCalled();
		} );
	} );

	describe( 'needsTransferConfirmation', () => {
		it( 'asks to confirm a transfer the link alone asked for', async () => {
			mockSearchParams = 'initiate_transfer_context=hosting';
			mockGetSiteLatestAtomicTransfer.mockReturnValue( undefined );

			const { result } = renderWaitForAtomic();

			expect( await result.current.needsTransferConfirmation() ).toBe( true );
		} );

		it( 'does not ask again for a transfer already in flight', async () => {
			mockSearchParams = 'initiate_transfer_context=hosting';
			mockGetSiteLatestAtomicTransfer.mockReturnValue( {
				atomic_transfer_id: 1,
				status: 'active',
				created_at: new Date( Date.now() - 60_000 )
					.toISOString()
					.replace( 'T', ' ' )
					.slice( 0, 19 ),
			} );

			const { result } = renderWaitForAtomic();

			expect( await result.current.needsTransferConfirmation() ).toBe( false );
		} );

		it( 'does not ask when nothing in the URL asks for a transfer', async () => {
			const { result } = renderWaitForAtomic();

			expect( await result.current.needsTransferConfirmation() ).toBe( false );
			expect( mockRequestLatestAtomicTransfer ).not.toHaveBeenCalled();
		} );
	} );

	describe( 'waitForTransfer', () => {
		it( 'reports each polled transfer status, with the transfer’s own start', async () => {
			mockGetSiteLatestAtomicTransfer
				.mockReturnValueOnce( {
					atomic_transfer_id: 1,
					status: 'active',
					created_at: '2026-08-12 13:11:10',
				} )
				.mockReturnValueOnce( {
					atomic_transfer_id: 1,
					status: 'completed',
					created_at: '2026-08-12 13:11:10',
				} );
			const onTransferStatusChange = vi.fn();

			const { result } = renderWaitForAtomic();
			const promise = result.current.waitForTransfer( { onTransferStatusChange } );
			await vi.advanceTimersByTimeAsync( 6000 );

			await expect( promise ).resolves.toBeUndefined();
			expect( onTransferStatusChange ).toHaveBeenNthCalledWith(
				1,
				'active',
				'2026-08-12 13:11:10'
			);
			expect( onTransferStatusChange ).toHaveBeenNthCalledWith(
				2,
				'completed',
				'2026-08-12 13:11:10'
			);
		} );

		it( 'fails at the deadline when the caller has no way to handle it', async () => {
			mockGetSiteLatestAtomicTransfer.mockReturnValue( {
				atomic_transfer_id: 1,
				status: 'active',
				created_at: '2026-08-12 13:11:10',
			} );

			const { result, failures } = renderWaitForAtomic();
			const promise = result.current.waitForTransfer();
			promise.catch( () => {} );
			await vi.advanceTimersByTimeAsync( 310_000 );

			await expect( promise ).rejects.toThrow( /taking longer than expected/i );
			expect( failures ).toEqual( [
				expect.objectContaining( { type: 'transfer_timeout', code: 'transfer_timeout' } ),
			] );
			expect( failures[ 0 ].recoverable ).toBeFalsy();
		} );

		it( 'keeps watching past the deadline and resolves when the transfer lands late', async () => {
			mockGetSiteLatestAtomicTransfer.mockReturnValue( {
				atomic_transfer_id: 1,
				status: 'active',
				created_at: startedNow(),
			} );
			const onDeadlineExceeded = vi.fn();

			const { result, failures } = renderWaitForAtomic();
			const promise = result.current.waitForTransfer( { onDeadlineExceeded } );
			await vi.advanceTimersByTimeAsync( 310_000 );

			expect( onDeadlineExceeded ).toHaveBeenCalledTimes( 1 );
			expect( failures ).toEqual( [
				expect.objectContaining( { type: 'transfer_timeout', code: 'transfer_timeout' } ),
			] );

			mockGetSiteLatestAtomicTransfer.mockReturnValue( {
				atomic_transfer_id: 1,
				status: 'completed',
				created_at: startedNow(),
			} );
			await vi.advanceTimersByTimeAsync( 11_000 );

			await expect( promise ).resolves.toBeUndefined();
			expect( onDeadlineExceeded ).toHaveBeenCalledTimes( 1 );
		} );

		it( 'times the deadline from the transfer, not from when this wait started', async () => {
			// The wait re-enters (a reload) on a transfer that is already past the deadline.
			const startedSixMinutesAgo = new Date( Date.now() - 6 * 60 * 1000 )
				.toISOString()
				.replace( 'T', ' ' )
				.slice( 0, 19 );
			mockGetSiteLatestAtomicTransfer.mockReturnValue( {
				atomic_transfer_id: 1,
				status: 'active',
				created_at: startedSixMinutesAgo,
			} );
			const onDeadlineExceeded = vi.fn();

			const { result } = renderWaitForAtomic();
			result.current.waitForTransfer( { onDeadlineExceeded } ).catch( () => {} );
			await vi.advanceTimersByTimeAsync( 4000 );

			expect( onDeadlineExceeded ).toHaveBeenCalledTimes( 1 );
		} );

		it( 'does not anchor a new wait to an old transfer reverting in the background', async () => {
			const startedSixMinutesAgo = new Date( Date.now() - 6 * 60 * 1000 )
				.toISOString()
				.replace( 'T', ' ' )
				.slice( 0, 19 );
			mockGetSiteLatestAtomicTransfer
				.mockReturnValueOnce( {
					atomic_transfer_id: 1,
					status: 'renaming',
					created_at: startedSixMinutesAgo,
				} )
				.mockReturnValue( {
					atomic_transfer_id: 2,
					status: 'completed',
					created_at: startedSixMinutesAgo,
				} );
			const onDeadlineExceeded = vi.fn();

			const { result, failures } = renderWaitForAtomic();
			const promise = result.current.waitForTransfer( { onDeadlineExceeded } );
			await vi.advanceTimersByTimeAsync( 6000 );

			await expect( promise ).resolves.toBeUndefined();
			expect( onDeadlineExceeded ).not.toHaveBeenCalled();
			expect( failures ).toEqual( [] );
		} );

		it( 're-anchors the deadline when a different in-flight transfer appears', async () => {
			const startedFourMinutesAgo = new Date( Date.now() - 4 * 60 * 1000 )
				.toISOString()
				.replace( 'T', ' ' )
				.slice( 0, 19 );
			const newTransferStartedAt = new Date().toISOString().replace( 'T', ' ' ).slice( 0, 19 );
			mockGetSiteLatestAtomicTransfer
				.mockReturnValueOnce( {
					atomic_transfer_id: 1,
					status: 'active',
					created_at: startedFourMinutesAgo,
				} )
				.mockReturnValue( {
					atomic_transfer_id: 2,
					status: 'active',
					created_at: newTransferStartedAt,
				} );
			const onDeadlineExceeded = vi.fn();

			const { result, failures } = renderWaitForAtomic();
			const promise = result.current.waitForTransfer( { onDeadlineExceeded } );
			await vi.advanceTimersByTimeAsync( 70_000 );

			expect( onDeadlineExceeded ).not.toHaveBeenCalled();
			expect( failures ).toEqual( [] );

			mockGetSiteLatestAtomicTransfer.mockReturnValue( {
				atomic_transfer_id: 2,
				status: 'completed',
				created_at: newTransferStartedAt,
			} );
			await vi.advanceTimersByTimeAsync( 3000 );

			await expect( promise ).resolves.toBeUndefined();
			expect( onDeadlineExceeded ).not.toHaveBeenCalled();
			expect( failures ).toEqual( [] );
		} );

		it( 'anchors a reload during the switch-over to the original transfer start', async () => {
			// `relocating_switcheroo` is the last forward step, and a reload can land on it.
			const startedSixMinutesAgo = new Date( Date.now() - 6 * 60 * 1000 )
				.toISOString()
				.replace( 'T', ' ' )
				.slice( 0, 19 );
			mockGetSiteLatestAtomicTransfer.mockReturnValue( {
				atomic_transfer_id: 1,
				status: 'relocating_switcheroo',
				created_at: startedSixMinutesAgo,
			} );
			const onDeadlineExceeded = vi.fn();

			const { result } = renderWaitForAtomic();
			result.current.waitForTransfer( { onDeadlineExceeded } ).catch( () => {} );
			await vi.advanceTimersByTimeAsync( 4000 );

			expect( onDeadlineExceeded ).toHaveBeenCalledTimes( 1 );
		} );

		it( 'does not let the revert pipeline of a previous transfer anchor the clock', async () => {
			const revertedLongAgo = new Date( Date.now() - 6 * 60 * 1000 )
				.toISOString()
				.replace( 'T', ' ' )
				.slice( 0, 19 );
			mockGetSiteLatestAtomicTransfer.mockReturnValue( {
				atomic_transfer_id: 1,
				status: 'cleanup',
				created_at: revertedLongAgo,
			} );
			const onDeadlineExceeded = vi.fn();

			const { result } = renderWaitForAtomic();
			result.current.waitForTransfer( { onDeadlineExceeded } ).catch( () => {} );
			await vi.advanceTimersByTimeAsync( 4000 );

			expect( onDeadlineExceeded ).not.toHaveBeenCalled();
		} );

		it( 'keeps waiting while a previous transfer finishes reverting', async () => {
			// The old transfer is still the latest one, working through the lossless-revert pipeline.
			mockGetSiteLatestAtomicTransfer.mockReturnValue( {
				atomic_transfer_id: 1,
				status: 'renaming',
				created_at: startedNow(),
			} );

			const { result, failures } = renderWaitForAtomic();
			const promise = result.current.waitForTransfer( { onDeadlineExceeded: vi.fn() } );
			promise.catch( () => {} );
			await vi.advanceTimersByTimeAsync( 4000 );

			mockGetSiteLatestAtomicTransfer.mockReturnValue( {
				atomic_transfer_id: 1,
				status: 'reverted',
				created_at: startedNow(),
			} );
			await vi.advanceTimersByTimeAsync( 4000 );

			expect( failures ).not.toContainEqual(
				expect.objectContaining( { type: 'transfer_reverted' } )
			);

			// Ours turns up and the wait finishes on it.
			mockGetSiteLatestAtomicTransfer.mockReturnValue( {
				atomic_transfer_id: 2,
				status: 'completed',
				created_at: startedNow(),
			} );
			await vi.advanceTimersByTimeAsync( 4000 );

			await expect( promise ).resolves.toBeUndefined();
		} );

		it( 'lets a completed transfer win over the cap it crossed on the same poll', async () => {
			mockGetSiteLatestAtomicTransfer.mockReturnValue( {
				atomic_transfer_id: 1,
				status: 'active',
				created_at: startedNow(),
			} );

			const { result, failures } = renderWaitForAtomic();
			const promise = result.current.waitForTransfer( { onDeadlineExceeded: vi.fn() } );
			promise.catch( () => {} );
			// Stop just short of the cap, then let the next poll bring the completion.
			await vi.advanceTimersByTimeAsync( 890_000 );

			mockGetSiteLatestAtomicTransfer.mockReturnValue( {
				atomic_transfer_id: 1,
				status: 'completed',
				created_at: startedNow(),
			} );
			await vi.advanceTimersByTimeAsync( 30_000 );

			await expect( promise ).resolves.toBeUndefined();
			expect( failures ).not.toContainEqual(
				expect.objectContaining( { type: 'transfer_grace_timeout' } )
			);
		} );

		it( 'gives up at the grace cap when the transfer never lands', async () => {
			mockGetSiteLatestAtomicTransfer.mockReturnValue( {
				atomic_transfer_id: 1,
				status: 'active',
				created_at: startedNow(),
			} );

			const { result, failures } = renderWaitForAtomic();
			const promise = result.current.waitForTransfer( { onDeadlineExceeded: vi.fn() } );
			promise.catch( () => {} );
			await vi.advanceTimersByTimeAsync( 920_000 );

			await expect( promise ).rejects.toThrow( /taking longer than expected/i );
			expect( failures ).toEqual( [
				expect.objectContaining( { type: 'transfer_timeout' } ),
				expect.objectContaining( {
					type: 'transfer_grace_timeout',
					code: 'transfer_grace_timeout',
				} ),
			] );
		} );

		it( 'caps from the transfer, giving a re-entered wait a look before it gives up', async () => {
			// A reload onto a transfer that is already past the cap.
			const startedTwentyMinutesAgo = new Date( Date.now() - 20 * 60 * 1000 )
				.toISOString()
				.replace( 'T', ' ' )
				.slice( 0, 19 );
			mockGetSiteLatestAtomicTransfer.mockReturnValue( {
				atomic_transfer_id: 1,
				status: 'active',
				created_at: startedTwentyMinutesAgo,
			} );

			const { result, failures } = renderWaitForAtomic();
			const promise = result.current.waitForTransfer( { onDeadlineExceeded: vi.fn() } );
			promise.catch( () => {} );

			// The wait is still up while it takes its own look at the transfer.
			await vi.advanceTimersByTimeAsync( 20_000 );
			expect( failures ).not.toContainEqual(
				expect.objectContaining( { type: 'transfer_grace_timeout' } )
			);

			// It does not get another fifteen minutes, though.
			await vi.advanceTimersByTimeAsync( 20_000 );
			await expect( promise ).rejects.toThrow( /taking longer than expected/i );
			expect( failures ).toContainEqual(
				expect.objectContaining( { type: 'transfer_grace_timeout' } )
			);
		} );

		it( 'takes a late completion over the cap a reload arrived after', async () => {
			const startedTwentyMinutesAgo = new Date( Date.now() - 20 * 60 * 1000 )
				.toISOString()
				.replace( 'T', ' ' )
				.slice( 0, 19 );
			mockGetSiteLatestAtomicTransfer.mockReturnValue( {
				atomic_transfer_id: 1,
				status: 'active',
				created_at: startedTwentyMinutesAgo,
			} );

			const { result } = renderWaitForAtomic();
			const promise = result.current.waitForTransfer( { onDeadlineExceeded: vi.fn() } );
			promise.catch( () => {} );
			await vi.advanceTimersByTimeAsync( 4000 );

			mockGetSiteLatestAtomicTransfer.mockReturnValue( {
				atomic_transfer_id: 1,
				status: 'completed',
				created_at: startedTwentyMinutesAgo,
			} );
			await vi.advanceTimersByTimeAsync( 11_000 );

			await expect( promise ).resolves.toBeUndefined();
		} );

		it( 'still fails immediately on a transfer error while past the deadline', async () => {
			mockGetSiteLatestAtomicTransfer.mockReturnValue( {
				atomic_transfer_id: 1,
				status: 'active',
				created_at: startedNow(),
			} );

			const { result, failures } = renderWaitForAtomic();
			const promise = result.current.waitForTransfer( { onDeadlineExceeded: vi.fn() } );
			promise.catch( () => {} );
			await vi.advanceTimersByTimeAsync( 310_000 );

			mockGetSiteLatestAtomicTransfer.mockReturnValue( {
				atomic_transfer_id: 1,
				status: 'error',
				created_at: startedNow(),
			} );
			await vi.advanceTimersByTimeAsync( 11_000 );

			await expect( promise ).rejects.toThrow( /something went wrong/i );
			expect( failures ).toEqual( [
				expect.objectContaining( { type: 'transfer_timeout' } ),
				expect.objectContaining( { type: 'transfer' } ),
			] );
		} );
	} );

	describe( 'waitForFeature', () => {
		it( 'resolves once the feature is active', async () => {
			mockReduxDispatch
				.mockResolvedValueOnce( { active: [] } )
				.mockResolvedValue( { active: [ 'sftp' ] } );

			const { result } = renderWaitForAtomic();
			const promise = result.current.waitForFeature();
			await vi.advanceTimersByTimeAsync( 2000 );

			await expect( promise ).resolves.toBeUndefined();
			expect( fetchSiteFeatures ).toHaveBeenCalledWith( SITE_ID );
		} );

		it( 'fails after repeated swallowed fetch errors instead of looping forever', async () => {
			mockReduxDispatch.mockResolvedValue( undefined );

			const { result, failures } = renderWaitForAtomic();
			const promise = result.current.waitForFeature();
			promise.catch( () => {} );
			await vi.advanceTimersByTimeAsync( 10_000 );

			await expect( promise ).rejects.toThrow();
			expect( failures ).toEqual( [
				expect.objectContaining( { type: 'feature_fetch', code: 'feature_fetch_failed' } ),
			] );
			expect( mockReduxDispatch ).toHaveBeenCalledTimes( 5 );
		} );

		it( 'fails with a timeout when the feature never activates', async () => {
			mockReduxDispatch.mockResolvedValue( { active: [ 'some-other-feature' ] } );

			const { result, failures } = renderWaitForAtomic();
			const promise = result.current.waitForFeature();
			promise.catch( () => {} );
			await vi.advanceTimersByTimeAsync( 181_000 );

			await expect( promise ).rejects.toThrow();
			expect( failures ).toEqual( [
				expect.objectContaining( { type: 'feature_timeout', code: 'feature_timeout' } ),
			] );
		} );
	} );

	describe( 'waitForLatestSiteData', () => {
		it( 'resolves once the site is atomic and manageable', async () => {
			mockReduxDispatch
				.mockResolvedValueOnce( { options: { is_wpcom_atomic: true }, capabilities: {} } )
				.mockResolvedValue( {
					options: { is_wpcom_atomic: true },
					capabilities: { manage_options: true },
				} );

			const { result } = renderWaitForAtomic();
			const promise = result.current.waitForLatestSiteData();
			await vi.advanceTimersByTimeAsync( 2000 );

			await expect( promise ).resolves.toMatchObject( { capabilities: { manage_options: true } } );
		} );

		it( 'fails with a timeout when the site data never reflects the transfer', async () => {
			mockReduxDispatch.mockResolvedValue( {
				options: { is_wpcom_atomic: false },
				capabilities: { manage_options: true },
			} );

			const { result, failures } = renderWaitForAtomic();
			const promise = result.current.waitForLatestSiteData();
			promise.catch( () => {} );
			await vi.advanceTimersByTimeAsync( 181_000 );

			await expect( promise ).rejects.toThrow();
			expect( failures ).toEqual( [
				expect.objectContaining( { type: 'site_data_timeout', code: 'site_data_timeout' } ),
			] );
		} );
	} );
} );
