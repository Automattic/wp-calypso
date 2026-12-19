/**
 * @vitest-environment jsdom
 */
import { screen } from '@testing-library/react';
import { EmailNonDomainOwnerNotice } from '..';
import { render } from '../../../../test-utils';
import type { Domain } from '@automattic/api-core';

const EXPIRED_TEXT = 'Your domain has expired. Renew your domain to add email.';
const OWNER_TEXT = /Email service can only be purchased by the owner of/;
const IGNORE_SPEAK_REGION = { ignore: '.a11y-speak-region, script, style' };

describe( '<EmailNonDomainOwnerNotice>', () => {
	test( 'tells the user to renew an expired domain', () => {
		const domain = { domain: 'example.com', expired: true } as Domain;

		render( <EmailNonDomainOwnerNotice domain={ domain } /> );

		expect( screen.getByText( EXPIRED_TEXT, IGNORE_SPEAK_REGION ) ).toBeVisible();
		expect( screen.queryByText( OWNER_TEXT, IGNORE_SPEAK_REGION ) ).not.toBeInTheDocument();
	} );

	test( 'tells the user who can buy email when the domain is not expired', () => {
		const domain = { domain: 'example.com', expired: false } as Domain;

		render( <EmailNonDomainOwnerNotice domain={ domain } /> );

		expect( screen.getByText( OWNER_TEXT, IGNORE_SPEAK_REGION ) ).toBeVisible();
		expect( screen.queryByText( EXPIRED_TEXT, IGNORE_SPEAK_REGION ) ).not.toBeInTheDocument();
	} );
} );
