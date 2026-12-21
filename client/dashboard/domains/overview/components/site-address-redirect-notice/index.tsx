import { siteSetPrimaryDomainMutation } from '@automattic/api-queries';
import { useMutation } from '@tanstack/react-query';
import { __experimentalText as Text } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { useAuth } from '../../../../app/auth';
import { withSnackbar } from '../../../../app/snackbars/with-snackbar';
import Notice, { NoticeActionButton, NoticeActionLinkButton } from '../../../../components/notice';
import { canUserSetPrimaryDomain, isPendingPrimaryDomain } from '../../../../utils/domain';
import { getSitePlanUpgradeUrl } from '../../../../utils/site-url';
import { useSiteAddressRedirect } from '../../hooks/use-site-address-redirect';
import type { Domain } from '@automattic/api-core';

/**
 * Warns that the domain redirects to the site's free address, e.g. after a plan downgrade, and
 * offers the fix: set the domain as the primary site address, or upgrade the plan to allow it.
 */
export default function SiteAddressRedirectNotice( {
	domain,
	isDisabled,
}: {
	domain: Domain;
	isDisabled?: boolean;
} ) {
	const { user } = useAuth();
	const siteAddress = useSiteAddressRedirect( domain );
	const setPrimaryDomain = useMutation(
		withSnackbar( siteSetPrimaryDomainMutation(), {
			success: sprintf(
				/* translators: %s is a domain name, e.g. example.com. */
				__( '%s is now the primary site address.' ),
				domain.domain
			),
			error: ( error ) => error.message || __( 'Failed to change primary domain.' ),
		} )
	);

	// Only a redirect to the free address needs a fix. A redirect to another custom domain is the
	// user's choice, and a forward of the whole domain does not redirect to the site at all.
	// While the domain becomes primary, the pending primary domain notice explains the wait.
	if (
		siteAddress?.type !== 'redirect' ||
		! siteAddress.isDefaultAddressPrimary ||
		isPendingPrimaryDomain( domain )
	) {
		return null;
	}

	const { site, destination } = siteAddress;
	const canSetPrimary = canUserSetPrimaryDomain( site, user );

	const title = sprintf(
		/* translators: %(domain)s is a domain name, e.g. example.com. %(siteAddress)s is the site's free address, e.g. example.wordpress.com. */
		__( '%(domain)s redirects to %(siteAddress)s' ),
		{ domain: domain.domain, siteAddress: destination }
	);

	if ( ! canSetPrimary ) {
		return (
			<Notice
				variant="warning"
				title={ title }
				actions={
					<NoticeActionLinkButton href={ getSitePlanUpgradeUrl( site ) } variant="solid">
						{ __( 'Upgrade plan' ) }
					</NoticeActionLinkButton>
				}
			>
				<Text as="p">
					{ sprintf(
						/* translators: %(domain)s is a domain name, e.g. example.com. %(siteAddress)s is the site's free address, e.g. example.wordpress.com. */
						__(
							'This site no longer has a paid plan, so visitors who type %(domain)s are sent to %(siteAddress)s. Upgrade your plan to make %(domain)s your site address again.'
						),
						{ domain: domain.domain, siteAddress: destination }
					) }
				</Text>
			</Notice>
		);
	}

	return (
		<Notice
			variant="warning"
			title={ title }
			actions={
				<NoticeActionButton
					variant="solid"
					onClick={ () => setPrimaryDomain.mutate( { siteId: site.ID, domain: domain.domain } ) }
					disabled={ isDisabled || setPrimaryDomain.isPending }
					loading={ setPrimaryDomain.isPending }
				>
					{ sprintf(
						/* translators: %s is a domain name, e.g. example.com. */
						__( 'Set %s as primary site address' ),
						domain.domain
					) }
				</NoticeActionButton>
			}
		>
			<Text as="p">
				{ sprintf(
					/* translators: %(domain)s is a domain name, e.g. example.com. %(siteAddress)s is the site's free address, e.g. example.wordpress.com. */
					__(
						'Visitors who type %(domain)s are sent to %(siteAddress)s. Make %(domain)s the primary site address to stop the redirect.'
					),
					{ domain: domain.domain, siteAddress: destination }
				) }
			</Text>
		</Notice>
	);
}
