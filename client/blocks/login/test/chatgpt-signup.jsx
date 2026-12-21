/**
 * @vitest-environment jsdom
 */
import { render, screen } from '@testing-library/react';
import LoginContextProvider, { useLoginContext } from 'calypso/login/login-context';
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

function Page( { isSigningUp } ) {
	return (
		<LoginContextProvider
			initialHeading="Log in to WordPress.com"
			initialSubHeadingSecondary="Page terms"
		>
			<Headings />
			{ isSigningUp && (
				<ChatGPTSignup terms="Card terms" isCreatingAccount={ false } onContinue={ () => {} } />
			) }
		</LoginContextProvider>
	);
}

describe( 'ChatGPTSignup', () => {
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
} );
