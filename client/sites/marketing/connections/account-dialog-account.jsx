import { FormLabel, Gridicon } from '@automattic/components';
import clsx from 'clsx';
import FormRadio from 'calypso/components/forms/form-radio';
import Image from 'calypso/components/image';

import './account-dialog-account.scss';

const AccountDialogAccount = ( {
	account,
	conflicting = false,
	onChange = () => {},
	selected = false,
	defaultIcon,
} ) => {
	const classes = clsx( 'account-dialog-account', {
		'is-connected': account.isConnected,
		'is-conflict': conflicting,
	} );

	return (
		<li className={ classes }>
			<FormLabel className="account-dialog-account__label">
				{ conflicting && <Gridicon icon="notice" /> }
				{ ! account.isConnected && (
					<FormRadio
						onChange={ onChange }
						checked={ selected }
						className="account-dialog-account__input"
					/>
				) }
				{ account.picture ? (
					<Image
						src={ account.picture }
						alt={ account.name }
						className="account-dialog-account__picture"
					/>
				) : (
					<Gridicon icon={ defaultIcon } className="account-dialog-account__picture" />
				) }
				<span className="account-dialog-account__content">
					<div className="account-dialog-account__name">{ account.name }</div>
					{ account.description && (
						<div className="account-dialog-account__description">{ account.description }</div>
					) }
				</span>
			</FormLabel>
		</li>
	);
};

export default AccountDialogAccount;
