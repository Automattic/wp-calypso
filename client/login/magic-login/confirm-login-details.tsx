import { useTranslate } from 'i18n-calypso';

interface Props {
	emailAddress: string;
	username?: string | null;
}

/**
 * Warns a signed-in user that continuing switches accounts.
 */
export function SwitchUserNote( { username }: { username: string } ) {
	const translate = useTranslate();

	return (
		<p>
			{ translate( 'NOTE: You are already logged in as user: %(user)s', {
				args: { user: username },
			} ) }
			<br />
			{ translate( 'Continuing will switch users.' ) }
		</p>
	);
}

/**
 * Says who an emailed link will log in as, and warns a signed-in user that it switches accounts.
 */
export default function ConfirmLoginDetails( { emailAddress, username }: Props ) {
	const translate = useTranslate();

	return (
		<>
			<p>{ translate( 'Logging in as %(emailAddress)s', { args: { emailAddress } } ) }</p>
			{ username && <SwitchUserNote username={ username } /> }
		</>
	);
}
