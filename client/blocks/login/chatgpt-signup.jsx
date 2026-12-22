import { Card } from '@automattic/components';
import { Button } from '@wordpress/components';
import { useTranslate } from 'i18n-calypso';
import { useLayoutEffect, useRef } from 'react';
import { useLoginContext } from 'calypso/login/login-context';

/**
 * Shown when a ChatGPT identity is connected to no account: Continue creates one.
 */
export default function ChatGPTSignup( { terms, isCreatingAccount, onContinue } ) {
	const translate = useTranslate();
	const { setHeaders, headingText, subHeadingText, subHeadingTextSecondary } = useLoginContext();
	const previousHeaders = useRef( {
		heading: headingText,
		subHeading: subHeadingText,
		subHeadingSecondary: subHeadingTextSecondary,
	} );

	// The card carries the terms, so the heading drops its copy of them. A failed signup returns to
	// the login form, which needs its own headings back.
	useLayoutEffect( () => {
		const previous = previousHeaders.current;

		setHeaders?.( {
			heading: translate( 'Create your account' ),
			subHeading: translate(
				'We couldn’t find a WordPress.com account for your ChatGPT account. Continue to create one.'
			),
			subHeadingSecondary: null,
		} );

		return () => setHeaders?.( previous );
	}, [ setHeaders, translate ] );

	return (
		<Card className="login__form login__chatgpt-signup">
			<p className="login__form-terms">{ terms }</p>
			<div className="login__form-action">
				<Button
					type="button"
					variant="primary"
					disabled={ isCreatingAccount }
					isBusy={ isCreatingAccount }
					onClick={ onContinue }
					__next40pxDefaultSize
				>
					{ translate( 'Continue' ) }
				</Button>
			</div>
		</Card>
	);
}
