import { DomainAvailabilityStatus } from '@automattic/api-core';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement } from 'react';
import { vi } from 'vitest';
import { getNamePulseNotice, getResultsLayout } from '..';
import { getAvailabilityNotice } from '../../../helpers/get-availability-notice';
import { DEFAULT_CONTEXT_VALUE } from '../../../page/context';
import { buildAvailability } from '../../../test-helpers/factories/availability';

const TLDS = [ 'blog', 'com', 'net', 'org' ];

const layoutFor = ( query: string ) => getResultsLayout( query, TLDS );

const verdict = ( status: DomainAvailabilityStatus, domain_name = 'icecream.com', tld = 'com' ) =>
	buildAvailability( { status, domain_name, tld } );

describe( 'getNamePulseNotice', () => {
	it( 'stays silent for a plain name and for an available domain', () => {
		expect( getNamePulseNotice( layoutFor( 'icecream' ) ) ).toBeNull();
		expect(
			getNamePulseNotice(
				layoutFor( 'icecream.com' ),
				verdict( DomainAvailabilityStatus.AVAILABLE )
			)
		).toBeNull();
	} );

	it( 'names the unrecognised ending', () => {
		expect( getNamePulseNotice( layoutFor( 'icecream.d' ) ) ).toEqual( {
			status: 'warning',
			dismissible: true,
			message:
				'We don’t recognize that ending. Try .com or .blog, or enter just the name and we’ll suggest the rest.',
		} );
	} );

	it( 'explains that a subdomain was dropped', () => {
		expect( getNamePulseNotice( layoutFor( 'shop.icecream.com' ) ) ).toEqual( {
			status: 'warning',
			dismissible: true,
			message:
				'Domains are registered without a subdomain. Showing results for “icecream.com” instead.',
		} );
	} );

	it( 'explains that a free subdomain is not registrable', () => {
		expect( getNamePulseNotice( layoutFor( 'mysite.wordpress.com' ) ) ).toEqual( {
			status: 'warning',
			dismissible: true,
			message:
				'That’s a free WordPress.com subdomain, not a domain you can register. Showing results for “mysite” instead.',
		} );
	} );

	it( 'stays silent when nothing is left to search', () => {
		expect( getNamePulseNotice( layoutFor( 'x.tech.blog' ) ) ).toBeNull();
	} );

	it.each( [
		[ 'transferred', DomainAvailabilityStatus.TRANSFERRABLE ],
		[ 'connected', DomainAvailabilityStatus.MAPPABLE ],
	] )( 'offers to bring over a domain registered elsewhere that can be %s', ( _, status ) => {
		expect( getNamePulseNotice( layoutFor( 'icecream.com' ), verdict( status ) ) ).toMatchObject( {
			status: 'neutral',
			transferDomain: 'icecream.com',
		} );
	} );

	it( 'offers a skip, not a transfer, for a domain another account connected to WordPress.com', () => {
		expect(
			getNamePulseNotice( layoutFor( 'icecream.com' ), {
				...verdict( DomainAvailabilityStatus.MAPPED ),
				mappable: DomainAvailabilityStatus.MAPPED,
			} )
		).toEqual( {
			status: 'error',
			message: 'This domain is already connected to a WordPress.com site.',
			skip: { domainName: 'icecream.com', availabilityStatus: DomainAvailabilityStatus.MAPPED },
		} );
	} );

	it( 'offers a skip, not a transfer, for a domain registered with WordPress.com', () => {
		expect(
			getNamePulseNotice(
				layoutFor( 'wordpress.com' ),
				verdict( DomainAvailabilityStatus.REGISTERED, 'wordpress.com' )
			)
		).toEqual( {
			status: 'error',
			message: 'This domain is already connected to a WordPress.com site.',
			skip: {
				domainName: 'wordpress.com',
				availabilityStatus: DomainAvailabilityStatus.REGISTERED,
			},
		} );
	} );

	describe( 'in a flow that offers moves', () => {
		const page = {
			...DEFAULT_CONTEXT_VALUE,
			config: { ...DEFAULT_CONTEXT_VALUE.config, includeOwnedDomainInSuggestions: true },
		};
		const ownedDomain = ( status: DomainAvailabilityStatus ) => ( {
			...verdict( status ),
			product_slug: 'domain_move_internal',
			other_site_domain: 'mysite.wordpress.com',
		} );

		it( 'offers to move a domain connected to another of the user’s sites to the new site', () => {
			const availability = ownedDomain( DomainAvailabilityStatus.MAPPED_OTHER_SITE_SAME_USER );

			expect( getNamePulseNotice( layoutFor( 'icecream.com' ), availability, page ) ).toEqual( {
				status: 'neutral',
				message: 'This domain is already connected to a WordPress.com site.',
				move: availability,
			} );
		} );

		it( 'offers no move when adding a domain to an existing site', () => {
			expect(
				getNamePulseNotice(
					layoutFor( 'icecream.com' ),
					ownedDomain( DomainAvailabilityStatus.MAPPED_OTHER_SITE_SAME_USER ),
					{ ...page, currentSiteId: 123 }
				)
			).not.toHaveProperty( 'move' );
		} );
	} );

	it( 'offers no transfer for a domain the registry is deleting', () => {
		expect(
			getNamePulseNotice(
				layoutFor( 'icecream.com' ),
				verdict( DomainAvailabilityStatus.PENDING_DELETE_NOT_TRANSFERRABLE )
			)
		).toEqual( {
			status: 'error',
			message:
				'This domain is being deleted by its registry. It can be registered again once the registry releases it.',
		} );
	} );

	it( 'leaves a plainly unavailable domain to the row that shows it', () => {
		expect(
			getNamePulseNotice(
				layoutFor( 'icecream.com' ),
				verdict( DomainAvailabilityStatus.NOT_AVAILABLE )
			)
		).toBeNull();
	} );

	it( 'offers no transfer for a domain the user already owns', () => {
		expect(
			getNamePulseNotice(
				layoutFor( 'icecream.com' ),
				verdict( DomainAvailabilityStatus.REGISTERED_SAME_SITE )
			)
		).toEqual( {
			status: 'neutral',
			message: 'You already own this domain.',
		} );
	} );

	it( 'leaves a disallowed domain to the row that shows it', () => {
		expect(
			getNamePulseNotice(
				layoutFor( 'mywordpressblog.com' ),
				verdict( DomainAvailabilityStatus.DISALLOWED, 'mywordpressblog.com' )
			)
		).toBeNull();
	} );

	it( 'explains an ending WordPress.com does not sell', () => {
		expect(
			getNamePulseNotice(
				layoutFor( 'icecream.net' ),
				verdict( DomainAvailabilityStatus.TLD_NOT_SUPPORTED, 'icecream.net', 'net' )
			)
		).toEqual( {
			status: 'error',
			message: '.net domains are not available for registration on WordPress.com.',
		} );
	} );

	it( 'explains a premium domain WordPress.com does not sell', () => {
		const notice = getNamePulseNotice( layoutFor( 'icecream.com' ), {
			...verdict( DomainAvailabilityStatus.AVAILABLE_PREMIUM ),
			is_supported_premium_domain: false,
		} );

		expect( notice?.status ).toBe( 'error' );
		expect( render( createElement( 'p', null, notice?.message ) ).container.innerHTML ).toBe(
			"<p>Sorry, <strong>icecream.com</strong> is a premium domain. We don't support purchasing this premium domain on WordPress.com.</p>"
		);
	} );

	it( 'leaves a premium domain WordPress.com sells to its card', () => {
		expect(
			getNamePulseNotice( layoutFor( 'icecream.com' ), {
				...verdict( DomainAvailabilityStatus.AVAILABLE_PREMIUM ),
				is_supported_premium_domain: true,
			} )
		).toBeNull();
	} );

	it.each( [
		[ DomainAvailabilityStatus.IN_REDEMPTION, 'error' ],
		[ DomainAvailabilityStatus.TRANSFER_PENDING, 'error' ],
		[ DomainAvailabilityStatus.TRANSFER_PENDING_SAME_USER, 'neutral' ],
		[ DomainAvailabilityStatus.MAINTENANCE, 'neutral' ],
		[ DomainAvailabilityStatus.PURCHASES_DISABLED, 'neutral' ],
		[ DomainAvailabilityStatus.AVAILABLE_RESERVED, 'error' ],
		[ DomainAvailabilityStatus.INVALID, 'error' ],
		[ DomainAvailabilityStatus.INVALID_LENGTH, 'error' ],
		[ DomainAvailabilityStatus.NOT_REGISTRABLE, 'neutral' ],
		[ DomainAvailabilityStatus.RECENTLY_EXPIRED, 'error' ],
		[ DomainAvailabilityStatus.CONFLICTING_CNAME_EXISTS, 'error' ],
		[ DomainAvailabilityStatus.DOMAIN_SUGGESTIONS_THROTTLED, 'error' ],
		[ DomainAvailabilityStatus.DOMAIN_AVAILABILITY_THROTTLED, 'error' ],
	] )( 'explains %s with the classic notice', ( status, noticeStatus ) => {
		const availability = verdict( status );
		const notice = getNamePulseNotice( layoutFor( 'icecream.com' ), availability );
		const classic = getAvailabilityNotice(
			'icecream.com',
			availability,
			DEFAULT_CONTEXT_VALUE.events
		);

		const html = ( message: unknown ) =>
			render( createElement( 'p', null, message as string ) ).container.innerHTML;

		expect( notice?.status ).toBe( noticeStatus );
		expect( html( notice?.message ) ).toBe( html( classic?.message ) );
		expect( html( notice?.message ) ).not.toBe( '<p></p>' );
	} );

	it( 'links a pending transfer of the user’s own domain to its status', async () => {
		const onCheckTransferStatusClick = vi.fn();
		const notice = getNamePulseNotice(
			layoutFor( 'icecream.com' ),
			verdict( DomainAvailabilityStatus.TRANSFER_PENDING_SAME_USER ),
			{
				...DEFAULT_CONTEXT_VALUE,
				events: { ...DEFAULT_CONTEXT_VALUE.events, onCheckTransferStatusClick },
			}
		);

		render( createElement( 'p', null, notice?.message ) );
		await userEvent.click( screen.getByRole( 'button', { name: 'Check the transfer status' } ) );

		expect( onCheckTransferStatusClick ).toHaveBeenCalledWith( 'icecream.com' );
	} );

	it( 'prefers the availability verdict over the dropped subdomain', () => {
		expect(
			getNamePulseNotice(
				layoutFor( 'shop.icecream.com' ),
				verdict( DomainAvailabilityStatus.TRANSFERRABLE )
			)
		).toMatchObject( { transferDomain: 'icecream.com' } );
	} );
} );
