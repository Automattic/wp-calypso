/**
 * @vitest-environment jsdom
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { vi } from 'vitest';
import NewOrExistingSite from '..';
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

const mockPlans = ( plans: ( typeof plan )[] ) =>
	nock( 'https://public-api.wordpress.com:443' )
		.get( EXTENSION_PATH )
		.query( true )
		.reply( 200, { plans } );

const render = ( props: Partial< StepProps > = {} ) =>
	renderStep(
		<QueryClientProvider client={ new QueryClient() }>
			<NewOrExistingSite
				{ ...mockStepProps( { stepName: 'new-or-existing-site', flow: 'education', ...props } ) }
			/>
		</QueryClientProvider>,
		{ initialEntry: '/setup/education/new-or-existing-site' }
	);

describe( 'NewOrExistingSite in the education flow', () => {
	beforeAll( () => nock.disableNetConnect() );

	afterEach( () => {
		vi.clearAllMocks();
		nock.cleanAll();
	} );

	afterAll( () => nock.enableNetConnect() );

	it( 'offers a new site or a free site when there is no Student plan to extend', async () => {
		mockPlans( [] );

		render();

		expect( await screen.findByRole( 'button', { name: /Create a new site/ } ) ).toBeEnabled();
		expect( screen.getByRole( 'button', { name: /Select a site/ } ) ).toBeEnabled();
		expect( screen.queryByRole( 'button', { name: /Extend my plan/ } ) ).not.toBeInTheDocument();
	} );

	it( 'only lets an account with a Student plan extend it', async () => {
		const submit = vi.fn();
		mockPlans( [ plan ] );

		render( { navigation: { submit } } );

		const extend = await screen.findByRole( 'button', { name: /Extend my plan/ } );
		const newSite = screen.getByRole( 'button', { name: /Create a new site/ } );

		const freeSite = screen.getByRole( 'button', { name: /Select a site/ } );
		const reason = 'You already have a Student plan. Extend it instead.';

		for ( const disabledChoice of [ newSite, freeSite ] ) {
			expect( disabledChoice ).toHaveAttribute( 'aria-disabled', 'true' );
			// The visible text sits in an aria-hidden block, so the button carries it.
			expect( disabledChoice ).toHaveAccessibleDescription( reason );
		}
		expect( extend ).not.toHaveAccessibleDescription( reason );

		await userEvent.click( newSite );
		expect( submit ).not.toHaveBeenCalled();

		await userEvent.click( extend );
		expect( submit ).toHaveBeenCalledWith( { newExistingSiteChoice: 'extend-plan' } );
	} );
} );
