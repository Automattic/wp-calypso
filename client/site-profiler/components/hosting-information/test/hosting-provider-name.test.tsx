/**
 * @vitest-environment jsdom
 */

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import HostingProviderName from '../hosting-provider-name';
import type { UrlData } from 'calypso/blocks/import/types';
import type { HostingProvider } from 'calypso/data/site-profiler/types';

const hostinger: HostingProvider = {
	slug: 'hostinger-international-limited',
	name: 'Hostinger International Limited',
	is_cdn: false,
	homepage_url: 'https://www.hostinger.com/',
	support_url: 'https://www.hostinger.com/contacts/',
	source: 'nameserver',
	confidence: 'likely',
	cdn: { slug: 'cloudflare', name: 'Cloudflare' },
};

describe( 'HostingProviderName', () => {
	it( 'marks a likely host and explains how it was found', async () => {
		render( <HostingProviderName hostingProvider={ hostinger } /> );

		expect( screen.getByText( '(likely)' ) ).toBeVisible();

		await userEvent.click( screen.getByRole( 'button' ) );

		expect( screen.getByText( /from the site’s nameservers/ ) ).toBeVisible();
		expect(
			screen.getByText( 'The site is behind Cloudflare, a CDN that hides the real host.' )
		).toBeVisible();
	} );

	it( 'says a likely host found from the IP address came from it', async () => {
		render(
			<HostingProviderName
				hostingProvider={ {
					...hostinger,
					slug: 'google',
					name: 'Google',
					source: 'ip_range',
					cdn: null,
				} }
			/>
		);

		expect( screen.getByText( '(likely)' ) ).toBeVisible();

		await userEvent.click( screen.getByRole( 'button' ) );

		expect( screen.getByText( /from the site’s IP address/ ) ).toBeVisible();
		expect( screen.queryByText( /DNS records/ ) ).not.toBeInTheDocument();
	} );

	it( 'puts the likely marker next to the host name, before the login link', () => {
		render(
			<HostingProviderName
				hostingProvider={ hostinger }
				urlData={ { platform: 'wordpress' } as UrlData }
			/>
		);

		const likely = screen.getByText( '(likely)' );
		const login = screen.getByText( '(login)' );

		expect(
			likely.compareDocumentPosition( login ) & Node.DOCUMENT_POSITION_FOLLOWING
		).toBeTruthy();
	} );

	it( 'does not mark a confirmed host', () => {
		render(
			<HostingProviderName
				hostingProvider={ { ...hostinger, source: 'ip_range', confidence: 'confirmed', cdn: null } }
			/>
		);

		expect( screen.queryByText( '(likely)' ) ).not.toBeInTheDocument();
		expect( screen.queryByRole( 'button' ) ).not.toBeInTheDocument();
	} );
} );
