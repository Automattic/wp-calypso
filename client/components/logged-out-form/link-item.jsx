import clsx from 'clsx';

import './link-item.scss';

export default function LoggedOutFormLinkItem( { className, ...props } ) {
	return <a className={ clsx( 'logged-out-form__link-item', className ) } { ...props } />;
}
