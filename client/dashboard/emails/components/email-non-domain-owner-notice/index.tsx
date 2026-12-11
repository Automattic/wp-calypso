import { Domain } from '@automattic/api-core';
import config from '@automattic/calypso-config';
import { Notice } from '@wordpress/components';
import { createInterpolateElement } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { Link } from '@wordpress/ui';
import { addQueryArgs } from '@wordpress/url';
import { wpcomLink } from '../../../utils/link';

const SUPPORT_CONTACT_URL = wpcomLink( '/support/contact' );

type EmailNonDomainOwnerNoticeProps = {
	domain?: Domain;
};

export const EmailNonDomainOwnerNotice = ( props: EmailNonDomainOwnerNoticeProps ) => {
	const { domain } = props;

	const ownerUserName = domain?.owner;

	const isPrivacyAvailable = domain?.privacy_available;

	const contactOwnerUrl = addQueryArgs( 'https://privatewho.is/', {
		s: domain?.domain || '',
	} );

	const loginUrl = addQueryArgs( config( 'wpcom_login_url' ) || wpcomLink( '/log-in' ), {
		redirect_to: window.location.href,
	} );

	const selectedDomainName = domain?.domain ?? '';
	const elements = {
		contactSupportLink: <Link openInNewTab href={ SUPPORT_CONTACT_URL } children={ null } />,
		loginLink: <Link openInNewTab href={ loginUrl } children={ null } />,
		reachOutLink: isPrivacyAvailable ? (
			<Link openInNewTab href={ contactOwnerUrl } rel="noopener noreferrer" children={ null } />
		) : (
			<></>
		),
		strong: <strong />,
	};

	let reasonText;

	if (
		domain?.current_user_is_owner &&
		domain.current_user_cannot_add_email_reason?.errors[ 'domain-expired' ] !== undefined
	) {
		reasonText = createInterpolateElement(
			sprintf(
				// Translators: %(selectedDomainName)s is the domain name.
				__(
					'Email services cannot be purchased for <strong>%(selectedDomainName)s</strong> because the domain has expired. Please <contactSupportLink>contact support</contactSupportLink> for help renewing it.'
				),
				{ selectedDomainName }
			),
			elements
		);
	} else if ( ownerUserName ) {
		reasonText = createInterpolateElement(
			sprintf(
				// Translators: %(ownerUserName)s is the user name of the owner of the domain, %(selectedDomainName)s is the domain name.
				__(
					'Email service can only be purchased by <strong>%(ownerUserName)s</strong>, who is the owner of <strong>%(selectedDomainName)s</strong>. If you have access to that account, please <loginLink>log in with the account</loginLink> to make a purchase. Otherwise, please <reachOutLink>reach out to %(ownerUserName)s</reachOutLink> or <contactSupportLink>contact support</contactSupportLink>.'
				),
				{ ownerUserName, selectedDomainName }
			),
			elements
		);
	} else {
		reasonText = createInterpolateElement(
			sprintf(
				// Translators: %(selectedDomainName)s is the domain name.
				__(
					'Email service can only be purchased by the owner of <strong>%(selectedDomainName)s</strong>. If you have access to that account, please log in with the account to make a purchase. Otherwise, please <contactSupportLink>contact support</contactSupportLink>.'
				),
				{ selectedDomainName }
			),
			elements
		);
	}

	return (
		<Notice status="warning" isDismissible={ false }>
			{ reasonText }
		</Notice>
	);
};
