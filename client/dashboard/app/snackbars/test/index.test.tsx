/**
 * @vitest-environment jsdom
 */

import { MutationObserver, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render } from '@testing-library/react';
import { SnackbarList } from '@wordpress/components';
import { useSelect, useDispatch } from '@wordpress/data';
import { type Mock, vi } from 'vitest';
import Snackbars from '../index';
import type { MutationMeta } from '@tanstack/react-query';

const mockCreateSuccessNotice = vi.fn();
const mockCreateErrorNotice = vi.fn();
const mockRemoveNotice = vi.fn();

vi.mock( '@wordpress/data', () => ( {
	useSelect: vi.fn(),
	useDispatch: vi.fn(),
} ) );

vi.mock( '@wordpress/components', () => ( {
	SnackbarList: vi.fn( () => null ),
} ) );

vi.mock( '@wordpress/notices', () => ( {
	store: {},
} ) );

const mockedUseSelect = useSelect as Mock;
const mockedUseDispatch = useDispatch as Mock;

function renderSnackbars() {
	const queryClient = new QueryClient();
	render(
		<QueryClientProvider client={ queryClient }>
			<Snackbars />
		</QueryClientProvider>
	);
	return queryClient;
}

function runMutation(
	queryClient: QueryClient,
	meta: MutationMeta,
	error?: Error,
	{ data, variables }: { data?: unknown; variables?: unknown } = {}
) {
	const observer = new MutationObserver< unknown, Error, unknown >( queryClient, {
		mutationFn: () => ( error ? Promise.reject( error ) : Promise.resolve( data ) ),
		meta,
	} );
	return act( () => observer.mutate( variables ).catch( () => {} ) );
}

describe( 'Snackbars', () => {
	let currentNotices: Array< {
		id: string;
		type: string;
		status?: string;
		content?: string;
		icon: null;
	} >;

	beforeEach( () => {
		currentNotices = [
			{
				id: 'existing-snackbar',
				type: 'snackbar',
				status: 'success',
				content: 'Existing notice',
				icon: null,
			},
		];

		mockedUseSelect.mockImplementation( () => currentNotices );

		mockedUseDispatch.mockImplementation( () => ( {
			removeNotice: mockRemoveNotice,
			createSuccessNotice: mockCreateSuccessNotice,
			createErrorNotice: mockCreateErrorNotice,
		} ) );
	} );

	test( 'creates success snackbar when mutation meta includes a success message', async () => {
		const queryClient = renderSnackbars();

		await runMutation( queryClient, {
			// Testing the underlying snackbar behaviour, so don't use withSnackbar() here.
			// eslint-disable-next-line no-restricted-syntax
			snackbar: { success: 'Operation completed.' },
		} );

		expect( mockCreateSuccessNotice ).toHaveBeenCalledWith( 'Operation completed.', {
			type: 'snackbar',
		} );
		expect( mockCreateErrorNotice ).not.toHaveBeenCalled();
	} );

	test( 'passes snackbar status as a class name for styling', () => {
		currentNotices = [
			{
				id: 'success-snackbar',
				type: 'snackbar',
				status: 'success',
				content: 'Existing notice',
				icon: null,
			},
			{
				id: 'error-snackbar',
				type: 'snackbar',
				status: 'error',
				content: 'Failed notice',
				icon: null,
			},
		];

		renderSnackbars();

		const [ props ] = ( SnackbarList as Mock ).mock.calls[ 0 ];

		expect( props.notices ).toEqual(
			expect.arrayContaining( [
				expect.objectContaining( {
					id: 'success-snackbar',
					className: 'is-success',
				} ),
				expect.objectContaining( {
					id: 'error-snackbar',
					className: 'is-error',
				} ),
			] )
		);
	} );

	test( 'surfaces server error messages when requested by mutation meta', async () => {
		const queryClient = renderSnackbars();

		await runMutation(
			queryClient,
			{
				// eslint-disable-next-line no-restricted-syntax -- see above: we're testing the snackbar behaviour itself.
				snackbar: { error: { source: 'server' } },
			},
			new Error( 'Server rejected the request.' )
		);

		expect( mockCreateErrorNotice ).toHaveBeenCalledWith( 'Server rejected the request.', {
			type: 'snackbar',
		} );
		expect( mockCreateSuccessNotice ).not.toHaveBeenCalled();
	} );

	test( 'shows a generic error when the server sends no message', async () => {
		const queryClient = renderSnackbars();

		await runMutation(
			queryClient,
			{
				// eslint-disable-next-line no-restricted-syntax -- see above: we're testing the snackbar behaviour itself.
				snackbar: { error: { source: 'server' } },
			},
			new Error( '' )
		);

		expect( mockCreateErrorNotice ).toHaveBeenCalledWith(
			'Something went wrong. Please try again.',
			{ type: 'snackbar' }
		);
	} );

	test( 'uses snackbar error string when provided directly by mutation meta', async () => {
		const queryClient = renderSnackbars();

		await runMutation(
			queryClient,
			{
				// eslint-disable-next-line no-restricted-syntax -- see above: we're testing the snackbar behaviour itself.
				snackbar: { error: 'Custom snackbar error.' },
			},
			new Error( 'Server rejected the request.' )
		);

		expect( mockCreateErrorNotice ).toHaveBeenCalledWith( 'Custom snackbar error.', {
			type: 'snackbar',
		} );
	} );

	test( 'builds the success message from the response and the variables', async () => {
		const queryClient = renderSnackbars();

		await runMutation(
			queryClient,
			{
				// eslint-disable-next-line no-restricted-syntax -- see above: we're testing the snackbar behaviour itself.
				snackbar: {
					success: ( data, enabled ) =>
						`${ ( data as { name: string } ).name } ${ enabled ? 'enabled' : 'disabled' }.`,
				},
			},
			undefined,
			{ data: { name: 'Read status' }, variables: true }
		);

		expect( mockCreateSuccessNotice ).toHaveBeenCalledWith( 'Read status enabled.', {
			type: 'snackbar',
		} );
	} );

	test( 'builds the error message from the error and the variables', async () => {
		const queryClient = renderSnackbars();

		await runMutation(
			queryClient,
			{
				// eslint-disable-next-line no-restricted-syntax -- see above: we're testing the snackbar behaviour itself.
				snackbar: {
					error: ( error, email ) => `${ ( error as Error ).message } (${ email })`,
				},
			},
			new Error( 'Invalid email.' ),
			{ variables: 'me@example.com' }
		);

		expect( mockCreateErrorNotice ).toHaveBeenCalledWith( 'Invalid email. (me@example.com)', {
			type: 'snackbar',
		} );
	} );

	test( 'passes a notice’s actions, id and icon through', async () => {
		const queryClient = renderSnackbars();
		const actions = [ { label: 'Contact support', url: 'https://example.com/support' } ];
		const icon = <svg />;

		await runMutation( queryClient, {
			// eslint-disable-next-line no-restricted-syntax -- see above: we're testing the snackbar behaviour itself.
			snackbar: { success: { message: 'Sent.', id: 'sent-notice', icon } },
		} );
		await runMutation(
			queryClient,
			{
				// eslint-disable-next-line no-restricted-syntax -- see above: we're testing the snackbar behaviour itself.
				snackbar: { error: { message: 'Failed.', actions } },
			},
			new Error( 'Server rejected the request.' )
		);

		expect( mockCreateSuccessNotice ).toHaveBeenCalledWith( 'Sent.', {
			id: 'sent-notice',
			icon,
			type: 'snackbar',
		} );
		expect( mockCreateErrorNotice ).toHaveBeenCalledWith( 'Failed.', {
			actions,
			type: 'snackbar',
		} );
	} );

	test( 'shows an error from `success` when the response reports a failure', async () => {
		const queryClient = renderSnackbars();

		await runMutation(
			queryClient,
			{
				// eslint-disable-next-line no-restricted-syntax -- see above: we're testing the snackbar behaviour itself.
				snackbar: {
					success: ( data ) =>
						( data as { ok: boolean } ).ok
							? 'Saved.'
							: { status: 'error', message: 'Some changes weren’t saved.' },
				},
			},
			undefined,
			{ data: { ok: false } }
		);

		expect( mockCreateErrorNotice ).toHaveBeenCalledWith( 'Some changes weren’t saved.', {
			type: 'snackbar',
		} );
		expect( mockCreateSuccessNotice ).not.toHaveBeenCalled();
	} );

	test( 'shows no snackbar when a message function returns undefined', async () => {
		const queryClient = renderSnackbars();

		await runMutation( queryClient, {
			// eslint-disable-next-line no-restricted-syntax -- see above: we're testing the snackbar behaviour itself.
			snackbar: { success: () => undefined },
		} );

		expect( mockCreateSuccessNotice ).not.toHaveBeenCalled();
	} );

	test( 'uses the snackbar from when the mutation started, even if a render changes it', async () => {
		const queryClient = renderSnackbars();
		let settle: () => void = () => {};
		const observer = new MutationObserver< unknown, Error, unknown >( queryClient, {
			mutationFn: () => new Promise< void >( ( resolve ) => ( settle = resolve ) ),
			// eslint-disable-next-line no-restricted-syntax -- see above: we're testing the snackbar behaviour itself.
			meta: { snackbar: { success: 'Saved when started.' } },
		} );

		const pending = observer.mutate( undefined );
		// What `useMutation()` does when the component re-renders while the request is in flight.
		observer.setOptions( {
			mutationFn: () => Promise.resolve(),
			// eslint-disable-next-line no-restricted-syntax -- see above: we're testing the snackbar behaviour itself.
			meta: { snackbar: { success: 'Changed by a later render.' } },
		} );
		await act( async () => {
			settle();
			await pending;
		} );

		expect( mockCreateSuccessNotice ).toHaveBeenCalledTimes( 1 );
		expect( mockCreateSuccessNotice ).toHaveBeenCalledWith( 'Saved when started.', {
			type: 'snackbar',
		} );
	} );
} );
