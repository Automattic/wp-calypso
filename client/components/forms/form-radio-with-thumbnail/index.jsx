import { FormLabel } from '@automattic/components';
import clsx from 'clsx';
import FormRadio from 'calypso/components/forms/form-radio';

import './style.scss';

const FormRadioWithThumbnail = ( { label, thumbnail, disabled, ...otherProps } ) => {
	const { cssClass, cssColor, imageUrl } = thumbnail;

	return (
		<div className="form-radio-with-thumbnail">
			<FormLabel>
				<div
					className={ clsx( 'form-radio-with-thumbnail__thumbnail', cssClass ) }
					style={ { backgroundColor: cssColor, opacity: disabled ? 0.5 : 1 } }
				>
					{ imageUrl && <img src={ imageUrl } alt={ label } /> }
				</div>
				<FormRadio label={ label } disabled={ disabled } { ...otherProps } />
			</FormLabel>
		</div>
	);
};

export default FormRadioWithThumbnail;
