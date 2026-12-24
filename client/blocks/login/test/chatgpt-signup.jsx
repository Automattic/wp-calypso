/**
 * @vitest-environment jsdom
 */
import { act, render, screen } from '@testing-library/react';
import i18n, { localize } from 'i18n-calypso';
import { Component } from 'react';
import { vi } from 'vitest';
import LoginContextProvider, { LoginContext, useLoginContext } from 'calypso/login/login-context';
import ChatGPTSignup from '../chatgpt-signup';

function Headings() {
	const { headingText, subHeadingText, subHeadingTextSecondary } = useLoginContext();
	return (
		<>
			<h1>{ headingText }</h1>
			<p data-testid="sub">{ subHeadingText }</p>
			<p data-testid="secondary">{ subHeadingTextSecondary }</p>
		</>
	);
}

// Like the login page, it writes its own heading when the language changes, after its children did.
const LoginPage = localize(
	class extends Component {
		static contextType = LoginContext;

		componentDidUpdate( { translate: previousTranslate } ) {
			const { translate } = this.props;
			if ( translate !== previousTranslate ) {
				this.context.setHeaders( {
					heading: translate( 'Log in to WordPress.com' ),
					subHeadingSecondary: 'Page terms',
				} );
			}
		}

		render() {
			return this.props.children;
		}
	}
);

function Page( { isSigningUp } ) {
	return (
		<LoginContextProvider
			initialHeading="Log in to WordPress.com"
			initialSubHeadingSecondary="Page terms"
		>
			<LoginPage>
				<Headings />
				{ isSigningUp && (
					<ChatGPTSignup terms="Card terms" isCreatingAccount={ false } onContinue={ () => {} } />
				) }
			</LoginPage>
		</LoginContextProvider>
	);
}

const SPANISH = {
	'': { localeSlug: 'es', 'plural-forms': 'nplurals=2; plural=n != 1;' },
	'Create your account': [ 'Crea tu cuenta' ],
	'We couldn’t find a WordPress.com account for your ChatGPT account. Continue to create one.': [
		'Continúa para crear una.',
	],
	'Log in to WordPress.com': [ 'Accede a WordPress.com' ],
};

describe( 'ChatGPTSignup', () => {
	afterEach( () => act( () => i18n.setLocale() ) );

	test( 'says an account will be created, shows the terms once, and gives the headings back', () => {
		const { rerender } = render( <Page isSigningUp /> );

		expect( screen.getByRole( 'heading' ) ).toHaveTextContent( 'Create your account' );
		expect( screen.getByTestId( 'sub' ) ).toHaveTextContent( /Continue to create one/ );
		expect( screen.getByTestId( 'secondary' ) ).toBeEmptyDOMElement();
		expect( screen.getByText( 'Card terms' ) ).toBeVisible();

		rerender( <Page isSigningUp={ false } /> );

		expect( screen.getByRole( 'heading' ) ).toHaveTextContent( 'Log in to WordPress.com' );
		expect( screen.getByTestId( 'secondary' ) ).toHaveTextContent( 'Page terms' );
	} );

	test( 'keeps its headings, in the new language, when translations arrive late', () => {
		const { rerender } = render( <Page isSigningUp /> );

		act( () => i18n.setLocale( SPANISH ) );

		expect( screen.getByRole( 'heading' ) ).toHaveTextContent( 'Crea tu cuenta' );
		expect( screen.getByTestId( 'sub' ) ).toHaveTextContent( 'Continúa para crear una.' );
		expect( screen.getByTestId( 'secondary' ) ).toBeEmptyDOMElement();

		// More translations in the same language make the page write its heading again too.
		act( () => i18n.addTranslations( { Continue: [ 'Continuar' ] } ) );

		expect( screen.getByRole( 'heading' ) ).toHaveTextContent( 'Crea tu cuenta' );
		expect( screen.getByTestId( 'secondary' ) ).toBeEmptyDOMElement();

		// What a failed signup does.
		rerender( <Page isSigningUp={ false } /> );

		expect( screen.getByRole( 'heading' ) ).toHaveTextContent( 'Accede a WordPress.com' );
		expect( screen.getByTestId( 'secondary' ) ).toHaveTextContent( 'Page terms' );
	} );

	test( 'sets the headings only when they differ, and always gives some back', () => {
		const setHeaders = vi.fn();
		const getSignup = ( isCreatingAccount, context ) => (
			<LoginContext.Provider value={ { setHeaders, ...context } }>
				<ChatGPTSignup
					terms="Card terms"
					isCreatingAccount={ isCreatingAccount }
					onContinue={ () => {} }
				/>
			</LoginContext.Provider>
		);
		const { rerender } = render( getSignup( false, { headingText: 'Log in to WordPress.com' } ) );
		expect( setHeaders ).toHaveBeenCalledTimes( 1 );

		const { heading, subHeading, subHeadingSecondary } = setHeaders.mock.calls[ 0 ][ 0 ];
		const context = {
			headingText: heading,
			subHeadingText: subHeading,
			subHeadingTextSecondary: subHeadingSecondary,
		};
		rerender( getSignup( false, context ) );
		rerender( getSignup( true, { ...context } ) );
		expect( setHeaders ).toHaveBeenCalledTimes( 1 );

		// Mounted with its own headings already there, it has no others to give back.
		const { unmount } = render( getSignup( false, context ) );
		expect( setHeaders ).toHaveBeenCalledTimes( 1 );
		unmount();
		expect( setHeaders ).toHaveBeenCalledTimes( 2 );
		expect( setHeaders ).toHaveBeenLastCalledWith( { heading, subHeading, subHeadingSecondary } );
	} );
} );
