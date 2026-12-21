/**
 * @vitest-environment jsdom
 */
import { browserLocation } from '@automattic/calypso-url';
import { dispatch, select } from '@wordpress/data';
import React from 'react';
import { vi } from 'vitest';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import { ONBOARD_STORE, USER_STORE } from '../../../../stores';
import { STEPS } from '../../../internals/steps';
import { ProcessingResult } from '../../../internals/steps-repository/processing-step/constants';
import { getFlowLocation, runFlowNavigation } from '../../../test/helpers';
import educationFlow, { STUDENT_PLAN_SLUG } from '../education';
import type { StepperStep } from '../../../internals/types';
import type { OnboardActions, UserActions } from '@automattic/data-stores';

const runNavigation = ( options: Parameters< typeof runFlowNavigation >[ 1 ] ) =>
	runFlowNavigation( educationFlow, options, 'forward' );

const setSiteCount = ( siteCount: number ) =>
	( dispatch( USER_STORE ) as UserActions ).receiveCurrentUser( {
		ID: 1,
		site_count: siteCount,
	} as Parameters< UserActions[ 'receiveCurrentUser' ] >[ 0 ] );

describe( 'Education Flow', () => {
	beforeEach( () => {
		vi.clearAllMocks();
		setSiteCount( 0 );
		vi.spyOn( browserLocation, 'assign' ).mockImplementation( () => {} );
		vi.spyOn( browserLocation, 'replace' ).mockImplementation( () => {} );
	} );

	afterEach( () => {
		vi.restoreAllMocks();
	} );

	it( 'initializes the education steps with required login and no plan in the cart yet', () => {
		const steps = educationFlow.initialize();
		const slugs = steps.map( ( step ) => step.slug );

		expect( slugs ).toEqual( [
			STEPS.EDUCATION_STUDENT_VALIDATION.slug,
			STEPS.NEW_OR_EXISTING_SITE.slug,
			STEPS.EDUCATION_SITE_PICKER.slug,
			STEPS.EDUCATION_EXTEND_PLAN.slug,
			STEPS.DOMAIN_SEARCH.slug,
			STEPS.USE_MY_DOMAIN.slug,
			STEPS.SITE_CREATION_STEP.slug,
			STEPS.PROCESSING.slug,
			STEPS.ERROR.slug,
		] );
		expect( steps.every( ( step: StepperStep ) => step.requiresLoggedInUser ) ).toBe( true );
		expect( select( ONBOARD_STORE ).getPlanCartItem() ).not.toEqual( {
			product_slug: STUDENT_PLAN_SLUG,
		} );
	} );

	it( 'continues from education validation to domains and adds the Student plan', () => {
		const destination = runNavigation( {
			from: STEPS.EDUCATION_STUDENT_VALIDATION,
			dependencies: { inviteCodeValidated: true },
		} );

		expect( destination ).toMatchDestination( {
			step: STEPS.DOMAIN_SEARCH,
			query: null,
		} );
		expect( select( ONBOARD_STORE ).getPlanCartItem() ).toEqual( {
			product_slug: STUDENT_PLAN_SLUG,
		} );
	} );

	it( 'lets a student with sites choose between a new site and one of their free sites', () => {
		setSiteCount( 2 );

		const destination = runNavigation( {
			from: STEPS.EDUCATION_STUDENT_VALIDATION,
			dependencies: { inviteCodeValidated: true },
		} );

		expect( destination ).toMatchDestination( {
			step: STEPS.NEW_OR_EXISTING_SITE,
			query: null,
		} );
		expect( select( ONBOARD_STORE ).getPlanCartItem() ).toEqual( {
			product_slug: STUDENT_PLAN_SLUG,
		} );
	} );

	it.each( [
		[ 'new-site', STEPS.DOMAIN_SEARCH ],
		[ 'existing-site', STEPS.EDUCATION_SITE_PICKER ],
		[ 'extend-plan', STEPS.EDUCATION_EXTEND_PLAN ],
	] )( 'continues from the new-or-existing choice %s', ( choice, step ) => {
		const destination = runNavigation( {
			from: STEPS.NEW_OR_EXISTING_SITE,
			dependencies: { newExistingSiteChoice: choice },
		} );

		expect( destination ).toMatchDestination( { step, query: null } );
	} );

	it( 'sends the student to the extended site’s home', () => {
		runNavigation( {
			from: STEPS.EDUCATION_EXTEND_PLAN,
			dependencies: { siteSlug: 'student-site.wordpress.com' },
		} );

		expect( browserLocation.assign ).toHaveBeenCalledWith(
			'/home/student-site.wordpress.com?ref=education'
		);
	} );

	it( 'sends a student with no free site from the picker to domains', () => {
		const destination = runNavigation( {
			from: STEPS.EDUCATION_SITE_PICKER,
			dependencies: { createNewSite: true },
		} );

		expect( destination ).toMatchDestination( { step: STEPS.DOMAIN_SEARCH, query: null } );
	} );

	it( 'sends the picked free site to checkout with the Student plan and the coupon', () => {
		runNavigation( {
			from: STEPS.EDUCATION_SITE_PICKER,
			dependencies: { siteSlug: 'student-site.wordpress.com', siteId: 456 },
			query: { coupon: 'EDU50' },
		} );

		const checkoutUrl = new URL(
			vi.mocked( browserLocation.assign ).mock.calls[ 0 ][ 0 ],
			'https://wordpress.com'
		);

		expect( checkoutUrl.pathname ).toBe(
			`/checkout/student-site.wordpress.com/${ STUDENT_PLAN_SLUG }`
		);
		expect( checkoutUrl.searchParams.get( 'redirect_to' ) ).toBe(
			'/home/student-site.wordpress.com?ref=education'
		);
		expect( checkoutUrl.searchParams.get( 'coupon' ) ).toBe( 'EDU50' );
		const backUrl = new URL( checkoutUrl.searchParams.get( 'checkoutBackUrl' ) ?? '' );
		expect( backUrl.pathname ).toBe( '/setup/education/education-site-picker' );
		expect( backUrl.searchParams.get( 'coupon' ) ).toBe( 'EDU50' );
	} );

	it.each( [
		[ STEPS.EDUCATION_SITE_PICKER, STEPS.NEW_OR_EXISTING_SITE ],
		[ STEPS.EDUCATION_EXTEND_PLAN, STEPS.NEW_OR_EXISTING_SITE ],
		[ STEPS.NEW_OR_EXISTING_SITE, STEPS.EDUCATION_STUDENT_VALIDATION ],
	] )( 'goes back from the site choice steps to a fixed step', ( from, step ) => {
		const destination = runFlowNavigation( educationFlow, { from, dependencies: {} }, 'back' );

		expect( destination ).toMatchDestination( { step, query: null } );
	} );

	it( 'does not advance past validation without the validated marker', () => {
		expect( () =>
			runNavigation( {
				from: STEPS.EDUCATION_STUDENT_VALIDATION,
				dependencies: {},
			} )
		).toThrow( 'Education invite code must be validated before continuing' );
	} );

	it( 'continues from domain search to site creation', () => {
		const destination = runNavigation( {
			from: STEPS.DOMAIN_SEARCH,
			dependencies: {
				siteUrl: 'school-example',
				suggestion: {
					domain_name: 'school-example.wordpress.com',
					is_free: true,
				},
				domainItem: undefined,
				domainCart: [],
				signupDomainOrigin: 'free',
			},
		} );

		expect( destination ).toMatchDestination( {
			step: STEPS.SITE_CREATION_STEP,
			query: null,
		} );
	} );

	it( 'continues from use-my-domain to site creation with the preselected plan', () => {
		const destination = runNavigation( {
			from: STEPS.USE_MY_DOMAIN,
			dependencies: {
				domainCartItem: {
					product_slug: 'domain_map',
					meta: 'school.edu',
				},
			},
		} );

		expect( destination ).toMatchDestination( {
			step: STEPS.SITE_CREATION_STEP,
			query: null,
		} );
	} );

	it( 'continues from create site to processing', () => {
		const destination = runNavigation( {
			from: STEPS.SITE_CREATION_STEP,
		} );

		expect( destination ).toMatchDestination( {
			step: STEPS.PROCESSING,
			query: null,
		} );
	} );

	it( 'redirects processing success to checkout', () => {
		runNavigation( {
			from: STEPS.PROCESSING,
			dependencies: {
				processingResult: ProcessingResult.SUCCESS,
				siteId: 123,
				siteSlug: 'school-example.wordpress.com',
				goToCheckout: true,
			},
		} );

		const checkoutUrl = new URL(
			vi.mocked( browserLocation.replace ).mock.calls[ 0 ][ 0 ],
			'https://wordpress.com'
		);

		expect( checkoutUrl.pathname ).toBe( '/checkout/school-example.wordpress.com' );
		expect( checkoutUrl.searchParams.get( 'signup' ) ).toBe( '1' );
		expect( checkoutUrl.searchParams.get( 'redirect_to' ) ).toBe(
			'/home/school-example.wordpress.com?ref=education'
		);
	} );

	it( 'forwards the coupon query param to checkout', () => {
		runNavigation( {
			from: STEPS.PROCESSING,
			dependencies: {
				processingResult: ProcessingResult.SUCCESS,
				siteId: 123,
				siteSlug: 'school-example.wordpress.com',
				goToCheckout: true,
			},
			query: { coupon: 'EDU50' },
		} );

		const checkoutUrl = new URL(
			vi.mocked( browserLocation.replace ).mock.calls[ 0 ][ 0 ],
			'https://wordpress.com'
		);

		expect( checkoutUrl.searchParams.get( 'coupon' ) ).toBe( 'EDU50' );
	} );

	it( 'omits the coupon param from checkout when none is provided', () => {
		runNavigation( {
			from: STEPS.PROCESSING,
			dependencies: {
				processingResult: ProcessingResult.SUCCESS,
				siteId: 123,
				siteSlug: 'school-example.wordpress.com',
				goToCheckout: true,
			},
		} );

		const checkoutUrl = new URL(
			vi.mocked( browserLocation.replace ).mock.calls[ 0 ][ 0 ],
			'https://wordpress.com'
		);

		expect( checkoutUrl.searchParams.has( 'coupon' ) ).toBe( false );
	} );

	it( 'sends processing back to create-site when there is no pending action', () => {
		const destination = runNavigation( {
			from: STEPS.PROCESSING,
			dependencies: {
				processingResult: ProcessingResult.NO_ACTION,
			},
		} );

		expect( destination ).toMatchDestination( {
			step: STEPS.SITE_CREATION_STEP,
			query: null,
		} );
	} );

	it( 'navigates processing failure to the error step', () => {
		const destination = runNavigation( {
			from: STEPS.PROCESSING,
			dependencies: {
				processingResult: ProcessingResult.FAILURE,
			},
		} );

		expect( destination ).toMatchDestination( {
			step: STEPS.ERROR,
			query: null,
		} );
		expect( getFlowLocation().state ).toEqual( { errorReason: 'processing_failed' } );
	} );

	it( 'names the cause when processing succeeds without a site', () => {
		const destination = runNavigation( {
			from: STEPS.PROCESSING,
			dependencies: {
				processingResult: ProcessingResult.SUCCESS,
				siteId: 123,
			},
		} );

		expect( destination ).toMatchDestination( {
			step: STEPS.ERROR,
			query: null,
		} );
		expect( getFlowLocation().state ).toEqual( { errorReason: 'processing_missing_site' } );
	} );

	it( 'personalizes the domain search copy and hides the free-domain promo', () => {
		let stepsProps: ReturnType< NonNullable< typeof educationFlow.useStepsProps > > | undefined;
		const StepsProps = () => {
			stepsProps = educationFlow.useStepsProps?.();
			return null;
		};

		renderWithProvider( <StepsProps /> );

		expect( stepsProps?.[ STEPS.DOMAIN_SEARCH.slug ] ).toEqual( {
			headerText: 'Your Student Plan includes a free domain name',
			subHeaderText:
				'Get a .blog or .art domain name for free, or choose a different extension at regular price. You can also connect a domain you already own.',
			hideFreeDomainPromo: true,
			freeForFirstYearTlds: [ 'blog', 'art' ],
		} );
	} );

	describe( 'deep-link guard', () => {
		const renderSideEffect = ( currentStepSlug: string ) => {
			const navigate = vi.fn();
			const SideEffect = () => {
				educationFlow.useSideEffect?.(
					currentStepSlug as Parameters< NonNullable< typeof educationFlow.useSideEffect > >[ 0 ],
					navigate
				);
				return null;
			};

			renderWithProvider( <SideEffect /> );
			return navigate;
		};

		it( 'sends the user back to validation when a later step has no plan in the cart', () => {
			( dispatch( ONBOARD_STORE ) as OnboardActions ).resetOnboardStore();

			const navigate = renderSideEffect( STEPS.DOMAIN_SEARCH.slug );

			expect( navigate ).toHaveBeenCalledWith( STEPS.EDUCATION_STUDENT_VALIDATION.slug );
		} );

		it( 'does not redirect when the Student plan is already in the cart', () => {
			( dispatch( ONBOARD_STORE ) as OnboardActions ).setPlanCartItem( {
				product_slug: STUDENT_PLAN_SLUG,
			} );

			const navigate = renderSideEffect( STEPS.DOMAIN_SEARCH.slug );

			expect( navigate ).not.toHaveBeenCalled();
		} );

		it( 'redirects when a different plan is in the cart', () => {
			( dispatch( ONBOARD_STORE ) as OnboardActions ).setPlanCartItem( {
				product_slug: 'personal-bundle',
			} );

			const navigate = renderSideEffect( STEPS.DOMAIN_SEARCH.slug );

			expect( navigate ).toHaveBeenCalledWith( STEPS.EDUCATION_STUDENT_VALIDATION.slug );
		} );

		it.each( [ STEPS.ERROR, STEPS.EDUCATION_EXTEND_PLAN ] )(
			'redirects a deep link to $slug without the Student plan',
			( step ) => {
				( dispatch( ONBOARD_STORE ) as OnboardActions ).resetOnboardStore();

				const navigate = renderSideEffect( step.slug );

				expect( navigate ).toHaveBeenCalledWith( STEPS.EDUCATION_STUDENT_VALIDATION.slug );
			}
		);

		it( 'does not redirect on the validation step itself', () => {
			( dispatch( ONBOARD_STORE ) as OnboardActions ).resetOnboardStore();

			const navigate = renderSideEffect( STEPS.EDUCATION_STUDENT_VALIDATION.slug );

			expect( navigate ).not.toHaveBeenCalled();
		} );
	} );
} );
