import {
	render,
	getAllByLabelText as getAllByLabelTextInNode,
	getByText as getByTextInNode,
	queryByText as queryByTextInNode,
	screen,
	waitFor,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createContext, useState, useContext } from 'react';
import { vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import {
	CheckoutProvider,
	CheckoutStep,
	CheckoutStepBody,
	useIsStepComplete,
	useTransactionStatus,
	usePaymentProcessor,
	CheckoutFormSubmit,
	CheckoutStepGroup,
	useSetStepComplete,
	useCompleteAllSteps,
	useTogglePaymentMethod,
	makeErrorResponse,
	useMakeStepActive,
	useNextIncompleteStepId,
	CheckoutPaymentMethods,
	useRegisterPaymentMethodLoading,
} from '../src/public-api';
import { PaymentProcessorFunction, PaymentProcessorResponseType } from '../src/types';
import { DefaultCheckoutSteps } from './utils/default-checkout-steps';

const myContext = createContext( undefined );
const usePaymentData = () => useContext( myContext );

function TogglePaymentMethodBlock( { mockMethod } ) {
	const togglePaymentMethod = useTogglePaymentMethod();

	return (
		<div>
			<button onClick={ () => togglePaymentMethod( mockMethod.id, false ) }>
				Disable Payment Method
			</button>
			<button onClick={ () => togglePaymentMethod( mockMethod.id, true ) }>
				Enable Payment Method
			</button>
		</div>
	);
}

function LoadingPaymentMethodBlock( { mockMethod } ) {
	const [ isLoading, setIsLoading ] = useState( true );
	useRegisterPaymentMethodLoading( mockMethod.id, isLoading );

	return <button onClick={ () => setIsLoading( false ) }>Finish Loading</button>;
}

const createMockMethod = createMockMethodFactory();

describe( 'Checkout', () => {
	describe( 'using the default steps', function () {
		describe( 'when the list of available payment methods changes', function () {
			const mockMethod = createMockMethod();
			const mockMethod2 = createMockMethod( {
				submitButton: <MockSubmitButton content="Second method" />,
				activeContent: <div data-testid="second-method-form" />,
			} );
			const lateMethod = { ...createMockMethod(), isInitiallyDisabled: true };
			const { items } = createMockItems();

			const MyCheckout = () => (
				<CheckoutProvider
					paymentMethods={ [ mockMethod, mockMethod2, lateMethod ] }
					paymentProcessors={ getMockPaymentProcessors() }
					selectFirstAvailablePaymentMethod
				>
					<DefaultCheckoutSteps items={ items } />
					<TogglePaymentMethodBlock mockMethod={ lateMethod } />
				</CheckoutProvider>
			);

			it( 'resets to the initial selection when a method becomes available and the user has not chosen one', async () => {
				const { getAllByText, getByText, findByLabelText } = render( <MyCheckout /> );
				const user = userEvent.setup();
				await user.click( getAllByText( 'Continue' )[ 0 ] );
				expect( await findByLabelText( mockMethod.inactiveContent ) ).toBeChecked();
				await user.click( getByText( 'Enable Payment Method' ) );
				expect( await findByLabelText( mockMethod.inactiveContent ) ).toBeChecked();
				expect( getAllByText( lateMethod.inactiveContent )[ 0 ] ).toBeVisible();
			} );

			it( 'keeps the payment method the user chose when another method becomes available', async () => {
				const { getAllByText, getByText, findByLabelText, getByTestId } = render( <MyCheckout /> );
				const user = userEvent.setup();
				await user.click( getAllByText( 'Continue' )[ 0 ] );
				await user.click( await findByLabelText( mockMethod2.inactiveContent ) );
				expect( await findByLabelText( mockMethod2.inactiveContent ) ).toBeChecked();
				expect( getByTestId( 'second-method-form' ) ).toBeVisible();

				await user.click( getByText( 'Enable Payment Method' ) );

				expect( getAllByText( lateMethod.inactiveContent )[ 0 ] ).toBeVisible();
				expect( await findByLabelText( mockMethod2.inactiveContent ) ).toBeChecked();
				expect( getByTestId( 'second-method-form' ) ).toBeVisible();
			} );

			it( 'resets to the initial selection when the method the user chose becomes unavailable', async () => {
				const { getAllByText, getByText, findByLabelText } = render( <MyCheckout /> );
				const user = userEvent.setup();
				await user.click( getAllByText( 'Continue' )[ 0 ] );
				await user.click( getByText( 'Enable Payment Method' ) );
				await user.click( await findByLabelText( lateMethod.inactiveContent ) );
				expect( await findByLabelText( lateMethod.inactiveContent ) ).toBeChecked();

				await user.click( getByText( 'Disable Payment Method' ) );

				expect( await findByLabelText( mockMethod.inactiveContent ) ).toBeChecked();
			} );
		} );

		describe( 'while a payment method it waits for is loading', function () {
			const mockMethod = createMockMethod();
			const mockMethod2 = createMockMethod();
			const loadingMethod = createMockMethod();

			const MyCheckout = () => (
				<CheckoutProvider
					paymentMethods={ [ mockMethod, mockMethod2, loadingMethod ] }
					paymentProcessors={ getMockPaymentProcessors() }
					selectFirstAvailablePaymentMethod
				>
					<CheckoutPaymentMethods
						isComplete={ false }
						waitForPaymentMethodIds={ [ loadingMethod.id ] }
					/>
					<LoadingPaymentMethodBlock mockMethod={ loadingMethod } />
				</CheckoutProvider>
			);

			it( 'disables the payment method radios until it loads', async () => {
				render( <MyCheckout /> );
				const user = userEvent.setup();
				expect( await screen.findByLabelText( mockMethod.inactiveContent ) ).toBeDisabled();
				expect( screen.getByLabelText( mockMethod2.inactiveContent ) ).toBeDisabled();

				await user.click( screen.getByText( 'Finish Loading' ) );

				expect( screen.getByLabelText( mockMethod.inactiveContent ) ).toBeEnabled();
				expect( screen.getByLabelText( mockMethod2.inactiveContent ) ).toBeEnabled();
			} );

			it( 'makes the selected payment method form inert until it loads', async () => {
				const { container } = render( <MyCheckout /> );
				const user = userEvent.setup();
				await screen.findByLabelText( mockMethod.inactiveContent );
				const cardholderName = container.querySelector( 'input[name="cardholderName"]' );
				expect( cardholderName.closest( '[inert]' ) ).not.toBeNull();

				await user.click( screen.getByText( 'Finish Loading' ) );

				expect( cardholderName.closest( '[inert]' ) ).toBeNull();
			} );
		} );

		describe( 'using other defaults', function () {
			let MyCheckout;
			const mockMethod = createMockMethod();
			const mockMethod2 = createMockMethod( {
				submitButton: <MockSubmitButton content="Second method" />,
				activeContent: <div />,
			} );
			const { items, total } = createMockItems();

			beforeEach( () => {
				MyCheckout = () => (
					<CheckoutProvider
						paymentMethods={ [ mockMethod, mockMethod2 ] }
						paymentProcessors={ getMockPaymentProcessors() }
						selectFirstAvailablePaymentMethod
					>
						<DefaultCheckoutSteps items={ items } />
						<TogglePaymentMethodBlock mockMethod={ mockMethod } />
					</CheckoutProvider>
				);
			} );

			it( 'renders the line items and the total', () => {
				const { container } = render( <MyCheckout /> );

				// Product line items show the correct price
				getAllByLabelTextInNode( container, items[ 0 ].label ).map( ( element ) =>
					expect( element ).toHaveTextContent( items[ 0 ].amount )
				);
				getAllByLabelTextInNode( container, items[ 1 ].label ).map( ( element ) =>
					expect( element ).toHaveTextContent( items[ 1 ].amount )
				);

				// All elements labeled 'Total' show the expected price
				getAllByLabelTextInNode( container, total.label ).map( ( element ) =>
					expect( element ).toHaveTextContent( total.amount )
				);
			} );

			it( 'renders the payment method label', () => {
				const { getAllByText } = render( <MyCheckout /> );
				expect( getAllByText( mockMethod.inactiveContent )[ 0 ] ).toBeInTheDocument();
				expect( getAllByText( mockMethod2.inactiveContent )[ 0 ] ).toBeInTheDocument();
			} );

			it( 'renders the payment method label as selected', async () => {
				const { getAllByText, findByLabelText } = render( <MyCheckout /> );
				const user = userEvent.setup();
				await user.click( getAllByText( 'Continue' )[ 0 ] );
				const paymentMethod = await findByLabelText( mockMethod.inactiveContent );
				expect( paymentMethod ).toBeChecked();
			} );

			it( 'does not render the payment method label if the payment method is disabled', async () => {
				const { queryByText, getByText, getAllByText } = render( <MyCheckout /> );
				const user = userEvent.setup();
				await user.click( getAllByText( 'Continue' )[ 0 ] );
				await user.click( getByText( 'Disable Payment Method' ) );
				expect( queryByText( mockMethod.inactiveContent ) ).not.toBeVisible();
			} );

			it( 'does render the payment method label if the payment method is disabled then enabled', async () => {
				const { getAllByText, getByText } = render( <MyCheckout /> );
				const user = userEvent.setup();
				await user.click( getAllByText( 'Continue' )[ 0 ] );
				await user.click( getByText( 'Disable Payment Method' ) );
				await user.click( getByText( 'Enable Payment Method' ) );
				expect( getAllByText( mockMethod.inactiveContent )[ 0 ] ).toBeVisible();
			} );

			it( 'renders the second payment method as the selected single method if the first is disabled', async () => {
				const { getByText, getAllByText, queryByText, findByText } = render( <MyCheckout /> );
				const user = userEvent.setup();
				await user.click( getAllByText( 'Continue' )[ 0 ] );
				await user.click( getByText( 'Disable Payment Method' ) );
				// Only one payment method remains available, so it is rendered as a
				// plain selected container (not a radio button): its label is visible
				// while the disabled method is hidden.
				expect( await findByText( mockMethod2.inactiveContent ) ).toBeVisible();
				expect( queryByText( mockMethod.inactiveContent ) ).not.toBeVisible();
			} );

			it( 'renders the payment method activeContent', () => {
				const { getByTestId } = render( <MyCheckout /> );
				const activeComponent = getByTestId( 'mock-payment-form' );
				expect( activeComponent ).toHaveTextContent( 'Cardholder Name' );
			} );

			it( 'renders the review step', () => {
				const { getAllByText } = render( <MyCheckout /> );
				expect( getAllByText( items[ 0 ].label ) ).toHaveLength( 2 );
				expect( getAllByText( items[ 0 ].amount ) ).toHaveLength( 1 );
				expect( getAllByText( items[ 1 ].label ) ).toHaveLength( 2 );
				expect( getAllByText( items[ 1 ].amount ) ).toHaveLength( 1 );
			} );

			it( 'renders the payment method submitButton', () => {
				const { getByText } = render( <MyCheckout /> );
				expect( getByText( 'Pay Please' ) ).toBeTruthy();
			} );
		} );

		describe( 'before clicking a button', function () {
			let container;

			beforeEach( () => {
				const mockMethod = createMockMethod();
				const { items } = createMockItems();
				const MyCheckout = () => (
					<CheckoutProvider
						paymentMethods={ [ mockMethod ] }
						paymentProcessors={ getMockPaymentProcessors() }
						selectFirstAvailablePaymentMethod
					>
						<DefaultCheckoutSteps items={ items } />
					</CheckoutProvider>
				);
				const renderResult = render( <MyCheckout /> );
				container = renderResult.container;
			} );

			it( 'renders steps', () => {
				const activeSteps = container.querySelectorAll( '.checkout-step' );
				expect( activeSteps ).toHaveLength( 2 );
			} );

			it( 'makes the review step active', () => {
				const activeSteps = container.querySelectorAll( '.checkout-step.is-active' );
				expect( activeSteps ).toHaveLength( 1 );
				expect( activeSteps[ 0 ] ).toHaveTextContent( 'Review your order' );
			} );

			it( 'makes the payment method step invisible', () => {
				const firstStep = container.querySelector( '.checkout__payment-method-step' );
				const firstStepContent = firstStep.querySelector( '.checkout-steps__step-content' );
				expect( firstStepContent ).toHaveStyle( 'display: none' );
			} );

			it( 'makes the review step visible', () => {
				const reviewStep = container.querySelector( '.checkout__review-order-step' );
				expect( reviewStep ).toHaveTextContent( 'Review your order' );
				const reviewStepContent = reviewStep.querySelector( '.checkout-steps__step-content' );
				expect( reviewStepContent ).toHaveStyle( 'display: block' );
			} );
		} );

		describe( 'when clicking continue from the first step', function () {
			let container;

			beforeEach( async () => {
				const mockMethod = createMockMethod();
				const { items } = createMockItems();
				const MyCheckout = () => (
					<CheckoutProvider
						paymentMethods={ [ mockMethod ] }
						paymentProcessors={ getMockPaymentProcessors() }
						selectFirstAvailablePaymentMethod
					>
						<DefaultCheckoutSteps items={ items } />
					</CheckoutProvider>
				);
				const renderResult = render( <MyCheckout /> );
				container = renderResult.container;
				const firstStepContinue = renderResult.getAllByText( 'Continue' )[ 0 ];
				const user = userEvent.setup();
				await user.click( firstStepContinue );
			} );

			it( 'makes the first step invisible', async () => {
				const firstStep = container.querySelector( '.checkout__review-order-step' );
				const firstStepContent = firstStep.querySelector( '.checkout-steps__step-content' );
				await waitFor( () => {
					expect( firstStepContent ).toHaveStyle( 'display: none' );
				} );
			} );

			it( 'makes the next step visible', async () => {
				const reviewStep = container.querySelector( '.checkout__payment-method-step' );
				const reviewStepContent = reviewStep.querySelector( '.checkout-steps__step-content' );
				await waitFor( () => {
					expect( reviewStepContent ).toHaveStyle( 'display: block' );
				} );
			} );
		} );
	} );

	describe( 'with custom steps', function () {
		let MyCheckout;
		const mockMethod = createMockMethod();
		const steps = createMockStepObjects();

		beforeEach( () => {
			MyCheckout = ( props ) => {
				const [ paymentData, setPaymentData ] = useState( {} );
				const { stepObjectsWithStepNumber, stepObjectsWithoutStepNumber } =
					createStepsFromStepObjects( props.steps || steps );
				const createStepFromStepObject = createStepObjectConverter( paymentData );
				return (
					<myContext.Provider value={ [ paymentData, setPaymentData ] }>
						<CheckoutProvider
							paymentMethods={ [ mockMethod ] }
							paymentProcessors={ getMockPaymentProcessors() }
							selectFirstAvailablePaymentMethod
						>
							<CheckoutStepGroup>
								{ stepObjectsWithoutStepNumber.map( createStepFromStepObject ) }
								{ stepObjectsWithStepNumber.map( createStepFromStepObject ) }
								<CheckoutFormSubmit />
							</CheckoutStepGroup>
						</CheckoutProvider>
					</myContext.Provider>
				);
			};
		} );

		it( 'renders the step className', () => {
			const { container } = render( <MyCheckout /> );
			expect( container.querySelector( '.' + steps[ 0 ].className ) ).toBeTruthy();
			expect( container.querySelector( '.' + steps[ 1 ].className ) ).toBeTruthy();
			expect( container.querySelector( '.' + steps[ 2 ].className ) ).toBeTruthy();
			expect( container.querySelector( '.' + steps[ 3 ].className ) ).toBeTruthy();
		} );

		it( 'renders the step titleContent', () => {
			const { getByText } = render( <MyCheckout /> );
			expect( getByText( 'Custom Step - Summary Title' ) ).toBeInTheDocument();
			expect( getByText( 'Custom Step - Contact Title' ) ).toBeInTheDocument();
			expect( getByText( 'Custom Step - Review Title' ) ).toBeInTheDocument();
			expect( getByText( 'Custom Step - Incomplete Title' ) ).toBeInTheDocument();
		} );

		it( 'renders the step activeStepContent always', () => {
			const { getByText } = render( <MyCheckout /> );
			expect( getByText( 'Custom Step - Summary Active' ) ).toBeInTheDocument();
			expect( getByText( 'Custom Step - Contact Active' ) ).toBeInTheDocument();
			expect( getByText( 'Custom Step - Review Active' ) ).toBeInTheDocument();
			expect( getByText( 'Custom Step - Incomplete Active' ) ).toBeInTheDocument();
		} );

		it( 'renders the activeStepContent as visible when active', () => {
			const { container } = render( <MyCheckout /> );
			const step = container.querySelector( '.' + steps[ 1 ].className );
			const content = step.querySelector( '.checkout-steps__step-content' );
			expect( content ).toHaveStyle( 'display: block' );
		} );

		it( 'renders the activeStepContent as invisible when inactive', () => {
			const { container } = render( <MyCheckout /> );
			let step = container.querySelector( '.' + steps[ 0 ].className );
			let content = step.querySelector( '.checkout-steps__step-content' );
			expect( content ).toHaveStyle( 'display: none' );
			step = container.querySelector( '.' + steps[ 2 ].className );
			content = step.querySelector( '.checkout-steps__step-content' );
			expect( content ).toHaveStyle( 'display: none' );
		} );

		it( 'renders the step completeStepContent immediately for complete ContactStepBody', () => {
			const { getByText, queryByText } = render( <MyCheckout /> );
			expect( getByText( 'Custom Step - Summary Complete' ) ).toBeInTheDocument();
			expect( queryByText( 'Custom Step - Contact Complete' ) ).not.toBeInTheDocument();
			expect( queryByText( 'Custom Step - Review Complete' ) ).not.toBeInTheDocument();
			expect( queryByText( 'Custom Step - Incomplete Complete' ) ).not.toBeInTheDocument();
		} );

		it( 'renders the completeStepContent as visible when inactive and complete', () => {
			const { container } = render( <MyCheckout /> );
			let step = container.querySelector( '.' + steps[ 0 ].className );
			let content = step.querySelector( '.checkout-steps__step-complete-content' );
			expect( content ).toHaveStyle( 'display: block' );
			step = container.querySelector( '.' + steps[ 2 ].className );
			content = step.querySelector( '.checkout-steps__step-complete-content' );
			expect( content ).toBeNull();
			step = container.querySelector( '.' + steps[ 3 ].className );
			content = step.querySelector( '.checkout-steps__step-complete-content' );
			expect( content ).toBeNull();
		} );

		it( 'does not render the completeStepContent when active', () => {
			const { container } = render( <MyCheckout /> );
			const step = container.querySelector( '.' + steps[ 1 ].className );
			const content = step.querySelector( '.checkout-steps__step-complete-content' );
			expect( content ).toBeNull();
		} );

		it( 'renders the continue button for the active step', () => {
			const { container } = render( <MyCheckout /> );
			const step = container.querySelector( '.' + steps[ 1 ].className );
			expect( getByTextInNode( step, 'Continue' ) ).toBeInTheDocument();
		} );

		it( 'does not render the continue button for a step without a number', () => {
			const { container } = render( <MyCheckout /> );
			const step = container.querySelector( '.' + steps[ 0 ].className );
			expect( queryByTextInNode( step, 'Continue' ) ).not.toBeInTheDocument();
		} );

		it( 'does not render the continue button for an inactive step', () => {
			const { container } = render( <MyCheckout /> );
			const step = container.querySelector( '.' + steps[ 2 ].className );
			expect( queryByTextInNode( step, 'Continue' ) ).not.toBeInTheDocument();
		} );

		it( 'renders the continue button enabled if the step is active and incomplete', () => {
			const { container } = render(
				<MyCheckout steps={ [ steps[ 0 ], steps[ 4 ], steps[ 1 ] ] } />
			);
			const step = container.querySelector( '.' + steps[ 4 ].className );
			expect( getByTextInNode( step, 'Continue' ) ).not.toBeDisabled();
		} );

		it( 'does not change steps if the continue button is clicked when the step is active and incomplete', async () => {
			const incompleteStep = {
				...steps[ 0 ],
				hasStepNumber: true,
				isCompleteCallback: () => false,
			};
			const { container, getAllByText } = render(
				<MyCheckout steps={ [ incompleteStep, steps[ 4 ], steps[ 1 ] ] } />
			);
			const firstStepContinue = getAllByText( 'Continue' )[ 0 ];
			const firstStep = container.querySelector( '.' + steps[ 0 ].className );
			const firstStepContent = firstStep.querySelector( '.checkout-steps__step-content' );
			expect( firstStepContent ).toHaveStyle( 'display: block' );
			const user = userEvent.setup();
			await user.click( firstStepContinue );
			expect( firstStepContent ).toHaveStyle( 'display: block' );
		} );

		it( 'does change steps if the continue button is clicked when the step is active and complete', async () => {
			const completeStep = { ...steps[ 0 ], hasStepNumber: true, isCompleteCallback: () => true };
			const { container, getAllByText } = render(
				<MyCheckout steps={ [ completeStep, steps[ 4 ], steps[ 1 ] ] } />
			);
			const firstStepContinue = getAllByText( 'Continue' )[ 0 ];
			const firstStep = container.querySelector( '.custom-summary-step-class' );
			const firstStepContent = firstStep.querySelector( '.checkout-steps__step-content' );
			expect( firstStepContent ).toHaveStyle( 'display: block' );
			const user = userEvent.setup();
			await user.click( firstStepContinue );
			await waitFor( () => {
				expect( firstStepContent ).toHaveStyle( 'display: none' );
			} );
		} );

		it( 'disables the continue button while isCompleteCallback resolves a Promise', async () => {
			const stepWithAsyncIsComplete = {
				...steps[ 1 ],
				isCompleteCallback: () => new Promise( () => {} ),
			};
			const { getAllByText } = render(
				<MyCheckout steps={ [ stepWithAsyncIsComplete, steps[ 4 ], steps[ 2 ] ] } />
			);
			const firstStepContinue = getAllByText( 'Continue' )[ 0 ];
			expect( firstStepContinue ).not.toBeDisabled();
			const user = userEvent.setup();
			await user.click( firstStepContinue );
			expect( firstStepContinue ).toBeDisabled();
		} );

		it( 'does change steps if the continue button is clicked and the step becomes complete after a Promise resolves', async () => {
			const stepWithAsyncIsComplete = {
				...steps[ 1 ],
				isCompleteCallback: () => Promise.resolve( true ),
			};
			const { container, getAllByText } = render(
				<MyCheckout steps={ [ stepWithAsyncIsComplete, steps[ 4 ], steps[ 2 ] ] } />
			);
			const firstStepContinue = getAllByText( 'Continue' )[ 0 ];
			const firstStep = container.querySelector( '.' + steps[ 1 ].className );
			const firstStepContent = firstStep.querySelector( '.checkout-steps__step-content' );
			expect( firstStepContent ).toHaveStyle( 'display: block' );
			const user = userEvent.setup();
			await user.click( firstStepContinue );
			await waitFor( () => {
				expect( firstStepContent ).toHaveStyle( 'display: none' );
			} );
		} );

		it( 'changes steps if useMakeStepActive is used', async () => {
			function ManualStepChangeButton( { stepId } ) {
				const setActiveStep = useMakeStepActive();
				return <button onClick={ () => setActiveStep( stepId ) }>Change step</button>;
			}
			const stepOne = {
				...steps[ 1 ],
				id: 'step-will-pass',
				className: 'step-will-pass',
			};
			const stepTwo = {
				...steps[ 1 ],
				activeStepContent: (
					<div>
						<span>Custom Step - Summary Active</span>
						<ManualStepChangeButton stepId={ steps[ 1 ].id } />
					</div>
				),
			};
			const { container, getAllByText } = render( <MyCheckout steps={ [ stepOne, stepTwo ] } /> );
			const manualContinue = getAllByText( 'Change step' )[ 0 ];
			const firstStep = container.querySelector( '.' + stepOne.className );
			const secondStep = container.querySelector( '.' + stepTwo.className );
			const firstStepContent = firstStep.querySelector( '.checkout-steps__step-content' );
			const secondStepContent = secondStep.querySelector( '.checkout-steps__step-content' );
			expect( firstStepContent ).toHaveStyle( 'display: block' );
			expect( secondStepContent ).toHaveStyle( 'display: none' );
			const user = userEvent.setup();
			await user.click( manualContinue );
			await waitFor( () => {
				expect( firstStepContent ).toHaveStyle( 'display: none' );
			} );
			expect( secondStepContent ).toHaveStyle( 'display: block' );
		} );

		it( 'changes steps to the first incomplete step if useMakeStepActive is used', async () => {
			function ManualStepChangeButton( { stepId } ) {
				const setActiveStep = useMakeStepActive();
				return <button onClick={ () => setActiveStep( stepId ) }>Change step</button>;
			}
			const stepOne = {
				...steps[ 1 ],
				id: 'step-will-fail',
				className: 'step-will-fail',
				isCompleteCallback: () => Promise.resolve( false ),
			};
			const stepTwo = {
				...steps[ 1 ],
				activeStepContent: (
					<div>
						<span>Custom Step - Summary Active</span>
						<ManualStepChangeButton stepId={ steps[ 1 ].id } />
					</div>
				),
			};
			const { container, getAllByText } = render( <MyCheckout steps={ [ stepOne, stepTwo ] } /> );
			const manualContinue = getAllByText( 'Change step' )[ 0 ];
			const firstStep = container.querySelector( '.' + stepOne.className );
			const secondStep = container.querySelector( '.' + stepTwo.className );
			const firstStepContent = firstStep.querySelector( '.checkout-steps__step-content' );
			const secondStepContent = secondStep.querySelector( '.checkout-steps__step-content' );
			expect( firstStepContent ).toHaveStyle( 'display: block' );
			expect( secondStepContent ).toHaveStyle( 'display: none' );
			const user = userEvent.setup();
			await user.click( manualContinue );
			expect( firstStepContent ).toHaveStyle( 'display: block' );
			expect( secondStepContent ).toHaveStyle( 'display: none' );
		} );

		it( 'does change steps if useSetStepComplete is used and the step becomes complete after a Promise resolves', async () => {
			function ManualStepCompleteButton( { stepId } ) {
				const setStepComplete = useSetStepComplete();
				return <button onClick={ () => setStepComplete( stepId ) }>Complete manually</button>;
			}
			const stepWillPass = {
				...steps[ 1 ],
				id: 'step-will-pass',
				className: 'step-will-pass',
				isCompleteCallback: () => Promise.resolve( true ),
			};
			const stepWithAsyncIsComplete = {
				...steps[ 1 ],
				isCompleteCallback: () => Promise.resolve( true ),
				activeStepContent: (
					<div>
						<span>Custom Step - Summary Active</span>
						<ManualStepCompleteButton stepId={ steps[ 1 ].id } />
					</div>
				),
			};
			const { container, getAllByText } = render(
				<MyCheckout steps={ [ stepWillPass, stepWithAsyncIsComplete, steps[ 4 ], steps[ 2 ] ] } />
			);
			const manualContinue = getAllByText( 'Complete manually' )[ 0 ];
			const firstStep = container.querySelector( '.' + stepWillPass.className );
			const secondStep = container.querySelector( '.' + stepWithAsyncIsComplete.className );
			const thirdStep = container.querySelector( '.' + steps[ 4 ].className );
			const firstStepContent = firstStep.querySelector( '.checkout-steps__step-content' );
			const secondStepContent = secondStep.querySelector( '.checkout-steps__step-content' );
			const thirdStepContent = thirdStep.querySelector( '.checkout-steps__step-content' );
			expect( firstStepContent ).toHaveStyle( 'display: block' );
			expect( secondStepContent ).toHaveStyle( 'display: none' );
			const user = userEvent.setup();
			await user.click( manualContinue );
			await waitFor( () => {
				expect( firstStepContent ).toHaveStyle( 'display: none' );
			} );
			expect( secondStepContent ).toHaveStyle( 'display: none' );
			expect( thirdStepContent ).toHaveStyle( 'display: block' );
		} );

		it( 'does not change steps if useSetStepComplete is used and the previous step remains incomplete', async () => {
			function ManualStepCompleteButton( { stepId } ) {
				const setStepComplete = useSetStepComplete();
				return <button onClick={ () => setStepComplete( stepId ) }>Complete manually</button>;
			}
			const stepWillFail = {
				...steps[ 1 ],
				id: 'step-will-fail',
				className: 'step-will-fail',
				isCompleteCallback: () => Promise.resolve( false ),
			};
			const stepWithAsyncIsComplete = {
				...steps[ 1 ],
				isCompleteCallback: () => Promise.resolve( true ),
				activeStepContent: (
					<div>
						<span>Custom Step - Summary Active</span>
						<ManualStepCompleteButton stepId={ steps[ 1 ].id } />
					</div>
				),
			};
			const { container, getAllByText } = render(
				<MyCheckout steps={ [ stepWillFail, stepWithAsyncIsComplete, steps[ 4 ], steps[ 2 ] ] } />
			);
			const manualContinue = getAllByText( 'Complete manually' )[ 0 ];
			const firstStep = container.querySelector( '.' + stepWillFail.className );
			const secondStep = container.querySelector( '.' + stepWithAsyncIsComplete.className );
			const firstStepContent = firstStep.querySelector( '.checkout-steps__step-content' );
			const secondStepContent = secondStep.querySelector( '.checkout-steps__step-content' );
			expect( firstStepContent ).toHaveStyle( 'display: block' );
			expect( secondStepContent ).toHaveStyle( 'display: none' );
			const user = userEvent.setup();
			await user.click( manualContinue );
			expect( firstStepContent ).toHaveStyle( 'display: block' );
			expect( secondStepContent ).toHaveStyle( 'display: none' );
		} );

		it( 'does not change steps if the continue button is clicked and the step remains incomplete after a Promise resolves', async () => {
			const stepWithAsyncIsComplete = {
				...steps[ 1 ],
				isCompleteCallback: () => Promise.resolve( false ),
			};
			const { container, getAllByText } = render(
				<MyCheckout steps={ [ stepWithAsyncIsComplete, steps[ 4 ], steps[ 2 ] ] } />
			);
			const firstStepContinue = getAllByText( 'Continue' )[ 0 ];
			const firstStep = container.querySelector( '.' + steps[ 1 ].className );
			const firstStepContent = firstStep.querySelector( '.checkout-steps__step-content' );
			expect( firstStepContent ).toHaveStyle( 'display: block' );
			const user = userEvent.setup();
			await user.click( firstStepContinue );
			expect( firstStepContent ).toHaveStyle( 'display: block' );
		} );

		it( 'does not change steps if useSetStepComplete is used and the step remains incomplete after a Promise resolves', async () => {
			function ManualStepCompleteButton( { stepId } ) {
				const setStepComplete = useSetStepComplete();
				return <button onClick={ () => setStepComplete( stepId ) }>Complete manually</button>;
			}
			const stepWithAsyncIsComplete = {
				...steps[ 1 ],
				isCompleteCallback: () => Promise.resolve( false ),
				activeStepContent: (
					<div>
						<span>Custom Step - Summary Active</span>
						<ManualStepCompleteButton stepId={ steps[ 1 ].id } />
					</div>
				),
			};
			const { container, getAllByText } = render(
				<MyCheckout steps={ [ stepWithAsyncIsComplete, steps[ 4 ], steps[ 2 ] ] } />
			);
			const manualContinue = getAllByText( 'Complete manually' )[ 0 ];
			const firstStep = container.querySelector( '.' + steps[ 1 ].className );
			const firstStepContent = firstStep.querySelector( '.checkout-steps__step-content' );
			expect( firstStepContent ).toHaveStyle( 'display: block' );
			const user = userEvent.setup();
			await user.click( manualContinue );
			expect( firstStepContent ).toHaveStyle( 'display: block' );
		} );

		it( 'completes all steps when useCompleteAllSteps is used and all steps can be completed', async () => {
			function CompleteAllButton() {
				const completeAllSteps = useCompleteAllSteps();
				return <button onClick={ () => completeAllSteps() }>Complete all steps</button>;
			}
			const stepOne = {
				...steps[ 1 ],
				id: 'step-one',
				className: 'step-one',
				isCompleteCallback: () => Promise.resolve( true ),
			};
			const stepTwo = {
				...steps[ 1 ],
				id: 'step-two',
				className: 'step-two',
				isCompleteCallback: () => Promise.resolve( true ),
				activeStepContent: (
					<div>
						<span>Custom Step - Two Active</span>
						<CompleteAllButton />
					</div>
				),
			};
			const stepThree = {
				...steps[ 1 ],
				id: 'step-three',
				className: 'step-three',
				isCompleteCallback: () => Promise.resolve( true ),
			};
			const { getByText } = render( <MyCheckout steps={ [ stepOne, stepTwo, stepThree ] } /> );
			const completeAllButton = getByText( 'Complete all steps' );
			const user = userEvent.setup();
			await user.click( completeAllButton );
			await waitFor( () => {
				const submitButton = getByText( 'Pay Please' );
				expect( submitButton ).not.toBeDisabled();
			} );
		} );

		it( 'does not complete all steps when useCompleteAllSteps is used and one step cannot be completed', async () => {
			function CompleteAllButton() {
				const completeAllSteps = useCompleteAllSteps();
				return <button onClick={ () => completeAllSteps() }>Complete all steps</button>;
			}
			const stepOne = {
				...steps[ 1 ],
				id: 'step-one',
				className: 'step-one',
				isCompleteCallback: () => Promise.resolve( true ),
			};
			const stepTwo = {
				...steps[ 1 ],
				id: 'step-two',
				className: 'step-two',
				isCompleteCallback: () => Promise.resolve( false ),
			};
			const stepThree = {
				...steps[ 1 ],
				id: 'step-three',
				className: 'step-three',
				isCompleteCallback: () => Promise.resolve( true ),
				activeStepContent: (
					<div>
						<span>Custom Step - Three Active</span>
						<CompleteAllButton />
					</div>
				),
			};
			const { getByText } = render( <MyCheckout steps={ [ stepOne, stepTwo, stepThree ] } /> );
			const completeAllButton = getByText( 'Complete all steps' );
			const user = userEvent.setup();
			await user.click( completeAllButton );
			const submitButton = getByText( 'Pay Please' );
			expect( submitButton ).toBeDisabled();
		} );

		it( 'renders the continue button enabled if the step is active and complete', async () => {
			const { container, getByLabelText } = render(
				<MyCheckout steps={ [ steps[ 0 ], steps[ 4 ], steps[ 1 ] ] } />
			);

			const user = userEvent.setup();
			await user.type( getByLabelText( 'User Name' ), 'Lyra' );
			const step = container.querySelector( '.' + steps[ 4 ].className );
			expect( getByTextInNode( step, 'Continue' ) ).not.toBeDisabled();
		} );

		it( 'does not render the edit button for steps without a number', () => {
			const { container } = render( <MyCheckout /> );
			const step = container.querySelector( '.' + steps[ 0 ].className );
			expect( queryByTextInNode( step, 'Edit' ) ).not.toBeInTheDocument();
		} );

		it( 'does not render the edit button for the active step', () => {
			const { container } = render( <MyCheckout /> );
			const step = container.querySelector( '.' + steps[ 1 ].className );
			expect( queryByTextInNode( step, 'Edit' ) ).not.toBeInTheDocument();
		} );

		it( 'does not render the edit button for editable steps with a higher index than the active step', () => {
			const { container } = render( <MyCheckout /> );
			const step = container.querySelector( '.' + steps[ 2 ].className );
			expect( queryByTextInNode( step, 'Edit' ) ).not.toBeInTheDocument();
		} );

		it( 'renders the edit button for editable steps with a lower index than the active step', async () => {
			const { container, getAllByText } = render( <MyCheckout /> );
			const firstStepContinue = getAllByText( 'Continue' )[ 0 ];
			const user = userEvent.setup();
			await user.click( firstStepContinue );
			const step = container.querySelector( '.' + steps[ 1 ].className );
			await waitFor( () => {
				expect( getByTextInNode( step, 'Edit' ) ).toBeInTheDocument();
			} );
		} );

		it( 'does not render the edit button if the form status is submitting', async () => {
			const { queryByText, getAllByText } = render(
				<MyCheckout steps={ [ steps[ 0 ], steps[ 1 ], steps[ 2 ] ] } />
			);
			const firstStepContinue = getAllByText( 'Continue' )[ 0 ];
			const user = userEvent.setup();
			await user.click( firstStepContinue );
			await waitFor( () => {
				expect( queryByText( 'Edit' ) ).toBeInTheDocument();
			} );
			const submitButton = getAllByText( 'Pay Please' )[ 0 ];
			await user.click( submitButton );
			expect( queryByText( 'Edit' ) ).not.toBeInTheDocument();
		} );

		it( 'renders the payment method submitButton', () => {
			const { getByText } = render( <MyCheckout /> );
			expect( getByText( 'Pay Please' ) ).toBeTruthy();
		} );

		it( 'renders the payment method submitButton disabled if all steps are complete but the last step is not active', () => {
			const { getByText } = render(
				<MyCheckout steps={ [ steps[ 0 ], steps[ 1 ], steps[ 2 ] ] } />
			);
			expect( getByText( 'Pay Please' ) ).toBeDisabled();
		} );

		it( 'renders the payment method submitButton enabled if any steps are incomplete and the last step is active', () => {
			const { getByText } = render( <MyCheckout steps={ [ steps[ 0 ], steps[ 3 ] ] } /> );
			expect( getByText( 'Pay Please' ) ).not.toBeDisabled();
		} );

		it( 'renders the payment method submitButton active if all steps are complete and the last step is active', () => {
			const { getByText } = render( <MyCheckout steps={ [ steps[ 0 ], steps[ 1 ] ] } /> );
			expect( getByText( 'Pay Please' ) ).not.toBeDisabled();
		} );

		it( 'provides useIsStepComplete that changes based on isCompleteCallback', async () => {
			const { getAllByText, getByText, getByLabelText } = render(
				<MyCheckout steps={ [ steps[ 4 ], steps[ 1 ] ] } />
			);
			expect( getByText( 'Possibly Complete isComplete false' ) ).toBeInTheDocument();
			const firstStepContinue = getAllByText( 'Continue' )[ 0 ];
			const user = userEvent.setup();
			await user.click( firstStepContinue );
			await user.type( getByLabelText( 'User Name' ), 'Lyra' );
			// isComplete does not update until we press continue
			await user.click( firstStepContinue );
			await waitFor( () => {
				expect( getByText( 'Possibly Complete isComplete true' ) ).toBeInTheDocument();
			} );
		} );

		it( 'validates an active completed non-final step when continuing', async () => {
			// This test verifies that when a step is marked complete but is still active
			// (e.g., user went back to edit it), attempting to proceed past it will
			// revalidate the step instead of skipping validation.
			const firstStepCallback = vi.fn();
			firstStepCallback.mockResolvedValue( true );

			const { getAllByText, getByText } = render(
				<MyCheckout
					steps={ [
						{
							id: 'editable-step',
							className: 'editable-step',
							hasStepNumber: true,
							titleContent: <span>First Step</span>,
							activeStepContent: <span>First step content</span>,
							completeStepContent: <span>First step complete</span>,
							isCompleteCallback: firstStepCallback,
							getEditButtonAriaLabel: () => 'Edit first step',
							getNextStepButtonAriaLabel: () => 'Continue',
						},
						steps[ 1 ], // Contact step
					] }
				/>
			);

			const user = userEvent.setup();

			// Complete the first step (moves to second step)
			const firstContinue = getAllByText( 'Continue' )[ 0 ];
			await user.click( firstContinue );

			await waitFor( () => {
				expect( firstStepCallback ).toHaveBeenCalledTimes( 1 );
			} );

			// Go back to the first step
			const editButton = getByText( 'Edit' );
			await user.click( editButton );

			// The first step is now active but marked complete. Click Continue again.
			// This should revalidate the step (call the callback again).
			const continueAgain = getAllByText( 'Continue' )[ 0 ];
			await user.click( continueAgain );

			// Verify the callback was called again for revalidation
			await waitFor( () => {
				expect( firstStepCallback ).toHaveBeenCalledTimes( 2 );
			} );
		} );
	} );

	describe( 'with continueToNextIncompleteStep', function () {
		const mockMethod = createMockMethod();
		const steps = createMockStepObjects();

		// steps[0] = summary (no step number)
		// steps[1] = 'custom-contact-step'    (numbered, isCompleteCallback () => true)
		// steps[3] = 'custom-incomplete-step' (numbered, isCompleteCallback () => false)

		function ContinueCheckout( props ) {
			const [ paymentData, setPaymentData ] = useState( {} );
			const { stepObjectsWithStepNumber, stepObjectsWithoutStepNumber } =
				createStepsFromStepObjects( props.steps || steps );
			const createStepFromStepObject = createStepObjectConverter( paymentData );
			return (
				<myContext.Provider value={ [ paymentData, setPaymentData ] }>
					<CheckoutProvider
						paymentMethods={ [ mockMethod ] }
						paymentProcessors={ getMockPaymentProcessors() }
						selectFirstAvailablePaymentMethod
					>
						<CheckoutStepGroup>
							{ stepObjectsWithoutStepNumber.map( createStepFromStepObject ) }
							{ stepObjectsWithStepNumber.map( createStepFromStepObject ) }
							{ props.withProp ? (
								<CheckoutFormSubmit
									continueToNextIncompleteStep
									disableSubmitButton={ props.disableSubmitButton }
									disableContinueButton={ props.disableContinueButton }
								/>
							) : (
								<CheckoutFormSubmit />
							) }
						</CheckoutStepGroup>
					</CheckoutProvider>
				</myContext.Provider>
			);
		}

		const getSubmitArea = ( container ) =>
			container.querySelector( '.checkout-steps__submit-button-wrapper' );

		// jsdom has no layout, so every element reports a 0x0 rect, which counts as
		// visible (there is nothing to scroll to). Tests that care about position say
		// where the elements they are about live. `top` is viewport-relative, so a
		// value >= window.innerHeight puts the element off-screen.
		const byStepFields = ( stepId ) => ( el ) =>
			el.classList.contains( 'checkout-steps__step-content' ) && !! el.closest( `#${ stepId }` );
		const positionElements = ( positions ) => {
			const original = window.HTMLElement.prototype.getBoundingClientRect;
			vi.spyOn( window.HTMLElement.prototype, 'getBoundingClientRect' ).mockImplementation(
				function () {
					const position = positions.find( ( [ matches ] ) => matches( this ) );
					if ( ! position ) {
						return original.call( this );
					}
					const top = position[ 1 ];
					return { top, bottom: top + 400, left: 0, right: 400, width: 400, height: 400 };
				}
			);
		};

		afterEach( () => {
			vi.restoreAllMocks();
		} );

		it( 'renders an enabled Continue button instead of a disabled submit button when a later step exists', () => {
			const { container } = render(
				<ContinueCheckout withProp steps={ [ steps[ 0 ], steps[ 1 ], steps[ 3 ] ] } />
			);
			const submitArea = getSubmitArea( container );
			expect( getByTextInNode( submitArea, 'Continue' ) ).toBeInTheDocument();
			expect( getByTextInNode( submitArea, 'Continue' ) ).not.toBeDisabled();
			// Has a distinct accessible name so screen readers don't announce a bare
			// "Continue" twice (the active step renders its own inline Continue button).
			expect( getByTextInNode( submitArea, 'Continue' ) ).toHaveAttribute(
				'aria-label',
				'Continue to the next step'
			);
			expect( queryByTextInNode( submitArea, 'Pay Please' ) ).not.toBeInTheDocument();
		} );

		it( 'still renders Continue when disableSubmitButton is set', () => {
			const { container } = render(
				<ContinueCheckout
					withProp
					disableSubmitButton
					steps={ [ steps[ 0 ], steps[ 1 ], steps[ 3 ] ] }
				/>
			);
			const submitArea = getSubmitArea( container );
			expect( getByTextInNode( submitArea, 'Continue' ) ).toBeInTheDocument();
			expect( getByTextInNode( submitArea, 'Continue' ) ).not.toBeDisabled();
			expect( queryByTextInNode( submitArea, 'Pay Please' ) ).not.toBeInTheDocument();
		} );

		it( 'disables Continue when disableContinueButton is set', async () => {
			const isCompleteCallback = vi.fn( () => true );
			const activeStep = { ...steps[ 3 ], isCompleteCallback };
			const { container } = render(
				<ContinueCheckout
					withProp
					disableContinueButton
					steps={ [ steps[ 0 ], activeStep, steps[ 1 ] ] }
				/>
			);
			const submitArea = getSubmitArea( container );
			const continueButton = getByTextInNode( submitArea, 'Continue' );
			expect( continueButton ).toBeDisabled();
			const user = userEvent.setup();
			await user.click( continueButton );
			expect( isCompleteCallback ).not.toHaveBeenCalled();
		} );

		it( 'disables Continue while the step it validates is still resolving', async () => {
			const isCompleteCallback = vi.fn( () => new Promise< boolean >( () => {} ) );
			const pendingActiveStep = { ...steps[ 3 ], isCompleteCallback };
			const { container } = render(
				<ContinueCheckout withProp steps={ [ steps[ 0 ], pendingActiveStep, steps[ 1 ] ] } />
			);
			const submitArea = getSubmitArea( container );
			const continueButton = getByTextInNode( submitArea, 'Continue' );
			const user = userEvent.setup();
			await user.click( continueButton );
			// The first press only scrolls to the step; the second starts validating it.
			await user.click( continueButton );

			await waitFor( () => {
				expect( continueButton ).toBeDisabled();
			} );
			expect( continueButton ).toHaveTextContent( 'Please wait…' );
			expect( continueButton ).toHaveClass( 'is-busy' );
			await user.click( continueButton );
			expect( isCompleteCallback ).toHaveBeenCalledTimes( 1 );
		} );

		it( 'advances and smooth-scrolls to the next incomplete step on the second press', async () => {
			const scrollIntoView = vi.fn();
			window.HTMLElement.prototype.scrollIntoView = scrollIntoView;
			const { container } = render(
				<ContinueCheckout withProp steps={ [ steps[ 0 ], steps[ 1 ], steps[ 3 ] ] } />
			);
			const submitArea = getSubmitArea( container );
			const user = userEvent.setup();
			await user.click( getByTextInNode( submitArea, 'Continue' ) );
			await user.click( getByTextInNode( submitArea, 'Continue' ) );

			// The active step (step 1) validates successfully, so it completes and we
			// advance to step 2, the next incomplete step, which becomes the scroll target.
			await waitFor( () => {
				expect( ( scrollIntoView.mock.instances[ 1 ] as HTMLElement ).id ).toBe(
					'custom-incomplete-step'
				);
			} );
			expect( scrollIntoView ).toHaveBeenLastCalledWith( { behavior: 'smooth', block: 'start' } );
		} );

		it( 'tries to complete the active step on the second press and stays on it when it fails to validate', async () => {
			const scrollIntoView = vi.fn();
			window.HTMLElement.prototype.scrollIntoView = scrollIntoView;
			const isCompleteCallback = vi.fn( () => false );
			// The active (first numbered) step is invalid; a later step follows it so the
			// summary shows "Continue" rather than the Pay button.
			const invalidActiveStep = { ...steps[ 3 ], isCompleteCallback };
			const { container } = render(
				<ContinueCheckout withProp steps={ [ steps[ 0 ], invalidActiveStep, steps[ 1 ] ] } />
			);
			const submitArea = getSubmitArea( container );
			const user = userEvent.setup();
			await user.click( getByTextInNode( submitArea, 'Continue' ) );
			await user.click( getByTextInNode( submitArea, 'Continue' ) );

			// The active step's own completion callback runs: makeStepActive would no-op
			// on the active step and never validate it.
			await waitFor( () => {
				expect( isCompleteCallback ).toHaveBeenCalledTimes( 1 );
			} );
			// Validation failed, so we stay on the active step and scroll to it.
			await waitFor( () => {
				expect( ( scrollIntoView.mock.instances[ 1 ] as HTMLElement ).id ).toBe(
					'custom-incomplete-step'
				);
			} );
		} );

		it( 'scrolls to an untouched active step on the first press without validating it', async () => {
			const scrollIntoView = vi.fn();
			window.HTMLElement.prototype.scrollIntoView = scrollIntoView;
			const isCompleteCallback = vi.fn( () => false );
			const invalidActiveStep = { ...steps[ 3 ], isCompleteCallback };
			const { container } = render(
				<ContinueCheckout withProp steps={ [ steps[ 0 ], invalidActiveStep, steps[ 1 ] ] } />
			);
			const submitArea = getSubmitArea( container );
			const user = userEvent.setup();
			await user.click( getByTextInNode( submitArea, 'Continue' ) );

			await waitFor( () => {
				expect( ( scrollIntoView.mock.instances[ 0 ] as HTMLElement ).id ).toBe(
					'custom-incomplete-step'
				);
			} );
			// The shopper hasn't touched the step yet, so they may not have seen its
			// fields: validating now could show errors they've had no chance to fix.
			expect( isCompleteCallback ).not.toHaveBeenCalled();
		} );

		it( 'does not count touching another part of the page as touching the active step', async () => {
			const scrollIntoView = vi.fn();
			window.HTMLElement.prototype.scrollIntoView = scrollIntoView;
			const isCompleteCallback = vi.fn( () => false );
			const invalidActiveStep = { ...steps[ 3 ], isCompleteCallback };
			// A field outside the numbered steps, like a billing term selector in an order summary.
			const summaryWithAField = {
				...steps[ 0 ],
				completeStepContent: (
					<select aria-label="Billing term">
						<option>Yearly</option>
						<option>Monthly</option>
					</select>
				),
			};
			const { container, getByLabelText } = render(
				<ContinueCheckout withProp steps={ [ summaryWithAField, invalidActiveStep, steps[ 1 ] ] } />
			);
			const submitArea = getSubmitArea( container );
			const user = userEvent.setup();
			await user.selectOptions( getByLabelText( 'Billing term' ), 'Monthly' );
			await user.click( getByTextInNode( submitArea, 'Continue' ) );

			await waitFor( () => {
				expect( ( scrollIntoView.mock.instances[ 0 ] as HTMLElement ).id ).toBe(
					'custom-incomplete-step'
				);
			} );
			expect( isCompleteCallback ).not.toHaveBeenCalled();
		} );

		it( 'scrolls to the active step again when its fields have left the screen between presses', async () => {
			const scrollIntoView = vi.fn();
			window.HTMLElement.prototype.scrollIntoView = scrollIntoView;
			const isCompleteCallback = vi.fn( () => false );
			const invalidActiveStep = { ...steps[ 3 ], isCompleteCallback };
			const { container } = render(
				<ContinueCheckout withProp steps={ [ steps[ 0 ], invalidActiveStep, steps[ 1 ] ] } />
			);
			const submitArea = getSubmitArea( container );
			const user = userEvent.setup();
			await user.click( getByTextInNode( submitArea, 'Continue' ) );
			// Like scrolling back up to the step before it.
			positionElements( [
				[ byStepFields( 'custom-incomplete-step' ), window.innerHeight + 100 ],
			] );
			await user.click( getByTextInNode( submitArea, 'Continue' ) );

			await waitFor( () => {
				expect( scrollIntoView ).toHaveBeenCalledTimes( 2 );
			} );
			expect( isCompleteCallback ).not.toHaveBeenCalled();
		} );

		it( 'validates the active step on the first press once the shopper has touched it', async () => {
			const scrollIntoView = vi.fn();
			window.HTMLElement.prototype.scrollIntoView = scrollIntoView;
			const isCompleteCallback = vi.fn( () => false );
			const stepWithAField = {
				...steps[ 3 ],
				isCompleteCallback,
				activeStepContent: <input aria-label="Country" />,
			};
			const { container, getByLabelText } = render(
				<ContinueCheckout withProp steps={ [ steps[ 0 ], stepWithAField, steps[ 1 ] ] } />
			);
			const submitArea = getSubmitArea( container );
			const user = userEvent.setup();
			await user.click( getByLabelText( 'Country' ) );
			await user.click( getByTextInNode( submitArea, 'Continue' ) );

			await waitFor( () => {
				expect( isCompleteCallback ).toHaveBeenCalled();
			} );
		} );

		it( 'scrolls to the active step again when the shopper interacts with something else between presses', async () => {
			const scrollIntoView = vi.fn();
			window.HTMLElement.prototype.scrollIntoView = scrollIntoView;
			const isCompleteCallback = vi.fn( () => false );
			const invalidActiveStep = { ...steps[ 3 ], isCompleteCallback };
			// A field outside the numbered steps, like a billing term selector in an order summary.
			const summaryWithAField = {
				...steps[ 0 ],
				completeStepContent: (
					<select aria-label="Billing term">
						<option>Yearly</option>
						<option>Monthly</option>
					</select>
				),
			};
			const { container, getByLabelText } = render(
				<ContinueCheckout withProp steps={ [ summaryWithAField, invalidActiveStep, steps[ 1 ] ] } />
			);
			const submitArea = getSubmitArea( container );
			const user = userEvent.setup();
			await user.click( getByTextInNode( submitArea, 'Continue' ) );
			await user.selectOptions( getByLabelText( 'Billing term' ), 'Monthly' );
			await user.click( getByTextInNode( submitArea, 'Continue' ) );

			await waitFor( () => {
				expect( scrollIntoView ).toHaveBeenCalledTimes( 2 );
			} );
			expect( isCompleteCallback ).not.toHaveBeenCalled();

			await user.click( getByTextInNode( submitArea, 'Continue' ) );
			await waitFor( () => {
				expect( isCompleteCallback ).toHaveBeenCalledTimes( 1 );
			} );
		} );

		it( 'scrolls to the active step again when the shopper uses something else after touching it', async () => {
			const scrollIntoView = vi.fn();
			window.HTMLElement.prototype.scrollIntoView = scrollIntoView;
			const isCompleteCallback = vi.fn( () => false );
			const stepWithAField = {
				...steps[ 3 ],
				isCompleteCallback,
				activeStepContent: <input aria-label="Country" />,
			};
			// A field outside the numbered steps, like a billing term selector in an order summary.
			const summaryWithAField = {
				...steps[ 0 ],
				completeStepContent: (
					<select aria-label="Billing term">
						<option>Yearly</option>
						<option>Monthly</option>
					</select>
				),
			};
			const { container, getByLabelText } = render(
				<ContinueCheckout withProp steps={ [ summaryWithAField, stepWithAField, steps[ 1 ] ] } />
			);
			const submitArea = getSubmitArea( container );
			const user = userEvent.setup();
			await user.click( getByLabelText( 'Country' ) );
			await user.selectOptions( getByLabelText( 'Billing term' ), 'Monthly' );
			await user.click( getByTextInNode( submitArea, 'Continue' ) );

			await waitFor( () => {
				expect( scrollIntoView ).toHaveBeenCalledTimes( 1 );
			} );
			expect( isCompleteCallback ).not.toHaveBeenCalled();

			await user.click( getByTextInNode( submitArea, 'Continue' ) );
			await waitFor( () => {
				expect( isCompleteCallback ).toHaveBeenCalledTimes( 1 );
			} );
		} );

		it( 'validates the active step when the shopper clicks something that is not a control between presses', async () => {
			const isCompleteCallback = vi.fn( () => false );
			const invalidActiveStep = { ...steps[ 3 ], isCompleteCallback };
			const { container, getByText } = render(
				<ContinueCheckout withProp steps={ [ steps[ 0 ], invalidActiveStep, steps[ 1 ] ] } />
			);
			const submitArea = getSubmitArea( container );
			const user = userEvent.setup();
			await user.click( getByTextInNode( submitArea, 'Continue' ) );
			await user.click( getByText( 'Custom Step - Summary Complete' ) );
			await user.click( getByTextInNode( submitArea, 'Continue' ) );

			await waitFor( () => {
				expect( isCompleteCallback ).toHaveBeenCalledTimes( 1 );
			} );
		} );

		it( 'validates the next step without scrolling first once Continue has completed the step before it', async () => {
			const scrollIntoView = vi.fn();
			window.HTMLElement.prototype.scrollIntoView = scrollIntoView;
			const isCompleteCallback = vi.fn( () => false );
			const invalidStep = { ...steps[ 3 ], isCompleteCallback };
			const { container } = render(
				<ContinueCheckout withProp steps={ [ steps[ 0 ], steps[ 1 ], invalidStep, steps[ 2 ] ] } />
			);
			const submitArea = getSubmitArea( container );
			const user = userEvent.setup();

			// The first press only scrolls to the active step.
			await user.click( getByTextInNode( submitArea, 'Continue' ) );
			expect( ( scrollIntoView.mock.instances[ 0 ] as HTMLElement ).id ).toBe(
				'custom-contact-step'
			);

			// The second validates it, which succeeds, and advances to the next step
			// without validating that one yet.
			await user.click( getByTextInNode( submitArea, 'Continue' ) );
			await waitFor( () => {
				expect( ( scrollIntoView.mock.instances[ 1 ] as HTMLElement ).id ).toBe(
					'custom-incomplete-step'
				);
			} );
			expect( isCompleteCallback ).not.toHaveBeenCalled();

			// The shopper is now on that step, so the third press validates it.
			await user.click( getByTextInNode( submitArea, 'Continue' ) );
			await waitFor( () => {
				expect( isCompleteCallback ).toHaveBeenCalledTimes( 1 );
			} );
		} );

		it( 'validates the next step without scrolling first once the previous step’s own button has completed it', async () => {
			const isCompleteCallback = vi.fn( () => false );
			const invalidStep = { ...steps[ 3 ], isCompleteCallback };
			const { container, getByLabelText } = render(
				<ContinueCheckout withProp steps={ [ steps[ 0 ], steps[ 1 ], invalidStep, steps[ 2 ] ] } />
			);
			const submitArea = getSubmitArea( container );
			const user = userEvent.setup();
			// The button at the bottom of the active step, not the Continue button in the submit area.
			await user.click( getByLabelText( 'Custom Step - Contact next button label' ) );
			await user.click( getByTextInNode( submitArea, 'Continue' ) );

			await waitFor( () => {
				expect( isCompleteCallback ).toHaveBeenCalledTimes( 1 );
			} );
		} );

		it( 'validates the active step on the second press while part of its fields is on screen', async () => {
			const isCompleteCallback = vi.fn( () => false );
			const invalidActiveStep = { ...steps[ 3 ], isCompleteCallback };
			const { container } = render(
				<ContinueCheckout withProp steps={ [ steps[ 0 ], invalidActiveStep, steps[ 1 ] ] } />
			);
			const submitArea = getSubmitArea( container );
			const user = userEvent.setup();
			await user.click( getByTextInNode( submitArea, 'Continue' ) );
			positionElements( [ [ byStepFields( 'custom-incomplete-step' ), window.innerHeight - 50 ] ] );
			await user.click( getByTextInNode( submitArea, 'Continue' ) );

			await waitFor( () => {
				expect( isCompleteCallback ).toHaveBeenCalledTimes( 1 );
			} );
		} );

		it( 'renders the payment method submit button when the last step is active', () => {
			const { container } = render(
				<ContinueCheckout withProp steps={ [ steps[ 0 ], steps[ 1 ] ] } />
			);
			const submitArea = getSubmitArea( container );
			expect( getByTextInNode( submitArea, 'Pay Please' ) ).toBeInTheDocument();
			expect( getByTextInNode( submitArea, 'Pay Please' ) ).not.toBeDisabled();
			expect( queryByTextInNode( submitArea, 'Continue' ) ).not.toBeInTheDocument();
		} );

		it( 'leaves the disabled submit button unchanged when the prop is not set', () => {
			const { container } = render(
				<ContinueCheckout steps={ [ steps[ 0 ], steps[ 1 ], steps[ 3 ] ] } />
			);
			const submitArea = getSubmitArea( container );
			expect( getByTextInNode( submitArea, 'Pay Please' ) ).toBeDisabled();
			expect( queryByTextInNode( submitArea, 'Continue' ) ).not.toBeInTheDocument();
		} );

		it( 'renders the submit button (not Continue) when all steps are complete even if the active step is not the last', async () => {
			// Mirrors a returning purchaser: all steps get auto-completed (via
			// completeAllSteps), but the active step can remain an earlier step. The
			// summary CTA should be the real Pay button, not Continue.
			function CompleteAllStepsButton() {
				const completeAllSteps = useCompleteAllSteps();
				return <button onClick={ () => completeAllSteps() }>Complete all steps</button>;
			}
			function GoBackToFirstStepButton( { stepId } ) {
				const makeStepActive = useMakeStepActive();
				return <button onClick={ () => makeStepActive( stepId ) }>Go back to first step</button>;
			}
			const completableSteps = [
				steps[ 0 ],
				{ ...steps[ 1 ], id: 'returning-step-a', className: 'returning-step-a' },
				{ ...steps[ 1 ], id: 'returning-step-b', className: 'returning-step-b' },
				{ ...steps[ 1 ], id: 'returning-step-c', className: 'returning-step-c' },
			];
			function ReturningPurchaserCheckout() {
				const [ paymentData, setPaymentData ] = useState( {} );
				const { stepObjectsWithStepNumber, stepObjectsWithoutStepNumber } =
					createStepsFromStepObjects( completableSteps );
				const createStepFromStepObject = createStepObjectConverter( paymentData );
				return (
					<myContext.Provider value={ [ paymentData, setPaymentData ] }>
						<CheckoutProvider
							paymentMethods={ [ mockMethod ] }
							paymentProcessors={ getMockPaymentProcessors() }
							selectFirstAvailablePaymentMethod
						>
							<CheckoutStepGroup>
								{ stepObjectsWithoutStepNumber.map( createStepFromStepObject ) }
								{ stepObjectsWithStepNumber.map( createStepFromStepObject ) }
								<CompleteAllStepsButton />
								<GoBackToFirstStepButton stepId="returning-step-a" />
								<CheckoutFormSubmit continueToNextIncompleteStep />
							</CheckoutStepGroup>
						</CheckoutProvider>
					</myContext.Provider>
				);
			}
			const { container, getByText } = render( <ReturningPurchaserCheckout /> );
			const user = userEvent.setup();
			// Complete every step (advances the active step to the last one), then go
			// back to the first step so all steps are complete but the active step is
			// not the last — the state a returning purchaser lands in.
			await user.click( getByText( 'Complete all steps' ) );
			await user.click( getByText( 'Go back to first step' ) );
			const submitArea = getSubmitArea( container );
			await waitFor( () => {
				expect( getByTextInNode( submitArea, 'Pay Please' ) ).toBeInTheDocument();
			} );
			expect( queryByTextInNode( submitArea, 'Continue' ) ).not.toBeInTheDocument();
		} );
	} );

	describe( 'useNextIncompleteStepId', function () {
		const mockMethod = createMockMethod();
		const steps = createMockStepObjects();

		// steps[0] = 'custom-summary-step'   (no step number)
		// steps[1] = 'custom-contact-step'   (numbered, isCompleteCallback () => true)
		// steps[3] = 'custom-incomplete-step' (numbered, isCompleteCallback () => false)

		// Renders the hook's value (or the string 'none' when undefined) so tests can
		// assert on it. This is the generic primitive consumers use to tell whether the
		// submit area is showing "Continue" (a step remains) versus the final Pay button.
		function NextIncompleteStepIdProbe() {
			const nextIncompleteStepId = useNextIncompleteStepId();
			return <div data-testid="next-incomplete-step-id">{ nextIncompleteStepId ?? 'none' }</div>;
		}

		function ProbeCheckout( props ) {
			const [ paymentData, setPaymentData ] = useState( {} );
			const { stepObjectsWithStepNumber, stepObjectsWithoutStepNumber } =
				createStepsFromStepObjects( props.steps || steps );
			const createStepFromStepObject = createStepObjectConverter( paymentData );
			return (
				<myContext.Provider value={ [ paymentData, setPaymentData ] }>
					<CheckoutProvider
						paymentMethods={ [ mockMethod ] }
						paymentProcessors={ getMockPaymentProcessors() }
						selectFirstAvailablePaymentMethod
					>
						<CheckoutStepGroup>
							{ stepObjectsWithoutStepNumber.map( createStepFromStepObject ) }
							{ stepObjectsWithStepNumber.map( createStepFromStepObject ) }
							<NextIncompleteStepIdProbe />
						</CheckoutStepGroup>
					</CheckoutProvider>
				</myContext.Provider>
			);
		}

		it( 'returns undefined when the active step is the last numbered step (Pay button state)', () => {
			render( <ProbeCheckout steps={ [ steps[ 0 ], steps[ 1 ] ] } /> );
			expect( screen.getByTestId( 'next-incomplete-step-id' ) ).toHaveTextContent( 'none' );
		} );

		it( 'returns the next incomplete step id when there is a later numbered step (Continue state)', () => {
			render( <ProbeCheckout steps={ [ steps[ 0 ], steps[ 1 ], steps[ 3 ] ] } /> );
			expect( screen.getByTestId( 'next-incomplete-step-id' ) ).toHaveTextContent(
				'custom-contact-step'
			);
		} );
	} );

	describe( 'submitting the form', function () {
		let MyCheckout;
		const submitButtonComponent = <MockSubmitButtonSimple />;
		const mockMethod = createMockMethod( { submitButton: submitButtonComponent } );
		const steps = createMockStepObjects();

		beforeEach( () => {
			MyCheckout = ( props ) => {
				const [ paymentData, setPaymentData ] = useState( {} );
				const { stepObjectsWithStepNumber, stepObjectsWithoutStepNumber } =
					createStepsFromStepObjects( props.steps || steps );
				const createStepFromStepObject = createStepObjectConverter( paymentData );
				return (
					<myContext.Provider value={ [ paymentData, setPaymentData ] }>
						<CheckoutProvider
							paymentMethods={ [ mockMethod ] }
							paymentProcessors={ { mock: props.paymentProcessor } }
							selectFirstAvailablePaymentMethod
						>
							<CheckoutStepGroup>
								{ stepObjectsWithoutStepNumber.map( createStepFromStepObject ) }
								{ stepObjectsWithStepNumber.map( createStepFromStepObject ) }
								<CheckoutFormSubmit validateForm={ props.validateForm } />
							</CheckoutStepGroup>
						</CheckoutProvider>
					</myContext.Provider>
				);
			};
		} );

		it( 'does not call the payment processor function if the validateForm callback is falsy', async () => {
			const validateForm = vi.fn();
			validateForm.mockResolvedValue( false );
			const processor = vi.fn().mockResolvedValue( makeErrorResponse( 'good' ) );
			render(
				<MyCheckout
					steps={ [ steps[ 0 ] ] }
					validateForm={ validateForm }
					paymentProcessor={ processor }
				/>
			);
			const submitButton = screen.getByText( 'Pay Please' );

			const user = userEvent.setup();
			await user.click( submitButton );

			expect( processor ).not.toHaveBeenCalled();
		} );

		it( 'calls the payment processor function if the validateForm callback is truthy', async () => {
			const validateForm = vi.fn();
			validateForm.mockResolvedValue( true );
			const processor = vi.fn().mockResolvedValue( makeErrorResponse( 'good' ) );
			render(
				<MyCheckout
					steps={ [ steps[ 0 ] ] }
					validateForm={ validateForm }
					paymentProcessor={ processor }
				/>
			);
			const submitButton = screen.getByText( 'Pay Please' );

			const user = userEvent.setup();
			await user.click( submitButton );

			expect( processor ).toHaveBeenCalled();
		} );

		it( 'calls the payment processor function if the validateForm callback undefined', async () => {
			const processor = vi.fn().mockResolvedValue( makeErrorResponse( 'good' ) );
			render( <MyCheckout steps={ [ steps[ 0 ] ] } paymentProcessor={ processor } /> );
			const submitButton = screen.getByText( 'Pay Please' );

			const user = userEvent.setup();
			await user.click( submitButton );

			expect( processor ).toHaveBeenCalled();
		} );

		it( 'skips validation for a step with skipValidationOnSubmit set to true', async () => {
			const stepCallback = vi.fn();
			stepCallback.mockResolvedValue( false ); // Step validation would fail
			const processor = vi.fn().mockResolvedValue( makeErrorResponse( 'good' ) );

			render(
				<MyCheckout
					steps={ [
						{
							id: 'skip-validation-step',
							className: 'skip-validation-step',
							hasStepNumber: true,
							titleContent: <span>Skip Validation Step</span>,
							activeStepContent: <span>Skip validation content</span>,
							completeStepContent: <span>Skip validation complete</span>,
							isCompleteCallback: stepCallback,
							skipValidationOnSubmit: true,
							getEditButtonAriaLabel: () => 'Edit skip validation step',
							getNextStepButtonAriaLabel: () => 'Continue',
						},
					] }
					paymentProcessor={ processor }
				/>
			);

			const submitButton = screen.getByText( 'Pay Please' );
			const user = userEvent.setup();
			await user.click( submitButton );

			// Payment processor should be called even though step validation would fail
			expect( processor ).toHaveBeenCalled();
			// Step callback should not be called during submit validation
			expect( stepCallback ).not.toHaveBeenCalled();
		} );

		it( 'validates a step without skipValidationOnSubmit and blocks submission if invalid', async () => {
			const stepCallback = vi.fn();
			stepCallback.mockResolvedValue( false ); // Step validation fails
			const processor = vi.fn().mockResolvedValue( makeErrorResponse( 'good' ) );

			render(
				<MyCheckout
					steps={ [
						{
							id: 'normal-step',
							className: 'normal-step',
							hasStepNumber: true,
							titleContent: <span>Normal Step</span>,
							activeStepContent: <span>Normal content</span>,
							completeStepContent: <span>Normal complete</span>,
							isCompleteCallback: stepCallback,
							getEditButtonAriaLabel: () => 'Edit normal step',
							getNextStepButtonAriaLabel: () => 'Continue',
						},
					] }
					paymentProcessor={ processor }
				/>
			);

			const submitButton = screen.getByText( 'Pay Please' );
			const user = userEvent.setup();
			await user.click( submitButton );

			// Step callback should be called for validation
			await waitFor( () => {
				expect( stepCallback ).toHaveBeenCalled();
			} );

			// Payment processor should NOT be called because validation failed
			expect( processor ).not.toHaveBeenCalled();
		} );
	} );
} );

function createMockMethodFactory() {
	let mockMethodIdCounter = 0;
	return function ( {
		submitButton = <MockSubmitButton content="Pay Please" />,
		activeContent = <MockPaymentForm />,
	} = {} ) {
		mockMethodIdCounter = mockMethodIdCounter + 1;
		const title = `Mock Payment Method ${ mockMethodIdCounter }`;
		return {
			id: 'mock' + mockMethodIdCounter,
			paymentProcessorId: 'mock',
			label: <span data-testid="mock-label">{ title }</span>,
			activeContent,
			submitButton,
			inactiveContent: title,
			getAriaLabel: () => title,
		};
	};
}

function MockSubmitButton( { disabled, content }: { disabled?: boolean; content: string } ) {
	const { setTransactionComplete, setTransactionPending } = useTransactionStatus();
	const process = usePaymentProcessor( 'mock' );
	const onClick = () => {
		setTransactionPending();
		process( true ).then( ( result ) => setTransactionComplete( result ) );
	};
	return (
		<button disabled={ disabled } onClick={ onClick }>
			{ content }
		</button>
	);
}

function MockPaymentForm( { summary } ) {
	const [ cardholderName, changeCardholderName ] = useState( '' );
	return (
		<div data-testid="mock-payment-form">
			<label>
				{ summary ? 'Name Summary' : 'Cardholder Name' }
				<input
					name="cardholderName"
					value={ cardholderName }
					onChange={ ( event ) => changeCardholderName( event.target.value ) }
				/>
			</label>
		</div>
	);
}

function MockSubmitButtonSimple( { disabled, onClick }: { disabled?: boolean; onClick: any } ) {
	return (
		<button disabled={ disabled } onClick={ onClick }>
			Pay Please
		</button>
	);
}

interface LineItem {
	type: string;
	id: string;
	label: string;
	amount: number;
}

function createMockItems(): { items: LineItem[]; total: LineItem } {
	const items = [
		{
			label: 'Illudium Q-36 Explosive Space Modulator',
			id: 'space-modulator',
			type: 'widget',
			amount: 5500,
		},
		{
			label: 'Air Jordans',
			id: 'sneakers',
			type: 'apparel',
			amount: 12000,
		},
	];
	const total = {
		label: 'Total',
		id: 'total',
		type: 'total',
		amount: 17500,
	};
	return { items, total };
}

function createStepsFromStepObjects( stepObjects ) {
	const stepObjectsWithoutStepNumber = stepObjects.filter(
		( stepObject ) => ! stepObject.hasStepNumber
	);
	const stepObjectsWithStepNumber = stepObjects.filter(
		( stepObject ) => stepObject.hasStepNumber
	);
	return {
		stepObjectsWithStepNumber,
		stepObjectsWithoutStepNumber,
	};
}

function createStepObjectConverter( paymentData ) {
	return function createStepFromStepObject( stepObject ) {
		if ( stepObject.hasStepNumber ) {
			return (
				<CheckoutStep
					activeStepContent={ stepObject.activeStepContent }
					completeStepContent={ stepObject.completeStepContent }
					titleContent={ stepObject.titleContent }
					stepId={ stepObject.id }
					key={ stepObject.id }
					isCompleteCallback={ () => stepObject.isCompleteCallback( { paymentData } ) }
					editButtonAriaLabel={ stepObject.getEditButtonAriaLabel() }
					nextStepButtonAriaLabel={ stepObject.getNextStepButtonAriaLabel() }
					skipValidationOnSubmit={ stepObject.skipValidationOnSubmit }
					className={ stepObject.className }
				/>
			);
		}
		return (
			<CheckoutStepBody
				errorMessage="error"
				editButtonAriaLabel={ stepObject.getEditButtonAriaLabel() }
				nextStepButtonAriaLabel={ stepObject.getNextStepButtonAriaLabel() }
				isStepActive={ false }
				isStepComplete
				stepNumber={ 1 }
				stepId={ stepObject.id }
				key={ stepObject.id }
				activeStepContent={ stepObject.activeStepContent }
				completeStepContent={ stepObject.completeStepContent }
				titleContent={ stepObject.titleContent }
				className={ stepObject.className }
			/>
		);
	};
}

function createMockStepObjects() {
	return [
		{
			id: 'custom-summary-step',
			className: 'custom-summary-step-class',
			hasStepNumber: false,
			titleContent: <span>Custom Step - Summary Title</span>,
			activeStepContent: <span>Custom Step - Summary Active</span>,
			completeStepContent: <span>Custom Step - Summary Complete</span>,
			isCompleteCallback: () => true,
			getEditButtonAriaLabel: () => 'Custom Step - Summary edit button label',
			getNextStepButtonAriaLabel: () => 'Custom Step - Summary next button label',
		},
		{
			id: 'custom-contact-step',
			className: 'custom-contact-step-class',
			hasStepNumber: true,
			titleContent: <span>Custom Step - Contact Title</span>,
			activeStepContent: <span>Custom Step - Contact Active</span>,
			completeStepContent: <span>Custom Step - Contact Complete</span>,
			isCompleteCallback: () => true,
			getEditButtonAriaLabel: () => 'Custom Step - Contact edit button label',
			getNextStepButtonAriaLabel: () => 'Custom Step - Contact next button label',
		},
		{
			id: 'custom-review-step',
			className: 'custom-review-step-class',
			hasStepNumber: true,
			titleContent: <span>Custom Step - Review Title</span>,
			activeStepContent: <span>Custom Step - Review Active</span>,
			completeStepContent: <span>Custom Step - Review Complete</span>,
			isCompleteCallback: () => true,
			getEditButtonAriaLabel: () => 'Custom Step - Review edit button label',
			getNextStepButtonAriaLabel: () => 'Custom Step - Review next button label',
		},
		{
			id: 'custom-incomplete-step',
			className: 'custom-incomplete-step-class',
			hasStepNumber: true,
			titleContent: <span>Custom Step - Incomplete Title</span>,
			activeStepContent: <span>Custom Step - Incomplete Active</span>,
			completeStepContent: <span>Custom Step - Incomplete Complete</span>,
			isCompleteCallback: () => false,
			getEditButtonAriaLabel: () => 'Custom Step - Incomplete edit button label',
			getNextStepButtonAriaLabel: () => 'Custom Step - Incomplete next button label',
		},
		{
			id: 'custom-possibly-complete-step',
			className: 'custom-possibly-complete-step-class',
			hasStepNumber: true,
			titleContent: <PossiblyCompleteTitle />,
			activeStepContent: <StepWithEditableField />,
			completeStepContent: <span>Custom Step - Possibly Complete Complete</span>,
			isCompleteCallback: ( { paymentData } ) => {
				return paymentData.userName && paymentData.userName.length > 0 ? true : false;
			},
			getEditButtonAriaLabel: () => 'Custom Step - Incomplete edit button label',
			getNextStepButtonAriaLabel: () => 'Custom Step - Incomplete next button label',
		},
		{
			id: 'custom-uneditable-step',
			className: 'custom-uneditable-step-class',
			hasStepNumber: true,
			titleContent: <span>Custom Step - Uneditable Title</span>,
			activeStepContent: <span>Custom Step - Uneditable Active</span>,
			completeStepContent: <span>Custom Step - Uneditable Complete</span>,
			isCompleteCallback: () => true,
			getEditButtonAriaLabel: () => 'Custom Step - Uneditable edit button label',
			getNextStepButtonAriaLabel: () => 'Custom Step - Uneditable next button label',
		},
	];
}

function PossiblyCompleteTitle() {
	const isComplete = useIsStepComplete();
	const text = `Possibly Complete isComplete ${ isComplete ? 'true' : 'false' }`;
	return (
		<div>
			<span>Custom Step - Possibly Complete Title</span>
			<span>{ text }</span>
		</div>
	);
}

function StepWithEditableField() {
	const [ paymentData, setPaymentData ] = usePaymentData();
	const onChange = ( event ) => {
		setPaymentData( { userName: event.target.value } );
	};
	const value = paymentData.userName || '';
	return (
		<div>
			<label htmlFor="username-field">User Name</label>
			<input id="username-field" type="text" value={ value } onChange={ onChange } />
		</div>
	);
}

function getMockPaymentProcessors(): Record< string, PaymentProcessorFunction > {
	return {
		mock: async () => ( { type: PaymentProcessorResponseType.SUCCESS, payload: true } ),
	};
}
