import { siteOwnerTransferConfirmMutation } from '@automattic/api-queries';
import { useMutation } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { Spinner } from '@wordpress/components';
import { createInterpolateElement } from '@wordpress/element';
import { sprintf, __ } from '@wordpress/i18n';
import { Link } from '@wordpress/ui';
import { useEffect, useState } from 'react';
import { logToLogstash } from 'calypso/lib/logstash';
import { withSnackbar } from '../../../../app/snackbars/with-snackbar';
import Notice from '../../../../components/notice';
import RouterLink from '../../../../components/router-link';
import { wpcomLink } from '../../../../utils/link';
import type { Site, SiteOwnerTransferConfirmation } from '@automattic/api-core';

export function InvitationEmailSent( {
	site,
	confirmationHash,
}: {
	site: Site;
	confirmationHash: string;
} ) {
	const [ newOwnerEmail, setNewOwnerEmail ] = useState( '' );
	const [ error, setError ] = useState( '' );
	const mutation = useMutation(
		withSnackbar( siteOwnerTransferConfirmMutation( site.ID ), {
			success: ( { transfer, new_owner_email } ) =>
				transfer
					? sprintf(
							/* translators: %(newOwnerEmail)s - the new owner's email */
							__( 'The site has been successfully transferred to %(newOwnerEmail)s.' ),
							{
								newOwnerEmail: new_owner_email,
							}
						)
					: undefined,
		} )
	);
	const router = useRouter();

	// The page is accessed via the confirmation email, so this is the only place where the request can be triggered.
	// It would be better if
	// * we have the server trigger the mutation before rendering the page
	// * we first show a page, clarifying what is going to happen with an "accept" button or something.
	useEffect( () => {
		mutation.mutate(
			{ hash: confirmationHash },
			{
				onSuccess: ( { transfer, new_owner_email }: SiteOwnerTransferConfirmation ) => {
					if ( transfer ) {
						router.navigate( { to: '/sites', replace: true } );
						return;
					}

					setNewOwnerEmail( new_owner_email );
				},
				onError: ( error: Error ) => {
					setError( error.message );
					logToLogstash( {
						feature: 'calypso_client',
						message: error.message,
						tags: [ 'dashboard', 'site-owner-transfer' ],
						properties: {
							blog_id: site.ID,
						},
					} );
				},
			}
		);
		// We only want to call the API whenever the confirmationHash changes.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [ confirmationHash ] );

	if ( error ) {
		return (
			<Notice variant="error" title={ error }>
				{ createInterpolateElement(
					__(
						'There was an error confirming the site transfer. Please <link>contact our support team</link> for help.'
					),
					{
						link: <Link openInNewTab href={ wpcomLink( '/support' ) } />,
					}
				) }
			</Notice>
		);
	}

	if ( ! newOwnerEmail || mutation.isPending ) {
		return <Spinner />;
	}

	return (
		<Notice
			variant="success"
			title={ createInterpolateElement( __( 'Invitation sent to <newOwnerEmail />' ), {
				newOwnerEmail: <strong>{ newOwnerEmail }</strong>,
			} ) }
		>
			{ __(
				'They will need to visit the link included in the email invitation for the site transfer to complete. The invitation will expire in 7 days.'
			) }{ ' ' }
			{ createInterpolateElement(
				__(
					'Wrong email address? <revokeLink>Revoke the invitation</revokeLink> and <restartLink>start again</restartLink>.'
				),
				{
					revokeLink: (
						<Link openInNewTab href={ wpcomLink( `/people/pending-invites/${ site.slug }` ) } />
					),
					// Loading this page with the hash sends the invitation again, so keep it out of the history.
					restartLink: (
						<RouterLink
							to={ `/sites/${ site.slug }/settings/transfer-site` }
							activeOptions={ { exact: true } }
							reloadDocument
							replace
						/>
					),
				}
			) }
		</Notice>
	);
}
