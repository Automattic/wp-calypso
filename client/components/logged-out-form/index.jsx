import { Card } from '@automattic/components';
import clsx from 'clsx';

import './style.scss';

export default function LoggedOutForm( { className, ...props } ) {
	return (
		<Card className={ clsx( 'logged-out-form', className ) }>
			<form { ...props } />
		</Card>
	);
}
