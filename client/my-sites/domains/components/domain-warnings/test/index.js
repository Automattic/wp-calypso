/**
 * @vitest-environment jsdom
 */

import {
	MAP_DOMAIN_CHANGE_NAME_SERVERS,
	MAP_EXISTING_DOMAIN_UPDATE_DNS,
	MAP_SUBDOMAIN,
} from '@automattic/urls';
import { screen } from '@testing-library/react';
import moment from 'moment';
import { createRef } from 'react';
import { vi } from 'vitest';
import { type as domainTypes } from 'calypso/lib/domains/constants';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import { DomainWarnings } from '../';

vi.mock( 'calypso/lib/analytics/tracks', () => ( {} ) );

describe( 'index', () => {
	const translate = ( string ) => string;

	describe( 'rules', () => {
		test( "should not render anything if there's no need", () => {
			const props = {
				translate,
				domain: {
					name: 'example.com',
				},
				selectedSite: {},
				moment,
			};

			const { container } = renderWithProvider( <DomainWarnings { ...props } /> );

			expect( container ).toBeEmptyDOMElement();
		} );

		test( 'should render the highest priority notice when there are others', () => {
			const props = {
				translate,
				domain: {
					name: 'example.com',
					registrationDate: new Date().toISOString(),
					type: domainTypes.REGISTERED,
					currentUserCanManage: true,
				},
				selectedSite: { domain: 'example.com' },
				moment,
			};

			const { container } = renderWithProvider( <DomainWarnings { ...props } /> );

			expect( container ).toHaveTextContent(
				/If you are unable to access your site at \{\{strong\}\}%\(domainName\)s\{\{\/strong\}\}/
			);
		} );
	} );

	describe( 'newDomain', () => {
		test( 'should render new warning notice if the domain is new', () => {
			const props = {
				translate,
				domain: {
					name: 'example.com',
					registrationDate: new Date().toISOString(),
					type: domainTypes.REGISTERED,
					currentUserCanManage: true,
				},
				selectedSite: { domain: 'example.wordpress.com' },
				moment,
			};

			const { container } = renderWithProvider( <DomainWarnings { ...props } /> );

			expect( container ).toHaveTextContent(
				/We are setting up \{\{strong\}\}%\(domainName\)s\{\{\/strong\}\} for you/
			);
		} );

		test( 'should render the multi version of the component if more than two domains match the same rule', () => {
			const props = {
				translate,
				domains: [
					{
						name: '1.com',
						registrationDate: new Date().toISOString(),
						type: domainTypes.REGISTERED,
						currentUserCanManage: true,
					},
					{
						name: '2.com',
						registrationDate: new Date().toISOString(),
						type: domainTypes.REGISTERED,
						currentUserCanManage: true,
					},
				],
				selectedSite: { domain: 'example.com' },
				moment,
			};

			const { container } = renderWithProvider( <DomainWarnings { ...props } /> );

			expect( container ).toHaveTextContent( /We are setting up your new domains for you/ );
		} );
	} );

	describe( 'mapped domain with wrong NS', () => {
		test( 'should render a warning for misconfigured mapped domains', () => {
			const props = {
				translate,
				domains: [
					{
						name: '1.com',
						pointsToWpcom: false,
						type: domainTypes.MAPPED,
						currentUserCanManage: true,
					},
				],
				selectedSite: { domain: '1.com' },
				moment,
			};

			const { container } = renderWithProvider( <DomainWarnings { ...props } /> );

			const links = [].slice.call( container.querySelectorAll( 'a' ) );

			expect( container ).toHaveTextContent( 'contact your domain registrar' );
			expect( links.some( ( link ) => link.href === MAP_DOMAIN_CHANGE_NAME_SERVERS ) ).toBeTruthy();
		} );

		test( 'should render the correct support url for multiple misconfigured mapped domains', () => {
			const props = {
				translate,
				domains: [
					{
						name: '1.com',
						pointsToWpcom: false,
						type: domainTypes.MAPPED,
						currentUserCanManage: true,
					},
					{
						name: '2.com',
						pointsToWpcom: false,
						type: domainTypes.MAPPED,
						currentUserCanManage: true,
					},
				],
				selectedSite: { domain: '1.com' },
				moment,
			};

			const { container } = renderWithProvider( <DomainWarnings { ...props } /> );

			const links = [].slice.call( container.querySelectorAll( 'a' ) );

			expect( links.some( ( link ) => link.href === MAP_EXISTING_DOMAIN_UPDATE_DNS ) ).toBeTruthy();
		} );

		test( 'should show a subdomain mapping related message for one misconfigured subdomain', () => {
			const props = {
				translate,
				domains: [
					{
						name: 'blog.example.com',
						pointsToWpcom: false,
						type: domainTypes.MAPPED,
						currentUserCanManage: true,
					},
				],
				selectedSite: { domain: 'blog.example.com' },
				moment,
			};
			const { container } = renderWithProvider( <DomainWarnings { ...props } /> );

			const links = [].slice.call( container.querySelectorAll( 'a' ) );

			expect( container ).toHaveTextContent( 'DNS records need to be configured' );
			expect( links.some( ( link ) => link.href === MAP_SUBDOMAIN ) ).toBeTruthy();
		} );

		test( 'should show a subdomain mapping related message for multiple misconfigured subdomains', () => {
			const props = {
				translate,
				domains: [
					{
						name: 'blog.example.com',
						pointsToWpcom: false,
						type: domainTypes.MAPPED,
						currentUserCanManage: true,
					},
					{
						name: 'blog.mygroovysite.com',
						pointsToWpcom: false,
						type: domainTypes.MAPPED,
						currentUserCanManage: true,
					},
				],
				selectedSite: { domain: 'blog.example.com' },
				moment,
			};
			const { container } = renderWithProvider( <DomainWarnings { ...props } /> );

			const links = [].slice.call( container.querySelectorAll( 'a' ) );

			expect( container ).toHaveTextContent(
				"Some of your domains' DNS records need to be configured"
			);
			expect( links.some( ( link ) => link.href === MAP_SUBDOMAIN ) ).toBeTruthy();
		} );

		test( 'should show a subdomain mapping related message for multiple misconfigured subdomains and domains mixed', () => {
			const props = {
				translate,
				domains: [
					{
						name: 'blog.example.com',
						pointsToWpcom: false,
						type: domainTypes.MAPPED,
						currentUserCanManage: true,
					},
					{
						name: 'mygroovysite.com',
						pointsToWpcom: false,
						type: domainTypes.MAPPED,
						currentUserCanManage: true,
					},
				],
				selectedSite: { domain: 'blog.example.com' },
				moment,
			};
			const { container } = renderWithProvider( <DomainWarnings { ...props } /> );

			const links = [].slice.call( container.querySelectorAll( 'a' ) );

			expect( container ).toHaveTextContent(
				"Some of your domains' name server records need to be configured"
			);
			expect( links.some( ( link ) => link.href === MAP_EXISTING_DOMAIN_UPDATE_DNS ) ).toBeTruthy();
		} );
	} );

	describe( 'expired domain in auction', () => {
		const renderExpiredDomain = ( domainProps ) =>
			renderWithProvider(
				<DomainWarnings
					translate={ translate }
					moment={ moment }
					selectedSite={ { domain: 'example.com' } }
					allowedRules={ [ 'expiredDomainsCanManage' ] }
					domain={ {
						name: 'example.com',
						type: domainTypes.REGISTERED,
						currentUserCanManage: true,
						expired: true,
						expiry: moment().subtract( 35, 'days' ).toISOString(),
						aftermarketAuction: true,
						subscriptionId: '123',
						...domainProps,
					} }
				/>
			);

		test( 'should link to the renewal checkout while the domain is renewable', () => {
			const { container } = renderExpiredDomain( { isRenewable: true } );

			expect( screen.getByRole( 'link' ) ).toHaveAttribute( 'href', '/checkout/renew/123' );
			expect( container ).not.toHaveTextContent( 'no longer available to manage or renew' );
		} );

		test( 'should not link to the renewal checkout while a renewal is in progress', () => {
			const { container } = renderExpiredDomain( { isRenewable: false, isPendingRenewal: true } );

			expect( screen.getByRole( 'link' ) ).not.toHaveAttribute( 'href', '/checkout/renew/123' );
			expect( container ).not.toHaveTextContent( 'no longer available to manage or renew' );
		} );

		test( 'should say the domain cannot be renewed once it is not renewable', () => {
			const { container } = renderExpiredDomain( { isRenewable: false } );

			expect( screen.getByRole( 'link' ) ).not.toHaveAttribute( 'href', '/checkout/renew/123' );
			expect( container ).toHaveTextContent( 'no longer available to manage or renew' );
		} );
	} );

	describe( 'verification nudge', () => {
		test( 'should show a verification nudge with weak message for any unverified domains younger than 2 days', () => {
			const props = {
				translate,
				domains: [
					{
						name: 'blog.example.com',
						type: domainTypes.REGISTERED,
						currentUserCanManage: true,
						isPendingIcannVerification: true,
						registrationDate: moment().subtract( 1, 'days' ).toISOString(),
					},
					{
						name: 'mygroovysite.com',
						type: domainTypes.REGISTERED,
						currentUserCanManage: true,
						isPendingIcannVerification: true,
						registrationDate: moment().subtract( 1, 'days' ).toISOString(),
					},
				],
				selectedSite: { domain: 'blog.example.com', slug: 'blog.example.com' },
				moment,
			};
			const { container } = renderWithProvider( <DomainWarnings { ...props } /> );

			const links = [].slice.call( container.querySelectorAll( 'a' ) );

			expect( container ).toHaveTextContent( 'Please verify ownership of domains' );
			expect(
				links.some( ( link ) =>
					link.href.endsWith( '/domains/manage/blog.example.com/edit/blog.example.com' )
				)
			).toBeTruthy();
			expect(
				links.some( ( link ) =>
					link.href.endsWith( '/domains/manage/mygroovysite.com/edit/blog.example.com' )
				)
			).toBeTruthy();
		} );

		test( 'should show a verification nudge with strong message for any unverified domains older than 2 days', () => {
			const props = {
				translate,
				domains: [
					{
						name: 'blog.example.com',
						type: domainTypes.REGISTERED,
						currentUserCanManage: true,
						isPendingIcannVerification: true,
						registrationDate: moment().subtract( 3, 'days' ).toISOString(),
					},
					{
						name: 'mygroovysite.com',
						type: domainTypes.REGISTERED,
						currentUserCanManage: true,
						isPendingIcannVerification: true,
						registrationDate: moment().subtract( 3, 'days' ).toISOString(),
					},
				],
				selectedSite: { domain: 'blog.example.com', slug: 'blog.example.com' },
				moment,
			};
			const { container } = renderWithProvider( <DomainWarnings { ...props } /> );

			const links = [].slice.call( container.querySelectorAll( 'a' ) );

			expect( container ).toHaveTextContent(
				'Your domains may be suspended because your email address is not verified.'
			);
			expect(
				links.some( ( link ) =>
					link.href.endsWith( '/domains/manage/blog.example.com/edit/blog.example.com' )
				)
			).toBeTruthy();
			expect(
				links.some( ( link ) =>
					link.href.endsWith( '/domains/manage/mygroovysite.com/edit/blog.example.com' )
				)
			).toBeTruthy();
		} );

		test( "should show a verification nudge with strong message for users who can't manage the domain", () => {
			const props = {
				translate,
				domains: [
					{
						name: 'blog.example.com',
						type: domainTypes.REGISTERED,
						currentUserCanManage: false,
						isPendingIcannVerification: true,
						registrationDate: moment().subtract( 1, 'days' ).toISOString(),
					},
					{
						name: 'mygroovysite.com',
						type: domainTypes.REGISTERED,
						currentUserCanManage: false,
						isPendingIcannVerification: true,
						registrationDate: moment().subtract( 1, 'days' ).toISOString(),
					},
				],
				selectedSite: { domain: 'blog.example.com', slug: 'blog.example.com' },
				moment,
			};
			const { container } = renderWithProvider( <DomainWarnings { ...props } /> );

			expect( container ).toHaveTextContent(
				'Some domains on this site are about to be suspended because their owner has not'
			);
		} );
	} );

	describe( 'Ruleset filtering', () => {
		test( 'should only process allowed renderers', () => {
			const ref = createRef();
			const props = {
				translate,
				domain: { name: 'example.com' },
				allowedRules: [],
				selectedSite: {},
				moment,
				ref,
			};

			renderWithProvider( <DomainWarnings { ...props } /> );

			expect( ref.current.getPipe().length ).toBe( 0 );
		} );

		test( 'should not allow running extra functions other than defined in getPipe()', () => {
			const ref = createRef();
			const props = {
				translate,
				domain: { name: 'example.com' },
				allowedRules: [ 'getDomains' ],
				selectedSite: {},
				moment,
				ref,
			};

			renderWithProvider( <DomainWarnings { ...props } /> );

			expect( ref.current.getPipe().length ).toBe( 0 );
		} );
	} );
} );
