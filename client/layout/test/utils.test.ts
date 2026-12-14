import { SITE_SETUP_FLOW, ONBOARDING_FLOW, SITE_MIGRATION_FLOW } from '@automattic/onboarding';
import {
	isInStepContainerV2FlowContext,
	getStepperFlowFromContext,
	isPlaygroundWooIntentRequest,
} from '../utils';

describe( 'layout/utils', () => {
	describe( 'isPlaygroundWooIntentRequest', () => {
		it( 'should return true for the Playground step with the woocommerce intent', () => {
			const query = { intent: 'woocommerce' };

			expect( isPlaygroundWooIntentRequest( '/setup/onboarding/playground', query ) ).toBe( true );
			expect( isPlaygroundWooIntentRequest( '/setup/onboarding/playground/es', query ) ).toBe(
				true
			);
		} );

		it( 'should return false without the woocommerce intent', () => {
			expect( isPlaygroundWooIntentRequest( '/setup/onboarding/playground', {} ) ).toBe( false );
			expect(
				isPlaygroundWooIntentRequest( '/setup/onboarding/playground', { intent: 'build' } )
			).toBe( false );
		} );

		it( 'should return false for other steps and flows', () => {
			const query = { intent: 'woocommerce' };

			expect( isPlaygroundWooIntentRequest( '/setup/onboarding/domains', query ) ).toBe( false );
			expect( isPlaygroundWooIntentRequest( '/setup/entrepreneur/playground', query ) ).toBe(
				false
			);
			expect( isPlaygroundWooIntentRequest( '/setup/onboarding', query ) ).toBe( false );
		} );
	} );

	describe( 'isInStepContainerV2FlowContext', () => {
		describe( 'setup path', () => {
			it( 'should return false when path starts with /setup and flow is a not supported flow', () => {
				const pathname = '/setup/random-flow';
				const query = 'step=step1';
				const result = isInStepContainerV2FlowContext( pathname, query );

				expect( result ).toBe( false );
			} );

			it( 'should return true when path starts with /setup and flow is a supported flow', () => {
				const supportedFlows = [ SITE_SETUP_FLOW, ONBOARDING_FLOW, SITE_MIGRATION_FLOW ];

				supportedFlows.forEach( ( flow ) => {
					const pathname = '/setup/' + flow;
					const query = 'step=step1';
					const result = isInStepContainerV2FlowContext( pathname, query );
					expect( result ).toBe( true );
				} );
			} );
		} );

		describe( 'checkout path', () => {
			it( 'should return true when path starts with /checkout and redirect_to is to a StepContainerV2 flow', () => {
				const pathname = '/checkout/site.com';
				const query = 'redirect_to=%2Fsetup%2Fsite-setup';

				const result = isInStepContainerV2FlowContext( pathname, query );

				expect( result ).toBe( true );
			} );

			it( 'should return true when path starts with /checkout and cancel_to is to a StepContainerV2 flow', () => {
				const pathname = '/checkout/site.com';
				const query = 'cancel_to=%2Fsetup%2Fsite-setup';

				const result = isInStepContainerV2FlowContext( pathname, query );

				expect( result ).toBe( true );
			} );

			it( 'should return false when path starts with /checkout but neither redirect_to nor cancel_to is to a StepContainerV2 flow', () => {
				const pathname = '/checkout/site.com';
				const query = 'redirect_to=%2Fsome-path&cancel_to=%2Fother-path';

				const result = isInStepContainerV2FlowContext( pathname, query );

				expect( result ).toBe( false );
			} );

			it( 'should return true for gift checkout and pending redirects to the gift thank-you', () => {
				expect( isInStepContainerV2FlowContext( '/checkout/gift/personal-bundle', '' ) ).toBe(
					true
				);
				expect(
					isInStepContainerV2FlowContext(
						'/checkout/thank-you/no-site/pending/123',
						'redirect_to=%2Fcheckout%2Fthank-you%2Fwpcom-gift%2F%3AreceiptId'
					)
				).toBe( true );
			} );

			it( 'should return false for gift claim and gift thank-you paths', () => {
				expect( isInStepContainerV2FlowContext( '/checkout/gift/claim/123/abc', '' ) ).toBe(
					false
				);
				expect( isInStepContainerV2FlowContext( '/checkout/gift/thank-you/example.com', '' ) ).toBe(
					false
				);
				expect( isInStepContainerV2FlowContext( '/checkout/thank-you/wpcom-gift/123', '' ) ).toBe(
					false
				);
			} );
		} );

		describe( 'other paths', () => {
			it( 'should return false for paths that do not start with /setup or /checkout', () => {
				const pathname = '/some-other-path';
				const query = '';

				const result = isInStepContainerV2FlowContext( pathname, query );

				expect( result ).toBe( false );
			} );
		} );
	} );

	describe( 'getStepperFlowFromContext', () => {
		it( 'should return the flow from the URL when path starts with /setup', () => {
			const pathname = '/setup/' + SITE_MIGRATION_FLOW;
			const query = 'step=step1';

			const result = getStepperFlowFromContext( pathname, query );

			expect( result ).toBe( SITE_MIGRATION_FLOW );
		} );

		it( 'should return the flow inferred from redirect_to when path starts with /checkout', () => {
			const pathname = '/checkout/site.com';
			const query = 'redirect_to=%2Fsetup%2F' + SITE_SETUP_FLOW;

			const result = getStepperFlowFromContext( pathname, query );

			expect( result ).toBe( SITE_SETUP_FLOW );
		} );

		it( 'should return the flow inferred from cancel_to when path starts with /checkout and redirect_to has no flow', () => {
			const pathname = '/checkout/site.com';
			const query = 'redirect_to=%2Fsome-path&cancel_to=%2Fsetup%2F' + ONBOARDING_FLOW;

			const result = getStepperFlowFromContext( pathname, query );

			expect( result ).toBe( ONBOARDING_FLOW );
		} );

		it( 'should return an empty string when path starts with /checkout but neither redirect_to nor cancel_to has a flow', () => {
			const pathname = '/checkout/site.com';
			const query = 'redirect_to=%2Fsome-path&cancel_to=%2Fother-path';

			const result = getStepperFlowFromContext( pathname, query );

			expect( result ).toBe( '' );
		} );

		it( 'should return an empty string for paths that do not start with /setup or /checkout', () => {
			const pathname = '/some-other-path';
			const query = '';

			const result = getStepperFlowFromContext( pathname, query );

			expect( result ).toBe( '' );
		} );
	} );
} );
