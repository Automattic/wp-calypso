import clsx from 'clsx';
import { ReactNode } from 'react';

import './style.scss';

type Props = {
	title?: string;
	description?: string | ReactNode;
	children: ReactNode;
	autocomplete?: 'on' | 'off';
	className?: string;
};

export default function Form( { className, title, description, children, autocomplete }: Props ) {
	return (
		<form
			className={ clsx( 'a4a-form', className ) }
			autoComplete={ autocomplete }
			// Pressing Enter in a field, or clicking a button with no type, submits the form
			// natively and reloads the page, losing what was entered. Saving is done in JS.
			onSubmit={ ( event ) => event.preventDefault() }
		>
			{ autocomplete === 'off' && (
				<input autoComplete="off" name="hidden" style={ { display: 'none' } } />
			) }
			<div className="a4a-form__heading">
				{ title && <h1 className="a4a-form__heading-title">{ title }</h1> }
				{ description && <p className="a4a-form__heading-description">{ description }</p> }
			</div>
			{ children }
		</form>
	);
}
