import clsx from 'clsx';
import { Component } from 'react';
import FormTextInput from 'calypso/components/forms/form-text-input';
import constants from 'calypso/me/constants';

import './style.scss';

export default class FormVerificationCodeInput extends Component {
	static defaultProps = {
		isError: false,
		isValid: false,
	};

	focus = () => {
		this.input.focus();
	};

	saveRef = ( input ) => {
		this.input = input;
	};

	render() {
		const { className, isError, isValid, method, placeholder, ...otherProps } = this.props;

		const classes = clsx( 'form-verification-code-input', className, {
			'is-error': isError,
			'is-valid': isValid,
		} );

		let defaultPlaceholder = constants.sixDigit2faPlaceholder;

		if ( method === 'backup' ) {
			defaultPlaceholder = constants.eightDigitBackupCodePlaceholder;
		} else if ( method === 'sms' ) {
			defaultPlaceholder = constants.sevenDigit2faPlaceholder;
		} else if ( method === 'email' ) {
			defaultPlaceholder = constants.nineDigit2faPlaceholder;
		}

		return (
			<FormTextInput
				autoComplete="one-time-code"
				className={ classes }
				pattern="[0-9 ]*"
				placeholder={ placeholder || defaultPlaceholder }
				ref={ this.saveRef }
				type="tel"
				{ ...otherProps }
			/>
		);
	}
}
