import { localizeUrl } from '@automattic/i18n-utils';
import { DOMAIN_INTERNATIONALIZED_DOMAIN_NAMES } from '@automattic/urls';
import { createElement, createInterpolateElement, Fragment } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { hasNonAsciiCharacters } from 'calypso/lib/domains/has-non-ascii-characters';

export function getDomainNameValidationErrorMessage( domainName ) {
	if ( ! domainName ) {
		return __( 'Please enter your domain before continuing.' );
	}

	if (
		! /^(([A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)\.)+([A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)$/.test(
			domainName
		)
	) {
		const message = createInterpolateElement(
			sprintf(
				/* translators: %s - the string the user entered in the domain name field */
				__( 'Are you sure you mean <strong>%s</strong>? This is not a valid domain.' ),
				domainName
			),
			{
				strong: createElement( 'strong' ),
			}
		);

		if ( ! hasNonAsciiCharacters( domainName ) ) {
			return message;
		}

		return createElement(
			Fragment,
			null,
			message,
			' ',
			createElement(
				'a',
				{
					href: localizeUrl( DOMAIN_INTERNATIONALIZED_DOMAIN_NAMES ),
					target: '_blank',
					rel: 'noopener noreferrer',
				},
				__( 'Learn more' )
			)
		);
	}

	return null;
}
