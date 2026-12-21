import clsx from 'clsx';

import './links.scss';

export default function LoggedOutFormLinks( { className, ...props } ) {
	return <div className={ clsx( 'logged-out-form__links', className ) } { ...props } />;
}
