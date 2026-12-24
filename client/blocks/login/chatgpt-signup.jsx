import { Card } from '@automattic/components';
import { Button } from '@wordpress/components';
import isShallowEqual from '@wordpress/is-shallow-equal';
import { useTranslate } from 'i18n-calypso';
import { useLayoutEffect, useMemo, useRef } from 'react';
import { useLoginContext } from 'calypso/login/login-context';

/**
 * Shown when a ChatGPT identity is connected to no account: Continue creates one.
 */
export default function ChatGPTSignup( { terms, isCreatingAccount, onContinue } ) {
	const translate = useTranslate();
	const { setHeaders, headingText, subHeadingText, subHeadingTextSecondary } = useLoginContext();
	const currentHeaders = {
		heading: headingText,
		subHeading: subHeadingText,
		subHeadingSecondary: subHeadingTextSecondary,
	};
	const pageHeaders = useRef( currentHeaders );
	const ownHeaders = useRef( null );

	// The card carries the terms, so the heading drops its copy of them.
	const headers = useMemo(
		() => ( {
			heading: translate( 'Create your account' ),
			subHeading: translate(
				'We couldn’t find a WordPress.com account for your ChatGPT account. Continue to create one.'
			),
			subHeadingSecondary: null,
		} ),
		[ translate ]
	);

	// The login page writes its heading again when translations arrive, so this puts these back.
	useLayoutEffect( () => {
		if ( isShallowEqual( currentHeaders, headers ) ) {
			return;
		}

		if ( ! isShallowEqual( currentHeaders, ownHeaders.current ) ) {
			pageHeaders.current = currentHeaders;
		}
		ownHeaders.current = headers;
		setHeaders?.( headers );
	} );

	// A failed signup returns to the login form, which needs its own headings back.
	useLayoutEffect( () => () => setHeaders?.( pageHeaders.current ), [ setHeaders ] );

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
