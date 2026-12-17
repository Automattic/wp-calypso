/**
 * @vitest-environment jsdom
 */
// @ts-nocheck - TODO: Fix TypeScript issues
import { Reader } from '@automattic/data-stores';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { vi } from 'vitest';
import {
	SubscriptionManagerContextProvider,
	SubscriptionsPortal,
} from '../../../subscription-manager-context';
import { SiteSettingsPopover } from '../site-settings';

vi.mock( '@automattic/data-stores', async () => {
	const actual =
		await vi.importActual< typeof import( '@automattic/data-stores' ) >(
			'@automattic/data-stores'
		);
	return {
		...actual,
		SubscriptionManager: {
			...actual.SubscriptionManager,
			useIsLoggedIn: () => ( { isLoggedIn: true } ),
		},
	};
} );

vi.mock( 'i18n-calypso', async () => ( {
	...( await vi.importActual< typeof import( 'i18n-calypso' ) >( 'i18n-calypso' ) ),
	useTranslate: vi.fn( () => ( text ) => text ),
} ) );

const queryClient = new QueryClient();

const Wrapper = ( { children }: { children: React.ReactNode } ) => (
	<QueryClientProvider client={ queryClient }>
		<SubscriptionManagerContextProvider portal={ SubscriptionsPortal.Reader }>
			{ children }
		</SubscriptionManagerContextProvider>
	</QueryClientProvider>
);

const renderPopover = ( blogId?: number ) =>
	render(
		<SiteSettingsPopover
			notifyMeOfNewPosts={ false }
			onNotifyMeOfNewPostsChange={ () => undefined }
			updatingNotifyMeOfNewPosts={ false }
			emailMeNewPosts={ false }
			onEmailMeNewPostsChange={ () => undefined }
			updatingEmailMeNewPosts={ false }
			deliveryFrequency={ Reader.EmailDeliveryFrequency.Instantly }
			onDeliveryFrequencyChange={ () => undefined }
			updatingFrequency={ false }
			emailMeNewComments={ false }
			onEmailMeNewCommentsChange={ () => undefined }
			updatingEmailMeNewComments={ false }
			onUnsubscribe={ () => undefined }
			unsubscribing={ false }
			blogId={ blogId }
			feedId={ 123456789 }
		/>,
		{ wrapper: Wrapper }
	);

describe( 'Site Settings', () => {
	it( 'Ensure correct href value of the View Feed button within the Site Settings popover', async () => {
		renderPopover();

		act( () => {
			userEvent.click( screen.getByRole( 'button', { name: 'More actions' } ) );
		} );

		await waitFor( () => {
			expect( screen.getByRole( 'link', { name: 'View feed' } ) ).toHaveAttribute(
				'href',
				'/reader/feeds/123456789'
			);
		} );
	} );

	it.each( [
		[ 'undefined', undefined ],
		[ '0', 0 ],
	] )( 'hides email and notification settings when blogId is %s', async ( _label, blogId ) => {
		const user = userEvent.setup();
		renderPopover( blogId );

		await user.click( screen.getByRole( 'button', { name: 'More actions' } ) );

		await waitFor( () => {
			expect( screen.getByRole( 'button', { name: 'Subscribed' } ) ).toBeVisible();
		} );
		expect( screen.queryByLabelText( 'Email me new posts' ) ).not.toBeInTheDocument();
		expect( screen.queryByLabelText( 'Notify me of new posts' ) ).not.toBeInTheDocument();
	} );

	it( 'shows email and notification settings when blogId is a positive site ID', async () => {
		const user = userEvent.setup();
		renderPopover( 123 );

		await user.click( screen.getByRole( 'button', { name: 'More actions' } ) );

		await waitFor( () => {
			expect( screen.getByLabelText( 'Email me new posts' ) ).toBeVisible();
		} );
		expect( screen.getByLabelText( 'Notify me of new posts' ) ).toBeVisible();
	} );
} );
