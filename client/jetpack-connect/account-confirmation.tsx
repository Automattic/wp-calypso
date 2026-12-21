import { CheckboxControl } from '@wordpress/components';
import { createInterpolateElement } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { Notice } from 'calypso/dashboard/components/notice';
import type { AccountEmailCheck } from './account-email-check';

import './account-confirmation.scss';

export const ACCOUNT_CONFIRMATION_WARNING_ID = 'jetpack-connect-account-confirmation-warning';

interface Props extends Pick< AccountEmailCheck, 'emailsMatch' | 'emailVerified' > {
	siteName?: string;
	isAdmin: boolean;
	siteUserEmail?: string | null;
	accountEmail?: string | null;
	isConfirmed: boolean;
	onConfirmChange: ( isConfirmed: boolean ) => void;
}

/**
 * Warns before approving a connection when the WordPress.com account's email doesn't match the
 * site user's, or isn't verified, and asks the user to confirm that the account is theirs.
 * `isAdmin` picks what the warning says approving allows: only administrators' connections can
 * manage the site, e.g. install plugins. The warning's id, `ACCOUNT_CONFIRMATION_WARNING_ID`, lets
 * the checkbox and the Approve button reference it with `aria-describedby`.
 */
export default function AccountConfirmation( {
	siteName,
	isAdmin,
	siteUserEmail,
	accountEmail,
	emailsMatch,
	emailVerified,
	isConfirmed,
	onConfirmChange,
}: Props ) {
	const accountEmailElement = <strong>{ accountEmail }</strong>;

	return (
		<div className="jetpack-connect__account-confirmation">
			<div id={ ACCOUNT_CONFIRMATION_WARNING_ID }>
				<Notice variant="warning">
					{ emailsMatch === false && (
						<>
							{ createInterpolateElement(
								__(
									'You’re signed in to WordPress.com as <accountEmail />, but your account on this site uses <siteUserEmail />.'
								),
								{
									accountEmail: accountEmailElement,
									siteUserEmail: <strong>{ siteUserEmail }</strong>,
								}
							) }{ ' ' }
						</>
					) }
					{ ! emailVerified && (
						<>
							{ createInterpolateElement(
								__(
									'The email address of this WordPress.com account, <accountEmail />, hasn’t been verified.'
								),
								{ accountEmail: accountEmailElement }
							) }{ ' ' }
						</>
					) }
					{ getApprovalWarning( siteName, isAdmin ) }
				</Notice>
			</div>
			<CheckboxControl
				__nextHasNoMarginBottom
				label={ __( 'This WordPress.com account is mine, and I want to connect it.' ) }
				aria-describedby={ ACCOUNT_CONFIRMATION_WARNING_ID }
				checked={ isConfirmed }
				onChange={ onConfirmChange }
			/>
		</div>
	);
}

function getApprovalWarning( siteName: string | undefined, isAdmin: boolean ) {
	if ( isAdmin ) {
		return siteName
			? sprintf(
					/* translators: %s: the site's name. */
					__(
						'Approving lets this WordPress.com account log in to %s and manage it as you, including installing plugins. Only approve if the account is yours.'
					),
					siteName
				)
			: __(
					'Approving lets this WordPress.com account log in to your site and manage it as you, including installing plugins. Only approve if the account is yours.'
				);
	}
	return siteName
		? sprintf(
				/* translators: %s: the site's name. */
				__(
					'Approving lets this WordPress.com account log in to %s as you. Only approve if the account is yours.'
				),
				siteName
			)
		: __(
				'Approving lets this WordPress.com account log in to your site as you. Only approve if the account is yours.'
			);
}
