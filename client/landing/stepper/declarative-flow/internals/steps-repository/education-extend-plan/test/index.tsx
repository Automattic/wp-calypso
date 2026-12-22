/**
 * @vitest-environment jsdom
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { vi } from 'vitest';
import EducationExtendPlan, { formatExpiry } from '..';
import { StepProps } from '../../../types';
import { mockStepProps, renderStep } from '../../test/helpers';

const EXTENSION_PATH = '/wpcom/v2/me/student-plan-extension';

const plan = {
	subscription_id: 11,
	blog_id: 22,
	site_name: 'My Portfolio',
	site_url: 'https://myportfolio.wordpress.com',
	expiry: '2027-01-27',
	extended_expiry: '2028-01-27',
};

const mockApi = () => nock( 'https://public-api.wordpress.com:443' );

const mockPlans = ( plans: ( typeof plan )[] ) =>
	mockApi().get( EXTENSION_PATH ).query( true ).reply( 200, { plans } );

const render = ( props: Partial< StepProps > = {} ) => {
	const queryClient = new QueryClient();

	renderStep(
		<QueryClientProvider client={ queryClient }>
			<EducationExtendPlan
				{ ...mockStepProps( {
					stepName: 'education-extend-plan',
					flow: 'education',
					...props,
				} ) }
			/>
		</QueryClientProvider>,
		{ initialEntry: '/setup/education/education-extend-plan' }
	);
};

describe( 'EducationExtendPlan', () => {
	beforeAll( () => nock.disableNetConnect() );

	afterEach( () => {
		vi.clearAllMocks();
		nock.cleanAll();
	} );

	afterAll( () => nock.enableNetConnect() );

	it( 'shows each Student plan with its site, current expiry and expiry after extending', async () => {
		mockPlans( [ plan ] );

		render();

		expect( await screen.findByText( 'My Portfolio' ) ).toBeVisible();
		expect( screen.getByText( 'https://myportfolio.wordpress.com' ) ).toBeVisible();
		expect(
			screen.getByText( 'Expires on January 27, 2027. After extending: January 27, 2028.' )
		).toBeVisible();
	} );

	it( 'extends the chosen plan and sends the person to that site', async () => {
		const submit = vi.fn();
		mockPlans( [ plan ] );
		mockApi().post( EXTENSION_PATH, { subscription_id: 11 } ).query( true ).reply( 200, {
			subscription_id: 11,
			blog_id: 22,
			site_name: 'My Portfolio',
			site_url: 'https://myportfolio.wordpress.com',
			previous_expiry: '2027-01-27',
			expiry: '2028-01-27',
		} );
		mockPlans( [ { ...plan, expiry: '2028-01-27', extended_expiry: '2029-01-27' } ] );

		render( { navigation: { submit } } );

		await userEvent.click( await screen.findByRole( 'button', { name: 'Extend by 12 months' } ) );

		expect(
			await screen.findByText( 'The Student plan on My Portfolio now expires on January 27, 2028.' )
		).toBeVisible();

		await userEvent.click( screen.getByRole( 'button', { name: 'Go to my site' } ) );

		expect( submit ).toHaveBeenCalledWith( { siteSlug: 'myportfolio.wordpress.com' } );
	} );

	it( 'shows the reason when the plan can’t be extended', async () => {
		mockPlans( [ plan ] );
		mockApi().post( EXTENSION_PATH ).query( true ).reply( 400, {
			code: 'student-plan-code-already-used',
			message: 'This validation code has already been used for a Student plan.',
		} );
		mockPlans( [ plan ] );

		render();

		await userEvent.click( await screen.findByRole( 'button', { name: 'Extend by 12 months' } ) );

		// The notice also repeats its text in a screen reader live region.
		expect(
			await screen.findByText( 'This validation code has already been used for a Student plan.', {
				selector: '.components-notice__content',
			} )
		).toBeVisible();
		expect( screen.getByRole( 'button', { name: 'Extend by 12 months' } ) ).toBeEnabled();
	} );

	it( 'says when there is no Student plan to extend', async () => {
		mockPlans( [] );

		render();

		expect(
			await screen.findByText( 'You don’t have an active Student plan to extend.' )
		).toBeVisible();
	} );

	it( 'formats the expiry as a UTC day', () => {
		expect( formatExpiry( '2027-01-01 00:00:00', 'en' ) ).toBe( 'January 1, 2027' );
	} );
} );
